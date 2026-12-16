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
import { Note, prose } from "./ui.tsx";
import { useI18n, type DictKey } from "./i18n.ts";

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
type PassedDetail =
  | { kind: "key"; key: DictKey; params?: Record<string, string | number> }
  | { kind: "backend"; raw: string }
  | { kind: "literal"; text: string };
type Result = {
  passed: Partial<Record<Row, PassedDetail>>;
  failed?: Row;
  summary?: {
    simulated: boolean;
    seq: number;
    match: boolean;
    receipts: number;
    forfeits: number;
  };
  errorKey?: DictKey;
  errorRaw?: string;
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
        throw new LedgerError("Metadata", "verify.errChooseVersion");
      const proof = await verifyLedger(doc, undefined, pin);
      fingerprint = proof.fingerprint;
      receipts += proof.receipts;
      forfeits += doc.payload.rows.filter(
        (r) => r.status === "Forfeited",
      ).length;
    }
    if (pin) passed["Signer pin"] = { kind: "key", key: "verify.passPin" };
    passed.Metadata =
      docs[0].payload.version === 4
        ? {
            kind: "key",
            key: docs[0].payload.simulated
              ? "verify.passMetaV4Sim"
              : "verify.passMetaV4Live",
          }
        : { kind: "key", key: "verify.passMetaV3" };
    passed.Signature = { kind: "key", key: "verify.passSig" };
    if (receipts && receipts === forfeits)
      passed.Receipts = {
        kind: "key",
        key: "verify.passReceipts",
        params: { receipts, forfeits },
      };
    docs.sort((a, b) => a.payload.seq - b.payload.seq);
    const last = docs.at(-1)!;
    const { seq, payout, simulated } = last.payload;
    if (payout) {
      passed.Arithmetic = { kind: "key", key: "verify.passArithmetic" };
      passed["Payout preimage"] = {
        kind: "key",
        key: "verify.passPayoutPreimage",
      };
    }
    for (let i = 1; i < docs.length; i++) {
      const link = await verifyExtension(docs[i - 1], docs[i]);
      if (docs[i - 1].payload.seq === docs[i].payload.seq)
        throw new ContinuityError("Duplicate checkpoint.");
      passed["History link"] =
        docs.length === 2
          ? { kind: "backend", raw: link }
          : {
              kind: "key",
              key: "verify.passCheckpoints",
              params: { n: docs.length },
            };
    }
    const value = "0x" + (await anchor(last));
    passed.Commitment = { kind: "literal", text: "showup:anchor:v1 · " + value };
    const match = value === mock.commitment;
    return {
      passed,
      fingerprint,
      match,
      summary: { simulated, seq, match, receipts, forfeits },
    };
  } catch (error) {
    if (error instanceof LedgerError)
      return error.message === "verify.errChooseVersion"
        ? { passed, failed: error.check, errorKey: "verify.errChooseVersion" }
        : { passed, failed: error.check, errorRaw: error.message };
    if (error instanceof ContinuityError) {
      delete passed["History link"];
      return { passed, failed: "History link", errorRaw: error.message };
    }
    return {
      passed,
      errorKey: "verify.errUnavailable",
    };
  }
}

export function Verify() {
  const { t, tBackend, lang } = useI18n();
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
        errorKey: "verify.errBadJson",
      });
    } finally {
      setBusy(false);
    }
  }
  const heading = !result
    ? ""
    : result.summary
      ? t("verify.summary", {
          net: t(
            result.summary.simulated
              ? "nav.simulatedFiber"
              : "nav.fiberTestnet",
          ),
          seq: result.summary.seq,
          anchor: t(
            result.summary.match
              ? "verify.summaryMock"
              : "verify.summaryNoAnchor",
          ),
          missing:
            result.summary.receipts < result.summary.forfeits
              ? t("verify.summaryMissingReceipts", {
                  receipts: result.summary.receipts,
                  forfeits: result.summary.forfeits,
                })
              : "",
        })
      : result.errorKey
        ? t(result.errorKey)
        : tBackend(result.errorRaw ?? "");
  function formatDetail(detail: PassedDetail | undefined) {
    if (!detail) return t("verify.notChecked");
    if (detail.kind === "key") return t(detail.key, detail.params);
    if (detail.kind === "backend") return tBackend(detail.raw);
    return detail.text;
  }
  return (
    <section className="verify stack">
      <h1>{t("verify.title")}</h1>
      <p>{prose(t("verify.intro"), lang)}</p>
      <div className="buttons">
        <button className="primary" disabled={busy} onClick={() => run()}>
          {t("verify.loadMock")}
        </button>
        <button disabled={busy} onClick={() => run(undefined, true)}>
          {t("verify.tamperDeposit")}
        </button>
      </div>
      <Note>{t("verify.exampleHint")}</Note>
      <div className="pair">
        <label>
          {t("verify.signerPinLabel")}
          <input
            value={pin}
            disabled={busy}
            placeholder={t("verify.signerPinPlaceholder")}
            onChange={(e) => {
              setPin(e.target.value);
              show(undefined);
            }}
          />
        </label>
        <label>
          {t("verify.snapshotsLabel")}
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
        {busy && t("verify.checking")}
        {result && (
          <div className="card">
            <h2>{heading}</h2>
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
                      {failed ? "✗" : detail ? "✓" : "—"}{" "}
                      {t(("verify.check." + name) as DictKey)}
                    </b>{" "}
                    · {failed ? t("verify.failed") : formatDetail(detail)}
                  </li>
                );
              })}
            </ul>
            {result.fingerprint && (
              <small>
                {t("verify.signerSha", { fp: result.fingerprint })}
              </small>
            )}
            {result.match && (
              <p>
                {prose(t("verify.matchesOutputBefore"), lang)}
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://pudge.explorer.nervos.org/transaction/" + mock.tx
                  }
                >
                  tx {mock.tx.slice(0, 12)}… ↗
                </a>
                {prose(
                  t("verify.matchesOutputAfter", {
                    block: mock.block.toLocaleString("en-US"),
                  }),
                  lang,
                )}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
