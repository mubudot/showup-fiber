// Shared by the browser and the offline Node verifier. Imports no signing code.
import { matches, scale } from "./assets.ts";
import type { Snapshot } from "./ledger.ts";

export type Check =
  | "Signer pin"
  | "Metadata"
  | "Signature"
  | "Receipts"
  | "Arithmetic"
  | "Payout preimage";
export class LedgerError extends Error {
  check: Check;
  constructor(check: Check, message: string) {
    super(message);
    this.check = check;
  }
}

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
  snapshot: Snapshot,
  expected?: string,
  pin?: string,
) {
  if (!snapshot?.payload)
    throw new LedgerError("Metadata", "Missing ledger payload.");
  const { payload, publicKey, signature } = snapshot;
  if (pin && pin !== publicKey)
    throw new LedgerError("Signer pin", "Unexpected signer.");
  if (
    (payload.version !== 1 &&
      payload.version !== 2 &&
      payload.version !== 3 &&
      payload.version !== 4) ||
    typeof payload.event !== "string" ||
    !/^[\w-]{32}$/.test(payload.event) ||
    (expected !== undefined && expected !== payload.event) ||
    !Array.isArray(payload.rows)
  )
    throw new LedgerError("Metadata", "Invalid event or version.");
  if (
    payload.version !== 1 &&
    (Object.keys(payload).join(",") !==
      (payload.version === 2
        ? "version,event,generated_at,closed,rows"
        : payload.version === 4
          ? "version,asset,decimals,udt_script,event,seq,prev,generated_at,closed,deposit,fund,simulated,payout,rows"
          : "version,event,seq,prev,generated_at,closed,deposit,fund,simulated,payout,rows") ||
      !timestamp(payload.generated_at) ||
      (payload.closed !== null &&
        (!timestamp(payload.closed) || payload.closed > payload.generated_at)))
  )
    throw new LedgerError("Metadata", "Invalid snapshot metadata.");
  if (payload.version === 3 || payload.version === 4) {
    const { seq, prev, deposit, fund, simulated } = payload;
    if (
      payload.version === 4 &&
      (payload.asset !== "tUSD" ||
        payload.decimals !== 6 ||
        !matches("tUSD", payload.udt_script) ||
        simulated !== true)
    )
      throw new LedgerError(
        "Metadata",
        "Invalid simulated tUSD asset or decimals.",
      );
    if (
      !Number.isSafeInteger(seq) ||
      seq < 1 ||
      (seq === 1
        ? prev !== null
        : typeof prev !== "string" || !/^[0-9a-f]{64}$/.test(prev)) ||
      !Number.isSafeInteger(
        deposit * scale(payload.version === 4 ? "tUSD" : "CKB"),
      ) ||
      !Number.isSafeInteger(deposit) ||
      deposit <= 0 ||
      typeof fund !== "string" ||
      !fund.trim() ||
      typeof simulated !== "boolean"
    )
      throw new LedgerError("Metadata", "Invalid head metadata.");
  }
  let der;
  try {
    der = decode(publicKey);
    if (btoa(String.fromCharCode(...der)) !== publicKey)
      throw new LedgerError("Signature", "Invalid public key encoding.");
    if (
      (payload.version === 3 || payload.version === 4) &&
      btoa(String.fromCharCode(...decode(signature))) !== signature
    )
      throw new LedgerError("Signature", "Invalid signature encoding.");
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
      throw new LedgerError("Signature", "Invalid signature.");
  } catch (error) {
    if (
      error instanceof LedgerError ||
      (error instanceof DOMException && error.name === "NotSupportedError")
    )
      throw error;
    throw new LedgerError("Signature", "Invalid signature or public key.");
  }
  let receipts = 0,
    previous = "";
  for (const row of payload.rows) {
    if (
      !row ||
      typeof row.payment_hash !== "string" ||
      !/^0x[0-9a-f]{64}$/.test(row.payment_hash) ||
      row.payment_hash <= previous ||
      typeof row.checked !== "boolean" ||
      typeof row.status !== "string"
    )
      throw new LedgerError("Receipts", "Invalid ledger row.");
    if (payload.version === 3 || payload.version === 4) {
      const t = row.timeline;
      if (
        !t ||
        Object.keys(t).join(",") !== "steps,expiry,side" ||
        !["Payer", "Hub"].includes(t.side) ||
        (t.expiry !== null && !timestamp(t.expiry)) ||
        !Array.isArray(t.steps) ||
        t.steps.some(
          (step) =>
            !step ||
            Object.keys(step).join(",") !== "at,outcome" ||
            !timestamp(step.at) ||
            ![
              "Invoice issued",
              "Received",
              "Locked",
              "cancel_invoice",
              "settle_invoice",
              "Cancelled",
              "Expired",
              "Paid",
              "Success",
              "Failed",
            ].includes(step.outcome),
        ) ||
        new Set(t.steps.map((step) => step.outcome)).size !== t.steps.length
      )
        throw new LedgerError("Receipts", "Invalid timeline.");
    }
    previous = row.payment_hash;
    if ("payment_preimage" in row) {
      if (
        row.status !== "Forfeited" ||
        !(await receiptMatches(row.payment_hash, row.payment_preimage!))
      )
        throw new LedgerError("Receipts", "Invalid receipt.");
      receipts++;
    }
  }
  if (
    (payload.version === 3 || payload.version === 4) &&
    payload.payout !== null
  ) {
    const p = payload.payout;
    const minimum =
      payload.rows.filter((r) => r.status === "Forfeited").length *
      payload.deposit *
      scale(payload.version === 4 ? "tUSD" : "CKB");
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
      )
    )
      throw new LedgerError("Arithmetic", "Invalid payout attestation.");
    if (!(await receiptMatches(p.payment_hash, p.payment_preimage)))
      throw new LedgerError("Payout preimage", "Invalid payout preimage.");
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
    payload.version === 3 || payload.version === 4
      ? (payload.simulated ? " · Simulated Fiber" : "") +
        (payload.version === 4 ? " · tUSD (6 decimals)" : "") +
        (payload.payout ? " · Manual payout preimage verified" : "")
      : "";
  return {
    fingerprint: await sha256(der),
    receipts,
    timestamps: timing,
    timing: timing + attestation,
  };
}

export class ContinuityError extends Error {}
export class HistoryGap extends ContinuityError {}

export async function headHash({ payload, publicKey, signature }: Snapshot) {
  return sha256(
    new TextEncoder().encode(JSON.stringify({ payload, publicKey, signature })),
  );
}

// Only compare commitments after verifying the signed head.
export async function anchor(snapshot: Snapshot) {
  const { payload } = snapshot;
  if (payload.version !== 3 && payload.version !== 4)
    throw Error("A v3 or v4 checkpoint is required.");
  const input = `showup:anchor:v1:${payload.event}:${payload.seq}:${await headHash(snapshot)}`;
  return sha256(new TextEncoder().encode(input));
}

// Verify both endpoints and every intermediate signature. Missing history
// cannot be bridged by comparing just the terminal rows at the two ends.
export async function verifyExtension(
  old: Snapshot,
  current: Snapshot,
  load?: (seq: number) => Promise<Snapshot>,
) {
  await verifyLedger(old);
  await verifyLedger(current);
  const start = old.payload,
    end = current.payload;
  if (
    (start.version !== 3 && start.version !== 4) ||
    end.version !== start.version ||
    old.publicKey !== current.publicKey ||
    start.event !== end.event
  )
    throw new ContinuityError("Event, version or signer changed.");
  if (end.seq < start.seq) throw new ContinuityError("Ledger rollback.");
  if (end.seq === start.seq) {
    if ((await headHash(old)) !== (await headHash(current)))
      throw new ContinuityError("Conflicting heads.");
    return "Same verified head · seq " + end.seq;
  }
  if (end.seq - start.seq > 256)
    throw new HistoryGap(
      "More than 256 checkpoints behind. Download and compare consecutive snapshots with npm run verify.",
    );
  let previous = old;
  for (let seq = start.seq + 1; seq <= end.seq; seq++) {
    const next = seq === end.seq ? current : await load?.(seq);
    if (!next) throw new ContinuityError("Missing intermediate snapshot.");
    if (next !== current) await verifyLedger(next, start.event, old.publicKey);
    const a = previous.payload,
      b = next.payload;
    if (
      a.version !== start.version ||
      b.version !== start.version ||
      b.seq !== seq ||
      b.prev !== (await headHash(previous))
    )
      throw new ContinuityError("Broken ledger link.");
    if (
      b.generated_at < a.generated_at ||
      a.deposit !== b.deposit ||
      a.fund !== b.fund ||
      a.simulated !== b.simulated ||
      (a.closed !== null &&
        (b.closed !== a.closed || a.rows.length !== b.rows.length)) ||
      (a.payout && JSON.stringify(a.payout) !== JSON.stringify(b.payout))
    )
      throw new ContinuityError("Event terms or final payout changed.");
    const rows = new Map(b.rows.map((row) => [row.payment_hash, row]));
    for (const row of a.rows) {
      const after = rows.get(row.payment_hash);
      if (!after || (row.checked && !after.checked))
        throw new ContinuityError("Missing or changed invoice.");
      if (
        !["Refunded", "Forfeited", "Expired", "Withdrawn"].includes(row.status)
      )
        continue;
      const t = row.timeline,
        u = after.timeline;
      const added = u.steps.slice(t.steps.length);
      if (
        row.status !== after.status ||
        row.checked !== after.checked ||
        (row.payment_preimage &&
          row.payment_preimage !== after.payment_preimage) ||
        u.expiry !== t.expiry ||
        u.side !== t.side ||
        JSON.stringify(t.steps) !==
          JSON.stringify(u.steps.slice(0, t.steps.length)) ||
        (added.length &&
          (added.length !== 1 ||
            t.steps.some((s) => ["Success", "Failed"].includes(s.outcome)) ||
            !(
              (row.status === "Forfeited" && added[0].outcome === "Success") ||
              (row.status === "Refunded" && added[0].outcome === "Failed")
            )))
      )
        throw new ContinuityError("Terminal invoice changed.");
    }
    previous = next;
  }
  return "Chain extended (seq " + start.seq + " → " + end.seq + ")";
}
