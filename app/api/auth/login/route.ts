import { assertSameOrigin, AuthError, authFailure, limitAuthAttempts, publicUser, startSession } from "@/lib/auth";
import { loginSchema } from "@/lib/auth-validation";
import { connectMongoDB } from "@/lib/mongodb";
import { verifyPassword } from "@/lib/password";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { User } from "@/models/User";

// Use a valid dummy value so an unknown email still performs password checking.
const dummyHash = `scrypt-v1$${"0".repeat(32)}$${"0".repeat(128)}`;
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = loginSchema.safeParse(await readJsonBody(request));
    if (!parsed.success) throw new AuthError(parsed.error.issues[0].message, 400);
    await connectMongoDB();
    await limitAuthAttempts(parsed.data.email, "login");
    const user = await User.findOne({ email: parsed.data.email }).select("+password");
    const valid = await verifyPassword(parsed.data.password, user?.password ?? dummyHash);
    if (!user || !valid) throw new AuthError("Email 或密碼不正確。", 401);
    await startSession(user.id);
    return Response.json({ user: publicUser(user) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return authFailure(error instanceof RequestBodyError ? new AuthError(error.message, error.status) : error);
  }
}
