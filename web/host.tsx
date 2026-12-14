import { useState, useEffect, useRef } from "react";
import {
  Camera,
  CheckCircle2,
  ScanLine,
  AlertCircle,
  Radio,
} from "lucide-react";
import jsQR from "jsqr";
import type { panel } from "../fiber.ts";
import {
  api,
  Confirm,
  CopyButton,
  Heading,
  Ledger,
  link,
  Live,
  useAction,
  when,
  type Roster,
} from "./ui.tsx";

type Props = { data: Roster; auth: string; refresh: () => void };
export function Dashboard({
  data: { event: e, guests, ledger, door },
  auth,
  refresh,
}: Props) {
  const { run, error, busy } = useAction();
  const now = Date.now(),
    until = e.auto_close ?? e.cutoff;
  const stats = {
    Tickets: guests.length,
    Interested: e.interested,
    Locked: guests.filter((g) => g.status === "Locked").length,
    "Checked in": guests.filter((g) => g.checked).length,
    "Door refunds": guests.filter((g) => g.status === "Refunded" && g.checked)
      .length,
    Withdrawn: guests.filter((g) => g.status === "Withdrawn" || g.withdrawn)
      .length,
    "Other refunds": guests.filter(
      (g) => g.status === "Refunded" && !g.checked && !g.withdrawn,
    ).length,
    Expired: guests.filter((g) => g.status === "Expired").length,
    Forfeited: guests.filter((g) => g.status === "Forfeited").length,
  };
  const scanner = link("door/" + e.id + "/" + door);
  const url = link("event/" + e.id);
  return (
    <>
      <Heading
        tag={e.closed ? "Event closed" : "Organiser dashboard"}
        title={e.title}
      >
        <p>
          {when(e.start)} · {e.venue} · {e.capacity} seats
        </p>
      </Heading>
      <div className="buttons">
        <a className="button" href={scanner} target="_blank" rel="noopener">
          <ScanLine /> Door scanner
        </a>
        <CopyButton text={scanner} label="Copy door link" />
        <CopyButton text={url} label="Copy RSVP link" />
        <a className="sub" href={url} target="_blank" rel="noopener">
          RSVP page
        </a>
        <CopyButton text={location.href} label="Private dashboard link" />
      </div>
      <p className="hint">
        Save your private dashboard link. Share the door link only with staff
        and the RSVP link with guests.
      </p>
      <div className="stats">
        {Object.entries(stats).map(([name, value]) => (
          <div key={name}>
            <div className="mono">{name}</div>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <section className="line card">
        <div>
          <h2>{e.fund}</h2>
          <p>
            {stats.Forfeited * e.deposit} CKB collected on hub · {e.deposit} CKB
            per no-show
          </p>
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
        {!e.closed && now < until && (
          <Confirm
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
            {e.closed >= e.cutoff
              ? "Closed after cutoff · No new forfeits"
              : "Closed"}
          </b>
        )}
      </section>
      {error}
      <Ledger rows={ledger} />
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
        read();
      } catch {
        if (!cancelled) set("Camera unavailable. Search by alias below.");
      }
    }
    start();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <video
          width="480"
          height="480"
          ref={video}
          playsInline
          muted
          aria-label="Ticket camera"
        />
      )}
      <button className="sub" onClick={stop}>
        Stop camera
      </button>
    </>
  );
}
export function Door({ data: { event: e, guests }, auth, refresh }: Props) {
  const [query, setQuery] = useState(""),
    [camera, setCamera] = useState(false),
    [last, setLast] = useState(""),
    [duplicate, setDuplicate] = useState(false);
  const recent = useRef(new Map<string, number>());
  const pending = useRef(false);
  const { run, error, busy } = useAction();
  const guest = guests.find((g) => g.qr === last);
  function check(qr: string) {
    const now = Date.now();
    if (pending.current || (recent.current.get(qr) ?? 0) > now) return;
    for (const [key, until] of recent.current)
      if (until <= now) recent.current.delete(key);
    recent.current.set(qr, now + 2000);
    pending.current = true;
    setLast("");
    run(async () => {
      try {
        const response = await api("events/" + e.id + "/check", auth, { qr });
        setDuplicate(response.duplicate);
        setLast(qr);
        refresh();
        navigator.vibrate?.(response.duplicate ? [50, 60, 50] : 80);
      } finally {
        pending.current = false;
      }
    });
  }
  return (
    <section className="narrow stack">
      <Heading tag="Door scanner" title={e.title} />
      {e.closed ? (
        <p>Check-in has ended.</p>
      ) : camera ? (
        <CameraView scan={check} stop={() => setCamera(false)} />
      ) : (
        <button
          disabled={busy}
          onClick={() => {
            setCamera(true);
            setLast("");
          }}
        >
          <Camera /> Scan a ticket
        </button>
      )}
      {error ? (
        <div className="scan failure">{error}</div>
      ) : (
        guest && (
          <div
            role="status"
            className={duplicate ? "scan duplicate" : "scan success"}
          >
            {duplicate ? <AlertCircle /> : <CheckCircle2 />}
            <b>{guest.name}</b> {duplicate ? "Already checked in · " : ""}
            {guest.status === "Refunded" && guest.checked
              ? "Refunded in " + (guest.finished! - guest.checked) + " ms"
              : guest.checked
                ? "Checked in · " + guest.status
                : "Ticket read · verifying…"}
          </div>
        )
      )}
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
      <div className="card">
        {!guests.length && <p>No reservations yet.</p>}
        {guests
          .filter((g) =>
            g.name.toLowerCase().includes(query.trim().toLowerCase()),
          )
          .map((g) => (
            <div className="line entry" key={g.qr}>
              <div>
                <b>{g.name}</b>
                <small>
                  {g.status} · {g.qr.slice(-5)}
                </small>
              </div>
              {g.status === "Locked" && !e.closed && (
                <button disabled={busy} onClick={() => check(g.qr)}>
                  Check in
                </button>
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
      <Heading title="Node panel" tag="Fiber testnet">
        <p>Live CKB channels · Spendable balance excludes outgoing holds.</p>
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
                      <strong>{c.spendable} CKB</strong>
                      <div>spendable</div>
                      <small>
                        Local {c.local} · Remote {c.remote}
                        <br />
                        Incoming holds {c.incoming} CKB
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
