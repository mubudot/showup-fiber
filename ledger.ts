import { createPrivateKey, createPublicKey, hkdfSync, sign } from "node:crypto";
import { checkpoints } from "./checkpoint.ts";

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
  return checkpoints(publicKey, (message) =>
    sign(null, Buffer.from(message), privateKey).toString("base64"),
  );
}

export type Head = ReturnType<ReturnType<typeof ledgerSigner>["head"]>;
export type Snapshot =
  Head | ReturnType<ReturnType<typeof ledgerSigner>["snapshot"]>;
