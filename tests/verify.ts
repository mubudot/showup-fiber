import { readFileSync } from "node:fs";
import {
  verifyLedger,
  anchor,
  verifyExtension,
  ContinuityError,
  LedgerError,
} from "../verify-ledger.ts";

function takeOption(args: string[], flag: string) {
  const index = args.indexOf(flag);
  if (index < 0) return;
  const value = args.splice(index, 2)[1];
  if (!value || value.startsWith("--") || args.includes(flag))
    throw new ContinuityError("Provide one value after " + flag + ".");
  return value;
}

// Inspect only the supplied bytes. Neither RPC metadata nor an output match
// establishes transaction validity, inclusion or confirmation.
function matchOutput(path: string, commitment: string) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new ContinuityError("Could not read CKB transaction JSON.");
  }
  const result = doc && Object.hasOwn(doc, "result") ? doc.result : doc;
  const tx =
    result && Object.hasOwn(result, "transaction")
      ? result.transaction
      : result;
  const data = tx?.outputs_data;
  if (
    doc?.error ||
    !Array.isArray(data) ||
    !data.every(
      (v) => typeof v === "string" && /^0x(?:[a-fA-F0-9]{2})*$/.test(v),
    ) ||
    ("outputs" in tx &&
      (!Array.isArray(tx.outputs) || tx.outputs.length !== data.length))
  )
    throw new ContinuityError("Invalid CKB transaction outputs_data.");
  const index = data.findIndex((v) => v.toLowerCase() === "0x" + commitment);
  if (index < 0)
    throw new ContinuityError(
      "No exact checkpoint commitment in CKB outputs_data.",
    );
  console.log(
    "CKB file · outputs_data[" +
      index +
      "] matches · chain inclusion unchecked",
  );
}

try {
  const args = process.argv.slice(2);
  const expected = takeOption(args, "--anchor")?.replace(/^0x/i, "");
  const recordFile = takeOption(args, "--anchor-record");
  const live = args.indexOf("--online");
  if (live >= 0) {
    if (!recordFile)
      throw new ContinuityError("--online requires --anchor-record.");
    args.splice(live, 1);
  }
  const txFile = takeOption(args, "--ckb-tx-file");
  if (expected !== undefined && !/^[\da-f]{64}$/i.test(expected))
    throw new ContinuityError(
      "Provide a 64-digit hex commitment after --anchor.",
    );
  if (!args.length || args.some((arg) => arg.startsWith("--")))
    throw new ContinuityError(
      "Provide a snapshot and supported verification options.",
    );
  const docs = args.map((path) => JSON.parse(readFileSync(path, "utf8")));
  const snapshot = docs.at(-1);
  const pin = process.env.SHOWUP_LEDGER_KEY;
  const { fingerprint, receipts, timing } = await verifyLedger(
    snapshot,
    undefined,
    pin,
  );
  for (let i = 1; i < docs.length; i++)
    console.log(await verifyExtension(docs[i - 1], docs[i]));
  if (recordFile) {
    const { matchRecord, online } = await import("./anchor.ts");
    const { mock } = JSON.parse(readFileSync(recordFile, "utf8"));
    try {
      await matchRecord(snapshot, mock);
    } catch {
      throw new ContinuityError("Public mock anchor record mismatch.");
    }
    console.log(
      "Mock checkpoint matches record · " +
        mock.tx +
        (live < 0
          ? " · chain inclusion unchecked · fee and output locks informational only"
          : ""),
    );
    if (live >= 0) await online(mock);
  }
  if (snapshot.payload.version === 3 || expected || txFile) {
    const value = await anchor(snapshot);
    if (expected && expected.toLowerCase() !== value)
      throw new ContinuityError("Checkpoint commitment mismatch.");
    if (txFile) matchOutput(txFile, value);
    console.log(
      "Checkpoint commitment · " + value + (expected ? " · match" : ""),
    );
  }
  console.log(
    "Signature valid · " +
      (pin ? "pinned signer" : "unconfirmed signer") +
      " · SHA-256 " +
      fingerprint +
      " · event " +
      snapshot.payload.event +
      " · " +
      snapshot.payload.rows.length +
      " invoices · " +
      receipts +
      (receipts === 1 ? " receipt verified · " : " receipts verified · ") +
      timing,
  );
} catch (err) {
  if (err instanceof LedgerError)
    console.error(err.check + " · " + err.message);
  else if (err instanceof ContinuityError) console.error(err.message);
  else console.error("Could not read or verify the supplied JSON.");
  process.exitCode = 1;
}
