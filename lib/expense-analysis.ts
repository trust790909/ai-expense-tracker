import { z } from "zod";

export const MAX_TEXT_LENGTH = 4000;
export const categories = ["餐飲", "交通", "購物", "居住", "娛樂", "醫療", "教育", "薪資", "其他"] as const;

export const analyzeRequestSchema = z.object({
  text: z.string().trim().min(1, "請輸入要分析的記帳文字。").max(MAX_TEXT_LENGTH, "文字最多 4,000 字。"),
  date: z.string().refine(isCalendarDate, "請選擇有效的記帳日期。").optional(),
  currency: z.string().regex(/^[A-Z]{3}$/, "請選擇有效幣別。").default("TWD"),
});

// Provider-compatible schema; check business rules before saving AI output.
export const analysisSchema = z.object({
  summary: z.string(),
  entries: z.array(z.object({
    type: z.enum(["expense", "income"]),
    description: z.string(),
    amount: z.number().nullable(),
    currency: z.string().nullable(),
    category: z.enum(categories),
    date: z.string().nullable(),
  })),
  warnings: z.array(z.string()),
});

function isCalendarDate(value: string) {
  if (!/^(?:19\d{2}|[2-9]\d{3})-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const validatedAnalysisSchema = analysisSchema.superRefine((analysis, ctx) => {
  analysis.entries.forEach((entry, index) => {
    if (!entry.description.trim()) {
      ctx.addIssue({ code: "custom", path: ["entries", index, "description"], message: "記帳項目不可空白。" });
    }
    if (entry.amount !== null && (!Number.isFinite(entry.amount) || entry.amount < 0 || entry.amount > 999999999999)) {
      ctx.addIssue({ code: "custom", path: ["entries", index, "amount"], message: "金額必須介於 0 至 999999999999 或為 null。" });
    }
    if (entry.currency !== null && !/^[A-Z]{3}$/.test(entry.currency)) {
      ctx.addIssue({ code: "custom", path: ["entries", index, "currency"], message: "幣別必須為三碼代碼或 null。" });
    }
    if (entry.date !== null && !isCalendarDate(entry.date)) {
      ctx.addIssue({ code: "custom", path: ["entries", index, "date"], message: "日期必須為有效的 YYYY-MM-DD 或 null。" });
    }
  });
});

export type ExpenseAnalysis = z.infer<typeof analysisSchema>;
export type SavedAnalysis = {
  id: string;
  recordedBy: { id: string; name: string };
  originalText: string;
  analysis: ExpenseAnalysis;
  model: string;
  createdAt: string;
};
export type AnalyzeResponse =
  | { saved: true; data: SavedAnalysis }
  | { saved: false; error: string; analysis?: ExpenseAnalysis };
