// Disposable UI data only. Refuses any database outside the isolated-test namespace.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import nextEnv from "@next/env";
import mongoose from "mongoose";

nextEnv.loadEnvConfig(process.cwd());
const state = JSON.parse(await readFile(".next/shared-test-state.json", "utf8"));
assert.match(state.databaseName, /^ai_expense_test_[a-f0-9]{12}$/);
assert.equal(state.base, "http://localhost:3101");
const uri = new URL(process.env.MONGODB_URI);
if (uri.protocol === "mongodb:" && !uri.searchParams.has("authSource")) uri.searchParams.set("authSource", uri.pathname.slice(1) || "admin");
uri.pathname = `/${state.databaseName}`;
const suffix = state.databaseName.slice(-12);
const password = "Visual-test-only-2026!";
try {
  await mongoose.connect(uri.toString(), { serverSelectionTimeoutMS: 10000 });
  assert.equal(mongoose.connection.name, state.databaseName);
  const users = [];
  for (const [key, name] of [["blue", "小藍"], ["white", "小白"]]) {
    const email = `visual-${key}-${suffix}@example.invalid`;
    const response = await fetch(`${state.base}/api/auth/register`, { method: "POST", headers: { Origin: state.base, "Content-Type": "application/json" }, body: JSON.stringify({ email, password, name, verificationCode: "love" }) });
    assert.equal(response.status, 201);
    users.push((await response.json()).user);
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const rows = [
    [0, "買菜", 20, "TWD", "購物", "expense"],
    [0, "午餐", 120, "TWD", "餐飲", "expense"],
    [1, "捷運", 35, "TWD", "交通", "expense"],
    [1, "咖啡", 8, "USD", "餐飲", "expense"],
    [0, "薪資", 1000, "TWD", "薪資", "income"],
  ];
  await mongoose.connection.collection("expense_analyses").insertMany(rows.map(([index, description, amount, currency, category, type]) => ({
    userId: new mongoose.Types.ObjectId(users[index].id), recordedByName: users[index].name,
    originalText: "isolated-visual-fixture", model: "test-fixture", openaiResponseId: "test-fixture",
    createdAt: new Date(), updatedAt: new Date(),
    analysis: { summary: "介面測試", warnings: [], entries: [{ type, description, amount, currency, category, date: today }] },
  })));
  console.log(`Disposable UI login: visual-blue-${suffix}@example.invalid`);
  console.log("Fixture totals: TWD 175 expense, USD 8 expense, TWD 1000 income.");
} finally { await mongoose.disconnect(); }
