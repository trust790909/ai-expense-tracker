import assert from "node:assert/strict";
import test from "node:test";
import { analyzeRequestSchema, validatedAnalysisSchema } from "../lib/expense-analysis.ts";
import { readJsonBody, RequestBodyError } from "../lib/request-body.ts";

const analysis = {
  summary: "午餐支出",
  entries: [{ type: "expense", description: "午餐", amount: 120, currency: "TWD", category: "餐飲", date: "2026-12-20" }],
  warnings: [],
};

test("rejects blank, non-string and oversized input; trims valid text", () => {
  for (const text of ["", "  ", 123, "字".repeat(4001)]) {
    assert.equal(analyzeRequestSchema.safeParse({ text }).success, false);
  }
  assert.equal(analyzeRequestSchema.parse({ text: " 午餐 120 元 " }).text, "午餐 120 元");
});

test("accepts missing amounts, currencies and dates without inventing defaults", () => {
  const result = validatedAnalysisSchema.parse({ ...analysis, entries: [{ ...analysis.entries[0], amount: null, currency: null, date: null }] });
  assert.equal(result.entries[0].amount, null);
  assert.equal(result.entries[0].currency, null);
  assert.equal(result.entries[0].date, null);
  assert.equal(validatedAnalysisSchema.safeParse({ summary: "沒有交易", entries: [], warnings: [] }).success, true);
});

test("rejects invalid AI amounts, currencies, categories and calendar dates", () => {
  for (const change of [{ amount: -1 }, { amount: Infinity }, { amount: 1000000000000 }, { description: "  " }, { currency: "元" }, { category: "不存在" }, { date: "2026-02-30" }, { date: "12/20" }, { date: "1899-12-31" }]) {
    assert.equal(validatedAnalysisSchema.safeParse({ ...analysis, entries: [{ ...analysis.entries[0], ...change }] }).success, false);
  }
  assert.equal(validatedAnalysisSchema.safeParse({ ...analysis, entries: [{ ...analysis.entries[0], date: "2028-02-29" }] }).success, true);
});

test("AI request dates stay within the same range as ledger navigation and editing", () => {
  for (const date of ["0000-01-01", "1899-12-31", "2026-02-30", "10000-01-01"]) assert.equal(analyzeRequestSchema.safeParse({ text: "午餐 20", date }).success, false);
  for (const date of ["1900-01-01", "2028-02-29", "9999-12-31"]) assert.equal(analyzeRequestSchema.safeParse({ text: "午餐 20", date }).success, true);
});

function request(body, contentType = "application/json") {
  return new Request("http://localhost/api/analyze", { method: "POST", headers: { "Content-Type": contentType }, body });
}

test("reads JSON and rejects malformed JSON or incorrect content type", async () => {
  assert.deepEqual(await readJsonBody(request('{"text":"午餐"}')), { text: "午餐" });
  await assert.rejects(readJsonBody(request("{")), (error) => error instanceof RequestBodyError && error.status === 400);
  await assert.rejects(readJsonBody(request("hello", "text/plain")), (error) => error instanceof RequestBodyError && error.status === 415);
});

test("bounds streamed request size even without a content-length header", async () => {
  await assert.rejects(readJsonBody(request(JSON.stringify({ text: "字".repeat(11000) }))), (error) => error instanceof RequestBodyError && error.status === 413);
});
