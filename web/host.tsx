import { EventReport } from "./report.tsx";
import {
  fingerprint,
  formatDoorError,
  useDoor,
  type DoorNetwork,
  type Outcome,
} from "./door.ts";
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
  Note,
  prose,
  network,
  networkLabel,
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
import {
  demoLabel,
  localeTag,
  moneyLabel,
  releaseLabel,
  statusLabel,
  useI18n,
  type DictKey,
} from "./i18n.ts";

type Props = { data: Roster; auth: string; refresh: () => void };
function Share({ url, staff = false }: { url: string; staff?: boolean }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = t(staff ? "share.doorQr" : "share.rsvpQr");
  return (
    <>
      <button className="sub" onClick={() => dialog.current?.showModal()}>
        {title}
      </button>
      <dialog className="share" ref={dialog} aria-label={title}>
        <h2>{title}</h2>
        <p>{t(staff ? "share.staffDesc" : "share.guestDesc")}</p>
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
            label={t(staff ? "share.copyDoorLink" : "share.copyRsvpLink")}
          />
          <button>{t("common.done")}</button>
        </form>
      </dialog>
    </>
  );
}

function GuestList({ guests, event }: Pick<Roster, "event" | "guests">) {
  const { t, lang } = useI18n();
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
          {t("guests.title", { shown: filtered.length, total: guests.length })}
        </h2>
        <a
          className="sub"
          download="showup-roster.csv"
          href={
            "data:text/csv;charset=utf-8," +
            encodeURIComponent(
              rosterCsv(filtered, event, network === "Simulated Fiber"),
            )
          }
        >
          {t("guests.exportCsv")}
        </a>
      </div>
      <div className="pair">
        <label>
          {t("guests.search")}
          <input
            type="search"
            value={query}
            onChange={(ev) => search(ev.target.value)}
            placeholder={t("guests.searchPlaceholder")}
          />
        </label>
        <label>
          {t("guests.status")}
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
              <option key={name} value={name}>
                {statusLabel(name, lang)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!filtered.length && <p>{t("guests.none")}</p>}
      {filtered.map((g) => (
        <div key={g.qr} className="entry">
          <div className="line">
            <b>{g.name}</b>
            <span>
              {statusLabel(g.status, lang)}
              {g.status === "Refunded" &&
                " · " + releaseLabel(releaseReason(g), lang)}
            </span>
          </div>
          <Note>
            {[
              g.locked && t("guests.lockedAt", { when: when(g.locked, lang) }),
              g.checked &&
                t("guests.checkedAt", { when: when(g.checked, lang) }),
              g.finished &&
                t("guests.finishedAt", { when: when(g.finished, lang) }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </Note>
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
  const { t, lang } = useI18n();
  const { run, error, busy } = useAction();
  const now = Date.now(),
    until = e.auto_close ?? e.cutoff;
  const [all, showAll] = useState(false);
  const [invoice, setInvoice] = useState("");
  const simulated = network === "Simulated Fiber";
  const scanner = link("door/" + e.id + "/" + door);
  const url = link("event/" + e.id);
  const noShows = t(
    stats.Forfeited === 1 ? "dash.noShowSingular" : "dash.noShowPlural",
    { count: stats.Forfeited },
  );
  return (
    <>
      <Heading
        tag={t(e.closed ? "dash.tagClosed" : "dash.tagOpen")}
        title={demoLabel(e.id, e.title, lang)}
      >
        <p>
          {prose(
            t("dash.meta", {
              when: when(e.start, lang),
              tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
              venue: demoLabel(e.id, e.venue, lang),
              capacity: e.capacity,
            }),
            lang,
          )}
          {e.asset === "tUSD" &&
            prose(
              t(simulated ? "dash.metaTusdSim" : "dash.metaTusdLive"),
              lang,
            )}
        </p>
      </Heading>
      <Quorum e={e} />
      <div className="stats">
        {Object.entries(money).map(([name, value]) => (
          <div key={name}>
            <div className="mono">{moneyLabel(name, lang)}</div>
            <strong>
              {value} <span>{e.asset}</span>
            </strong>
            {name === "Released" && (
              <Note>
                {t("dash.releasedBreakdown", {
                  door: stats["Door refunds"] * e.deposit,
                  withdrawal: stats["Withdrawal refunds"] * e.deposit,
                })}
                {!!stats["Quorum releases"] &&
                  t("dash.releasedQuorum", {
                    quorum: stats["Quorum releases"] * e.deposit,
                  })}
                {!!stats["Other refunds"] &&
                  t("dash.releasedOther", {
                    other: stats["Other refunds"] * e.deposit,
                  })}
              </Note>
            )}
          </div>
        ))}
      </div>
      <div className="metrics">
        <div>
          <h2>
            {t(e.closed ? "dash.seatsUsed" : "dash.seats", {
              count: e.count,
              capacity: e.capacity,
            })}
          </h2>
          <Note>
            {t("dash.seatsSummary", {
              tickets: stats.Tickets,
              interested: stats.Interested,
              locked: stats.Locked,
            })}
          </Note>
        </div>
        <div>
          <h2>
            {t("dash.checkedInHeading", {
              checked: stats["Checked in"],
              count: e.count,
            })}
          </h2>
          <Note>
            {t("dash.releasesSummary", {
              door: stats["Door refunds"],
              withdrawal: stats["Withdrawal refunds"],
              other: stats["Other refunds"],
            })}
            {!!e.quorum &&
              t("dash.quorumReleases", { quorum: stats["Quorum releases"] })}
          </Note>
        </div>
        <div>
          <h2>{t("dash.outcomes")}</h2>
          <Note>
            {t("dash.outcomesSummary", {
              forfeited: stats.Forfeited,
              withdrawn: stats.Withdrawn,
              expired: stats.Expired,
              pending: stats.Pending,
            })}
          </Note>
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
          <summary>{t("dash.fiberActivity")}</summary>
          <Note>{t("dash.activityHint")}</Note>
          <div className="calls">
            {!activity?.length && <p>{t("dash.activityEmpty")}</p>}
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
                  {new Date(a.at).toLocaleTimeString(localeTag(lang), {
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
                  {network === "Simulated Fiber"
                    ? t("dash.simTag")
                    : t("dash.msTag", { ms: a.ms })}
                  {a.fee !== null &&
                    t("dash.payerFee", { fee: formatAsset(a.fee, e.asset) })}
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
              {all
                ? t("dash.showLatestFive")
                : t("dash.showAll", { n: activity.length })}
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
          <ScanLine /> {t("dash.doorScanner")}
        </a>
        {!disk && <Share key={scanner} url={scanner} staff />}
        {!disk && <Share url={url} />}
        <a
          className="sub"
          href={url}
          target={disk ? "_self" : "_blank"}
          rel="noopener"
        >
          {t("dash.rsvpPage")}
        </a>
        {!disk && (
          <CopyButton text={location.href} label={t("dash.privateLink")} />
        )}
      </div>
      <details>
        <summary>{t("dash.staffAccess")}</summary>
        <Confirm
          label={t("dash.rotateDoor")}
          disabled={busy}
          detail={t("dash.rotateDoorDetail")}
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
      {!disk && <p className="hint">{t("dash.privacyHint")}</p>}
      <section className="line card">
        <div>
          <h2>{demoLabel(e.id, e.fund, lang)}</h2>
          <p>
            <b>
              {t("dash.collectedOnHub", {
                amount: money.Forfeited,
                asset: e.asset,
              })}
            </b>{" "}
            ·{" "}
            {e.payout
              ? t("dash.payoutRecorded")
              : money.Forfeited
                ? t("dash.owedAmount", {
                    amount: money.Forfeited,
                    asset: e.asset,
                  })
                : t("dash.nothingOwed")}
          </p>
          <Note>
            {t("dash.forfeitBreakdown", {
              noShows,
              deposit: e.deposit,
              asset: e.asset,
              fees:
                payerFees === null
                  ? t("dash.feesUnknown")
                  : formatAsset(payerFees, e.asset),
            })}
          </Note>
          {e.payout ? (
            <PayoutRecord event={e} />
          ) : (
            <>
              {!simulated && money.Forfeited > 0 && (
                <Note>{t("dash.payManually")}</Note>
              )}
              {(disk || location.protocol === "http:") &&
                e.closed &&
                money.Forfeited > 0 &&
                ledger.every((r) =>
                  ["Refunded", "Forfeited", "Expired", "Withdrawn"].includes(
                    r.status,
                  ),
                ) && (
                  <div className="payout">
                    {!simulated && (
                      <>
                        <label>
                          {t("dash.beneficiaryInvoice")}
                          <textarea
                            value={invoice}
                            onChange={(ev) => setInvoice(ev.target.value)}
                            placeholder="fibt…"
                            spellCheck={false}
                            autoComplete="off"
                          />
                        </label>
                        <Note>
                          {t("dash.beneficiaryHint", {
                            amount: money.Forfeited,
                            asset: e.asset,
                          })}
                        </Note>
                      </>
                    )}
                    <Confirm
                      step="payout"
                      label={t("dash.recordPayout")}
                      destructive={false}
                      disabled={busy || (!simulated && !invoice.trim())}
                      detail={t(
                        simulated
                          ? "dash.recordPayoutSim"
                          : "dash.recordPayoutLive",
                      )}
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
            <Note>
              {t("dash.closeInfo", {
                end: when(e.end, lang),
                policy: e.auto_close
                  ? t("terms.autoCloseAt", { when: when(e.auto_close, lang) })
                  : t("terms.manualCloseOnly"),
                cutoff: when(e.cutoff, lang),
                minutes: Math.max(0, Math.ceil((until - now) / 60000)),
                untilKind: t(
                  e.auto_close ? "dash.untilAutoClose" : "dash.untilCutoff",
                ),
              })}
            </Note>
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
              {t("dash.advanceEnd")}
            </button>
          )}
        {!e.closed && now < until && (
          <Confirm
            step="close"
            label={t("dash.closeEvent")}
            disabled={busy || now < e.end}
            detail={t("dash.closeEventDetail", {
              locked: stats.Locked,
              fund: demoLabel(e.id, e.fund, lang),
            })}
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
              ? t("dash.statusCancelled")
              : e.closed >= e.cutoff
                ? t("dash.statusClosedCutoff")
                : t("dash.statusClosed")}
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
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null),
    callback = useRef(scan);
  const [unavailable, setUnavailable] = useState(false);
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
        if (!cancelled) setUnavailable(true);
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
      {unavailable ? (
        <p role="alert">{t("camera.unavailable")}</p>
      ) : (
        <div className="viewfinder">
          <video
            width="480"
            height="480"
            ref={video}
            playsInline
            muted
            aria-label={t("camera.ariaLabel")}
          />
        </div>
      )}
      <button className="sub" onClick={stop}>
        {t("camera.stop")}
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

const doorNetKey: Record<DoorNetwork, DictKey> = {
  Connecting: "door.netConnecting",
  Online: "door.netOnline",
  Degraded: "door.netDegraded",
  Offline: "door.netOffline",
};

export function Door({ id, auth }: { id: string; auth: string }) {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState(""),
    [camera, setCamera] = useState(false),
    [filter, setFilter] = useState("Pending"),
    [result, show] = useState<Outcome>(),
    [flash, setFlash] = useState(false);
  const sound = useDoorSound();
  const recent = useRef(new Map<string, number>());
  const { roster, pending, log, blocked, denied, network: net, enqueue, retry } =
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
        {t("door.accessDenied")}
        {denied.length > 0 && (
          <>
            {lang === "zh" ? "" : " "}
            {t("door.revokedQueued", {
              count: denied.length,
              names: denied
                .map(
                  (d) =>
                    d.alias ??
                    t("door.unknownTicketPrefix", {
                      prefix: d.hash.slice(0, 8),
                    }),
                )
                .join(", "),
            })}
          </>
        )}
        {blocked && " " + t("door.queueUnavailable")}
      </p>
    );
  if (!roster)
    return (
      <p role="status">
        {t("door.waitingRoster", {
          net: t(doorNetKey[net]),
          count: pending.length,
        })}
        <button className="sub" onClick={() => retry.current()}>
          {t("door.retryNow")}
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
      <Heading tag={t("door.tag")} title={demoLabel(e.id, e.title, lang)} />
      <Quorum e={e} />
      <div className="attendance line">
        <b>
          {t("door.checkedInCount", {
            checked: stats["Checked in"],
            count: e.count,
          })}
          {pending.length > 0 &&
            t("door.queuedSuffix", { count: pending.length })}
        </b>
        <button
          className="sub"
          aria-pressed={sound.muted}
          onClick={sound.toggle}
        >
          {t(sound.muted ? "door.enableSound" : "door.mute")}
        </button>
        <small
          className={
            "connectivity " +
            (net === "Online" && !blocked && !pending.length
              ? "ready"
              : "duplicate")
          }
        >
          {disk ? t("door.onDevice") : t(doorNetKey[net])}
          {blocked
            ? t("door.scansNotSaved")
            : pending.length
              ? t("door.queuedSuffix", { count: pending.length })
              : ""}
        </small>
        <progress
          aria-label={t("door.attendanceLabel")}
          value={stats["Checked in"]}
          max={e.count || 1}
        />
      </div>
      {blocked && <p role="alert">{t("door.storageBlocked")}</p>}
      {pending.length > 0 && (
        <aside className="card stack duplicate">
          <b>{t("door.queuedTitle")}</b>
          <span>{t("door.queuedHint")}</span>
          {pending.map((s) => (
            <div className="line" key={s.hash}>
              <b>{byHash.get(s.hash)?.name ?? t("door.unknownTicket")}</b>
              <time>{new Date(s.at).toLocaleTimeString(localeTag(lang))}</time>
            </div>
          ))}
          <button className="sub" onClick={() => retry.current()}>
            {t("door.retryNow")}
          </button>
        </aside>
      )}
      {e.closed ? (
        <p>{t("door.checkinEnded")}</p>
      ) : e.quorum && e.quorum_count === null ? (
        <p>
          {t("door.quorumWaiting", {
            time: quorumTime(e.start - Date.now(), lang),
          })}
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
          <Camera /> {t("door.scanTicket")}
        </button>
      )}
      {result && (result.cue !== "queued" || flash) && (
        <div
          role="status"
          className={"scan " + result.cue + (flash ? " overlay" : "")}
        >
          {result.cue === "success" ? <CheckCircle2 /> : <AlertCircle />}
          <strong>
            {guest?.name ??
              t(result.error ? "door.scanAgain" : "door.ticketRead")}
          </strong>
          <b>
            {result.error
              ? formatDoorError(result.error, lang)
              : result.cue === "queued"
                ? t("door.queuedTitle")
                : result.cue === "duplicate"
                  ? t("door.alreadyCheckedIn")
                  : statusLabel("Checked in", lang)}
          </b>
          {result.cue === "queued" && <span>{t("door.keepTabSync")}</span>}
          {!result.error && result.cue !== "queued" && (
            <span>
              {guest?.status === "Refunded" && guest.checked
                ? t("door.refundedIn", {
                    ms: guest.finished! - guest.checked,
                    deposit: e.deposit,
                    asset: e.asset,
                  })
                : t("door.releasePending")}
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
        <summary>{t("door.lastScans", { count: log.length })}</summary>
        {!log.length && <small>{t("door.lastScansEmpty")}</small>}
        {log.map((s, i) => {
          const g = byHash.get(s.hash);
          return (
            <div className="entry" key={i}>
              <b>
                {g?.name ?? t("door.unknownTicket")} ·{" "}
                {s.error
                  ? formatDoorError(s.error, lang)
                  : s.cue === "duplicate"
                    ? t("door.alreadyCheckedIn")
                    : g?.checked && g.status === "Refunded"
                      ? t("money.Released")
                      : t("door.releasePending")}
              </b>
              <small>
                {new Date(s.at).toLocaleTimeString(localeTag(lang))} ·{" "}
                {t("door.msToDecision", { ms: s.ms })}
              </small>
            </div>
          );
        })}
      </details>
      <search>
        <label>
          {t("door.findGuest")}
          <input
            type="search"
            placeholder={t("door.findGuestPlaceholder")}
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
            {statusLabel(name, lang)}
          </button>
        ))}
      </div>
      <div className="card">
        {!matches.length && <p>{t("guests.none")}</p>}
        {matches.map((g) => (
          <div className="line entry" key={g.qr}>
            <div>
              <b>{g.name}</b>
              <small>
                {statusLabel(g.status, lang)} · {g.qr.slice(-5)}
              </small>
            </div>
            {g.status === "Locked" &&
              !e.closed &&
              (!e.quorum || e.quorum_count !== null) && (
                <Confirm
                  disabled={blocked}
                  step={g.name === "Alice" ? "alice" : undefined}
                  label={t("door.checkIn")}
                  detail={t("door.checkInDetail", {
                    name: g.name,
                    deposit: e.deposit,
                    asset: e.asset,
                  })}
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
  const { t, lang } = useI18n();
  return (
    <>
      <Heading title={t("nodes.title")} tag={networkLabel(lang)}>
        <p>
          {t(
            network === "Simulated Fiber"
              ? "nodes.subtitleSim"
              : "nodes.subtitleLive",
          )}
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
                      ? t("nodes.versionPeers", {
                          version: n.version,
                          peers: n.peers,
                        })
                      : t("nodes.offline")}
                  </small>
                  {n.channels.map((c, i) => (
                    <div key={i} className="entry">
                      <div className="mono">
                        {t("nodes.channelHeader", {
                          n: i + 1,
                          state: c.state,
                        })}
                      </div>
                      <strong>
                        {c.spendable} {c.asset}
                      </strong>
                      <div>{t("nodes.spendable")}</div>
                      <small>
                        {t("nodes.localRemote", {
                          local: c.local,
                          remote: c.remote,
                        })}
                        <br />
                        {t("nodes.holds", {
                          incoming: c.incoming,
                          outgoing: c.outgoing,
                          asset: c.asset,
                        })}
                      </small>
                    </div>
                  ))}
                </section>
              ))}
            </div>
            <section className="card">
              <h2>{t("nodes.recentRpc")}</h2>
              <small>{t("nodes.recentRpcHint")}</small>
              {!history.length && <p>{t("nodes.noActions")}</p>}
              {history.map((h, i) => (
                <div className="line entry" key={i}>
                  <small>
                    {new Date(h.at).toLocaleTimeString(localeTag(lang))} ·{" "}
                    {h.node}
                  </small>
                  <code>{h.method}</code>
                  <b>
                    {t(h.ok ? "common.ok" : "common.error")} · {h.ms} ms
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
