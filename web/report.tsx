import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Printer } from "lucide-react";
import type { Head } from "../ledger.ts";
import { anchor, headHash, verifyLedger } from "../verify-ledger.ts";
import { units } from "../assets.ts";
import { formatAsset } from "./format.ts";
import {
  api,
  Limitations,
  LocalizedError,
  network,
  useAction,
  type Roster,
} from "./ui.tsx";
import { demoLabel, localeTag, useI18n } from "./i18n.ts";

// Freeze a single verified response for the sheet, download and command.
// Never merge a stale organiser fee with a newer set of forfeitures.
async function prepare({
  event,
  ledger,
  payerFees,
}: Pick<Roster, "event" | "ledger" | "payerFees">) {
  const snapshot: Head = await api("events/" + event.id + "/ledger.json");
  const { receipts } = await verifyLedger(snapshot, event.id);
  const p = snapshot.payload;
  if (
    (p.version === 4 ? p.asset : "CKB") !== event.asset ||
    !p.closed ||
    p.closed !== event.closed ||
    p.simulated !== (network === "Simulated Fiber") ||
    p.deposit !== event.deposit ||
    p.fund !== event.fund ||
    JSON.stringify(p.payout) !== JSON.stringify(event.payout) ||
    JSON.stringify(p.rows) !== JSON.stringify(ledger)
  )
    throw new LocalizedError({ kind: "key", key: "report.errChanged" });
  return {
    title: event.title,
    timeZone: event.time_zone ?? "UTC",
    snapshot,
    receipts,
    head: await headHash(snapshot),
    commitment: await anchor(snapshot),
    payerFees,
  };
}

export function EventReport(
  props: Pick<Roster, "event" | "ledger" | "payerFees">,
) {
  const { t, lang } = useI18n();
  const { busy, run, error } = useAction();
  const [sheet, show] = useState<Awaited<ReturnType<typeof prepare>>>();
  const launch = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!sheet) return;
    const y = window.scrollY;
    const close = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") show(undefined);
    };
    window.addEventListener("keydown", close);
    back.current?.focus();
    window.scrollTo(0, 0);
    return () => {
      window.removeEventListener("keydown", close);
      launch.current?.focus({ preventScroll: true });
      window.scrollTo(0, y);
    };
  }, [sheet]);
  if (!sheet)
    return (
      <>
        <button
          ref={launch}
          disabled={busy}
          onClick={() => run(async () => show(await prepare(props)))}
        >
          {t("report.button")}
        </button>
        {error}
      </>
    );
  const { snapshot, head, commitment, payerFees, receipts } = sheet;
  const { rows, seq, event, payout, simulated, fund, deposit, closed } =
    snapshot.payload;
  const count = (status: string) =>
    rows.filter((r) => r.status === status).length;
  const refunded = count("Refunded"),
    forfeited = count("Forfeited");
  const pending =
    rows.length - refunded - forfeited - count("Expired") - count("Withdrawn");
  const asset = snapshot.payload.version === 4 ? snapshot.payload.asset : "CKB";
  const unit = units(deposit, asset);
  const amount = (n: number | bigint | null) =>
    n === null
      ? t("common.unknown")
      : t(asset === "CKB" ? "report.shannons" : "report.baseUnits", {
          formatted: formatAsset(n, asset),
          raw: n.toLocaleString("en-US"),
        });
  const checked = rows.filter((r) => r.checked).length;
  const returned = rows.filter(
    (r) => r.checked && r.status === "Refunded",
  ).length;
  const rate = rows.length
    ? ((100 * checked) / rows.length).toLocaleString("en-US", {
        maximumFractionDigits: 1,
      }) + "%"
    : "—";
  const closeDate = new Date(closed!);
  return createPortal(
    <article className="report" aria-label={t("report.button")}>
      <div className="report-tools">
        <div className="buttons">
          <button ref={back} className="sub" onClick={() => show(undefined)}>
            {t("report.back")}
          </button>
          <button onClick={() => window.print()}>
            <Printer /> {t("report.print")}
          </button>
          <a
            className="button"
            download="showup-ledger.json"
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(snapshot))
            }
          >
            <Download /> {t("ledger.download")}
          </a>
          <Limitations />
        </div>
        <small>{t("report.printHint")}</small>
      </div>
      <div className="line mono">
        <b>{t("report.headerTitle")}</b>
        <b>
          {asset === "tUSD"
            ? t(simulated ? "report.netTusdSim" : "report.netTusdLive")
            : t(simulated ? "nav.simulatedFiber" : "nav.fiberTestnet")}
        </b>
      </div>
      <h1>{demoLabel(event, sheet.title, lang)}</h1>
      <p>
        {t("report.closedPrefix")}
        <time dateTime={closeDate.toISOString()}>
          {closeDate.toLocaleString(localeTag(lang), {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: sheet.timeZone,
          })}{" "}
          · {sheet.timeZone}
        </time>
      </p>
      <small>
        {t("report.eventId", { iso: closeDate.toISOString(), id: event })}
      </small>
      <h2>{t("report.attendanceHeading")}</h2>
      <p>
        <b>{t("report.attendanceRate", { rate })}</b>
        {t("report.ofInvoices", { total: rows.length, checked })}
      </p>
      <p>{t("report.releasedForfeited", { refunded, forfeited })}</p>
      <p>
        {t("report.otherOutcomes", {
          expired: count("Expired"),
          withdrawn: count("Withdrawn"),
          pending,
        })}
      </p>
      {pending > 0 && <b>{t("report.interim")}</b>}
      <h2>{t("report.settlementHeading", { fund: demoLabel(event, fund, lang) })}</h2>
      <dl>
        {[
          [t("report.rowDeposit"), amount(unit)],
          [t("report.rowReleasedAll"), amount(BigInt(refunded) * unit)],
          [t("report.rowReturnedAttendees"), amount(BigInt(returned) * unit)],
          [t("report.rowForfeited"), amount(BigInt(forfeited) * unit)],
          [t("report.rowPayerFees"), amount(payerFees)],
          [
            t("report.rowManualPayout"),
            payout
              ? t("report.payoutRecorded", { amount: amount(payout.amount) })
              : forfeited
                ? t("report.payoutOwed", {
                    amount: amount(BigInt(forfeited) * unit),
                  })
                : t("report.payoutNone"),
          ],
          [t("report.rowPayoutFee"), payout ? amount(payout.fee) : "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {payout && (
        <p>
          {t("report.payoutHash")}
          <code>{payout.payment_hash}</code>
        </p>
      )}
      <h2>
        {t("report.checkpointHeading", {
          version: snapshot.payload.version,
          seq,
        })}
      </h2>
      <p>
        {t("report.checkpointSummary", { receipts, forfeited })}
        {payout && t("report.checkpointPayout")}
      </p>
      <p>
        {t("report.headSha")}
        <code>{head}</code>
      </p>
      <p>
        {t("report.commitmentLabel")}
        <code>{commitment}</code>
      </p>
      <code className="verify-command">
        npm run verify -- showup-ledger.json
      </code>
      <small>{t("report.footnote")}</small>
    </article>,
    document.body,
  );
}
