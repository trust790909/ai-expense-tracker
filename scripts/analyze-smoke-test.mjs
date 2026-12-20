import assert from "node:assert/strict";
import nextEnv from "@next/env";
import mongoose from "mongoose";
import { createTestAccount, cleanupTestAccount } from "./test-account.mjs";

nextEnv.loadEnvConfig(process.cwd());
assert.match(new URL(process.env.MONGODB_URI).pathname, /^\/ai_expense_test_[a-f0-9]{12}$/);
assert.match(process.env.OPENAI_BASE_URL, /^http:\/\/127\.0\.0\.1:\d+\/v1$/);
const base = process.env.TEST_BASE_URL;
let account;
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  account = await createTestAccount(base, "AI 回歸測試");
  const documents = mongoose.connection.collection("expense_analyses");
  const owned = { userId: new mongoose.Types.ObjectId(account.user.id) };
  async function analyze(body) {
    const response = await fetch(`${base}/api/analyze`, { method: "POST", headers: { Cookie: account.cookie, Origin: base, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  for (const [body, status] of [[{ text: "__empty__", date: "2001-02-10" }, 422], [{ text: "__invalid_date__" }, 502], [{ text: "買菜20元", date: "1899-12-31" }, 400]]) {
    const result = await analyze(body);
    assert.equal(result.status, status); assert.equal(result.body.saved, false);
    assert.equal(await documents.countDocuments(owned), 0, "Rejected/empty analyses must not create invisible ledger documents");
  }
  const result = await analyze({ text: "買菜20元", date: "2001-02-10", currency: "USD" });
  assert.equal(result.status, 201); assert.equal(result.body.saved, true);
  assert.equal(result.body.data.analysis.entries[0].date, "2001-02-10");
  assert.equal(result.body.data.analysis.entries[0].currency, "USD");
  assert.equal(result.body.data.recordedBy.id, account.user.id);
  const ledger = await (await fetch(`${base}/api/ledger?month=2001-02&recorderId=${account.user.id}`, { headers: { Cookie: account.cookie } })).json();
  assert.equal(ledger.data.summary.currencies.find((row) => row.currency === "USD").expense, 20);
  assert.equal(await documents.countDocuments(owned), 1);
  console.log("PASS: Empty AI results are not saved; out-of-range input/provider dates are rejected; historical foreign-currency entries persist and appear in the correct ledger (local provider fixture, no paid AI requests).");
} finally {
  if (mongoose.connection.readyState === 1) await cleanupTestAccount(mongoose, account);
  await mongoose.disconnect();
}
