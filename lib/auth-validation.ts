import { z } from "zod";

const email = z.string().trim().toLowerCase().max(254).email("請輸入有效的 Email。");
const password = z.string().min(8, "密碼至少需要 8 個字元。").max(128, "密碼最多 128 個字元。");
export const registerSchema = z.object({ email, password, name: z.string().trim().min(1, "請輸入姓名。").max(50, "姓名最多 50 個字元。"), verificationCode: z.string().min(1, "請輸入註冊驗證碼。") }).strict();
export const loginSchema = z.object({ email, password }).strict();
export type PublicUser = { id: string; email: string; name: string; role: "user" | "admin" };
