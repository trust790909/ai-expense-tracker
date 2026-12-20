import type { ExpenseAnalysis } from "./expense-analysis";

export type LedgerEntry = ExpenseAnalysis["entries"][number] & {
  id: string;
  recordedAt: string;
  version?: number;
  recordedBy?: { id: string | null; name: string };
  canEdit?: boolean;
  currencyIsDefault?: boolean;
};

export function normalizeStoredEntry(entry: Omit<LedgerEntry, "id" | "recordedAt">) {
  return { ...entry, currency: entry.currency ?? "TWD", currencyIsDefault: !entry.currency };
}
export type CategoryTotal = { category: LedgerEntry["category"]; amount: number; count: number };
export type CurrencySummary = {
  currency: string;
  expense: number;
  income: number;
  expenseCount: number;
  categories: CategoryTotal[];
};
export type LedgerMonth = {
  recorders: Recorder[];
  recorderSpending: RecorderSpending[];
  selectedRecorderId: string;
  month: string;
  entries: LedgerEntry[];
  undatedEntries: LedgerEntry[];
  summary: { currencies: CurrencySummary[]; incompleteCount: number; futureCount: number };
};

export type LedgerYear = {
  recorders: Recorder[];
  recorderSpending: RecorderSpending[];
  selectedRecorderId: string;
  year: string;
  summary: LedgerMonth["summary"];
  months: { month: string; summary: LedgerMonth["summary"] }[];
  undatedCount: number;
};

export type Recorder = { id: string; name: string };
export type RecorderSpending = Recorder & { currencies: { currency: string; expense: number; expenseCount: number }[] };

export function summarizeRecorders(entries: LedgerEntry[], recorders: Recorder[], period: string, today: string): RecorderSpending[] {
  const grouped = new Map<string, LedgerEntry[]>();
  for (const entry of entries) {
    const id = entry.recordedBy?.id;
    if (id) { const group = grouped.get(id) ?? []; group.push(entry); grouped.set(id, group); }
  }
  return recorders.map((recorder) => ({ ...recorder, currencies: (period.length === 4
    ? summarizeYear(grouped.get(recorder.id) ?? [], period, today)
    : summarizeMonth(grouped.get(recorder.id) ?? [], period, today)).currencies.map(({ currency, expense, expenseCount }) => ({ currency, expense, expenseCount })) }));
}

export function validYear(year: string) {
  return /^(?:19\d{2}|[2-9]\d{3})$/.test(year);
}

export function taipeiToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

export function validMonth(month: string) {
  return /^(?:19\d{2}|[2-9]\d{3})-(?:0[1-9]|1[0-2])$/.test(month);
}

export function daysInMonth(month: string) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
}

export function shiftMonth(month: string, offset: number) {
  const [year, number] = month.split("-").map(Number);
  const result = new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
  return validMonth(result) ? result : month;
}

export function summarizeMonth(entries: LedgerEntry[], month: string, today: string): LedgerMonth["summary"] {
  return summarizeEntries(entries.filter((entry) => entry.date?.startsWith(`${month}-`)), today);
}

export function summarizeYear(entries: LedgerEntry[], year: string, today: string): LedgerMonth["summary"] {
  return summarizeEntries(entries.filter((entry) => entry.date?.startsWith(`${year}-`)), today);
}

function summarizeEntries(entries: LedgerEntry[], today: string): LedgerMonth["summary"] {
  const currencies = new Map<string, CurrencySummary>();
  let incompleteCount = 0;
  let futureCount = 0;
  const add = (left: number, right: number) => Math.round((left + right) * 1e8) / 1e8;

  for (const entry of entries) {
    if (!entry.date) continue;
    if (entry.date > today) { futureCount++; continue; }
    if (entry.amount === null || !Number.isFinite(entry.amount) || entry.amount < 0 || !entry.currency) {
      incompleteCount++;
      continue;
    }
    let summary = currencies.get(entry.currency);
    if (!summary) {
      summary = { currency: entry.currency, expense: 0, income: 0, expenseCount: 0, categories: [] };
      currencies.set(entry.currency, summary);
    }
    if (entry.type === "income") {
      summary.income = add(summary.income, entry.amount);
    } else {
      summary.expense = add(summary.expense, entry.amount);
      summary.expenseCount++;
      const category = summary.categories.find((item) => item.category === entry.category);
      if (category) { category.amount = add(category.amount, entry.amount); category.count++; }
      else summary.categories.push({ category: entry.category, amount: entry.amount, count: 1 });
    }
  }
  for (const summary of currencies.values()) summary.categories.sort((a, b) => b.amount - a.amount);
  return {
    currencies: [...currencies.values()].sort((a, b) => a.currency === "TWD" ? -1 : b.currency === "TWD" ? 1 : a.currency.localeCompare(b.currency)),
    incompleteCount, futureCount,
  };
}

export function money(value: number) {
  return value.toLocaleString("zh-TW", { maximumFractionDigits: 2 });
}

export function currencyLabel(currency: string) {
  return currency === "TWD" ? "NT$" : currency;
}
