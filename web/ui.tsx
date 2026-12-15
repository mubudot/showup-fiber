import { AnchorRow } from "./anchor.tsx";
import { formatAsset } from "./format.ts";
import { rememberHead } from "./continuity.ts";
import {
  receiptMatches,
  verifyLedger,
  LedgerError,
  anchor,
  ContinuityError,
} from "../verify-ledger.ts";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Copy,
  MapPin,
  TicketCheck,
} from "lucide-react";
import type { Engine, EventData } from "../engine.ts";

export type Event = ReturnType<Engine["event"]>;
export type Ticket = ReturnType<Engine["ticket"]>;
export type Roster = ReturnType<Engine["roster"]>;
export const network = document.documentElement.hasAttribute("data-simulated")
  ? "Simulated Fiber"
  : "Fiber testnet";
export const hour = 3600000;
export const date = (t: number) =>
  new Date(t).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
export const time = (t: number) =>
  new Date(t).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
export const when = (t: number) =>
  Number.isFinite(t) ? date(t) + " · " + time(t) : "Time to come";
export const disk = document.documentElement.hasAttribute("data-disk");
export const link = (path: string) =>
  (disk ? "#" : location.origin + "/#") + path;
type LocalApi = (
  path: string,
  key: string,
  body?: Record<string, unknown>,
) => Promise<any>;
let local: LocalApi | undefined;
export function useDiskApi(call: LocalApi) {
  if (!disk || network !== "Simulated Fiber")
    throw Error("Disk simulation only.");
  local = call;
}
export function go(path: string) {
  location.hash = path;
}
export class AccessDenied extends Error {}
export class RequestRejected extends Error {}
export async function api(
  path: string,
  key = "",
  body?: Record<string, unknown>,
  signal?: AbortSignal,
) {
  if (local) {
    try {
      return await local(path, key, body);
    } catch (err) {
      if ((err as { code?: number }).code === 403)
        throw new AccessDenied((err as Error).message);
      if ([400, 404, 409].includes((err as { code: number }).code))
        throw new RequestRejected((err as Error).message);
      throw err;
    }
  }
  const res = await fetch("/api/" + path, {
    signal,
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (res.status === 403 && data.code === "access_denied")
    throw new AccessDenied(data.error);
  if ([400, 404, 409].includes(res.status) && typeof data.error === "string")
    throw new RequestRejected(data.error);
  if (!res.ok) throw Error(data.error);
  return data;
}
export function useAction() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error: error && <p role="alert">{error}</p> };
}
export function Live<T>({
  path,
  auth = "",
  children,
  delay = 1200,
}: {
  path: string;
  auth?: string;
  children: (data: T, refresh: () => void) => ReactNode;
  delay?: number;
}) {
  const [data, set] = useState<T>(),
    [error, fail] = useState(""),
    [version, change] = useState(0);
  useEffect(() => {
    let done = false,
      pending = false,
      timer: number;
    async function poll() {
      clearTimeout(timer);
      if (done || pending || document.hidden) return;
      pending = true;
      try {
        const value = await api(path, auth);
        if (!done) {
          set(value);
          fail("");
        }
      } catch (e) {
        if (!done && e instanceof AccessDenied) {
          set(undefined);
          fail(
            path.endsWith("/roster")
              ? "Door access denied. Ask the organiser for a new staff link."
              : e.message,
          );
          return;
        }
        if (!done) fail((e as Error).message);
      }
      pending = false;
      if (!done && !document.hidden) timer = window.setTimeout(poll, delay);
    }
    document.addEventListener("visibilitychange", poll);
    poll();
    return () => {
      document.removeEventListener("visibilitychange", poll);
      done = true;
      clearTimeout(timer);
    };
  }, [path, auth, version, delay]);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {data
        ? children(data, () => change((v) => v + 1))
        : !error && <p role="status">Loading…</p>}
    </>
  );
}
export function CopyButton({
  text,
  label = "Copy",
}: {
  text: string;
  label?: string;
}) {
  const [done, set] = useState(false);
  return (
    <button
      className="sub"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set(true);
          setTimeout(() => set(false), 1800);
        } catch {
          prompt("Copy this text", text);
        }
      }}
    >
      {done ? <Check /> : <Copy />}
      {done ? "Copied" : label}
    </button>
  );
}
export function Confirm({
  step,
  label,
  detail,
  accept,
  disabled = false,
  destructive = true,
}: {
  disabled?: boolean;
  destructive?: boolean;
  step?: string;
  label: string;
  detail: string;
  accept: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        data-step={step}
        className={destructive ? "danger" : "primary"}
        disabled={disabled}
        onClick={() => ref.current?.showModal()}
      >
        {label}
      </button>
      <dialog
        ref={ref}
        aria-label={label}
        onClose={() => {
          const d = ref.current!;
          if (d.returnValue === "yes") accept();
          d.returnValue = "";
        }}
      >
        <h1>{label}?</h1>
        <p>{detail}</p>
        <form method="dialog" className="buttons">
          <button autoFocus className="sub">
            Keep as is
          </button>
          <button value="yes">{label}</button>
        </form>
      </dialog>
    </>
  );
}
export function Limitations() {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <a
        href={"#" + id}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.preventDefault();
          dialog.current?.showModal();
        }}
      >
        Limitations
      </a>
      <dialog
        ref={dialog}
        id={id}
        aria-label="Limitations"
        onKeyDown={(event) => {
          if (event.key === "Escape") event.stopPropagation();
        }}
      >
        <h2>Limitations</h2>
        {network === "Simulated Fiber" ? (
          <p>
            Payments and payouts are simulated. No funds move. tUSD has no fiat
            value. This demo uses no live UDT channel.
          </p>
        ) : (
          <p>
            Testnet CKB and tUSD only. tUSD has no fiat value. A no-show can
            cost the deposit plus routing fees.
          </p>
        )}
        <p>
          The operator controls settlement and pays the fund separately. Staff
          can refuse a scan. Queued scans must arrive before close.
        </p>
        <p>
          A signature verifies the ledger. It cannot prove attendance, payment
          or beneficiary identity.
        </p>
        <form method="dialog">
          <button className="sub">Close</button>
        </form>
      </dialog>
    </>
  );
}

export function Heading({
  tag,
  title,
  children,
}: {
  tag: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="heading">
      <div className="eyebrow">
        <i />
        {tag}
      </div>
      <h1>{title}</h1>
      {children}
    </div>
  );
}
export function Quorum({ e }: { e: Event }) {
  if (!e.quorum) return null;
  const seats = e.quorum_count ?? e.count;
  return (
    <div className="quorum" role="status">
      <b>
        {e.quorum_missed
          ? "Cancelled · Quorum not met"
          : e.quorum_count !== null
            ? "Quorum met"
            : "Minimum seats to run"}
      </b>
      <progress
        aria-label="Confirmed seats toward minimum"
        max={e.quorum}
        value={Math.min(seats, e.quorum)}
      />
      <span>
        {seats} confirmed · {e.quorum} required
      </span>
      {e.quorum_missed ? (
        <p>
          All holds go to cancellation. No forfeits. Check your ticket and
          wallet for release.
        </p>
      ) : (
        e.quorum_count === null && (
          <p>
            Only holds the watcher confirms before start count. Pay early. If
            the minimum is missed, the event closes and the watcher requests
            cancellation.
          </p>
        )
      )}
    </div>
  );
}
export function Poster({
  e,
  children,
}: {
  e: Pick<
    EventData,
    "title" | "venue" | "start" | "end" | "deposit" | "capacity" | "asset"
  >;
  children?: ReactNode;
}) {
  return (
    <article className="pass">
      <div className="print">
        <div className="line mono">
          <span>
            <TicketCheck /> SHOWUP
          </span>
          <span>ADMIT ONE</span>
        </div>
        <div className="art" aria-hidden="true">
          <svg viewBox="0 0 420 154" preserveAspectRatio="xMidYMid slice">
            {Array.from({ length: 25 }, (_, i) => (
              <ellipse
                key={i}
                cx={26 + i * 14}
                cy={115 - 2.9 * i}
                rx={44 + i * 0.65}
                ry="93"
                transform={
                  "rotate(" +
                  (28 - i * 3.6) +
                  " " +
                  (26 + i * 14) +
                  " " +
                  (115 - 2.9 * i) +
                  ")"
                }
                stroke="currentColor"
                fill="none"
                strokeWidth="3.4"
              />
            ))}
          </svg>
          <div className="seal">
            <ArrowUpRight />
          </div>
        </div>
        <h2>{e.title || "Your event"}</h2>
        <div className="meta">
          <CalendarDays />
          {when(e.start)} –{" "}
          {Number.isFinite(e.end) && date(e.end) === date(e.start)
            ? time(e.end)
            : when(e.end)}
        </div>
        <div className="meta">
          <MapPin />
          {e.venue || "Venue to come"}
        </div>
      </div>
      <div className="stub">
        {children ?? (
          <>
            <div>
              <div className="mono">RETURNABLE DEPOSIT</div>
              <strong>
                {Number.isSafeInteger(e.deposit) && e.deposit > 0
                  ? e.deposit
                  : "—"}{" "}
                {e.asset}
              </strong>
            </div>
            <div className="barcode" aria-hidden="true" />
          </>
        )}
      </div>
    </article>
  );
}
function Receipt({ hash, proof }: { hash: string; proof: string }) {
  const [state, setState] = useState("Checking SHA-256…");
  useEffect(() => {
    let active = true;
    receiptMatches(hash, proof)
      .then((valid) => {
        if (active) setState(valid ? "SHA-256 matches" : "SHA-256 mismatch");
      })
      .catch(() => {
        if (active) setState("SHA-256 unavailable");
      });
    return () => {
      active = false;
    };
  }, [hash, proof]);
  return (
    <details>
      <summary>{state}</summary>
      <small>
        Revealed preimage. A match confirms the hash only. Check your wallet for
        settlement.
      </small>
      <code>{proof}</code>
    </details>
  );
}
export function Timeline({
  value,
  compact = false,
}: {
  value: Ticket["timeline"];
  compact?: boolean;
}) {
  if (!value.steps.length && !value.expiry) return null;
  return (
    <div className="timeline">
      <b>Fiber timeline</b> <small>· Operator-observed</small>
      <ol>
        {value.steps.map(({ at, outcome }) => (
          <li key={outcome}>
            <time
              dateTime={new Date(at).toISOString()}
              title={new Date(at).toISOString()}
            >
              {new Date(at).toLocaleTimeString()}
            </time>
            <span>
              {["Success", "Failed"].includes(outcome)
                ? "Payer · "
                : ["Cancelled", "Paid", "Expired"].includes(outcome)
                  ? "Hub · "
                  : outcome.endsWith("_invoice")
                    ? "Attempt · "
                    : ""}
              {outcome}
            </span>
          </li>
        ))}
      </ol>
      {value.expiry && (
        <small>
          {value.side} TLC expiry · {when(value.expiry)}
          {!compact && " · Not a refund deadline"}
        </small>
      )}
    </div>
  );
}
export function PayoutRecord({ event }: { event: Event }) {
  const p = event.payout;
  if (!p) return null;
  return (
    <div className="payout">
      <b>
        {network === "Simulated Fiber"
          ? "Simulated payout"
          : "Manual payout record"}{" "}
        · {event.fund}
      </b>
      <p>
        Invoice {formatAsset(p.amount, event.asset)} · fee{" "}
        {formatAsset(p.fee, event.asset)}
      </p>
      <small>
        Recorded {when(p.recorded_at)}
        {network !== "Simulated Fiber" &&
          " · The operator reports hub success. Confirm the amount and invoice hash with the fund."}
      </small>
      <code>{p.payment_hash}</code>
      <Receipt hash={p.payment_hash} proof={p.payment_preimage} />
    </div>
  );
}
function Commitment({ value, seq }: { value: string; seq: number }) {
  const [expected, set] = useState("");
  const candidate = expected.trim().toLowerCase().replace(/^0x/, "");
  return (
    <details>
      <summary>Checkpoint commitment · seq {seq}</summary>
      <p>
        Compare this value with an independent publication for the same event
        and sequence. ShowUp does not publish it.
      </p>
      <code>{value}</code>
      <CopyButton label="Copy commitment" text={value} />
      <label>
        Published commitment
        <input
          value={expected}
          onChange={(ev) => set(ev.target.value)}
          spellCheck={false}
          placeholder="64 hex digits"
        />
      </label>
      {expected.trim() && (
        <b role="status">
          {!/^[a-f0-9]{64}$/.test(candidate)
            ? "Enter 64 hex digits"
            : candidate === value
              ? "Commitment matches"
              : "Commitment mismatch"}
        </b>
      )}
    </details>
  );
}

export function Ledger({
  actions,
  rows,
  event,
}: {
  actions?: ReactNode;
  rows: Roster["ledger"];
  event: Event;
}) {
  const { id, closed, payout, deposit, fund } = event;
  const [initial] = useState(
    () => new URLSearchParams(location.hash.split("?")[1]).get("hash") ?? "",
  );
  const [query, set] = useState(initial);
  const [pin, setPin] = useState("");
  const [verified, report] = useState<{
    signer: string;
    timestamps: string;
    continuity: string;
    receipts: number;
    rows: string;
    closed?: number | null;
    terms?: string;
    key: string;
    commitment?: string;
    seq?: number;
  }>();
  const { busy, error, run } = useAction();
  const [failure, setFailure] = useState("");
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (initial) section.current?.scrollIntoView({ block: "center" });
  }, [initial]);
  const checklist = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (verified) checklist.current?.scrollIntoView({ block: "center" });
  }, [verified]);
  async function verify() {
    report(undefined);
    setFailure("");
    const snapshot = await api("events/" + id + "/ledger.json");
    try {
      const { fingerprint, receipts, timestamps } = await verifyLedger(
        snapshot,
        id,
        pin.trim(),
      );
      const continuity = await rememberHead(snapshot, (seq) =>
        api("events/" + id + "/ledger.json?seq=" + seq),
      );
      report({
        signer:
          (pin.trim() ? "Pinned signer verified" : "Unconfirmed signer") +
          " · SHA-256 " +
          fingerprint.slice(0, 16) +
          "…",
        receipts,
        timestamps,
        continuity,
        key: snapshot.publicKey,
        commitment:
          snapshot.payload.version === 3 || snapshot.payload.version === 4
            ? await anchor(snapshot)
            : undefined,
        seq: snapshot.payload.seq,
        closed: snapshot.payload.closed,
        terms:
          snapshot.payload.version === 3 || snapshot.payload.version === 4
            ? JSON.stringify([
                snapshot.payload.payout,
                snapshot.payload.deposit,
                snapshot.payload.fund,
                snapshot.payload.simulated,
                snapshot.payload.version === 4 ? snapshot.payload.asset : "CKB",
              ])
            : undefined,
        rows: JSON.stringify(snapshot.payload.rows),
      });
    } catch (err) {
      if (err instanceof ContinuityError)
        throw Error(
          "Ledger history warning · " + err.message + " Saved head unchanged.",
        );
      if (
        !crypto.subtle ||
        (err instanceof DOMException && err.name === "NotSupportedError")
      )
        throw Error(
          "Ed25519 unavailable. Download the snapshot and use npm run verify.",
        );
      // A changed amount can invalidate the signature before preimage
      // validation. Report the discrepancy without trusting the snapshot.
      const message = (err as Error).message;
      setFailure(
        message === "Unexpected signer."
          ? "Pinned signer differs"
          : message === "Invalid payout attestation."
            ? "Payout attestation invalid"
            : JSON.stringify(snapshot?.payload?.payout ?? null) !==
                JSON.stringify(payout ?? null)
              ? "Payout differs from the displayed record"
              : message === "Invalid receipt."
                ? "Invalid forfeiture receipt"
                : err instanceof LedgerError
                  ? err.message
                  : "Check the event, signer and signature",
      );
    }
  }
  const matches =
    verified &&
    (verified.closed === undefined || verified.closed === closed) &&
    (verified.terms === undefined
      ? !payout
      : verified.terms ===
        JSON.stringify([
          payout,
          deposit,
          fund,
          network === "Simulated Fiber",
          event.asset,
        ])) &&
    verified.rows === JSON.stringify(rows);
  const forfeits = rows.filter((r) => r.status === "Forfeited").length;
  const hash = query.trim().toLowerCase().replace(/^0x/, "");
  const searching = Boolean(query.trim());
  const visible = searching
    ? rows.filter(
        (row) => hash.length >= 6 && row.payment_hash.startsWith("0x" + hash),
      )
    : rows;
  return (
    <section className="card ledger" ref={section}>
      <div className="line">
        <h2>Public ledger</h2>
        {disk ? (
          <button
            className="sub"
            onClick={() =>
              run(async () => {
                const head = await api("events/" + id + "/ledger.json");
                const file = document.createElement("a");
                file.download = "showup-ledger.json";
                file.href =
                  "data:application/json;charset=utf-8," +
                  encodeURIComponent(JSON.stringify(head));
                file.click();
              })
            }
          >
            Download signed snapshot
          </button>
        ) : (
          <a
            className="sub"
            download="showup-ledger.json"
            href={"/api/events/" + id + "/ledger.json"}
          >
            Download signed snapshot
          </a>
        )}
      </div>
      <PayoutRecord event={event} />
      <details>
        <summary>Pin expected signer key</summary>
        <label>
          Trusted public key (base64)
          <input
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            disabled={busy}
            value={pin}
            onChange={(ev) => {
              setPin(ev.target.value);
              setFailure("");
              report(undefined);
            }}
          />
        </label>
        <small>
          Confirm the key independently. A valid signature can be replayed.
        </small>
        {verified && (
          <>
            <code>{verified.key}</code>
            <CopyButton
              text={
                "SHOWUP_LEDGER_KEY=" +
                verified.key +
                " npm run verify -- showup-ledger.json"
              }
              label="Copy verification command"
            />
          </>
        )}
      </details>
      <button
        data-step="verify"
        className="sub"
        disabled={busy}
        onClick={() => run(verify)}
      >
        Verify ledger signature
      </button>
      {actions}
      {error}
      {failure && (
        <ul className="checks" role="alert">
          <li>✗ Verification failed · {failure}</li>
        </ul>
      )}
      {verified &&
        (matches ? (
          <>
            <div role="status">
              <ul
                className="checks"
                data-paid={
                  payout && verified.receipts === forfeits ? "" : undefined
                }
                ref={checklist}
              >
                <li>✓ Signature valid · {network}</li>
                <li>
                  {pin.trim() ? "✓" : "–"} {verified.signer}
                </li>
                {/unchecked|could not be saved/i.test(verified.continuity) ? (
                  <li className="duplicate" role="alert">
                    ⚠ {verified.continuity}
                  </li>
                ) : (
                  <li>
                    {verified.seq ? "✓" : "–"} {verified.continuity}
                  </li>
                )}
                <li>
                  {verified.receipts === forfeits ? "✓" : "⚠"} Receipts verified
                  · {verified.receipts}/{forfeits} forfeitures
                </li>
                <li>
                  {payout
                    ? "✓ Manual payout preimage verified"
                    : "– No payout recorded"}
                </li>
                {verified.commitment && (
                  <li>✓ Commitment calculated · compare independently below</li>
                )}
                {event.asset === "tUSD" ? (
                  <li>✓ tUSD · 6 decimals</li>
                ) : (
                  network === "Simulated Fiber" && (
                    <li>
                      <AnchorRow />
                    </li>
                  )
                )}
              </ul>
              <small>{verified.timestamps}</small>
            </div>
            {verified.commitment && (
              <Commitment value={verified.commitment} seq={verified.seq!} />
            )}
          </>
        ) : (
          <p role="status">
            Ledger differs from the verified snapshot. Refresh and verify again.
          </p>
        ))}
      <label>
        Find your payment hash
        <input
          type="search"
          value={query}
          onChange={(ev) => set(ev.target.value)}
          placeholder="At least 6 hex digits, with or without 0x"
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>
      <small>
        {rows.length} invoices ·{" "}
        {rows.filter((r) => r.status === "Refunded").length} released ·{" "}
        {rows.filter((r) => r.status === "Forfeited").length} forfeited
      </small>
      {!visible.length ? (
        <p role="status">
          {searching ? "No matching payment hash." : "No invoices yet."}
        </p>
      ) : (
        visible.map((r) => (
          <div
            className={searching ? "entry match" : "entry"}
            key={r.payment_hash}
          >
            <div className="line">
              <b>{r.status}</b>
              {r.checked && <small>Checked in</small>}
            </div>
            <code>{r.payment_hash}</code>
            {searching && <Timeline compact value={r.timeline} />}
            {r.status === "Forfeited" && r.payment_preimage && (
              <Receipt hash={r.payment_hash} proof={r.payment_preimage} />
            )}
          </div>
        ))
      )}
    </section>
  );
}

export function Liquidity({
  asset,
  seats,
  deposit,
  id,
  auth,
}: {
  asset: EventData["asset"];
  seats: number;
  deposit: number;
  id?: string;
  auth?: string;
}) {
  const need = seats * deposit;
  if (!Number.isSafeInteger(need) || need < 0) return null;
  return (
    <Live<{ inbound: number | null }>
      path={id ? "events/" + id + "/inbound" : "inbound?asset=" + asset}
      auth={auth}
      delay={10000}
    >
      {({ inbound }) => {
        const low = inbound !== null && inbound < need;
        return (
          <div className={"liquidity" + (low ? " low" : "")}>
            <div className="line">
              <b>
                Hub liquidity ·{" "}
                {inbound === null
                  ? "unavailable"
                  : "≈ " + inbound + " " + asset + " inbound"}
              </b>
              <small>
                {seats} remaining × {deposit} {asset} = {need} {asset} needed
              </small>
            </div>
            {inbound !== null && need > 0 && (
              <progress
                aria-label="Estimated inbound coverage"
                max={need}
                value={Math.min(inbound, need)}
              />
            )}
            {low && (
              <b role="status">
                Low inbound liquidity for the remaining seats.
              </b>
            )}
            <small>
              Ready {asset} channels combined. Individual routes may have less.
            </small>
          </div>
        );
      }}
    </Live>
  );
}
