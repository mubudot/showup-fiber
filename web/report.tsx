import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Printer } from "lucide-react";
import type { Head } from "../ledger.ts";
import { anchor, headHash, verifyLedger } from "../verify-ledger.ts";
import { units } from "../assets.ts";
import { formatAsset } from "./format.ts";
import { api, Limitations, network, useAction, type Roster } from "./ui.tsx";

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
    throw Error("Ledger changed. Refresh the dashboard and try again.");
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
          Event report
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
      ? "Unknown"
      : formatAsset(n, asset) +
        " · " +
        n.toLocaleString("en-US") +
        (asset === "CKB" ? " shannons" : " base units");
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
    <article className="report" aria-label="Event report">
      <div className="report-tools">
        <div className="buttons">
          <button ref={back} className="sub" onClick={() => show(undefined)}>
            Back to dashboard
          </button>
          <button onClick={() => window.print()}>
            <Printer /> Print / PDF
          </button>
          <a
            className="button"
            download="showup-ledger.json"
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(snapshot))
            }
          >
            <Download /> Download signed snapshot
          </a>
          <Limitations />
        </div>
        <small>
          Disable print headers and footers to keep your dashboard URL private.
        </small>
      </div>
      <div className="line mono">
        <b>ShowUp / Event report</b>
        <b>
          {asset === "tUSD"
            ? simulated
              ? "Simulated tUSD · 6 decimals"
              : "Testnet tUSD · 6 decimals"
            : simulated
              ? "Simulated Fiber"
              : "Fiber testnet"}
        </b>
      </div>
      <h1>{sheet.title}</h1>
      <p>
        Closed{" "}
        <time dateTime={closeDate.toISOString()}>
          {closeDate.toLocaleString("en-US", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: sheet.timeZone,
          })}{" "}
          · {sheet.timeZone}
        </time>
      </p>
      <small>
        {closeDate.toISOString()} · Event ID {event}
      </small>
      <h2>Attendance & outcomes</h2>
      <p>
        <b>Attendance rate · {rate}</b> of {rows.length} invoices · {checked}{" "}
        checked in
      </p>
      <p>
        {refunded} released · {forfeited} forfeited
      </p>
      <p>
        {count("Expired")} expired · {count("Withdrawn")} withdrawn · {pending}{" "}
        pending
      </p>
      {pending > 0 && (
        <b>Interim totals · reopen after pending invoices resolve.</b>
      )}
      <h2>Settlement · {fund}</h2>
      <dl>
        {[
          ["Deposit per seat", amount(unit)],
          ["Released across all invoices", amount(BigInt(refunded) * unit)],
          ["Deposits returned to attendees", amount(BigInt(returned) * unit)],
          ["Forfeited to hub", amount(BigInt(forfeited) * unit)],
          ["Payer fees on forfeits¹", amount(payerFees)],
          [
            "Manual payout",
            payout
              ? "Recorded · " + amount(payout.amount)
              : forfeited
                ? "Owed · " + amount(BigInt(forfeited) * unit)
                : "None due",
          ],
          ["Payout fee", payout ? amount(payout.fee) : "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {payout && (
        <p>
          Payout hash <code>{payout.payment_hash}</code>
        </p>
      )}
      <h2>
        Signed checkpoint · v{snapshot.payload.version} · sequence {seq}
      </h2>
      <p>
        Signature valid · {receipts}/{forfeited} forfeiture receipts verified
        {payout && " · payout preimage verified"}
      </p>
      <p>
        Head SHA-256 <code>{head}</code>
      </p>
      <p>
        showup:anchor:v1 commitment <code>{commitment}</code>
      </p>
      <code className="verify-command">
        npm run verify -- showup-ledger.json
      </code>
      <small>
        ¹ Title, time zone and payer fees are unsigned. Attendee returns count
        checked-in refunds only. Check the signer and commitment independently.
        Signatures cannot prove attendance or identify the beneficiary.
      </small>
    </article>,
    document.body,
  );
}
