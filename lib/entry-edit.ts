import { z } from "zod";
import { categories } from "./expense-analysis.ts";

export function validEntryDate(value: string) {
  if (!/^(19\d{2}|[2-9]\d{3})-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const entryEditSchema = z.object({
  date: z.string().refine(validEntryDate, "請選擇有效日期。"),
  amount: z.number().finite().min(0, "金額不可為負數。").max(999999999999, "金額過大。"),
  category: z.enum(categories),
  currency: z.string().regex(/^[A-Z]{3}$/, "幣別必須為三碼代碼。").optional(),
  version: z.number().int().nonnegative(),
}).strict();

export const entryDeleteSchema = z.object({ version: z.number().int().nonnegative() }).strict();

export function parseEntryId(value: string) {
  const match = /^([a-f\d]{24}):(0|[1-9]\d{0,5})$/i.exec(value);
  return match ? { documentId: match[1], index: Number(match[2]) } : null;
}
