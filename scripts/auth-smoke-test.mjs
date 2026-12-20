import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import nextEnv from "@next/env";
import mongoose from "mongoose";
import { createTestAccount, cleanupTestAccount } from "./test-account.mjs";

nextEnv.loadEnvConfig(process.cwd());
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const marker = `auth-fixture-${randomUUID()}`;
let a, b;
const fixtureIds = [];
async function api(path, { method = "GET", body, cookie, origin = base } = {}) {
  const response = await fetch(`${base}${path}`, { method, headers: { ...(method !== "GET" ? { "Content-Type": "application/json", Origin: origin } : {}), ...(cookie ? { Cookie: cookie } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(90000) });
  return { response, body: await response.json() };
}
const expense = (ledger) => ledger.summary.currencies.find((item) => item.currency === "TWD")?.expense ?? 0;
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  for (const path of ["/api/auth/me", "/api/ledger?month=2001-02", "/api/ledger?year=2001"]) assert.equal((await api(path)).response.status, 401);
  assert.equal((await api("/api/analyze", { method: "POST", body: { text: "test" } })).response.status, 401);
  for (const verificationCode of [undefined, "wrong", "LOVE"]) {
    assert.equal((await api("/api/auth/register", { method: "POST", body: { email: `code-${randomUUID()}@example.invalid`, password: "test-password123", name: "code", verificationCode } })).response.status, 400);
  }
  a = await createTestAccount(base, "成員甲"); b = await createTestAccount(base, "成員乙");
  assert.equal(a.user.role, "user"); assert.equal(b.user.role, "user");
  assert.equal("password" in a.user, false);
  for (let i = 0; i < 2; i++) assert.equal((await api("/api/auth/me", { cookie: a.cookie })).body.user.id, a.user.id);
  const duplicate = await api("/api/auth/register", { method: "POST", body: { email: a.email.toUpperCase(), name: "duplicate", password: a.password, verificationCode: "love" } });
  assert.equal(duplicate.response.status, 409);
  assert.equal((await api("/api/auth/register", { method: "POST", body: { email: `role-${randomUUID()}@example.invalid`, name: "role", password: a.password, role: "admin", verificationCode: "love" } })).response.status, 400);
  const stored = await mongoose.connection.collection("users").findOne({ _id: new mongoose.Types.ObjectId(a.user.id) });
  assert.notEqual(stored.password, a.password); assert.ok(stored.password.startsWith("scrypt-v1$"));

  const collection = mongoose.connection.collection("expense_analyses");
  for (const [owner, amount] of [[a, 20], [b, 999], [null, 777]]) {
    const id = new mongoose.Types.ObjectId(); fixtureIds.push(id);
    await collection.insertOne({ _id: id, ...(owner ? { userId: new mongoose.Types.ObjectId(owner.user.id), recordedByName: owner.user.name } : {}), originalText: marker, model: "test-fixture", openaiResponseId: marker, createdAt: new Date(), updatedAt: new Date(), analysis: { summary: "test", warnings: [], entries: [{ type: "expense", description: "共同帳目測試", amount, currency: owner === a ? null : "TWD", category: "餐飲", date: "2001-02-10" }] } });
  }
  const orphanId = new mongoose.Types.ObjectId(); fixtureIds.push(orphanId);
  await collection.insertOne({ _id: orphanId, userId: new mongoose.Types.ObjectId(), recordedByName: "不存在的測試使用者", originalText: marker, model: "test-fixture", openaiResponseId: marker, createdAt: new Date(), updatedAt: new Date(), analysis: { summary: "orphan", warnings: [], entries: [{ type: "expense", description: "無有效記帳者", amount: 888, currency: "TWD", category: "其他", date: "2001-02-10" }] } });
  const own = await api(`/api/ledger?month=2001-02&userId=${b.user.id}`, { cookie: a.cookie });
  assert.equal(expense(own.body.data), 1019); assert.equal(own.body.data.entries.length, 2);
  assert.ok(own.body.data.entries.every((entry) => entry.recordedBy.id && entry.recordedBy.name));
  assert.ok(own.body.data.entries.every((entry) => entry.id !== `${fixtureIds[2]}:0`), "Records without an author must never appear or contribute to totals");
  assert.equal(expense((await api("/api/ledger?year=2001", { cookie: b.cookie })).body.data), 1019);
  assert.equal(own.body.data.entries.find((entry) => entry.id === `${fixtureIds[0]}:0`).recordedBy.name, "成員甲");
  assert.equal(own.body.data.entries.find((entry) => entry.id === `${fixtureIds[1]}:0`).recordedBy.name, "成員乙");
  assert.equal(own.body.data.entries.find((entry) => entry.id === `${fixtureIds[0]}:0`).currencyIsDefault, true);
  assert.equal(own.body.data.entries.find((entry) => entry.id === `${fixtureIds[1]}:0`).canEdit, false);
  for (const period of ["month=2001-02", "year=2001"]) {
    for (const member of [a, b]) {
      const filtered = await api(`/api/ledger?${period}&recorderId=${member.user.id}`, { cookie: a.cookie });
      assert.equal(filtered.response.status, 200);
      const ledger = filtered.body.data;
      assert.equal(ledger.selectedRecorderId, member.user.id);
      assert.equal(expense(ledger), member === a ? 20 : 999);
      assert.equal(ledger.recorderSpending.find((row) => row.id === a.user.id).currencies[0].expense, 20);
      assert.equal(ledger.recorderSpending.find((row) => row.id === b.user.id).currencies[0].expense, 999);
      assert.ok(ledger.recorders.every((row) => Object.keys(row).sort().join() === "id,name"));
      if (ledger.entries) assert.ok(ledger.entries.every((entry) => entry.recordedBy.id === member.user.id));
      if (ledger.months) assert.equal(expense(ledger.months[1]), member === a ? 20 : 999);
    }
    assert.equal(expense((await api(`/api/ledger?${period}&recorderId=all`, { cookie: b.cookie })).body.data), 1019);
  }
  assert.equal((await api("/api/ledger?recorderId=invalid", { cookie: a.cookie })).response.status, 400);
  assert.equal((await api(`/api/ledger?recorderId=${new mongoose.Types.ObjectId()}`, { cookie: a.cookie })).response.status, 404);
  const emptyPeriod = (await api(`/api/ledger?month=1900-01&recorderId=${a.user.id}`, { cookie: a.cookie })).body.data;
  assert.equal(expense(emptyPeriod), 0); assert.equal(emptyPeriod.entries.length, 0);
  assert.ok(emptyPeriod.recorderSpending.every((row) => row.currencies.length === 0));
  assert.equal(expense((await api("/api/ledger?month=2001-02", { cookie: a.cookie })).body.data), 1019, "A fresh read retains the 20-dollar record and total");
  const edit = { date: "2001-02-11", amount: 135, category: "交通", version: 0 };
  const otherPath = `/api/entries/${fixtureIds[1]}:0`;
  assert.equal((await api(otherPath, { method: "PATCH", body: edit, cookie: a.cookie })).response.status, 404);
  assert.equal((await api(otherPath, { method: "DELETE", body: { version: 0 }, cookie: a.cookie })).response.status, 404);
  assert.equal((await api(otherPath, { method: "PATCH", body: edit })).response.status, 401);
  assert.equal((await api(`/api/entries/${fixtureIds[0]}:0`, { method: "PATCH", body: edit, cookie: a.cookie, origin: "https://unrelated.example" })).response.status, 403);
  assert.equal((await api(`/api/entries/${fixtureIds[0]}:0`, { method: "PATCH", body: edit, cookie: a.cookie })).response.status, 200);
  assert.equal(expense((await api("/api/ledger?year=2001", { cookie: a.cookie })).body.data), 1134);
  const afterEdit = (await api(`/api/ledger?month=2001-02&recorderId=${a.user.id}`, { cookie: a.cookie })).body.data;
  assert.equal(expense(afterEdit), 135);
  assert.equal(afterEdit.recorderSpending.find((row) => row.id === a.user.id).currencies[0].expense, 135);
  assert.equal((await api(`/api/entries/${fixtureIds[0]}:0`, { method: "DELETE", body: { version: 1 }, cookie: a.cookie })).response.status, 200);
  assert.equal(expense((await api("/api/ledger?year=2001", { cookie: a.cookie })).body.data), 999);
  const afterDelete = (await api(`/api/ledger?year=2001&recorderId=${a.user.id}`, { cookie: a.cookie })).body.data;
  assert.equal(expense(afterDelete), 0);
  assert.deepEqual(afterDelete.recorderSpending.find((row) => row.id === a.user.id).currencies, []);
  console.log("PASS: Recorder filters synchronize daily/monthly/yearly totals, member comparisons, empty periods and edit/delete updates.");

  if (!process.argv.includes("--skip-ai")) {
  const ai = await api("/api/analyze", { method: "POST", cookie: a.cookie, body: { text: "買菜20元", date: "2001-02-10", currency: "TWD", userId: b.user.id } });
  assert.equal(ai.response.status, 201, ai.body.error);
  const aiDocument = await collection.findOne({ _id: new mongoose.Types.ObjectId(ai.body.data.id) });
  assert.equal(aiDocument.userId.toString(), a.user.id);
  assert.equal(aiDocument.recordedByName, a.user.name);
  assert.equal(ai.body.data.recordedBy.id, a.user.id);
  assert.equal(ai.body.data.recordedBy.name, a.user.name);
  assert.equal(aiDocument.analysis.entries[0].currency, "TWD");
  assert.equal(aiDocument.analysis.entries[0].date, "2001-02-10");
  assert.equal(expense((await api("/api/ledger?year=2001", { cookie: a.cookie })).body.data), 1019);
  assert.equal(expense((await api("/api/ledger?year=2001", { cookie: b.cookie })).body.data), 1019);
  console.log("PASS: OpenAI writes belong to the authenticated user regardless of a supplied userId.");
  }
  console.log("PASS: Registration code is enforced; members share records and totals with author names; the 20-dollar default-currency record survives a fresh read; only authors can edit/delete.");

  assert.equal((await api("/api/auth/login", { method: "POST", body: { email: a.email, password: "incorrect-password" } })).response.status, 401);
  const login = await api("/api/auth/login", { method: "POST", cookie: a.cookie, body: { email: a.email, password: a.password } });
  assert.equal(login.response.status, 200);
  const header = login.response.headers.get("set-cookie");
  assert.ok(/HttpOnly/i.test(header) && /SameSite=lax/i.test(header) && /Max-Age=2592000/i.test(header));
  const cookie = header.split(";")[0];
  assert.equal((await api("/api/auth/me", { cookie: a.cookie })).response.status, 401, "Replacing the session revokes the previous cookie");
  assert.equal((await api("/api/auth/me", { cookie })).body.user.id, a.user.id);
  assert.equal((await api("/api/auth/logout", { method: "POST", cookie })).response.status, 200);
  assert.equal((await api("/api/auth/me", { cookie })).response.status, 401);
  const bToken = b.cookie.slice(b.cookie.indexOf("=") + 1);
  await mongoose.connection.collection("auth_sessions").updateOne({ tokenHash: createHash("sha256").update(bToken).digest("hex") }, { $set: { expiresAt: new Date(0) } });
  assert.equal((await api("/api/auth/me", { cookie: b.cookie })).response.status, 401);
  console.log("PASS: Persistent HttpOnly cookies, password verification, duplicate emails, session replacement, logout revocation and expiration.");
} catch (error) {
  console.error(`FAIL: ${error instanceof assert.AssertionError ? error.message : "Auth test could not complete; check local server and database connectivity."}`);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.collection("expense_analyses").deleteMany({ _id: { $in: fixtureIds }, originalText: marker });
    await cleanupTestAccount(mongoose, a); await cleanupTestAccount(mongoose, b);
    console.log("Removed only the accounts, sessions and entries created by this test.");
  }
  await mongoose.disconnect();
}
