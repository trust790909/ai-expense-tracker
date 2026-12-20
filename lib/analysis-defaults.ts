import type { ExpenseAnalysis } from "./expense-analysis";

export function applyAnalysisDefaults(analysis: ExpenseAnalysis, defaults: { date: string; currency: string }): ExpenseAnalysis {
  const usedDate = analysis.entries.some((entry) => !entry.date);
  const usedCurrency = analysis.entries.some((entry) => !entry.currency);
  return {
    ...analysis,
    entries: analysis.entries.map((entry) => ({ ...entry, date: entry.date ?? defaults.date, currency: entry.currency ?? defaults.currency })),
    warnings: [...analysis.warnings, ...(usedDate ? [`未提及的日期使用 ${defaults.date}。`] : []), ...(usedCurrency ? [`未提及的幣別使用 ${defaults.currency}。`] : [])],
  };
}
