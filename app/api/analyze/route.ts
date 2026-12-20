import OpenAI from "openai";
import { analyzeRequestSchema, type AnalyzeResponse } from "@/lib/expense-analysis";
import { connectMongoDB } from "@/lib/mongodb";
import { analyzeExpenseText } from "@/lib/openai";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { Analysis } from "@/models/Analysis";
import { authFailure, requireUser } from "@/lib/auth";
import { applyAnalysisDefaults } from "@/lib/analysis-defaults";
import { taipeiToday } from "@/lib/ledger";

function reply(body: AnalyzeResponse, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  let user;
  try { user = await requireUser(request); } catch (error) { return authFailure(error, { saved: false }); }
  let input;
  try {
    const parsed = analyzeRequestSchema.safeParse(await readJsonBody(request));
    if (!parsed.success) return reply({ saved: false, error: parsed.error.issues[0].message }, 400);
    input = parsed.data;
  } catch (error) {
    if (error instanceof RequestBodyError) return reply({ saved: false, error: error.message }, error.status);
    return reply({ saved: false, error: "無法讀取請求內容。" }, 400);
  }

  if (!process.env.OPENAI_API_KEY?.trim() || !process.env.MONGODB_URI?.trim()) {
    return reply({ saved: false, error: "伺服器尚未設定 OPENAI_API_KEY 或 MONGODB_URI。" }, 503);
  }
  // Check the database before incurring an AI request.
  try {
    await connectMongoDB();
  } catch {
    return reply({ saved: false, error: "MongoDB 連線失敗，尚未進行分析。請檢查連線設定後重試。" }, 503);
  }

  let result;
  try {
    result = await analyzeExpenseText(input.text);
    result.analysis = applyAnalysisDefaults(result.analysis, { date: input.date ?? taipeiToday(), currency: input.currency });
  } catch (error) {
    if (error instanceof OpenAI.APIConnectionTimeoutError) {
      return reply({ saved: false, error: "AI 分析逾時，未儲存資料，請稍後重試。" }, 504);
    }
    if (error instanceof OpenAI.APIError && error.status === 429) {
      return reply({ saved: false, error: "OpenAI 請求額度或頻率受限，請確認 API 額度後重試。" }, 429);
    }
    return reply({ saved: false, error: "AI 分析失敗或未回傳完整結果，未儲存資料。請確認 API 金鑰與模型設定後重試。" }, 502);
  }

  if (!result.analysis.entries.length) {
    return reply({ saved: false, error: "沒有辨識到記帳項目，請輸入花費或收入與金額。" }, 422);
  }

  try {
    const document = await Analysis.create({
      userId: user.id,
      recordedByName: user.name,
      originalText: input.text,
      analysis: result.analysis,
      model: result.model,
      openaiResponseId: result.responseId,
    });
    return reply({
      saved: true,
      data: {
        id: document._id.toString(), originalText: document.originalText,
        recordedBy: { id: document.userId.toString(), name: document.recordedByName },
        analysis: result.analysis, model: result.model,
        createdAt: document.createdAt.toISOString(),
      },
    }, 201);
  } catch {
    // A write can succeed before a connection interruption. Never auto-retry it.
    return reply({ saved: false, analysis: result.analysis, error: "分析已完成，但無法確認 MongoDB 儲存成功。請保留分析結果，重送前確認資料，避免重複記帳。" }, 503);
  }
}
