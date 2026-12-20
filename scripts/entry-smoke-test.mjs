import assert from "node:assert/strict";
import nextEnv from "@next/env";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { createTestAccount, cleanupTestAccount } from "./test-account.mjs";

nextEnv.loadEnvConfig(process.cwd());
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const marker = `entry-smoke-${randomUUID()}`;
const id = new mongoose.Types.ObjectId();
let inserted = false;
let account;
async function ledger(query) {
  const response = await fetch(`${base}/api/ledger?${query}`, { headers: { Cookie: account.cookie }, signal: AbortSignal.timeout(30000) });
  const body = await response.json();
  assert.equal(response.status, 200, body.error);
  return body.data;
}
async function mutate(index, method, body, expected = 200) {
  const response = await fetch(`${base}/api/entries/${id}:${index}`, { method, headers: { "Content-Type": "application/json", Origin: base, Cookie: account.cookie }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const result = await response.json();
  assert.equal(response.status, expected, result.error);
}
const total = (data, key = "expense") => data.summary.currencies.find((item) => item.currency === "TWD")?.[key] ?? 0;
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  account = await createTestAccount(base);
  const baseline = await ledger("year=2000");
  const baselineNext = await ledger("year=2001");
  await mongoose.connection.collection("expense_analyses").insertOne({ _id: id, originalText: marker, model: "test-fixture", openaiResponseId: marker, createdAt: new Date(), updatedAt: new Date(), analysis: { summary: "test", warnings: [], entries: [
    { type: "expense", description: "編輯測試A", amount: 120, currency: "TWD", category: "餐飲", date: "2001-01-10" },
    { type: "expense", description: "編輯測試B", amount: 35, currency: "TWD", category: "交通", date: "2001-02-10" },
  ] } });
  inserted = true;
  await mongoose.connection.collection("expense_analyses").updateOne({ _id: id, originalText: marker }, { $set: { userId: new mongoose.Types.ObjectId(account.user.id), recordedByName: account.user.name } });
  assert.equal(total(await ledger("year=2001")) - total(baselineNext), 155);
  const edit = { date: "2000-12-20", amount: 135, category: "購物", version: 0 };
  await mutate(0, "PATCH", { ...edit, amount: -1 }, 400);
  await mutate(0, "PATCH", { ...edit, date: "2000-02-30" }, 400);
  await mutate(0, "PATCH", edit);
  await mutate(0, "PATCH", edit, 409);
  const oldMonth = await ledger("month=2001-01");
  assert.ok(oldMonth.entries.every((entry) => entry.id !== `${id}:0`));
  const moved = (await ledger("month=2000-12")).entries.find((entry) => entry.id === `${id}:0`);
  assert.equal(moved.amount, 135); assert.equal(moved.category, "購物"); assert.equal(moved.version, 1);
  assert.equal(total(await ledger("year=2000")) - total(baseline), 135);
  assert.equal(total(await ledger("year=2001")) - total(baselineNext), 35);
  await mutate(0, "DELETE", { version: 1 });
  const deletedDocument = await mongoose.connection.collection("expense_analyses").findOne({ _id: id });
  assert.ok(deletedDocument.analysis.entries[0].deletedAt instanceof Date, "Deletion must persist its marker");
  await mutate(0, "DELETE", { version: 1 }, 404);
  await mutate(0, "PATCH", { ...edit, version: 2 }, 404);
  assert.equal(total(await ledger("year=2000")), total(baseline));
  assert.ok((await ledger("month=2000-12")).entries.every((entry) => entry.id !== `${id}:0`));
  // Deleting slot 0 must never move or accidentally edit slot 1.
  await mutate(1, "PATCH", { date: "2001-02-10", amount: 50, category: "交通", version: 0 });
  const sibling = (await ledger("month=2001-02")).entries.find((entry) => entry.id === `${id}:1`);
  assert.equal(sibling.description, "編輯測試B"); assert.equal(sibling.amount, 50);
  assert.equal(total(await ledger("year=2001")) - total(baselineNext), 50);
  const year = await ledger("year=2001");
  assert.ok(year.months.length === 12 && year.months[1].month === "2001-02");
  console.log("PASS: Edits cross months/years, stale writes are rejected, deletion updates totals, sibling IDs stay stable, and annual monthly breakdowns are available.");
} catch (error) {
  console.error(`FAIL: ${error instanceof assert.AssertionError ? error.message : "Entry smoke test could not complete; check the local server and database."}`);
  process.exitCode = 1;
} finally {
  if (inserted) {
    const removed = await mongoose.connection.collection("expense_analyses").deleteOne({ _id: id, originalText: marker });
    assert.equal(removed.deletedCount, 1);
    console.log("PASS: Removed only this run's test fixture.");
  }
  await cleanupTestAccount(mongoose, account);
  await mongoose.disconnect();
}
