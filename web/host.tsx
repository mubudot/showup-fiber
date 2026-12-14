import { EventReport } from "./report.tsx";
import { fingerprint, useDoor, type Outcome } from "./door.ts";
import { SaveEvent } from "./events.tsx";
import { quorumTime, formatAsset } from "./format.ts";
import { useState, useEffect, useRef } from "react";
import {
  Camera,
  CheckCircle2,
  ScanLine,
  AlertCircle,
  Radio,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { releaseReason, rosterCsv } from "./csv.ts";
import jsQR from "jsqr";
import type { panel } from "../fiber.ts";
import {
  api,
  disk,
  Confirm,
  CopyButton,
  Heading,
  network,
  Ledger,
  PayoutRecord,
  Liquidity,
  Quorum,
  link,
  Live,
  useAction,
  when,
  type Roster,
} from "./ui.tsx";

type Props = { data: Roster; auth: string; refresh: () => void };
function Share({ url, staff = false }: { url: string; staff?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = staff ? "Door QR" : "RSVP QR";
  return (
    <>
      <button className="sub" onClick={() => dialog.current?.showModal()}>
        {title}
      </button>
      <dialog className="share" ref={dialog} aria-label={title}>
        <h2>{title}</h2>
        <p>
          {staff
            ? "Staff only. Anyone with this link can view the roster and check guests in."
            : "Share this code with guests to collect free RSVPs."}
        </p>
        <QRCodeSVG
          className="qr"
          title={title}
          marginSize={4}
          size={300}
          value={url}
        />
        <form method="dialog" className="buttons">
          <CopyButton
            text={url}
            label={staff ? "Copy door link" : "Copy RSVP link"}
          />
          <button>Done</button>
        </form>
      </dialog>
    </>
  );
}

function GuestList({ guests, event }: Pick<Roster, "event" | "guests">) {
  const [query, search] = useState(""),
    [filter, select] = useState("All");
  const filtered = guests.filter(
    (g) =>
      (filter === "All" ||
        (filter === "Checked in" ? g.checked !== null : g.status === filter)) &&
      g.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="card stack">
      <div className="line">
        <h2>
          Guest list · {filtered.length} / {guests.length}
        </h2>
        <a
          className="sub"
          download="showup-roster.csv"
          href={
            "data:text/csv;charset=utf-8," +
            encodeURIComponent(rosterCsv(filtered, event))
          }
        >
          Export CSV
        </a>
      </div>
      <div className="pair">
        <label>
          Search roster
          <input
            type="search"
            value={query}
            onChange={(ev) => search(ev.target.value)}
            placeholder="Find an alias"
          />
        </label>
        <label>
          Ticket status
          <select value={filter} onChange={(ev) => select(ev.target.value)}>
            {[
              "All",
              "Checked in",
              "Locked",
              "Registered",
              "Open",
              "Issuing",
              "Refunding",
              "Settling",
              "Refunded",
              "Forfeited",
              "Withdrawn",
              "Expired",
            ].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>
      {!filtered.length && <p>No matching guests.</p>}
      {filtered.map((g) => (
        <div key={g.qr} className="entry">
          <div className="line">
            <b>{g.name}</b>
            <span>
              {g.status}
              {g.status === "Refunded" && " · " + releaseReason(g)}
            </span>
          </div>
          <small>
            {[
              g.locked && "Locked " + when(g.locked),
              g.checked && "Checked in " + when(g.checked),
              g.finished && "Finished " + when(g.finished),
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
      ))}
    </section>
  );
}
export function Dashboard({
  data: { event: e, guests, ledger, door, stats, money, activity, payerFees },
  auth,
  refresh,
}: Props) {
  const { run, error, busy } = useAction();
  const now = Date.now(),
    until = e.auto_close ?? e.cutoff;
  const [all, showAll] = useState(false);
  const [invoice, setInvoice] = useState("");
  const simulated = network === "Simulated Fiber";
  const scanner = link("door/" + e.id + "/" + door);
  const url = link("event/" + e.id);
  return (
    <>
      <Heading
        tag={e.closed ? "Event closed" : "Organiser dashboard"}
        title={e.title}
      >
        <p>
          {when(e.start)} {Intl.DateTimeFormat().resolvedOptions().timeZone} ·{" "}
          {e.venue} · {e.capacity} seats
        </p>
      </Heading>
      <Quorum e={e} />
      {e.asset === "tUSD" && (
        <p className="asset-note">
          <b>Simulated tUSD · 6 decimals</b> No live Fiber UDT, fiat value or
          real payments. Fees and totals below use tUSD.
        </p>
      )}
      <div className="stats">
        {Object.entries(money).map(([name, value]) => (
          <div key={name}>
            <div className="mono">{name}</div>
            <strong>
              {value} <span>{e.asset}</span>
            </strong>
            {name === "Released" && (
              <small>
                Door {stats["Door refunds"] * e.deposit} · Withdrawal{" "}
                {stats["Withdrawal refunds"] * e.deposit}
                {!!stats["Quorum releases"] && (
                  <> · Quorum {stats["Quorum releases"] * e.deposit}</>
                )}
                {!!stats["Other refunds"] && (
                  <> · Other {stats["Other refunds"] * e.deposit}</>
                )}
              </small>
            )}
          </div>
        ))}
      </div>
      <div className="metrics">
        <div>
          <h2>
            {e.closed ? "Seats used" : "Seats"} · {e.count} / {e.capacity}
          </h2>
          <small>
            {stats.Tickets} tickets · {stats.Interested} interested ·{" "}
            {stats.Locked} locked
          </small>
        </div>
        <div>
          <h2>
            Checked in · {stats["Checked in"]} / {e.count}
          </h2>
          <small>
            Released at door {stats["Door refunds"]} · Withdrawals{" "}
            {stats["Withdrawal refunds"]} · Other releases{" "}
            {stats["Other refunds"]}
            {!!e.quorum && <> · Quorum releases {stats["Quorum releases"]}</>}
          </small>
        </div>
        <div>
          <h2>Outcomes</h2>
          <small>
            {stats.Forfeited} forfeited · {stats.Withdrawn} withdrawn unpaid ·{" "}
            {stats.Expired} expired · {stats.Pending} pending
          </small>
        </div>
      </div>
      <section className="card diagnostics">
        {!e.closed && (
          <Liquidity
            seats={now >= e.start ? 0 : e.capacity - e.count}
            asset={e.asset}
            deposit={e.deposit}
            id={e.id}
            auth={auth}
          />
        )}
        <details open>
          <summary>Fiber activity</summary>
          <small>Recent calls since restart · newest first</small>
          <div className="calls">
            {!activity?.length && <p>Waiting for a ticket request.</p>}
            {activity?.slice(0, all ? undefined : 5).map((a) => (
              <div
                key={a.seq}
                className={
                  ["cancel_invoice", "settle_invoice"].includes(a.method)
                    ? "call action"
                    : "call"
                }
              >
                <time>
                  {new Date(a.at).toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    fractionalSecondDigits: 3,
                    hourCycle: "h23",
                  })}
                </time>
                <b>
                  {a.method} → {a.outcome}
                </b>
                <span>
                  {a.node} ·{" "}
                  {network === "Simulated Fiber" ? "sim" : a.ms + " ms"}
                  {a.fee !== null && (
                    <> · {formatAsset(a.fee, e.asset)} payer fee</>
                  )}
                </span>
                <a
                  href={url + "?hash=" + a.payment_hash}
                  target={disk ? "_self" : "_blank"}
                  rel="noopener"
                >
                  {a.payment_hash.slice(0, 10)}…
                </a>
              </div>
            ))}
          </div>
          {activity && activity.length > 5 && (
            <button
              className="sub"
              aria-expanded={all}
              onClick={() => showAll(!all)}
            >
              {all ? "Show latest five" : "Show all " + activity.length}
            </button>
          )}
        </details>
      </section>
      <div className="buttons">
        <a
          className="button"
          href={scanner}
          target={disk ? "_self" : "_blank"}
          rel="noopener"
        >
          <ScanLine /> Door scanner
        </a>
        {!disk && <Share key={scanner} url={scanner} staff />}
        {!disk && <Share url={url} />}
        <a
          className="sub"
          href={url}
          target={disk ? "_self" : "_blank"}
          rel="noopener"
        >
          RSVP page
        </a>
        {!disk && (
          <CopyButton text={location.href} label="Private dashboard link" />
        )}
      </div>
      <details>
        <summary>Staff access</summary>
        <Confirm
          label="Rotate door link"
          disabled={busy}
          detail="Revoke the current link for all staff immediately. Share the new Door QR with trusted staff. Existing check-ins stay recorded."
          accept={() =>
            run(async () => {
              const result = await api(
                "events/" + e.id + "/door/rotate",
                auth,
                {},
              );
              if (document.documentElement.dataset.roles)
                window.dispatchEvent(
                  new CustomEvent("sandbox-rotation", {
                    detail: { id: e.id, door: result.door },
                  }),
                );
              refresh();
            })
          }
        />
      </details>
      {!disk && (
        <p className="hint">
          Save your private dashboard link. Share the door link only with staff
          and the RSVP link with guests.
        </p>
      )}
      <section className="line card">
        <div>
          <h2>{e.fund}</h2>
          <p>
            <b>
              {money.Forfeited} {e.asset} collected on hub
            </b>{" "}
            ·{" "}
            {e.payout
              ? "Payout recorded"
              : money.Forfeited
                ? "Owed " + money.Forfeited + " " + e.asset
                : "Nothing owed"}
          </p>
          <small>
            {stats.Forfeited} {stats.Forfeited === 1 ? "no-show" : "no-shows"} ×{" "}
            {e.deposit} {e.asset} · Payer fees on forfeits{" "}
            {payerFees === null
              ? "unknown (external or unconfirmed)"
              : formatAsset(payerFees, e.asset)}
          </small>
          {e.payout ? (
            <PayoutRecord event={e} />
          ) : (
            <>
              {money.Forfeited > 0 && <small>Pay the fund manually.</small>}
              {(disk || location.protocol === "http:") &&
                e.closed &&
                money.Forfeited > 0 &&
                ledger.every((r) =>
                  ["Refunded", "Forfeited", "Expired", "Withdrawn"].includes(
                    r.status,
                  ),
                ) && (
                  <div className="payout">
                    {simulated ? (
                      <small>
                        Try a simulated payout receipt. No funds move.
                      </small>
                    ) : (
                      <>
                        <label>
                          Paid beneficiary invoice
                          <textarea
                            value={invoice}
                            onChange={(ev) => setInvoice(ev.target.value)}
                            placeholder="fibt…"
                            spellCheck={false}
                            autoComplete="off"
                          />
                        </label>
                        <small>
                          Pay the fund separately from the hub. Use its original
                          signed SHA-256 testnet invoice for at least{" "}
                          {money.Forfeited} {e.asset}. ShowUp only reads the
                          payment.
                        </small>
                      </>
                    )}
                    <Confirm
                      step="payout"
                      label="Record payout"
                      destructive={false}
                      disabled={busy || (!simulated && !invoice.trim())}
                      detail="Publish this payment hash, preimage, invoice amount and fee permanently? Only record a payment approved for disclosure. This action sends no funds."
                      accept={() =>
                        run(async () => {
                          await api("events/" + e.id + "/payout", auth, {
                            invoice: simulated
                              ? "simulated-payout-" +
                                e.id +
                                "-" +
                                money.Forfeited +
                                (e.asset === "tUSD" ? "-tUSD" : "")
                              : invoice,
                          });
                          setInvoice("");
                          refresh();
                        })
                      }
                    />
                  </div>
                )}
            </>
          )}
          {!e.closed && (
            <small>
              Close from {when(e.end)}.{" "}
              {e.auto_close
                ? "Auto-close at " + when(e.auto_close) + "."
                : "Manual close only."}{" "}
              Close before {when(e.cutoff)} or unclaimed deposits are released.{" "}
              {Math.max(0, Math.ceil((until - now) / 60000))} min until{" "}
              {e.auto_close ? "auto-close" : "cutoff"}.
            </small>
          )}
        </div>
        {document.documentElement.hasAttribute("data-sandbox") &&
          !e.closed &&
          now < e.end && (
            <button
              className="sub"
              data-step="advance"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("events/" + e.id + "/advance", auth, {});
                  refresh();
                })
              }
            >
              Advance to event end
            </button>
          )}
        {!e.closed && now < until && (
          <Confirm
            step="close"
            label="Close event"
            disabled={busy || now < e.end}
            detail={
              "End check-in and settle " +
              stats.Locked +
              " outstanding holds for " +
              e.fund +
              ". This is final."
            }
            accept={() =>
              run(async () => {
                await api("events/" + e.id + "/close", auth, {});
                refresh();
              })
            }
          />
        )}
        {e.closed && (
          <b>
            {e.quorum_missed
              ? "Cancelled"
              : e.closed >= e.cutoff
                ? "Closed after cutoff · No new forfeits"
                : "Closed"}
          </b>
        )}
      </section>
      {error}
      {!disk && <SaveEvent id={e.id} owner={auth} />}
      <GuestList event={e} guests={guests} />
      <Ledger
        event={e}
        rows={ledger}
        actions={
          e.closed ? (
            <EventReport event={e} ledger={ledger} payerFees={payerFees} />
          ) : null
        }
      />
    </>
  );
}
function CameraView({
  scan,
  stop,
}: {
  scan: (value: string) => void;
  stop: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    callback = useRef(scan);
  const [error, set] = useState("");
  callback.current = scan;
  useEffect(() => {
    let cancelled = false,
      stream: MediaStream | undefined,
      timer: number;
    const el = video.current!,
      canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    let lock: WakeLockSentinel | undefined;
    async function wake() {
      if (
        document.hidden ||
        cancelled ||
        !navigator.wakeLock ||
        (lock && !lock.released)
      )
        return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled || document.hidden) await next.release();
        else lock = next;
      } catch {
        /* Battery saver or browser policy can prevent a lock. */
      }
    }
    function read() {
      if (cancelled) return;
      if (el.readyState >= 2 && el.videoWidth) {
        const size = Math.min(el.videoWidth, el.videoHeight);
        canvas.width = canvas.height = Math.min(size, 650);
        ctx.drawImage(
          el,
          (el.videoWidth - size) / 2,
          (el.videoHeight - size) / 2,
          size,
          size,
          0,
          0,
          canvas.width,
          canvas.height,
        );
        const code = jsQR(
          ctx.getImageData(0, 0, canvas.width, canvas.height).data,
          canvas.width,
          canvas.height,
        );
        if (code) callback.current(code.data);
      }
      timer = window.setTimeout(read, 150);
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        el.srcObject = stream;
        await el.play();
        if (cancelled) return;
        document.addEventListener("visibilitychange", wake);
        void wake();
        read();
      } catch {
        if (!cancelled) set("Camera unavailable. Search by alias below.");
      }
    }
    start();
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", wake);
      void lock?.release().catch(() => {});
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <div className="viewfinder">
          <video
            width="480"
            height="480"
            ref={video}
            playsInline
            muted
            aria-label="Ticket camera"
          />
        </div>
      )}
      <button className="sub" onClick={stop}>
        Stop camera
      </button>
    </>
  );
}
type Cue = "success" | "duplicate" | "failure";
function useDoorSound() {
  const audio = useRef<AudioContext | null>(null);
  const [muted, mute] = useState(false);
  useEffect(
    () => () => {
      void audio.current?.close().catch(() => {});
    },
    [],
  );
  function enable() {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(() => {});
    } catch {
      /* Visual feedback also works without audio. */
    }
  }
  function play(cue: Cue) {
    const ctx = audio.current;
    if (muted || !ctx || ctx.state !== "running") return;
    try {
      const notes = {
        success: [660, 990],
        duplicate: [440, 440],
        failure: [294, 147],
      };
      notes[cue].forEach((hz, i) => {
        const start = ctx.currentTime + i * 0.14;
        const tone = ctx.createOscillator(),
          volume = ctx.createGain();
        tone.frequency.value = hz;
        volume.gain.setValueAtTime(0, start);
        volume.gain.linearRampToValueAtTime(0.12, start + 0.01);
        volume.gain.exponentialRampToValueAtTime(0.001, start + 0.115);
        tone.connect(volume).connect(ctx.destination);
        tone.start(start);
        tone.stop(start + 0.12);
      });
    } catch {
      /* The audio device can disappear mid-scan. */
    }
  }
  return {
    muted,
    enable,
    play,
    toggle: () => {
      if (muted) enable();
      mute(!muted);
    },
  };
}

export function Door({ id, auth }: { id: string; auth: string }) {
  const [query, setQuery] = useState(""),
    [camera, setCamera] = useState(false),
    [filter, setFilter] = useState("Pending"),
    [result, show] = useState<Outcome>(),
    [flash, setFlash] = useState(false);
  const sound = useDoorSound();
  const recent = useRef(new Map<string, number>());
  const { roster, pending, log, blocked, denied, network, enqueue, retry } =
    useDoor(id, auth, feedback);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setFlash(false), 1550);
    return () => clearTimeout(timer);
  }, [result]);
  function feedback(next: Outcome) {
    show(next);
    setFlash(true);
    if (next.cue !== "queued") sound.play(next.cue);
    navigator.vibrate?.(next.cue === "success" ? 80 : [50, 60, 50]);
  }
  if (denied !== undefined)
    return (
      <p role="alert">
        Door access denied. Ask the organiser for a new staff link.
        {denied.length > 0 && (
          <>
            {" "}
            Rejected · link revoked ({denied.length} queued). Confirm attendance
            with the organiser for {denied.join(", ")}.
          </>
        )}
        {blocked && " Queue storage unavailable."}
      </p>
    );
  if (!roster)
    return (
      <p role="status">
        {network} · Waiting for the door roster. {pending.length} queued.
        <button className="sub" onClick={() => retry.current()}>
          Retry now
        </button>
      </p>
    );
  const { event: e, guests, stats } = roster;
  const byHash = new Map(guests.map((g) => [fingerprint(g.qr), g]));
  const guest = result && byHash.get(result.hash);

  const matches = guests.filter(
    (g) =>
      (filter === "All" ||
        (filter === "Pending" ? g.status === "Locked" : g.checked !== null)) &&
      g.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function check(qr: string) {
    const now = Date.now();
    if (
      blocked ||
      document.querySelector("dialog[open]") ||
      (recent.current.get(qr) ?? 0) > now
    )
      return;
    for (const [key, until] of recent.current)
      if (until <= now) recent.current.delete(key);
    recent.current.set(qr, now + 2000);
    enqueue(qr);
  }
  return (
    <section className="narrow stack">
      <Heading tag="Door scanner" title={e.title} />
      <Quorum e={e} />
      <div className="attendance line">
        <b>
          Checked in {stats["Checked in"]} / {e.count}
          {pending.length > 0 && " · " + pending.length + " queued"}
        </b>
        <button
          className="sub"
          aria-pressed={sound.muted}
          onClick={sound.toggle}
        >
          {sound.muted ? "Enable sound" : "Mute"}
        </button>
        <small
          className={
            "connectivity " +
            (network === "Online" && !blocked && !pending.length
              ? "ready"
              : "duplicate")
          }
        >
          {disk ? "Local simulation" : network}
          {blocked
            ? " · scans not saved"
            : pending.length
              ? " · " + pending.length + " queued"
              : ""}
        </small>
        <progress
          aria-label="Attendance"
          value={stats["Checked in"]}
          max={e.count || 1}
        />
      </div>
      {blocked && (
        <p role="alert">
          Tab storage unavailable. Scanning paused. Restore storage and reload
          this door link.
        </p>
      )}
      {pending.length > 0 && (
        <aside className="card stack duplicate">
          <b>Queued · not yet released</b>
          <span>
            Keep this tab open. Reconnect before close and confirm each refund.
          </span>
          {pending.map((s) => (
            <div className="line" key={s.hash}>
              <b>{byHash.get(s.hash)?.name ?? "Unknown ticket"}</b>
              <time>{new Date(s.at).toLocaleTimeString()}</time>
            </div>
          ))}
          <button className="sub" onClick={() => retry.current()}>
            Retry now
          </button>
        </aside>
      )}
      {e.closed ? (
        <p>Check-in has ended.</p>
      ) : e.quorum && e.quorum_count === null ? (
        <p>
          {quorumTime(e.start - Date.now())} · Check-in opens if the minimum is
          met.
        </p>
      ) : camera ? (
        <CameraView scan={check} stop={() => setCamera(false)} />
      ) : (
        <button
          disabled={blocked}
          onClick={() => {
            sound.enable();
            setCamera(true);
            show(undefined);
          }}
        >
          <Camera /> Scan a ticket
        </button>
      )}
      {result && (result.cue !== "queued" || flash) && (
        <div
          role="status"
          className={"scan " + result.cue + (flash ? " overlay" : "")}
        >
          {result.cue === "success" ? <CheckCircle2 /> : <AlertCircle />}
          <strong>
            {guest?.name ?? (result.error ? "Scan again" : "Ticket read")}
          </strong>
          <b>
            {result.error ??
              (result.cue === "queued"
                ? "Queued · not yet released"
                : result.cue === "duplicate"
                  ? "Already checked in"
                  : "Checked in")}
          </b>
          {result.cue === "queued" && (
            <span>Keep this tab open. Reconnect before close.</span>
          )}
          {!result.error && result.cue !== "queued" && (
            <span>
              {guest?.status === "Refunded" && guest.checked
                ? "Refunded in " +
                  (guest.finished! - guest.checked) +
                  " ms · " +
                  e.deposit +
                  " " +
                  e.asset
                : "Release pending"}
            </span>
          )}
          {!result.error &&
            result.cue !== "queued" &&
            guest?.cancel_ms != null && (
              <span>cancel_invoice · {guest.cancel_ms} ms</span>
            )}
        </div>
      )}
      <details className="scan-log">
        <summary>Last 10 scans · {log.length}</summary>
        {!log.length && <small>Completed scans appear here.</small>}
        {log.map((s, i) => {
          const g = byHash.get(s.hash);
          return (
            <div className="entry" key={i}>
              <b>
                {g?.name ?? "Unknown ticket"} ·{" "}
                {s.error ??
                  (s.cue === "duplicate"
                    ? "Already checked in"
                    : g?.checked && g.status === "Refunded"
                      ? "Released"
                      : "Release pending")}
              </b>
              <small>
                {new Date(s.at).toLocaleTimeString()} · {s.ms} ms to decision
              </small>
            </div>
          );
        })}
      </details>
      <search>
        <label>
          Find a guest
          <input
            type="search"
            placeholder="Search by alias"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </search>
      <div className="tabs">
        {["Pending", "Checked in", "All"].map((name) => (
          <button
            key={name}
            aria-pressed={filter === name}
            onClick={() => setFilter(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="card">
        {!matches.length && <p>No matching guests.</p>}
        {matches.map((g) => (
          <div className="line entry" key={g.qr}>
            <div>
              <b>{g.name}</b>
              <small>
                {g.status} · {g.qr.slice(-5)}
              </small>
            </div>
            {g.status === "Locked" &&
              !e.closed &&
              (!e.quorum || e.quorum_count !== null) && (
                <Confirm
                  disabled={blocked}
                  step={g.name === "Alice" ? "alice" : undefined}
                  label="Check in"
                  detail={
                    "Check in " +
                    g.name +
                    " without scanning? This releases " +
                    e.deposit +
                    " " +
                    e.asset +
                    ". Confirm the guest’s identity first."
                  }
                  accept={() => {
                    sound.enable();
                    check(g.qr);
                  }}
                />
              )}
          </div>
        ))}
      </div>
    </section>
  );
}
export function Nodes() {
  return (
    <>
      <Heading title="Node panel" tag={network}>
        <p>
          {network === "Simulated Fiber"
            ? "Simulated CKB and tUSD"
            : "Live CKB"}{" "}
          channels · Spendable balance excludes outgoing holds.
        </p>
      </Heading>
      <Live<Awaited<ReturnType<typeof panel>>> path="nodes" delay={2000}>
        {({ nodes, history }) => (
          <>
            <div className="nodes">
              {nodes.map((n) => (
                <section className="card" key={n.node}>
                  <div className="line">
                    <h2>{n.node}</h2>
                    <Radio />
                  </div>
                  <small>
                    {n.version
                      ? "fnn " + n.version + " · " + n.peers + " peers"
                      : "Offline or incompatible"}
                  </small>
                  {n.channels.map((c, i) => (
                    <div key={i} className="entry">
                      <div className="mono">
                        CH {i + 1} · {c.state}
                      </div>
                      <strong>
                        {c.spendable} {c.asset}
                      </strong>
                      <div>spendable</div>
                      <small>
                        Local {c.local} · Remote {c.remote}
                        <br />
                        Incoming holds {c.incoming} {c.asset} · Outgoing holds{" "}
                        {c.outgoing} {c.asset}
                      </small>
                    </div>
                  ))}
                </section>
              ))}
            </div>
            <section className="card">
              <h2>Recent RPC actions</h2>
              <small>Local process · newest first · read calls omitted</small>
              {!history.length && <p>No actions yet.</p>}
              {history.map((h, i) => (
                <div className="line entry" key={i}>
                  <small>
                    {new Date(h.at).toLocaleTimeString()} · {h.node}
                  </small>
                  <code>{h.method}</code>
                  <b>
                    {h.ok ? "OK" : "Error"} · {h.ms} ms
                  </b>
                </div>
              ))}
            </section>
          </>
        )}
      </Live>
    </>
  );
}
