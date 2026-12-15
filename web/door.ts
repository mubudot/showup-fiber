import { useEffect, useRef, useState, useEffectEvent } from "react";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  AccessDenied,
  RequestRejected,
  api,
  disk,
  type Roster,
} from "./ui.tsx";
import { t, translateBackendMessage, type Lang } from "./i18n.ts";

export const fingerprint = (value: string) =>
  bytesToHex(sha256(utf8ToBytes(value)));
type Scan = { hash: string; at: number };
export type DoorError =
  | { code: "invoiceQr" }
  | { code: "scanNotSaved" }
  | { code: "unknownTicket" }
  | { code: "eventClosed" }
  | { code: "linkRevoked" }
  | { code: "rejected"; detail: string };
export type Outcome = Scan & {
  cue: "queued" | "success" | "duplicate" | "failure";
  error?: DoorError;
  ms: number;
};
export type DeniedItem = { hash: string; alias?: string };
export type DoorNetwork = "Connecting" | "Online" | "Degraded" | "Offline";

export function formatDoorError(error: DoorError, lang: Lang): string {
  switch (error.code) {
    case "invoiceQr":
      return t("door.errInvoiceQr", undefined, lang);
    case "scanNotSaved":
      return t("door.errScanNotSaved", undefined, lang);
    case "unknownTicket":
      return t("door.errUnknownTicket", undefined, lang);
    case "eventClosed":
      return t("door.errEventClosed", undefined, lang);
    case "linkRevoked":
      return t("door.errLinkRevoked", undefined, lang);
    case "rejected":
      return t(
        "door.errRejected",
        { detail: translateBackendMessage(error.detail, lang) },
        lang,
      );
  }
}

// The scoped roster supplies the QR again after reconnect. Never store a
// reusable ticket, guest name or door credential in the write-ahead queue.
function openQueue(key: string) {
  let scans: Scan[] = [];
  let blocked = false;
  if (!disk) {
    try {
      const data = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (
        !Array.isArray(data) ||
        !data.every(
          (s) => /^[a-f0-9]{64}$/.test(s.hash) && Number.isSafeInteger(s.at),
        )
      )
        throw Error();
      scans = data;
      sessionStorage.setItem(key, JSON.stringify(scans));
      if (!scans.length) sessionStorage.removeItem(key);
    } catch {
      blocked = true;
    }
  }
  return {
    scans,
    blocked,
    save(next: Scan[]) {
      if (!disk) {
        if (next.length) sessionStorage.setItem(key, JSON.stringify(next));
        else sessionStorage.removeItem(key);
      }
      this.scans = next;
    },
  };
}

export function useDoor(
  id: string,
  auth: string,
  report: (result: Outcome) => void,
) {
  const [queue] = useState(() =>
    openQueue("showup:door:" + id + ":" + fingerprint(auth)),
  );
  const [pending, setPending] = useState(queue.scans);
  const [blocked, block] = useState(queue.blocked);
  const [roster, setRoster] = useState<Roster>();
  const [denied, deny] = useState<DeniedItem[]>();
  const [network, setNetwork] = useState<DoorNetwork>("Connecting");
  const [log, setLog] = useState<Outcome[]>([]);
  const retry = useRef((_manual = true) => {});
  const feedback = useEffectEvent(report);
  const warned = useRef(new WeakSet<Scan>());
  const online = () => disk || navigator.onLine;

  function enqueue(qr: string) {
    const scan = { hash: fingerprint(qr), at: Date.now() };
    if (/^fib[tdm]1/i.test(qr) && qr.length !== 32) {
      report({
        ...scan,
        cue: "failure",
        error: { code: "invoiceQr" },
        ms: 0,
      });
      return;
    }
    if (queue.scans.some((s) => s.hash === scan.hash)) return;
    try {
      if (blocked) throw Error();
      queue.save([...queue.scans, scan]);
      setPending(queue.scans);
    } catch {
      block(true);
      report({
        ...scan,
        cue: "failure",
        error: { code: "scanNotSaved" },
        ms: 0,
      });
      return;
    }
    if (!online() || network === "Degraded" || queue.scans.length > 1) {
      warned.current.add(scan);
      report({ ...scan, cue: "queued", ms: 0 });
    }
    retry.current(false);
  }

  useEffect(() => {
    let stopped = false,
      running = false,
      again = false;
    let timer: number;
    let aliases = new Map<string, string>();
    let force = false;
    function retryPoll(manual = false) {
      force ||= manual;
      void poll();
    }
    const base = "events/" + id;
    function finish(scan: Scan, cue: Outcome["cue"], error?: DoorError) {
      const result = {
        ...scan,
        cue,
        error,
        ms: Math.max(0, Date.now() - scan.at),
      };
      // One atomic replacement. A failed removal leaves the original item
      // retryable, even if the server already committed the check-in.
      try {
        queue.save(queue.scans.slice(1));
      } catch {
        block(true);
        throw Error("queue_storage_unavailable");
      }
      setPending(queue.scans);
      setLog((rows) => [result, ...rows].slice(0, 10));
      feedback(result);
    }
    async function poll() {
      clearTimeout(timer);
      if (stopped) return;
      if (!force && !online()) {
        setNetwork("Offline");
        return;
      }
      if (running) {
        again = true;
        return;
      }
      if (document.hidden && !queue.scans.length) return;
      const manual = force;
      force = false;
      running = true;
      again = false;
      const batch = queue.scans;
      const started = performance.now();
      const slow = window.setTimeout(
        () => setNetwork(online() ? "Degraded" : "Offline"),
        2000,
      );
      try {
        const data: Roster = await api(
          base + "/roster",
          auth,
          undefined,
          AbortSignal.timeout(8000),
        );
        if (stopped) return;
        if (data.event.id !== id || !Array.isArray(data.guests)) throw Error();
        setRoster(data);
        const byHash = new Map(data.guests.map((g) => [fingerprint(g.qr), g]));
        aliases = new Map(Array.from(byHash, ([hash, g]) => [hash, g.name]));
        for (const scan of batch) {
          if (stopped || (!manual && !online())) break;
          const g = byHash.get(scan.hash);
          if (!g) {
            finish(scan, "failure", { code: "unknownTicket" });
            continue;
          }
          if (g.checked !== null) {
            finish(scan, "duplicate");
            continue;
          }
          if (data.event.closed) {
            finish(scan, "failure", { code: "eventClosed" });
            continue;
          }
          try {
            const ack = await api(
              base + "/check",
              auth,
              { qr: g.qr },
              AbortSignal.timeout(8000),
            );
            if (stopped) return;
            if (
              !Number.isSafeInteger(ack.checked) ||
              typeof ack.duplicate !== "boolean"
            )
              throw Error();
            finish(scan, ack.duplicate ? "duplicate" : "success");
            again = true;
          } catch (err) {
            if (stopped) return;
            if (!(err instanceof RequestRejected)) throw err;
            finish(scan, "failure", { code: "rejected", detail: err.message });
          }
        }
        // A successful explicit retry must also refresh the roster after
        // the last acknowledgement, even with a stale offline signal.
        if (manual && again && !online()) force = true;
        setNetwork(
          !online() && !manual
            ? "Offline"
            : performance.now() - started > 2000
              ? "Degraded"
              : "Online",
        );
      } catch (err) {
        if (stopped) return;
        if (err instanceof AccessDenied) {
          stopped = true;
          deny(
            queue.scans.map((s) => ({
              hash: s.hash,
              alias: aliases.get(s.hash),
            })),
          );
          aliases.clear();
          setRoster(undefined);
          try {
            for (const scan of queue.scans)
              finish(scan, "failure", { code: "linkRevoked" });
          } catch {
            block(true);
          }
          return;
        }
        again = false;
        setNetwork(online() ? "Degraded" : "Offline");
        const scan = queue.scans[0];
        if (scan && !warned.current.has(scan)) {
          warned.current.add(scan);
          feedback({ ...scan, cue: "queued", ms: 0 });
        }
      } finally {
        clearTimeout(slow);
        running = false;
        if (!stopped) timer = window.setTimeout(poll, again || force ? 0 : 800);
      }
    }
    retry.current = (manual = true) => retryPoll(manual);
    window.addEventListener("online", poll);
    window.addEventListener("offline", poll);
    document.addEventListener("visibilitychange", poll);
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", poll);
      window.removeEventListener("offline", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [id, auth, queue]);
  useEffect(() => {
    if (!pending.length) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending.length]);
  return { roster, pending, log, blocked, denied, network, enqueue, retry };
}
