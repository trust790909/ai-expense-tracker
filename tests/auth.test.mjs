import assert from "node:assert/strict";
import test from "node:test";
import { loginSchema, registerSchema } from "../lib/auth-validation.ts";
import { hashPassword, verifyPassword } from "../lib/password.ts";

test("registration normalizes email and name while preserving the password", () => {
  const result = registerSchema.parse({ email: " Test@Example.com ", name: " 小明 ", password: "  password123  ", verificationCode: "love" });
  assert.equal(result.email, "test@example.com");
  assert.equal(result.name, "小明");
  assert.equal(result.password, "  password123  ");
});
test("registration rejects client roles, blank names and invalid credentials", () => {
  const input = { email: "test@example.com", name: "小明", password: "password123", verificationCode: "love" };
  for (const change of [{ role: "admin" }, { name: " " }, { email: "bad" }, { password: "short" }, { password: "a".repeat(129) }]) {
    assert.equal(registerSchema.safeParse({ ...input, ...change }).success, false);
  }
  assert.equal(loginSchema.safeParse({ email: input.email, password: input.password }).success, true);
  const { verificationCode, ...withoutCode } = input;
  assert.equal(verificationCode, "love");
  assert.equal(registerSchema.safeParse(withoutCode).success, false);
});
test("stored passwords use a distinct salt and verify the supplied password correctly", async () => {
  const password = "a test password 123!";
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.notEqual(first, password);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword("a different password", first), false);
  assert.equal(await verifyPassword(password, "invalid stored value"), false);
});
