import { createPrivateKey, createPublicKey, hkdfSync, sign } from "node:crypto";
import type { Engine, Payout } from "./engine.ts";

// RFC 8410 PKCS#8 header for a 32-byte Ed25519 seed.
const header = Buffer.from("302e020100300506032b657004220420", "hex");
type Row = ReturnType<Engine["ledger"]>[number];
export function ledgerSigner(key: Buffer) {
  const seed = hkdfSync("sha256", key, "", "showup:ledger:ed25519:v1", 32);
  const der = Buffer.concat([header, Buffer.from(seed)]);
  const privateKey = createPrivateKey({
    format: "der",
    type: "pkcs8",
    key: der,
  });
  der.fill(0);
  Buffer.from(seed).fill(0);
  const publicKey = createPublicKey(privateKey)
    .export({ format: "der", type: "spki" })
    .toString("base64");
  function signed<T>(payload: T) {
    const signature = sign(
      null,
      Buffer.from(JSON.stringify(payload)),
      privateKey,
    ).toString("base64");
    return { payload, publicKey, signature };
  }
  return {
    publicKey,
    head(
      event: string,
      rows: Row[],
      meta: {
        seq: number;
        prev: string | null;
        generated_at: number;
        closed: number | null;
        deposit: number;
        fund: string;
        simulated: boolean;
        payout: Payout | null;
      },
    ) {
      return signed({
        version: 3 as const,
        event,
        seq: meta.seq,
        prev: meta.prev,
        generated_at: meta.generated_at,
        closed: meta.closed,
        deposit: meta.deposit,
        fund: meta.fund,
        simulated: meta.simulated,
        payout: meta.payout,
        rows,
      });
    },
    snapshot(
      event: string,
      rows: (Omit<Row, "timeline"> & Partial<Pick<Row, "timeline">>)[],
      meta?: { generated_at: number; closed: number | null },
    ) {
      // Fixed field order, sorted rows and no optional formatting.
      const payload = meta
        ? {
            version: 2 as const,
            event,
            generated_at: meta.generated_at,
            closed: meta.closed,
            rows,
          }
        : { version: 1 as const, event, rows };
      return signed(payload);
    },
  };
}

export type Head = ReturnType<ReturnType<typeof ledgerSigner>["head"]>;
export type Snapshot =
  Head | ReturnType<ReturnType<typeof ledgerSigner>["snapshot"]>;
