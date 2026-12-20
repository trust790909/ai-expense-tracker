import assert from "node:assert/strict";
import { readFile, unlink } from "node:fs/promises";
import nextEnv from "@next/env";
import mongoose from "mongoose";

nextEnv.loadEnvConfig(process.cwd());
try {
  const state = JSON.parse(await readFile(".next/shared-test-state.json", "utf8"));
  const nameIndex = process.argv.indexOf("--database");
  const expected = nameIndex >= 0 ? process.argv[nameIndex + 1] : undefined;
  assert.match(state.databaseName, /^ai_expense_test_[a-f0-9]{12}$/);
  assert.equal(state.databaseName, expected, "Specify the exact database name printed by this test run.");
  const source = new URL(process.env.MONGODB_URI);
  if (source.protocol === "mongodb:" && !source.searchParams.has("authSource")) source.searchParams.set("authSource", source.pathname.slice(1) || "admin");
  source.pathname = `/${state.databaseName}`;
  await mongoose.connect(source.toString(), { serverSelectionTimeoutMS: 10000 });
  assert.equal(mongoose.connection.name, expected);
  await mongoose.connection.dropDatabase();
  await unlink(".next/shared-test-state.json");
  console.log("Removed only the isolated test database named for this run and its local state file.");
} catch {
  console.error("Isolated cleanup could not be confirmed. Check the exact test database name; the real ledger is not a cleanup target.");
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
