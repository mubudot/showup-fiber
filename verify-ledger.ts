// Shared by the browser and the offline Node verifier. Imports no signing code.
import type { Snapshot } from "./ledger.ts";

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
    (payload.version !== 1 && payload.version !== 2 && payload.version !== 3) ||
    typeof payload.event !== "string" ||
    !/^[\w-]{32}$/.test(payload.event) ||
    (expected !== undefined && expected !== payload.event) ||
    !Array.isArray(payload.rows)
  )
    throw Error("Invalid event or version.");
  if (
    payload.version !== 1 &&
    (Object.keys(payload).join(",") !==
      (payload.version === 2
        ? "version,event,generated_at,closed,rows"
        : "version,event,seq,prev,generated_at,closed,deposit,fund,simulated,payout,rows") ||
      !timestamp(payload.generated_at) ||
      (payload.closed !== null &&
        (!timestamp(payload.closed) || payload.closed > payload.generated_at)))
  )
    throw Error("Invalid snapshot metadata.");
  if (payload.version === 3) {
    const { seq, prev, deposit, fund, simulated } = payload;
    if (
      !Number.isSafeInteger(seq) ||
      seq < 1 ||
      (seq === 1
        ? prev !== null
        : typeof prev !== "string" || !/^[0-9a-f]{64}$/.test(prev)) ||
      !Number.isSafeInteger(deposit * 1e8) ||
      !Number.isSafeInteger(deposit) ||
      deposit <= 0 ||
      typeof fund !== "string" ||
      !fund.trim() ||
      typeof simulated !== "boolean"
    )
      throw Error("Invalid head metadata.");
  }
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
  if (payload.version === 3 && payload.payout !== null) {
    const p = payload.payout;
    const minimum =
      payload.rows.filter((r) => r.status === "Forfeited").length *
      payload.deposit *
      1e8;
    if (
      !p ||
      Object.keys(p).join(",") !==
        "payment_hash,amount,fee,payment_preimage,recorded_at" ||
      payload.closed === null ||
      !timestamp(p.recorded_at) ||
      p.recorded_at < payload.closed ||
      p.recorded_at > payload.generated_at ||
      !Number.isSafeInteger(minimum) ||
      minimum <= 0 ||
      !Number.isSafeInteger(p.amount) ||
      p.amount < minimum ||
      !Number.isSafeInteger(p.fee) ||
      p.fee < 0 ||
      payload.rows.some(
        (r) =>
          r.payment_hash === p.payment_hash ||
          !["Forfeited", "Refunded", "Withdrawn", "Expired"].includes(r.status),
      ) ||
      !(await receiptMatches(p.payment_hash, p.payment_preimage))
    )
      throw Error("Invalid payout attestation.");
  }
  const timing =
    payload.version === 1
      ? "Legacy v1 · no timestamp or closure claim"
      : "Generated " +
        new Date(payload.generated_at).toISOString() +
        (payload.closed === null
          ? " · Event open"
          : " · Event closed " + new Date(payload.closed).toISOString());
  const attestation =
    payload.version === 3
      ? (payload.simulated ? " · Simulated Fiber" : "") +
        (payload.payout ? " · Manual payout preimage verified" : "")
      : "";
  return {
    fingerprint: await sha256(der),
    receipts,
    timing: timing + attestation,
  };
}
