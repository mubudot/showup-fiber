import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { ledgerSigner } from "../ledger.ts";
import { verifyLedger } from "../verify-ledger.ts";

test("WebCrypto binds the expected event and signer and validates each receipt", async () => {
  const signer = ledgerSigner(randomBytes(32));
  const id = randomBytes(24).toString("base64url");
  const secret = randomBytes(32);
  const row = {
    payment_hash: "0x" + createHash("sha256").update(secret).digest("hex"),
    payment_preimage: "0x" + secret.toString("hex"),
    checked: false,
    status: "Forfeited" as const,
  };
  const doc = signer.snapshot(id, [row]);
  const result = await verifyLedger(doc, id, signer.publicKey);
  assert.equal(result.receipts, 1);
  assert.equal(
    result.fingerprint,
    createHash("sha256")
      .update(Buffer.from(doc.publicKey, "base64"))
      .digest("hex"),
  );
  await assert.rejects(verifyLedger(doc, "another"));
  await assert.rejects(verifyLedger(doc, id, "wrong"));
  await assert.rejects(
    verifyLedger(signer.snapshot(id, [{ ...row, status: "Refunded" }])),
  );
  doc.payload.rows[0].checked = true;
  await assert.rejects(verifyLedger(doc), /signature/);
});

test("a correctly signed false receipt fails both CLI and browser verification", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/showup-verify-");
  t.after(() => rmSync(dir, { recursive: true }));
  const signer = ledgerSigner(randomBytes(32));
  const doc = signer.snapshot(randomBytes(24).toString("base64url"), [
    {
      payment_hash: "0x" + randomBytes(32).toString("hex"),
      payment_preimage: "0x" + randomBytes(32).toString("hex"),
      checked: false,
      status: "Forfeited",
    },
  ]);
  await assert.rejects(verifyLedger(doc), /receipt/);
  const path = dir + "/snapshot.json";
  writeFileSync(path, JSON.stringify(doc));
  const child = spawnSync(process.execPath, ["tests/verify.ts", path], {
    env: { ...process.env, SHOWUP_LEDGER_KEY: doc.publicKey },
  });
  assert.equal(child.status, 1);
});
