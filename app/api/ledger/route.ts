import { type Types } from "mongoose";
import { authFailure, requireUser } from "@/lib/auth";
import { connectMongoDB } from "@/lib/mongodb";
import { Analysis } from "@/models/Analysis";
import { User } from "@/models/User";
import { summarizeRecorders } from "@/lib/ledger";
import { normalizeStoredEntry, shiftMonth, summarizeMonth, summarizeYear, taipeiToday, validMonth, validYear, type LedgerEntry, type LedgerMonth, type LedgerYear } from "@/lib/ledger";

export async function GET(request: Request) {
  let user;
  try { user = await requireUser(request); } catch (error) { return authFailure(error); }
  const params = new URL(request.url).searchParams;
  const selectedYear = params.get("year");
  const month = params.get("month") ?? taipeiToday().slice(0, 7);
  const headers = { "Cache-Control": "no-store" };
  const recorderId = params.get("recorderId") ?? "all";
  if (recorderId !== "all" && !/^[a-f0-9]{24}$/.test(recorderId)) return Response.json({ error: "請選擇有效記帳者。" }, { status: 400, headers });
  if (!validMonth(month)) return Response.json({ error: "請提供有效月份，格式為 YYYY-MM。" }, { status: 400, headers });
  if (selectedYear !== null && (!validYear(selectedYear) || params.has("month"))) return Response.json({ error: "請提供有效年份，且年份與月份只能擇一查詢。" }, { status: 400, headers });

  try {
    await connectMongoDB();
    const members = await User.find({ name: { $type: "string", $regex: /\S/ } }).select("_id name").sort({ name: 1, _id: 1 }).lean().maxTimeMS(10000);
    const recorders = members.map((member) => ({ id: member._id.toString(), name: member.name }));
    if (recorderId !== "all" && !recorders.some((member) => member.id === recorderId)) return Response.json({ error: "找不到這位記帳者，請重新選擇。" }, { status: 404, headers });
    const start = selectedYear ? `${selectedYear}-01-01` : `${month}-01`;
    const [year, monthNumber] = selectedYear ? [Number(selectedYear), 1] : month.split("-").map(Number);
    // Handle the last representable month without wrapping the query interval.
    const next = selectedYear ? `${Number(selectedYear) + 1}-01-01` : month === "9999-12" ? "10000-01-01" : `${shiftMonth(month, 1)}-01`;
    const datedMatch = selectedYear === "9999" || (!selectedYear && month === "9999-12")
      ? { "analysis.entries.date": { $regex: selectedYear ? /^9999-/ : /^9999-12-/ } }
      : { "analysis.entries.date": { $gte: start, $lt: next } };
    const undatedMatch = {
      "analysis.entries.date": null,
      createdAt: { $gte: new Date(Date.UTC(year, monthNumber - 1, 1) - 8 * 3600000), $lt: new Date(Date.UTC(year, selectedYear ? 12 : monthNumber, 1) - 8 * 3600000) },
    };
    const rows = await Analysis.aggregate<{
      _id: Types.ObjectId; userId: Types.ObjectId; authorName: string; entryIndex: number; entry: Omit<LedgerEntry, "id" | "recordedAt"> & { revision?: number }; createdAt: Date;
    }>([
      { $match: { userId: { $type: "objectId" }, recordedByName: { $type: "string", $regex: /\S/ }, $or: [datedMatch, undatedMatch] } },
      { $unwind: { path: "$analysis.entries", includeArrayIndex: "entryIndex" } },
      { $match: { "analysis.entries.deletedAt": null } },
      { $match: { $or: [datedMatch, undatedMatch] } },
      { $sort: { createdAt: -1, entryIndex: 1 } },
      { $lookup: { from: "users", localField: "userId", foreignField: "_id", pipeline: [{ $project: { name: 1 } }], as: "author" } },
      { $match: { "author.0": { $exists: true } } },
      { $project: { _id: 1, userId: 1, authorName: "$recordedByName", entryIndex: 1, entry: "$analysis.entries", createdAt: 1 } },
    ]).option({ maxTimeMS: 10000 });

    const entries: LedgerEntry[] = [];
    const undatedEntries: LedgerEntry[] = [];
    for (const row of rows) {
      const { type, description, amount, currency, category, date, revision } = row.entry;
      const entry: LedgerEntry = { ...normalizeStoredEntry({ type, description, amount, currency, category, date: date ?? null }), version: revision ?? 0, id: `${row._id}:${row.entryIndex}`, recordedAt: row.createdAt.toISOString(), recordedBy: { id: row.userId.toString(), name: row.authorName }, canEdit: row.userId.toString() === user.id };
      if (entry.date) entries.push(entry);
      else undatedEntries.push(entry);
    }
    const today = taipeiToday();
    const metadata = { recorders, selectedRecorderId: recorderId, recorderSpending: summarizeRecorders(entries, recorders, selectedYear ?? month, today) };
    const selectedEntries = recorderId === "all" ? entries : entries.filter((entry) => entry.recordedBy?.id === recorderId);
    const selectedUndated = recorderId === "all" ? undatedEntries : undatedEntries.filter((entry) => entry.recordedBy?.id === recorderId);
    if (selectedYear) {
      const data: LedgerYear = {
        ...metadata, year: selectedYear, summary: summarizeYear(selectedEntries, selectedYear, today), undatedCount: selectedUndated.length,
        months: Array.from({ length: 12 }, (_, index) => {
          const item = `${selectedYear}-${String(index + 1).padStart(2, "0")}`;
          return { month: item, summary: summarizeMonth(selectedEntries, item, today) };
        }),
      };
      return Response.json({ data }, { headers });
    }
    const data: LedgerMonth = { ...metadata, month, entries: selectedEntries, undatedEntries: selectedUndated, summary: summarizeMonth(selectedEntries, month, today) };
    return Response.json({ data }, { headers });
  } catch {
    return Response.json({ error: "暫時無法讀取帳目，請稍後重試。" }, { status: 503, headers });
  }
}
