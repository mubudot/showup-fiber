import { createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";

try {
  const { publicKey, payload, signature } = JSON.parse(
    readFileSync(process.argv[2], "utf8"),
  );
  const pin = process.env.SHOWUP_LEDGER_KEY;
  if (pin && publicKey !== pin) throw Error("Unexpected signer.");
  const key = createPublicKey({
    format: "der",
    type: "spki",
    key: Buffer.from(publicKey, "base64"),
  });
  if (
    key.asymmetricKeyType !== "ed25519" ||
    !/^[\w-]{32}$/.test(payload.event) ||
    !Array.isArray(payload.rows) ||
    payload.version !== 1 ||
    !verify(
      null,
      Buffer.from(JSON.stringify(payload)),
      key,
      Buffer.from(signature, "base64"),
    )
  )
    throw Error("Invalid signature.");
  console.log(
    "Signature valid · " +
      (pin ? "pinned signer" : "unconfirmed signer") +
      " · event " +
      payload.event +
      " · " +
      payload.rows.length +
      " invoices",
  );
} catch {
  console.error(
    "Could not verify this snapshot. Check the file, signer and signature.",
  );
  process.exitCode = 1;
}
