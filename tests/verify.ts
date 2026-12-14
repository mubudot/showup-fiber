import { readFileSync } from "node:fs";
import {
  verifyLedger,
  anchor,
  verifyExtension,
  ContinuityError,
} from "../verify-ledger.ts";

try {
  const args = process.argv.slice(2);
  const index = args.indexOf("--anchor");
  const expected = index < 0 ? undefined : args.splice(index, 2)[1];
  if (index >= 0 && !/^[\da-f]{64}$/i.test(expected ?? ""))
    throw new ContinuityError(
      "Provide a 64-digit hex commitment after --anchor.",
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
  if (snapshot.payload.version === 3 || expected) {
    const value = await anchor(snapshot);
    if (expected && expected.toLowerCase() !== value)
      throw new ContinuityError("Checkpoint commitment mismatch.");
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
  if (err instanceof ContinuityError) console.error(err.message);
  console.error(
    "Could not verify this snapshot. Check the file, signer, signature and receipts.",
  );
  process.exitCode = 1;
}
