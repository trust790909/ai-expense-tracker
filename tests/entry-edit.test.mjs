import assert from "node:assert/strict";
import test from "node:test";
import { entryEditSchema, entryDeleteSchema, parseEntryId } from "../lib/entry-edit.ts";

const input = { date: "2026-12-20", amount: 120, category: "餐飲", version: 0 };
test("edit validation accepts zero and leap dates but rejects invalid, negative or missing values", () => {
  assert.equal(entryEditSchema.safeParse({ ...input, amount: 0, date: "2028-02-29" }).success, true);
  for (const change of [{ date: "2026-02-29" }, { amount: -1 }, { amount: null }, { amount: "120" }, { amount: Infinity }, { category: "不存在" }, { version: -1 }, { version: 0.5 }, { originalText: "overwrite" }]) {
    assert.equal(entryEditSchema.safeParse({ ...input, ...change }).success, false);
  }
  assert.equal(entryDeleteSchema.safeParse({}).success, false);
});
test("entry identifiers accept stable array positions and reject injected paths", () => {
  assert.deepEqual(parseEntryId("6b278d2a068317f71e4746c7:0"), { documentId: "6b278d2a068317f71e4746c7", index: 0 });
  for (const id of ["bad:0", "6b278d2a068317f71e4746c7:-1", "6b278d2a068317f71e4746c7:01", "6b278d2a068317f71e4746c7:$set"]) assert.equal(parseEntryId(id), null);
});
