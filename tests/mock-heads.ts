// A public, reproducible teaching fixture. Anyone can sign as this fixture.
// Keep the actual Engine, its random signer and every private role untouched.
import assert from "node:assert/strict";
import { ledgerSigner, type Head } from "../ledger.ts";
import { digest, receiptHash } from "../runtime.ts";
import { headHash, verifyExtension } from "../verify-ledger.ts";

export async function mockHeads(first: Head, final: Head) {
  assert.ok(first.payload.simulated && final.payload.simulated);
  await verifyExtension(first, final);
  const label = (name: string) => digest("showup:public-mock:v1:" + name);
  const signer = ledgerSigner(Buffer.from(label("signer"), "hex"));
  const event = label("event").slice(0, 32);
  function receipt(name: string) {
    const payment_preimage = "0x" + label(name);
    return { payment_hash: receiptHash(payment_preimage), payment_preimage };
  }
  const proof = receipt("forfeit");
  const forfeited = final.payload.rows.find((r) => r.status === "Forfeited")!;
  assert.ok(forfeited.payment_preimage);
  function sign({ payload }: Head, prev: string | null) {
    const rows = payload.rows
      .map((row) => ({
        ...row,
        payment_hash:
          row.payment_hash === forfeited.payment_hash
            ? proof.payment_hash
            : "0x" + label("released"),
        ...(row.payment_preimage ? proof : {}),
      }))
      .sort((a, b) => (a.payment_hash < b.payment_hash ? -1 : 1));
    const payout = payload.payout && {
      ...payload.payout,
      ...receipt("payout"),
    };
    return signer.head(event, rows, { ...payload, payout, prev });
  }
  const opening = sign(first, null);
  const closing = sign(final, await headHash(opening));
  await verifyExtension(opening, closing);
  return { opening, closing };
}
