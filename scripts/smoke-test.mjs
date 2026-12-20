import assert from "node:assert/strict";
import nextEnv from "@next/env";
import mongoose from "mongoose";
import { createTestAccount, cleanupTestAccount } from "./test-account.mjs";

nextEnv.loadEnvConfig(process.cwd());
const endpoint = "http://127.0.0.1:3000/api/analyze";
const text = "整合測試：今天午餐花了 120 元、搭捷運花了 35 元，都是新台幣。";
let documentId;
let account;

async function post(body, type = "application/json") {
  return fetch(endpoint, { method: "POST", headers: { "Content-Type": type, Origin: "http://127.0.0.1:3000", Cookie: account.cookie }, body, signal: AbortSignal.timeout(90000) });
}

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  account = await createTestAccount();
  for (const [body, type, status] of [
    [JSON.stringify({ text: "  " }), "application/json", 400],
    ["{", "application/json", 400],
    ["hello", "text/plain", 415],
    [JSON.stringify({ text: "字".repeat(11000) }), "application/json", 413],
  ]) {
    const response = await post(body, type);
    assert.equal(response.status, status);
    assert.equal((await response.json()).saved, false);
  }
  console.log("PASS: API rejects invalid requests before analysis.");

  const response = await post(JSON.stringify({ text }));
  const result = await response.json();
  assert.equal(response.status, 201, result.error ?? "Expected a saved analysis");
  assert.equal(result.saved, true);
  assert.ok(mongoose.isValidObjectId(result.data.id));
  documentId = result.data.id;
  assert.equal(result.data.analysis.entries.length, 2);
  assert.deepEqual(result.data.analysis.entries.map((entry) => entry.amount).sort((a, b) => a - b), [35, 120]);
  assert.ok(result.data.analysis.entries.every((entry) => entry.currency === "TWD" && entry.type === "expense"));

  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const collection = mongoose.connection.collection("expense_analyses");
  const document = await collection.findOne({ _id: new mongoose.Types.ObjectId(documentId) });
  assert.ok(document);
  assert.equal(document.originalText, text);
  const businessAnalysis = { ...document.analysis, entries: document.analysis.entries.map((entry) => ({ type: entry.type, description: entry.description, amount: entry.amount, currency: entry.currency, category: entry.category, date: entry.date })) };
  assert.deepEqual(businessAnalysis, result.data.analysis);
  assert.equal(document.model, result.data.model);
  assert.ok(document.openaiResponseId);
  assert.ok(document.createdAt instanceof Date);
  console.log(`PASS: OpenAI analyzed two expenses; MongoDB readback matches. Model: ${result.data.model}`);
} catch (error) {
  console.error(`FAIL: ${error instanceof assert.AssertionError ? error.message : "Live test could not complete. Check local server and service connectivity."}`);
  process.exitCode = 1;
} finally {
  if (documentId) {
    try {
      if (mongoose.connection.readyState !== 1) {
        await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
      }
      const removed = await mongoose.connection.collection("expense_analyses").deleteOne({
        _id: new mongoose.Types.ObjectId(documentId), originalText: text,
      });
      assert.equal(removed.deletedCount, 1);
      console.log("PASS: Removed only the test record created by this run.");
    } catch {
      console.error(`Test cleanup unconfirmed for record ${documentId}.`);
      process.exitCode = 1;
    }
  }
  await cleanupTestAccount(mongoose, account);
  await mongoose.disconnect();
}
