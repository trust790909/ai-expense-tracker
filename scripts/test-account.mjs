import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";

export async function createTestAccount(base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000", name = "整合測試") {
  const email = `smoke-${randomUUID()}@example.invalid`;
  const password = randomBytes(24).toString("hex");
  const response = await fetch(`${base}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ email, password, name, verificationCode: "love" }), signal: AbortSignal.timeout(30000) });
  const body = await response.json();
  assert.equal(response.status, 201, body.error);
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);
  return { user: body.user, email, password, cookie };
}

export async function cleanupTestAccount(mongoose, account) {
  if (!account) return;
  const userId = new mongoose.Types.ObjectId(account.user.id);
  await mongoose.connection.collection("expense_analyses").deleteMany({ userId });
  await mongoose.connection.collection("auth_sessions").deleteMany({ userId });
  await mongoose.connection.collection("users").deleteOne({ _id: userId, email: account.email });
  const bucket = Math.floor(Date.now() / (15 * 60 * 1000));
  const limits = ["login", "register"].flatMap((action) => [bucket - 1, bucket].map((item) => createHash("sha256").update(`${action}:${account.email}:${item}`).digest("hex")));
  await mongoose.connection.collection("auth_limits").deleteMany({ _id: { $in: limits } });
}
