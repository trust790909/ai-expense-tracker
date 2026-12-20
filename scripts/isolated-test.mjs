import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import nextEnv from "@next/env";
import mongoose from "mongoose";
import { startMockOpenAI } from "./mock-openai.mjs";

nextEnv.loadEnvConfig(process.cwd());
const source = new URL(process.env.MONGODB_URI);
const databaseName = `ai_expense_test_${randomBytes(6).toString("hex")}`;
if (source.protocol === "mongodb:" && !source.searchParams.has("authSource")) source.searchParams.set("authSource", source.pathname.slice(1) || "admin");
source.pathname = `/${databaseName}`;
const isolatedUri = source.toString();
const base = "http://localhost:3101";
const environment = { ...process.env, NODE_ENV: "production", MONGODB_URI: isolatedUri, APP_ORIGIN: base, TEST_BASE_URL: base };
let server;
let mock;

async function run(file, args = []) {
  const child = spawn(process.execPath, [file, ...args], { env: environment, windowsHide: true, stdio: ["ignore", "inherit", "inherit"] });
  const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); });
  if (code !== 0) throw new Error("An isolated integration test failed.");
}

try {
  assert.match(databaseName, /^ai_expense_test_[a-f0-9]{12}$/);
  await mongoose.connect(isolatedUri, { serverSelectionTimeoutMS: 10000 });
  assert.equal(mongoose.connection.name, databaseName);
  console.log(`Using a new isolated test database: ${databaseName}`);
  await writeFile(".next/shared-test-state.json", JSON.stringify({ databaseName, base }), "utf8");
  if (process.argv.includes("--skip-ai")) {
    mock = await startMockOpenAI();
    environment.OPENAI_BASE_URL = mock.url;
    environment.OPENAI_API_KEY = "isolated-test-dummy-key";
  }
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "localhost", "--port", "3101"], { env: environment, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Isolated test server did not become ready.")), 45000);
    server.stdout.on("data", (chunk) => { if (chunk.toString().includes("Ready")) { clearTimeout(timeout); resolve(); } });
    server.stderr.on("data", () => { /* Do not emit connection strings from service errors. */ });
    server.once("error", () => { clearTimeout(timeout); reject(new Error("Could not start isolated server.")); });
    server.once("exit", () => { clearTimeout(timeout); reject(new Error("Isolated server exited before readiness.")); });
  });
  await run("scripts/auth-smoke-test.mjs", process.argv.includes("--skip-ai") ? ["--skip-ai"] : []);
  await run("scripts/ledger-smoke-test.mjs");
  await run("scripts/entry-smoke-test.mjs");
  await run("scripts/brand-smoke-test.mjs");
  if (mock) await run("scripts/analyze-smoke-test.mjs");
  console.log("PASS: Shared-book integration tests completed without reading the real ledger.");
  if (process.argv.includes("--keep")) {
    console.log(`Isolated UI test server remains available at ${base}. Stop this task to clean up its test database.`);
    await new Promise((resolve) => { process.once("SIGINT", resolve); process.once("SIGTERM", resolve); });
  }
} catch {
  console.error("Isolated integration test failed. Existing ledger data was not modified.");
  process.exitCode = 1;
} finally {
  server?.kill();
  await mock?.close();
  if (mongoose.connection.readyState === 1) {
    assert.match(databaseName, /^ai_expense_test_[a-f0-9]{12}$/);
    assert.equal(mongoose.connection.name, databaseName);
    await mongoose.connection.dropDatabase();
    console.log("Removed the isolated test database created by this run.");
  }
  await mongoose.disconnect();
}
