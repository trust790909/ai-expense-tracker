import assert from "node:assert/strict";
import test from "node:test";
import { daysInMonth, shiftMonth, summarizeMonth, summarizeYear, summarizeRecorders, taipeiToday, validMonth, validYear } from "../lib/ledger.ts";

function entry(change = {}) {
  return { id: "test", type: "expense", description: "午餐", amount: 120, currency: "TWD", category: "餐飲", date: "2026-12-20", recordedAt: "2026-12-20T02:00:00Z", ...change };
}

test("recorder totals separate identities and currencies, keep zero members and respect month/year cutoffs", () => {
  const members = [{ id: "a", name: "同名" }, { id: "b", name: "同名" }, { id: "c", name: "零支出" }];
  const owned = (id, changes = {}) => entry({ recordedBy: { id, name: "同名" }, ...changes });
  const entries = [owned("a", { amount: 20 }), owned("a", { amount: 5, currency: "USD" }), owned("a", { amount: 30, date: "2026-01-02" }), owned("b", { amount: 99 }), owned("a", { amount: 1000, type: "income" }), owned("b", { amount: 999, date: "2026-12-21" }), owned("a", { amount: null }), owned("a", { date: null }), owned("a", { date: "2025-12-20" }), owned("unknown")];
  const monthly = summarizeRecorders(entries, members, "2026-12", "2026-12-20");
  assert.deepEqual(monthly[0].currencies, [{ currency: "TWD", expense: 20, expenseCount: 1 }, { currency: "USD", expense: 5, expenseCount: 1 }]);
  assert.equal(monthly[1].currencies[0].expense, 99);
  assert.deepEqual(monthly[2].currencies, []);
  assert.equal(summarizeRecorders(entries, members, "2026", "2026-12-20")[0].currencies[0].expense, 50);
  assert.ok(summarizeRecorders(entries, members, "2027", "2026-12-20").every((member) => !member.currencies.length));
});

test("month navigation handles leap days, year boundaries and invalid months", () => {
  assert.equal(daysInMonth("2028-02"), 29);
  assert.equal(daysInMonth("2026-02"), 28);
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
  assert.equal(shiftMonth("1900-01", -1), "1900-01");
  for (const value of ["2026-13", "2026-00", "2026-1", "hello", "2026-12-20"]) assert.equal(validMonth(value), false);
});

test("Taipei date uses UTC+8 at a month boundary", () => {
  assert.equal(taipeiToday(new Date("2026-11-30T16:30:00Z")), "2026-12-01");
});

test("category totals use transaction dates, separate currencies and exclude income", () => {
  const result = summarizeMonth([
    entry(), entry({ category: "交通", amount: 35 }),
    entry({ amount: 3000, type: "income", category: "薪資" }),
    entry({ currency: "USD", amount: 10 }),
    entry({ date: "2026-11-30", amount: 999 }),
  ], "2026-12", "2026-12-20");
  assert.deepEqual(result.currencies.map((item) => [item.currency, item.expense, item.income]), [["TWD", 155, 3000], ["USD", 10, 0]]);
  assert.deepEqual(result.currencies[0].categories.map((item) => [item.category, item.amount]), [["餐飲", 120], ["交通", 35]]);
  assert.equal(result.currencies[0].expenseCount, 2);
});

test("incomplete and future entries never inflate month-to-date spending", () => {
  const result = summarizeMonth([
    entry(), entry({ amount: null }), entry({ currency: null }),
    entry({ date: null }), entry({ date: "2026-12-21", amount: 9999 }),
  ], "2026-12", "2026-12-20");
  assert.equal(result.currencies[0].expense, 120);
  assert.equal(result.incompleteCount, 2);
  assert.equal(result.futureCount, 1);
});

test("decimal category totals do not accumulate binary rounding artifacts", () => {
  const result = summarizeMonth([entry({ amount: 0.1 }), entry({ amount: 0.2 })], "2026-12", "2026-12-20");
  assert.equal(result.currencies[0].expense, 0.3);
  assert.equal(result.currencies[0].categories[0].amount, 0.3);
});

test("annual totals include different months while excluding other years, future dates and income from spending", () => {
  const result = summarizeYear([entry({ date: "2026-01-02" }), entry({ date: "2026-11-02", amount: 35, category: "交通" }), entry({ type: "income", amount: 1000 }), entry({ date: "2025-12-31", amount: 9999 }), entry({ date: "2026-12-21", amount: 9999 })], "2026", "2026-12-20");
  assert.equal(result.currencies[0].expense, 155);
  assert.equal(result.currencies[0].income, 1000);
  assert.equal(result.futureCount, 1);
  assert.equal(validYear("2026"), true);
  assert.equal(validYear("2026-12"), false);
});
