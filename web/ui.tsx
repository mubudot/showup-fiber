import { useEffect, useRef, useState, type ReactNode } from "react";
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
export const link = (path: string) => location.origin + "/#" + path;
export function go(path: string) {
  location.hash = path;
}
export async function api(path: string, key = "", body?: object) {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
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
      timer: number;
    async function poll() {
      try {
        const value = await api(path, auth);
        if (!done) {
          set(value);
          fail("");
        }
      } catch (e) {
        if (!done) fail((e as Error).message);
      }
      if (!done) timer = window.setTimeout(poll, delay);
    }
    poll();
    return () => {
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
  label,
  detail,
  accept,
  disabled = false,
}: {
  disabled?: boolean;
  label: string;
  detail: string;
  accept: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="danger"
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
            Check-in opens at start only if the minimum is met. Otherwise the
            event cancels and all holds are released.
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
    "title" | "venue" | "start" | "end" | "deposit" | "capacity"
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
                CKB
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
    async function check() {
      if (!/^0x[0-9a-f]{64}$/i.test(proof)) return false;
      const bytes = Uint8Array.from(proof.slice(2).match(/../g)!, (part) =>
        parseInt(part, 16),
      );
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const hex = Array.from(new Uint8Array(digest), (v) =>
        v.toString(16).padStart(2, "0"),
      ).join("");
      return "0x" + hex === hash;
    }
    check()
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
export function Ledger({ rows, id }: { rows: Roster["ledger"]; id: string }) {
  const [query, set] = useState("");
  const hash = query.trim().toLowerCase().replace(/^0x/, "");
  const searching = Boolean(query.trim());
  const visible = searching
    ? rows.filter((row) => row.payment_hash === "0x" + hash)
    : rows;
  return (
    <section className="card ledger">
      <div className="line">
        <h2>Public ledger</h2>
        <a
          className="sub"
          download="showup-ledger.json"
          href={"/api/events/" + id + "/ledger.json"}
        >
          Download signed snapshot
        </a>
      </div>
      <p>
        Check the hub’s record against your wallet. A signature identifies the
        signer. It cannot prove attendance or payout.
      </p>
      <label>
        Find your payment hash
        <input
          type="search"
          value={query}
          onChange={(ev) => set(ev.target.value)}
          placeholder="Paste with or without 0x"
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
            {r.status === "Forfeited" && r.payment_preimage && (
              <Receipt hash={r.payment_hash} proof={r.payment_preimage} />
            )}
          </div>
        ))
      )}
    </section>
  );
}
