import { assertSameOrigin, AuthError, authFailure, limitAuthAttempts, publicUser, startSession } from "@/lib/auth";
import { registerSchema } from "@/lib/auth-validation";
import { connectMongoDB } from "@/lib/mongodb";
import { hashPassword } from "@/lib/password";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { User } from "@/models/User";
import { validRegistrationCode } from "@/lib/registration-code";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = registerSchema.safeParse(await readJsonBody(request));
    if (!parsed.success) throw new AuthError(parsed.error.issues[0].message, 400);
    if (!validRegistrationCode(parsed.data.verificationCode)) throw new AuthError("註冊驗證碼不正確。", 400);
    await connectMongoDB();
    await limitAuthAttempts(parsed.data.email, "register");
    await User.init();
    if (await User.exists({ email: parsed.data.email })) throw new AuthError("這個 Email 已註冊，請直接登入。", 409);
    const user = await User.create({ email: parsed.data.email, name: parsed.data.name, password: await hashPassword(parsed.data.password), role: "user" });
    await startSession(user.id);
    return Response.json({ user: publicUser(user) }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof RequestBodyError) return authFailure(new AuthError(error.message, error.status));
    if (error instanceof Error && "code" in error && error.code === 11000) return authFailure(new AuthError("這個 Email 已註冊，請直接登入。", 409));
    return authFailure(error);
  }
}
