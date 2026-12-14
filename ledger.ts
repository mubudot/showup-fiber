import { createPrivateKey, createPublicKey, hkdfSync, sign } from "node:crypto";
import type { Engine } from "./engine.ts";

// RFC 8410 PKCS#8 header for a 32-byte Ed25519 seed.
const header = Buffer.from("302e020100300506032b657004220420", "hex");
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
  return {
    publicKey,
    snapshot(event: string, rows: ReturnType<Engine["ledger"]>) {
      // Fixed field order, sorted rows and no optional formatting.
      const payload = { version: 1, event, rows };
      const signature = sign(
        null,
        Buffer.from(JSON.stringify(payload)),
        privateKey,
      ).toString("base64");
      return { payload, publicKey, signature };
    },
  };
}
