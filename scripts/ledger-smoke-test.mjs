import assert from "node:assert/strict";
import nextEnv from "@next/env";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { createTestAccount, cleanupTestAccount } from "./test-account.mjs";

nextEnv.loadEnvConfig(process.cwd());
const base = `${process.env.TEST_BASE_URL || "http://127.0.0.1:3000"}/api/ledger`;
const marker = `ledger-smoke-${randomUUID()}`;
const ids = [];
let account;

async function getMonth(month) {
  const response = await fetch(`${base}?month=${month}`, { headers: { Cookie: account.cookie }, signal: AbortSignal.timeout(20000) });
  const body = await response.json();
  assert.equal(response.status, 200, body.error);
  return body.data;
}

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  account = await createTestAccount();
  const invalid = await fetch(`${base}?month=2001-13`, { headers: { Cookie: account.cookie } });
  assert.equal(invalid.status, 400);
  const before = await getMonth("2001-02");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const collection = mongoose.connection.collection("expense_analyses");
  const entry = { type: "expense", description: "測試午餐", amount: 120, currency: "TWD", category: "餐飲", date: "2001-02-10" };
  const fixtures = [
    { createdAt: new Date("2026-12-20T00:00:00Z"), entries: [entry, { ...entry, type: "income", amount: 1000, category: "薪資" }, { ...entry, amount: 10, currency: "USD" }, { ...entry, date: "2001-03-01" }, { ...entry, amount: null }, { ...entry, currency: null }] },
    { createdAt: new Date("2001-01-31T16:30:00Z"), entries: [{ ...entry, date: null }] },
    { createdAt: new Date("2001-01-31T15:30:00Z"), entries: [{ ...entry, date: null }] },
  ];
  for (const fixture of fixtures) {
    const id = new mongoose.Types.ObjectId();
    ids.push(id);
    await collection.insertOne({ _id: id, originalText: marker, model: "test-fixture", openaiResponseId: marker, analysis: { summary: "測試", entries: fixture.entries, warnings: [] }, createdAt: fixture.createdAt, updatedAt: fixture.createdAt });
  }
  await collection.updateMany({ _id: { $in: ids }, originalText: marker }, { $set: { userId: new mongoose.Types.ObjectId(account.user.id), recordedByName: account.user.name } });
  const data = await getMonth("2001-02");
  const ownRows = data.entries.filter((entry) => ids.some((id) => entry.id.startsWith(`${id}:`)));
  const ownUndated = data.undatedEntries.filter((entry) => ids.some((id) => entry.id.startsWith(`${id}:`)));
  assert.equal(ownRows.length, 5, "Do not include another month's entry from the same analysis");
  assert.equal(ownUndated.length, 1, "Undated entries use the Taipei creation-month boundary");
  assert.ok(ownRows.every((entry) => entry.date === "2001-02-10"));
  const amount = (ledger, currency, key) => ledger.summary.currencies.find((item) => item.currency === currency)?.[key] ?? 0;
  assert.equal(amount(data, "TWD", "expense") - amount(before, "TWD", "expense"), 240);
  assert.equal(amount(data, "TWD", "income") - amount(before, "TWD", "income"), 1000);
  assert.equal(amount(data, "USD", "expense") - amount(before, "USD", "expense"), 10);
  assert.equal(data.summary.incompleteCount - before.summary.incompleteCount, 1);
  assert.ok(ownRows.every((entry) => !("originalText" in entry) && !("openaiResponseId" in entry)));
  console.log("PASS: Historical dates, month filtering, currency/category totals, income exclusion and incomplete entries.");
} catch (error) {
  console.error(`FAIL: ${error instanceof assert.AssertionError ? error.message : "Ledger test could not complete. Check local server and database connectivity."}`);
  process.exitCode = 1;
} finally {
  if (ids.length && mongoose.connection.readyState === 1) {
    const result = await mongoose.connection.collection("expense_analyses").deleteMany({ _id: { $in: ids }, originalText: marker });
    console.log(`Cleaned up ${result.deletedCount} test fixtures.`);
  }
  await cleanupTestAccount(mongoose, account);
  await mongoose.disconnect();
}
