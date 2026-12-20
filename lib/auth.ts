import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { connectMongoDB } from "@/lib/mongodb";
import { User, type UserDocument } from "@/models/User";
import { Session, AuthLimit } from "@/models/Session";
import type { PublicUser } from "@/lib/auth-validation";

const lifetime = 30 * 24 * 60 * 60;
const secure = process.env.NODE_ENV === "production";
const cookieName = secure ? "__Host-expense_session" : "expense_session";
const cookieOptions = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}
export function publicUser(user: Pick<UserDocument, "_id" | "email" | "name" | "role">): PublicUser {
  return { id: user._id.toString(), email: user.email, name: user.name, role: user.role };
}
export function assertSameOrigin(request: Request) {
  const url = new URL(request.url);
  const expected = process.env.APP_ORIGIN || `${url.protocol}//${request.headers.get("host") || url.host}`;
  if (request.headers.get("origin") !== expected || request.headers.get("sec-fetch-site") === "cross-site") throw new AuthError("請從本站頁面進行操作。", 403);
}
export async function getCurrentUser(): Promise<PublicUser | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  await connectMongoDB();
  const session = await Session.findOne({ tokenHash: tokenHash(token), expiresAt: { $gt: new Date() } }).lean();
  if (!session) return null;
  const user = await User.findById(session.userId).select("email name role").lean();
  return user ? publicUser(user) : null;
}
export async function requireUser(request?: Request) {
  if (request && request.method !== "GET") assertSameOrigin(request);
  try {
    const user = await getCurrentUser();
    if (!user) throw new AuthError("請先登入後再使用記帳功能。", 401);
    return user;
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError("暫時無法確認登入狀態，請稍後重試。", 503);
  }
}
export async function startSession(userId: string) {
  await Session.init();
  const store = await cookies();
  const previous = store.get(cookieName)?.value;
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + lifetime * 1000);
  await Session.create({ tokenHash: tokenHash(token), userId, expiresAt });
  if (previous && /^[a-f0-9]{64}$/.test(previous)) await Session.deleteOne({ tokenHash: tokenHash(previous) });
  store.set(cookieName, token, { ...cookieOptions, maxAge: lifetime, expires: expiresAt });
}
export async function endSession() {
  const store = await cookies();
  const token = store.get(cookieName)?.value;
  if (token && /^[a-f0-9]{64}$/.test(token)) { await connectMongoDB(); await Session.deleteOne({ tokenHash: tokenHash(token) }); }
  store.set(cookieName, "", { ...cookieOptions, maxAge: 0, expires: new Date(0) });
}
export async function limitAuthAttempts(email: string, action: "login" | "register") {
  const windowMs = 15 * 60 * 1000;
  const bucket = Math.floor(Date.now() / windowMs);
  const id = tokenHash(`${action}:${email}:${bucket}`);
  let limit;
  try {
    limit = await AuthLimit.findOneAndUpdate({ _id: id }, { $inc: { attempts: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * windowMs) } }, { upsert: true, returnDocument: "after" }).lean();
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === 11000)) throw error;
    limit = await AuthLimit.findOneAndUpdate({ _id: id }, { $inc: { attempts: 1 } }, { returnDocument: "after" }).lean();
  }
  if (!limit || limit.attempts > 10) throw new AuthError("嘗試次數過多，請於 15 分鐘後再試。", 429);
}
export function authFailure(error: unknown, extra: object = {}) {
  return Response.json({ ...extra, error: error instanceof AuthError ? error.message : "暫時無法完成操作，請稍後再試。" }, { status: error instanceof AuthError ? error.status : 503, headers: { "Cache-Control": "no-store" } });
}
