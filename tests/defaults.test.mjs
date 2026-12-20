import assert from "node:assert/strict";
import test from "node:test";
import { applyAnalysisDefaults } from "../lib/analysis-defaults.ts";
import { normalizeStoredEntry, summarizeMonth, summarizeYear } from "../lib/ledger.ts";

const entry = { type: "expense", description: "買菜", amount: 20, currency: null, category: "餐飲", date: "2026-12-20" };
test("legacy 20-dollar records remain visible and count in monthly and annual totals", () => {
  const normalized = normalizeStoredEntry(entry);
  assert.equal(normalized.currency, "TWD");
  assert.equal(normalized.currencyIsDefault, true);
  assert.equal(entry.currency, null, "Read-time defaults must not overwrite original data");
  assert.equal(summarizeMonth([normalized], "2026-12", "2026-12-20").currencies[0].expense, 20);
  assert.equal(summarizeYear([normalized], "2026", "2026-12-20").currencies[0].expense, 20);
});
test("new AI results use visible date/currency defaults but preserve explicit dates and foreign currencies", () => {
  const source = { summary: "買菜", warnings: [], entries: [{ ...entry, date: null }, { ...entry, currency: "USD", date: "2026-11-15" }] };
  const result = applyAnalysisDefaults(source, { date: "2026-12-20", currency: "TWD" });
  assert.equal(result.entries[0].date, "2026-12-20");
  assert.equal(result.entries[0].currency, "TWD");
  assert.equal(result.entries[1].currency, "USD");
  assert.equal(result.entries[1].date, "2026-11-15");
  assert.equal(source.entries[0].date, null);
  assert.equal(result.warnings.length, 2);
});
