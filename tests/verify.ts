import { readFileSync } from "node:fs";
import {
  verifyLedger,
  verifyExtension,
  ContinuityError,
} from "../verify-ledger.ts";

try {
  const docs = process.argv
    .slice(2)
    .map((path) => JSON.parse(readFileSync(path, "utf8")));
  const snapshot = docs.at(-1);
  const pin = process.env.SHOWUP_LEDGER_KEY;
  const { fingerprint, receipts, timing } = await verifyLedger(
    snapshot,
    undefined,
    pin,
  );
  for (let i = 1; i < docs.length; i++)
    console.log(await verifyExtension(docs[i - 1], docs[i]));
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
      " receipts verified · " +
      timing,
  );
} catch (err) {
  if (err instanceof ContinuityError) console.error(err.message);
  console.error(
    "Could not verify this snapshot. Check the file, signer, signature and receipts.",
  );
  process.exitCode = 1;
}
