import { useState } from "react";
import type { Head } from "../ledger.ts";
import {
  anchor,
  ContinuityError,
  LedgerError,
  verifyExtension,
  verifyLedger,
  type Check,
} from "../verify-ledger.ts";
import opening from "../docs/story/opening.json";
import closing from "../docs/story/anchored.json";
import { mock } from "./anchor.tsx";

type Row = Check | "History link" | "Commitment";
const checks: Row[] = [
  "Signer pin",
  "Metadata",
  "Signature",
  "Receipts",
  "Arithmetic",
  "Payout preimage",
  "History link",
  "Commitment",
];
type Result = {
  passed: Partial<Record<Row, string>>;
  failed?: Row;
  message: string;
  match?: boolean;
  fingerprint?: string;
};

async function inspect(docs: Head[], pin: string): Promise<Result> {
  const passed: Result["passed"] = {};
  try {
    let fingerprint = "",
      receipts = 0,
      forfeits = 0;
    for (const doc of docs) {
      if (doc?.payload?.version !== 3 && doc?.payload?.version !== 4)
        throw new LedgerError("Metadata", "Choose v3 or v4 ledger snapshots.");
      const proof = await verifyLedger(doc, undefined, pin);
      fingerprint = proof.fingerprint;
      receipts += proof.receipts;
      forfeits += doc.payload.rows.filter(
        (r) => r.status === "Forfeited",
      ).length;
    }
    if (pin) passed["Signer pin"] = "Public key matches";
    passed.Metadata =
      docs[0].payload.version === 4
        ? "v4 · tUSD · 6 decimals · " +
          (docs[0].payload.simulated ? "simulation only" : "testnet xUDT")
        : "v3 · CKB";
    passed.Signature = "Ed25519 valid";
    if (receipts && receipts === forfeits)
      passed.Receipts = receipts + "/" + forfeits + " supplied proofs verified";
    docs.sort((a, b) => a.payload.seq - b.payload.seq);
    const last = docs.at(-1)!;
    const { seq, payout, simulated } = last.payload;
    if (payout) {
      passed.Arithmetic = "Payout covers forfeits";
      passed["Payout preimage"] = "Hash matches";
    }
    for (let i = 1; i < docs.length; i++) {
      const link = await verifyExtension(docs[i - 1], docs[i]);
      if (docs[i - 1].payload.seq === docs[i].payload.seq)
        throw new ContinuityError("Duplicate checkpoint.");
      passed["History link"] =
        docs.length === 2 ? link : docs.length + " consecutive checkpoints";
    }
    const value = "0x" + (await anchor(last));
    passed.Commitment = "showup:anchor:v1 · " + value;
    const match = value === mock.commitment;
    return {
      passed,
      fingerprint,
      match,
      message:
        (simulated ? "Simulated Fiber" : "Fiber testnet") +
        " · sequence " +
        seq +
        (match ? " · public mock" : ", no anchor record") +
        (receipts < forfeits
          ? " · Missing receipts (" + receipts + "/" + forfeits + " verified)"
          : ""),
    };
  } catch (error) {
    if (error instanceof LedgerError)
      return { passed, failed: error.check, message: error.message };
    if (error instanceof ContinuityError) {
      delete passed["History link"];
      return { passed, failed: "History link", message: error.message };
    }
    return {
      passed,
      message:
        "Verification unavailable. Check the files and browser support for Ed25519.",
    };
  }
}

export function Verify() {
  const [result, show] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState("");
  async function run(files?: File[], tamper = false) {
    setBusy(true);
    show(undefined);
    try {
      const docs = files
        ? await Promise.all(
            files.map(async (file) => JSON.parse(await file.text())),
          )
        : structuredClone([opening, closing]);
      if (tamper) docs[1].payload.deposit++;
      show(await inspect(docs, files ? pin.trim() : opening.publicKey));
    } catch {
      show({
        passed: {},
        failed: "Metadata",
        message: "Could not read snapshot JSON.",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="verify stack">
      <h1>Verify a ledger</h1>
      <p>
        Choose a v3 CKB or v4 tUSD snapshot, or consecutive checkpoints. Files
        stay in this tab. We check them in sequence order. A signature alone
        cannot establish who signed or attended.
      </p>
      <div className="buttons">
        <button className="primary" disabled={busy} onClick={() => run()}>
          Load public mock example
        </button>
        <button disabled={busy} onClick={() => run(undefined, true)}>
          Try changing the deposit +1
        </button>
      </div>
      <small>
        The example uses its bundled signer pin. For your files, get the public
        key independently.
      </small>
      <div className="pair">
        <label>
          Signer public key (optional)
          <input
            value={pin}
            disabled={busy}
            placeholder="Base64 Ed25519 key"
            onChange={(e) => {
              setPin(e.target.value);
              show(undefined);
            }}
          />
        </label>
        <label>
          Signed snapshots
          <input
            type="file"
            multiple
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) void run(files);
            }}
          />
        </label>
      </div>
      <div aria-live="polite">
        {busy && "Checking…"}
        {result && (
          <div className="card">
            <h2>{result.message}</h2>
            <ul className="checks" role={result.failed ? "alert" : undefined}>
              {checks.map((name) => {
                const failed = result.failed === name;
                const detail = result.passed[name];
                return (
                  <li
                    key={name}
                    data-result={failed ? "fail" : detail ? "pass" : "skip"}
                  >
                    <b>
                      {failed ? "✗" : detail ? "✓" : "—"} {name}
                    </b>{" "}
                    · {failed ? "Failed" : (detail ?? "Not checked")}
                  </li>
                );
              })}
            </ul>
            {result.fingerprint && (
              <small>Signer SHA-256 · {result.fingerprint}</small>
            )}
            {result.match && (
              <p>
                Matches CKB testnet output 0 of{" "}
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://pudge.explorer.nervos.org/transaction/" + mock.tx
                  }
                >
                  tx {mock.tx.slice(0, 12)}… ↗
                </a>{" "}
                (block {mock.block.toLocaleString("en-US")}). Bundled record
                only. Check chain inclusion on the explorer.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
