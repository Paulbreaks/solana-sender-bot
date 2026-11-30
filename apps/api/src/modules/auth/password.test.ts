import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import { verifyPassword } from "./password.js";

test("accepts the password only when it matches a bcrypt hash", async () => {
  const hash = await bcrypt.hash("correct horse battery staple", 4);

  assert.equal(await verifyPassword("correct horse battery staple", hash), true);
  assert.equal(await verifyPassword("incorrect", hash), false);
});

test("rejects legacy plaintext and malformed stored values", async () => {
  assert.equal(await verifyPassword("legacy-password", "legacy-password"), false);
  assert.equal(await verifyPassword("anything", ""), false);
});
