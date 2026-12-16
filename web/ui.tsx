import { AnchorRow } from "./anchor.tsx";
import { formatAsset } from "./format.ts";
import {
  formatContinuity,
  rememberHead,
  type ContinuityInfo,
} from "./continuity.ts";
import {
  getLang,
  demoLabel,
  en,
  localeTag,
  statusLabel,
  t,
  translateBackendMessage,
  useI18n,
  useLang,
  type DictKey,
  type Lang,
} from "./i18n.ts";
import {
  receiptMatches,
  verifyLedger,
  LedgerError,
  anchor,
  ContinuityError,
} from "../verify-ledger.ts";
import { Children, useEffect, useId, useRef, useState, type ReactNode } from "react";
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
export function networkLabel(lang: Lang = getLang()) {
  return t(
    network === "Simulated Fiber" ? "nav.simulatedFiber" : "nav.fiberTestnet",
    undefined,
    lang,
  );
}
export const hour = 3600000;
export const date = (ts: number, lang: Lang = getLang()) =>
  new Date(ts).toLocaleDateString(localeTag(lang), {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
export const time = (ts: number, lang: Lang = getLang()) =>
  new Date(ts).toLocaleTimeString(localeTag(lang), {
    hour: "numeric",
    minute: "2-digit",
  });
// ICU sometimes splits 在线, 额度 and 手续费. Protect these compounds,
// dates and quantities before segmenting the remaining prose. No joining
// characters enter copied text or the underlying data.
const zhWords =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh", { granularity: "word" })
    : null;
const units =
  /(?:\d+月\d+日周[一二三四五六日] · \d+:\d+|\+?\d+(?:\.\d+)? (?:测试网 CKB|CKB|tUSD|个名额|分钟|小时|人|位|天|秒)|(?:签到|退出|其他|未成团)退回 \d+|在线|手续费|额度|链上|工作坊基金|直连钱包|Alice 钱包)/;
const fallback =
  /检查点文件|标签页|按序号|核验|签名者|签名|实际到场情况|主动退出|同样|全额退回|扣除|归入|随后手动拨付|结算|使用|恢复|另一次|观测区间值|支付成功|锁定时已预扣|两笔冻结|均被取消|活动|支付手续费|押金|账单|仍为|枢纽|自动|确认/;
const groups = new RegExp(
  "(" + units.source + (zhWords ? "" : "|" + fallback.source) + ")",
);

export function prose(text: string, lang: Lang) {
  if (lang !== "zh") return text;
  const phrase = (word: string, key: number) => (
    <span className="phrase" key={key}>
      {word}
    </span>
  );
  return text.split(groups).map((part, i) => {
    if (i % 2) return phrase(part, i);
    if (!zhWords) return part;
    return Array.from(
      zhWords.segment(part),
      ({ segment, index, isWordLike }) =>
        isWordLike && /\p{Script=Han}{2}/u.test(segment)
          ? phrase(segment, index)
          : segment,
    );
  });
}

export function Note({ children }: { children: ReactNode }) {
  const lang = useLang();
  if (lang !== "zh") return <small>{children}</small>;
  return (
    <small>
      {Children.map(children, (child) =>
        typeof child === "string" ? prose(child, lang) : child,
      )}
    </small>
  );
}

export const when = (ts: number, lang: Lang = getLang()) =>
  Number.isFinite(ts)
    ? date(ts, lang) + " · " + time(ts, lang)
    : t("common.timeToCome", undefined, lang);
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
    throw Error(t("common.diskSimOnly", undefined, "en"));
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
type ActionError =
  | { kind: "key"; key: DictKey; params?: Record<string, string | number> }
  | { kind: "continuity"; detail: string }
  | { kind: "raw"; message: string };
export class LocalizedError extends Error {
  detail: ActionError;
  constructor(detail: ActionError) {
    super(
      detail.kind === "key"
        ? t(detail.key, detail.params, "en")
        : detail.kind === "continuity"
          ? t("ledger.historyWarning", { detail: detail.detail }, "en")
          : detail.message,
    );
    this.detail = detail;
  }
}
export function useAction() {
  const { t, lang, tBackend } = useI18n();
  const [error, setError] = useState<ActionError | null>(null),
    [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (e instanceof LocalizedError) setError(e.detail);
      else setError({ kind: "raw", message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  const rendered = !error
    ? ""
    : error.kind === "key"
      ? t(error.key, error.params)
      : error.kind === "continuity"
        ? t("ledger.historyWarning", {
            detail: translateBackendMessage(error.detail, lang),
          })
        : tBackend(error.message);
  return { run, busy, error: rendered && <p role="alert">{rendered}</p> };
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
  const { t, tBackend } = useI18n();
  const [data, set] = useState<T>(),
    [error, fail] = useState<{ doorDenied?: boolean; raw: string } | null>(
      null,
    ),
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
          fail(null);
        }
      } catch (e) {
        if (!done && e instanceof AccessDenied) {
          set(undefined);
          fail(
            path.endsWith("/roster")
              ? { doorDenied: true, raw: "" }
              : { raw: e.message },
          );
          return;
        }
        if (!done) fail({ raw: (e as Error).message });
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
  const errorText = error
    ? error.doorDenied
      ? t("door.accessDenied")
      : tBackend(error.raw)
    : "";
  return (
    <>
      {errorText && <p role="alert">{errorText}</p>}
      {data
        ? children(data, () => change((v) => v + 1))
        : !errorText && <p role="status">{t("common.loading")}</p>}
    </>
  );
}
export function CopyButton({
  text,
  label,
}: {
  text: string;
  label?: string;
}) {
  const { t } = useI18n();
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
          prompt(t("common.copyPrompt"), text);
        }
      }}
    >
      {done ? <Check /> : <Copy />}
      {done ? t("common.copied") : (label ?? t("common.copy"))}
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
  const { t } = useI18n();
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
        <h1>{t("common.confirmHeading", { label })}</h1>
        <p>{detail}</p>
        <form method="dialog" className="buttons">
          <button autoFocus className="sub">
            {t("common.keepAsIs")}
          </button>
          <button value="yes">{label}</button>
        </form>
      </dialog>
    </>
  );
}
export function Limitations() {
  const { t } = useI18n();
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
        {t("limitations.title")}
      </a>
      <dialog
        ref={dialog}
        id={id}
        aria-label={t("limitations.title")}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.stopPropagation();
        }}
      >
        <h2>{t("limitations.title")}</h2>
        <p>
          {t(
            network === "Simulated Fiber"
              ? "limitations.simulated"
              : "limitations.testnet",
          )}
        </p>
        <p>{t("limitations.operator")}</p>
        <p>{t("limitations.signature")}</p>
        <form method="dialog">
          <button className="sub">{t("common.close")}</button>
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
  const { t, lang } = useI18n();
  if (!e.quorum) return null;
  const seats = e.quorum_count ?? e.count;
  return (
    <div className="quorum" role="status">
      <b>
        {e.quorum_missed
          ? t("quorum.missed")
          : e.quorum_count !== null
            ? t("quorum.met")
            : t("quorum.minimum")}
      </b>
      <progress
        aria-label={t("quorum.progressLabel")}
        max={e.quorum}
        value={Math.min(seats, e.quorum)}
      />
      <span>{t("quorum.progressText", { seats, quorum: e.quorum })}</span>
      {e.quorum_missed ? (
        <p>{prose(t("quorum.missedBody"), lang)}</p>
      ) : (
        e.quorum_count === null && <p>{prose(t("quorum.pendingBody"), lang)}</p>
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
  > & { id?: string };
  children?: ReactNode;
}) {
  const { t, lang } = useI18n();
  return (
    <article className="pass">
      <div className="print">
        <div className="line mono">
          <span>
            <TicketCheck /> SHOWUP
          </span>
          <span>{t("common.admitOne")}</span>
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
        <h2>{demoLabel(e.id, e.title, lang) || t("common.yourEvent")}</h2>
        <div className="meta">
          <CalendarDays />
          {when(e.start, lang)} –{" "}
          {Number.isFinite(e.end) && date(e.end, lang) === date(e.start, lang)
            ? time(e.end, lang)
            : when(e.end, lang)}
        </div>
        <div className="meta">
          <MapPin />
          {demoLabel(e.id, e.venue, lang) || t("common.venueToCome")}
        </div>
      </div>
      <div className="stub">
        {children ?? (
          <>
            <div>
              <div className="mono">{t("common.returnableDeposit")}</div>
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
  const { t } = useI18n();
  const [state, setState] = useState<
    "checking" | "matches" | "mismatch" | "unavailable"
  >("checking");
  useEffect(() => {
    let active = true;
    setState("checking");
    receiptMatches(hash, proof)
      .then((valid) => {
        if (active) setState(valid ? "matches" : "mismatch");
      })
      .catch(() => {
        if (active) setState("unavailable");
      });
    return () => {
      active = false;
    };
  }, [hash, proof]);
  return (
    <details>
      <summary>{t(("receipt." + state) as DictKey)}</summary>
      <small>{t("receipt.hint")}</small>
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
  const { t, lang } = useI18n();
  if (!value.steps.length && !value.expiry) return null;
  const sideLabel =
    value.side === "Hub" ? t("timeline.sideHub") : t("timeline.sidePayer");
  return (
    <div className="timeline">
      <b>{t("timeline.title")}</b> <Note>{t("timeline.observed")}</Note>
      <ol>
        {value.steps.map(({ at, outcome }) => (
          <li key={outcome}>
            <time
              dateTime={new Date(at).toISOString()}
              title={new Date(at).toISOString()}
            >
              {new Date(at).toLocaleTimeString(localeTag(lang))}
            </time>
            <span>
              {["Success", "Failed"].includes(outcome)
                ? t("timeline.payerPrefix")
                : ["Cancelled", "Paid", "Expired"].includes(outcome)
                  ? t("timeline.hubPrefix")
                  : outcome.endsWith("_invoice")
                    ? t("timeline.attemptPrefix")
                    : ""}
              {outcome === en["timeline.issued"] ? t("timeline.issued") : outcome}
            </span>
          </li>
        ))}
      </ol>
      {value.expiry && (
        <Note>
          {t("timeline.expiry", {
            side: sideLabel,
            when: when(value.expiry, lang),
          })}
          {!compact && t("timeline.notRefundDeadline")}
        </Note>
      )}
    </div>
  );
}
export function PayoutRecord({ event }: { event: Event }) {
  const { t, lang } = useI18n();
  const p = event.payout;
  if (!p) return null;
  return (
    <div className="payout">
      <b>
        {t(
          network === "Simulated Fiber" ? "payout.simulated" : "payout.manual",
        )}{" "}
        · {demoLabel(event.id, event.fund, lang)}
      </b>
      <p>
        {t("payout.invoiceFee", {
          amount: formatAsset(p.amount, event.asset),
          fee: formatAsset(p.fee, event.asset),
        })}
      </p>
      <small>
        {t("payout.recorded", { when: when(p.recorded_at, lang) })}
        {network !== "Simulated Fiber" && t("payout.confirmWithFund")}
      </small>
      <code>{p.payment_hash}</code>
      <Receipt hash={p.payment_hash} proof={p.payment_preimage} />
    </div>
  );
}
function Commitment({ value, seq }: { value: string; seq: number }) {
  const { t } = useI18n();
  const [expected, set] = useState("");
  const candidate = expected.trim().toLowerCase().replace(/^0x/, "");
  return (
    <details>
      <summary>{t("commitment.summary", { seq })}</summary>
      <p>{t("commitment.body")}</p>
      <code>{value}</code>
      <CopyButton label={t("commitment.copy")} text={value} />
      <label>
        {t("commitment.label")}
        <input
          value={expected}
          onChange={(ev) => set(ev.target.value)}
          spellCheck={false}
          placeholder={t("commitment.placeholder")}
        />
      </label>
      {expected.trim() && (
        <b role="status">
          {!/^[a-f0-9]{64}$/.test(candidate)
            ? t("commitment.enter64")
            : candidate === value
              ? t("commitment.matches")
              : t("commitment.mismatch")}
        </b>
      )}
    </details>
  );
}

type LedgerFailure = { key: DictKey } | { raw: string };

export function Ledger({
  actions,
  rows,
  event,
}: {
  actions?: ReactNode;
  rows: Roster["ledger"];
  event: Event;
}) {
  const { t, lang, tBackend } = useI18n();
  const { id, closed, payout, deposit, fund } = event;
  const [initial] = useState(
    () => new URLSearchParams(location.hash.split("?")[1]).get("hash") ?? "",
  );
  const [query, set] = useState(initial);
  const [pin, setPin] = useState("");
  const [verified, report] = useState<{
    pinned: boolean;
    fingerprint: string;
    timestamps: string;
    continuity: ContinuityInfo;
    receipts: number;
    rows: string;
    closed?: number | null;
    terms?: string;
    key: string;
    commitment?: string;
    seq?: number;
  }>();
  const { busy, error, run } = useAction();
  const [failure, setFailure] = useState<LedgerFailure | null>(null);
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
    setFailure(null);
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
        pinned: Boolean(pin.trim()),
        fingerprint,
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
        throw new LocalizedError({
          kind: "continuity",
          detail: err.message,
        });
      if (
        !crypto.subtle ||
        (err instanceof DOMException && err.name === "NotSupportedError")
      )
        throw new LocalizedError({
          kind: "key",
          key: "ledger.ed25519Unavailable",
        });
      // A changed amount can invalidate the signature before preimage
      // validation. Report the discrepancy without trusting the snapshot.
      const message = (err as Error).message;
      setFailure(
        message === "Unexpected signer."
          ? { key: "ledger.failPinnedDiffers" }
          : message === "Invalid payout attestation."
            ? { key: "ledger.failPayoutInvalid" }
            : JSON.stringify(snapshot?.payload?.payout ?? null) !==
                JSON.stringify(payout ?? null)
              ? { key: "ledger.failPayoutDiffers" }
              : message === "Invalid receipt."
                ? { key: "ledger.failReceiptInvalid" }
                : err instanceof LedgerError
                  ? { raw: err.message }
                  : { key: "ledger.failCheckSignature" },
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
  const failureText = failure
    ? "key" in failure
      ? t(failure.key)
      : tBackend(failure.raw)
    : "";
  return (
    <section className="card ledger" ref={section}>
      <div className="line">
        <h2>{t("ledger.title")}</h2>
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
            {t("ledger.download")}
          </button>
        ) : (
          <a
            className="sub"
            download="showup-ledger.json"
            href={"/api/events/" + id + "/ledger.json"}
          >
            {t("ledger.download")}
          </a>
        )}
      </div>
      <PayoutRecord event={event} />
      <details>
        <summary>{t("ledger.pinSummary")}</summary>
        <label>
          {t("ledger.pinLabel")}
          <input
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            disabled={busy}
            value={pin}
            onChange={(ev) => {
              setPin(ev.target.value);
              setFailure(null);
              report(undefined);
            }}
          />
        </label>
        <small>{t("ledger.pinHint")}</small>
        {verified && (
          <>
            <code>{verified.key}</code>
            <CopyButton
              text={
                "SHOWUP_LEDGER_KEY=" +
                verified.key +
                " npm run verify -- showup-ledger.json"
              }
              label={t("ledger.copyVerifyCmd")}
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
        {t("ledger.verifyBtn")}
      </button>
      {actions}
      {error}
      {failureText && (
        <ul className="checks" role="alert">
          <li>{t("ledger.verifyFailed", { reason: failureText })}</li>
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
                <li>
                  {t("ledger.sigValid", { network: networkLabel(lang) })}
                </li>
                <li>
                  {verified.pinned ? "✓" : "–"}{" "}
                  {t(
                    verified.pinned
                      ? "ledger.pinnedSigner"
                      : "ledger.unconfirmedSigner",
                    { fp: verified.fingerprint.slice(0, 16) },
                  )}
                </li>
                {verified.continuity.warn ? (
                  <li className="duplicate" role="alert">
                    ⚠ {formatContinuity(verified.continuity, lang)}
                  </li>
                ) : (
                  <li>
                    {verified.seq ? "✓" : "–"}{" "}
                    {formatContinuity(verified.continuity, lang)}
                  </li>
                )}
                <li>
                  {verified.receipts === forfeits ? "✓" : "⚠"}{" "}
                  {t("ledger.receiptsVerified", {
                    receipts: verified.receipts,
                    forfeits,
                  })}
                </li>
                <li>
                  {payout ? t("ledger.payoutVerified") : t("ledger.noPayout")}
                </li>
                {verified.commitment && (
                  <li>{t("ledger.commitmentCalculated")}</li>
                )}
                {event.asset === "tUSD" ? (
                  <li>{t("ledger.tusdDecimals")}</li>
                ) : (
                  network === "Simulated Fiber" && (
                    <li>
                      <AnchorRow />
                    </li>
                  )
                )}
              </ul>
              <small>{tBackend(verified.timestamps)}</small>
            </div>
            {verified.commitment && (
              <Commitment value={verified.commitment} seq={verified.seq!} />
            )}
          </>
        ) : (
          <p role="status">{t("ledger.differs")}</p>
        ))}
      <label>
        {t("ledger.findHash")}
        <input
          type="search"
          value={query}
          onChange={(ev) => set(ev.target.value)}
          placeholder={t("ledger.findHashPlaceholder")}
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>
      <small>
        {t("ledger.counts", {
          total: rows.length,
          released: rows.filter((r) => r.status === "Refunded").length,
          forfeited: forfeits,
        })}
      </small>
      {!visible.length ? (
        <p role="status">
          {searching ? t("ledger.noMatch") : t("ledger.noInvoices")}
        </p>
      ) : (
        visible.map((r) => (
          <div
            className={searching ? "entry match" : "entry"}
            key={r.payment_hash}
          >
            <div className="line">
              <b>{statusLabel(r.status, lang)}</b>
              {r.checked && <small>{t("ledger.checkedIn")}</small>}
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
  const { t } = useI18n();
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
                {inbound === null
                  ? t("liquidity.unavailable")
                  : t("liquidity.inbound", { inbound, asset })}
              </b>
              <Note>
                {t("liquidity.needed", { seats, deposit, asset, need })}
              </Note>
            </div>
            {inbound !== null && need > 0 && (
              <progress
                aria-label={t("liquidity.progressLabel")}
                max={need}
                value={Math.min(inbound, need)}
              />
            )}
            {low && <b role="status">{t("liquidity.low")}</b>}
            <Note>{t("liquidity.hint", { asset })}</Note>
          </div>
        );
      }}
    </Live>
  );
}
