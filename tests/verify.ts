import { readFileSync } from "node:fs";
import { verifyLedger } from "../verify-ledger.ts";

try {
  const snapshot = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const pin = process.env.SHOWUP_LEDGER_KEY;
  const { fingerprint, receipts, timing } = await verifyLedger(
    snapshot,
    undefined,
    pin,
  );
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
} catch {
  console.error(
    "Could not verify this snapshot. Check the file, signer, signature and receipts.",
  );
  process.exitCode = 1;
}
