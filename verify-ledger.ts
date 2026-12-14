// Shared by the browser and the offline Node verifier. Imports no signing code.
import type { Engine } from "./engine.ts";

type Snapshot = ReturnType<Engine["signedLedger"]>;

function decode(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}

export async function receiptMatches(hash: string, proof: string) {
  if (typeof proof !== "string" || !/^0x[0-9a-f]{64}$/i.test(proof))
    return false;
  const bytes = Uint8Array.from(proof.slice(2).match(/../g)!, (part) =>
    parseInt(part, 16),
  );
  return "0x" + (await sha256(bytes)) === hash;
}

function timestamp(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 8.64e15
  );
}
export async function verifyLedger(
  { payload, publicKey, signature }: Snapshot,
  expected?: string,
  pin?: string,
) {
  if (pin && pin !== publicKey) throw Error("Unexpected signer.");
  if (
    (payload.version !== 1 && payload.version !== 2) ||
    typeof payload.event !== "string" ||
    !/^[\w-]{32}$/.test(payload.event) ||
    (expected !== undefined && expected !== payload.event) ||
    !Array.isArray(payload.rows)
  )
    throw Error("Invalid event or version.");
  if (
    payload.version === 2 &&
    (Object.keys(payload).join(",") !==
      "version,event,generated_at,closed,rows" ||
      !timestamp(payload.generated_at) ||
      (payload.closed !== null &&
        (!timestamp(payload.closed) || payload.closed > payload.generated_at)))
  )
    throw Error("Invalid snapshot metadata.");
  const der = decode(publicKey);
  if (btoa(String.fromCharCode(...der)) !== publicKey)
    throw Error("Invalid public key encoding.");
  const key = await crypto.subtle.importKey("spki", der, "Ed25519", false, [
    "verify",
  ]);
  if (
    !(await crypto.subtle.verify(
      "Ed25519",
      key,
      decode(signature),
      new TextEncoder().encode(JSON.stringify(payload)),
    ))
  )
    throw Error("Invalid signature.");
  let receipts = 0,
    previous = "";
  for (const row of payload.rows) {
    if (
      typeof row.payment_hash !== "string" ||
      !/^0x[0-9a-f]{64}$/.test(row.payment_hash) ||
      row.payment_hash <= previous ||
      typeof row.checked !== "boolean" ||
      typeof row.status !== "string"
    )
      throw Error("Invalid ledger row.");
    previous = row.payment_hash;
    if ("payment_preimage" in row) {
      if (
        row.status !== "Forfeited" ||
        !(await receiptMatches(row.payment_hash, row.payment_preimage!))
      )
        throw Error("Invalid receipt.");
      receipts++;
    }
  }
  const timing =
    payload.version === 1
      ? "Legacy v1 · no timestamp or closure claim"
      : "Generated " +
        new Date(payload.generated_at).toISOString() +
        (payload.closed === null
          ? " · Event open"
          : " · Event closed " + new Date(payload.closed).toISOString());
  return { fingerprint: await sha256(der), receipts, timing };
}
