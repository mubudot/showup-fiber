import { formatUnits } from "../assets.ts";
import { countdown, formatAsset } from "./format.ts";
import { expiryLimit, paymentCommand } from "../payment.ts";
import { calendar } from "./calendar.ts";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  api,
  disk,
  network,
  go,
  Heading,
  Note,
  hour,
  link,
  Live,
  LocalizedError,
  Poster,
  prose,
  Quorum,
  useAction,
  when,
  Confirm,
  CopyButton,
  Ledger,
  Timeline,
  type Event,
  type Ticket,
  type Roster,
} from "./ui.tsx";
import {
  demoLabel,
  localeTag,
  statusLabel,
  useI18n,
  type DictKey,
} from "./i18n.ts";

// Guest timeout guidance ("One direct test hold returned early") is stored in i18n.ts under terms.keepOnline.
function Terms({ e, t: ticket }: { e: Event; t?: Ticket }) {
  const { t: translate, lang } = useI18n();
  const holdDetails = translate("terms.holdDetails");
  const t = (...args: Parameters<typeof translate>) =>
    prose(translate(...args), lang);
  return (
    <div className="terms">
      <div>
        <ShieldCheck />
        <p>
          <b>
            {t("terms.scanToRelease", {
              deposit: e.deposit,
              asset: e.asset,
            })}
          </b>
          {lang === "zh" ? "" : " "}
          {t("terms.withdrawBefore", { when: when(e.start, lang) })}
        </p>
      </div>
      <div>
        <LockKeyhole />
        <p>
          {e.asset === "tUSD" && (
            <b>
              {t(
                network === "Simulated Fiber"
                  ? "terms.tusdSimulated"
                  : "terms.tusdTestnet",
              )}
            </b>
          )}
          {t("terms.missCheckinBefore")}
          <b>{prose(demoLabel(e.id, e.fund, lang), lang)}</b>
          {t("terms.missCheckinAfter")}
        </p>
      </div>
      <div>
        <Clock />
        <p>
          {ticket?.payer_expiry && (
            <b>
              {t("terms.channelExpiry", {
                when: when(ticket.payer_expiry, lang),
              })}
            </b>
          )}
          {t("terms.keepOnline")}
        </p>
      </div>
      <details>
        <summary>{holdDetails}</summary>
        {ticket && <Timeline value={ticket.timeline} />}
        <p>
          {t("terms.checkinEnd", { end: when(e.end, lang) })}
          {lang === "zh" ? "" : " "}
          {e.auto_close
            ? t("terms.autoCloseAt", { when: when(e.auto_close, lang) })
            : t("terms.manualCloseOnly")}
          {lang === "zh" ? "" : " "}
          {t("terms.watcherCancel", { cutoff: when(e.cutoff, lang) })}
        </p>
        <p>{t("terms.otherWallets")}</p>
        {ticket?.delta && (
          <p>
            {t("terms.finalDelta", {
              seconds: Math.ceil(ticket.delta / 1000),
            })}
            {ticket.incoming_expiry &&
              t("terms.hubTlcExpires", {
                when: when(ticket.incoming_expiry, lang),
              })}
            {ticket.payer_expiry &&
              t("terms.payerTlcExpires", {
                when: when(ticket.payer_expiry, lang),
              })}
          </p>
        )}
      </details>
    </div>
  );
}
export function RSVP({
  e,
  onTicket,
}: {
  e: Event;
  onTicket?: (path: string) => void;
}) {
  const { t, lang } = useI18n();
  const { run, error, busy } = useAction();
  const open = e.start - e.window * hour;
  const ended = Date.now() >= e.start || e.closed;
  return (
    <>
      <div className="layout">
        <section>
          <Heading title={demoLabel(e.id, e.title, lang)} tag={t("rsvp.tag")}>
            <p>
              {ended
                ? t("rsvp.ended")
                : t("rsvp.seatsLeft", {
                    left: e.capacity - e.count,
                    capacity: e.capacity,
                  })}{" "}
              · {prose(when(e.start, lang), lang)}
            </p>
          </Heading>
          <p>
            {t("rsvp.counts", { count: e.count, interested: e.interested })}
          </p>
          <Quorum e={e} />
          {!e.quorum_missed && <Terms e={e} />}
          {!ended && (
            <form
              className="card stack"
              onSubmit={(ev) => {
                ev.preventDefault();
                const name = new FormData(ev.currentTarget).get("alias");
                run(async () => {
                  const result = await api("events/" + e.id + "/rsvp", "", {
                    name,
                  });
                  const path = "ticket/" + result.ticket;
                  onTicket?.(path);
                  go(path);
                });
              }}
            >
              <label>
                {t("rsvp.alias")}
                <input
                  name="alias"
                  maxLength={48}
                  required
                  placeholder={t("rsvp.aliasPlaceholder")}
                />
              </label>
              <Note>
                {e.count >= e.capacity
                  ? t("rsvp.waitlist")
                  : t("rsvp.interestOnly")}
                {lang === "zh" ? "" : " "}
                {Date.now() < open
                  ? t("rsvp.comeBack", { when: when(open, lang) })
                  : t("rsvp.lockBeforeStart")}
              </Note>
              {error}
              <button disabled={busy}>
                {t("rsvp.submit")} <ArrowRight />
              </button>
            </form>
          )}
        </section>
        <Poster e={e} />
      </div>
      <Live<Roster["ledger"]> path={"events/" + e.id + "/ledger"}>
        {(rows) => <Ledger event={e} rows={rows} />}
      </Live>
    </>
  );
}

declare global {
  interface Window {
    fiber?: {
      sendPayment: (input: {
        invoice: string;
      }) => Promise<{ payment_hash: string; status: string }>;
    };
  }
}
type PayMode = "demo" | "node" | "browser";
function Payment({
  t: ticket,
  auth,
  pay,
  busy,
}: {
  t: Ticket;
  auth: string;
  pay: (wallet: string) => void;
  busy: boolean;
}) {
  const { t, lang, tBackend } = useI18n();
  const [mode, set] = useState<PayMode>("demo");
  const browser = useAction();
  const [submitted, setSubmitted] = useState(false);
  const invoice = ticket.invoice!;
  const preflight = useAction();
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const simulated = network === "Simulated Fiber";
  const [route, selectRoute] = useState<"direct" | "routed">("direct");
  const command = paymentCommand(invoice, ticket.delta, route, ticket.event.asset);
  const now = Date.now();
  function budget(wallet: "alice" | "bob") {
    const until = now + expiryLimit(ticket.delta, wallet);
    return (
      <time dateTime={new Date(until).toISOString()}>
        {new Date(Math.ceil(until / 60000) * 60000).toLocaleString(
          localeTag(lang),
          {
            weekday: "short",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          },
        )}
      </time>
    );
  }
  const modes: PayMode[] =
    ticket.event.asset === "tUSD"
      ? simulated
        ? ["demo"]
        : ["demo", "node"]
      : ["demo", "node", "browser"];
  const modeLabel: Record<PayMode, DictKey> = {
    demo: "pay.tabDemo",
    node: "pay.tabNode",
    browser: "pay.tabBrowser",
  };
  return (
    <div className="card stack">
      <h2>
        {t("pay.title", {
          deposit: ticket.event.deposit,
          asset: ticket.event.asset,
        })}
      </h2>
      <div className="costs">
        <b>{t("pay.costsTitle")}</b>
        <p>
          {t("pay.costsBody", {
            deposit: ticket.event.deposit,
            asset: ticket.event.asset,
          })}
        </p>
        {mode === "browser" ? (
          <b>{t("pay.browserCheck")}</b>
        ) : (
          <p className="exposure">
            <b>{t("pay.holdLimits")}</b>
            <span>
              {t("pay.directPrefix")}
              {budget("alice")}
            </span>
            <span>
              {t("pay.oneRouterPrefix")}
              {budget("bob")}
            </span>
          </p>
        )}
        <small>{t("pay.expiryFootnote")}</small>
      </div>
      <div className="tabs">
        {modes.map((name) => (
          <button
            key={name}
            disabled={browser.busy || busy || submitted}
            aria-pressed={name === mode}
            onClick={() => set(name)}
          >
            {t(modeLabel[name])}
          </button>
        ))}
      </div>
      {submitted ? (
        <p role="status">{t("pay.submitted")}</p>
      ) : mode === "demo" ? (
        <>
          <small>
            {t(simulated ? "pay.simulatedBalances" : "pay.custodialWallets")}
          </small>
          {ticket.fail_reason && (
            <p role="alert">
              {tBackend(ticket.fail_reason)}
              {lang === "zh" ? "" : " "}
              {t(ticket.failed ? "pay.retryOrSwitch" : "pay.checkingPayment")}
            </p>
          )}
          {ticket.wallet && !ticket.failed ? (
            <p role="status">{t("pay.waitingHub")}</p>
          ) : (
            <div className="buttons">
              <button disabled={busy} onClick={() => pay("alice")}>
                {t("pay.aliceDirect")}
              </button>
              {(simulated || ticket.event.asset === "CKB") && (
                <button disabled={busy} onClick={() => pay("bob")}>
                  {t("pay.bobBottle")}
                </button>
              )}
            </div>
          )}
        </>
      ) : mode === "node" ? (
        <>
          <small>
            {simulated
              ? t("pay.previewOnly")
              : t("pay.chooseCommand", { asset: ticket.event.asset })}
          </small>
          <QRCodeSVG
            className="qr"
            marginSize={4}
            size={300}
            value={invoice}
            title={t("pay.qrTitle")}
          />
          <label>
            {t("pay.testnetInvoice")}
            <textarea rows={3} readOnly value={invoice} />
          </label>
          <CopyButton text={invoice} label={t("pay.copyInvoice")} />
          <button
            className="sub"
            disabled={preflight.busy || busy}
            onClick={() =>
              preflight.run(async () => {
                setCheckedAt(null);
                await api("ticket/preflight", auth, {});
                setCheckedAt(Date.now());
              })
            }
          >
            {t("pay.checkBeforePaying")}
          </button>
          {preflight.error}
          {checkedAt !== null && (
            <small role="status">
              {t("pay.preflightOk", {
                checked: new Date(checkedAt).toLocaleTimeString(localeTag(lang)),
              })}
            </small>
          )}
          <small>
            {t("pay.dryRunBefore")}
            <b>--dry-run true</b>
            {t("pay.dryRunAfter")}
          </small>
          <div className="tabs">
            <button
              aria-pressed={route === "direct"}
              onClick={() => selectRoute("direct")}
            >
              {t("pay.routeDirect")}
            </button>
            <button
              aria-pressed={route === "routed"}
              onClick={() => selectRoute("routed")}
            >
              {t("pay.routeOneRouter")}
            </button>
          </div>
          <label>
            {t(route === "direct" ? "pay.labelDirect" : "pay.labelRouted")}
            <textarea rows={4} readOnly value={command} />
          </label>
          <CopyButton
            key={route}
            text={command}
            label={t(
              route === "direct" ? "pay.copyDirectCmd" : "pay.copyRoutedCmd",
            )}
          />
        </>
      ) : (
        <>
          <p>{t("pay.browserExperimental")}</p>
          {!simulated && window.fiber?.sendPayment ? (
            <button
              disabled={browser.busy || Boolean(ticket.wallet && !ticket.failed)}
              onClick={() =>
                browser.run(async () => {
                  const result = await window.fiber!.sendPayment({ invoice });
                  if (
                    result.payment_hash !== ticket.payment_hash ||
                    result.status === "Failed"
                  )
                    throw new LocalizedError({
                      kind: "key",
                      key: "pay.browserCheckResult",
                    });
                  setSubmitted(true);
                })
              }
            >
              {t("pay.payWithAdapter")}
            </button>
          ) : (
            <small>{t("pay.noWalletConnected")}</small>
          )}
          {browser.error}
        </>
      )}
      <small>{t("pay.payOnce")}</small>
    </div>
  );
}
export function Pass({
  t: ticket,
  auth,
  refresh,
}: {
  t: Ticket;
  auth: string;
  refresh: () => void;
}) {
  const { t, lang } = useI18n();
  const { busy, run, error } = useAction();
  const dialog = useRef<HTMLDialogElement>(null);
  const e = ticket.event,
    now = Date.now(),
    opens = e.start - e.window * hour;
  useEffect(() => {
    if (ticket.qr || ticket.status === "Refunded" || ticket.status === "Forfeited")
      window.scrollTo(0, 0);
  }, [ticket.qr, ticket.status]);
  const act = (path: string, body = {}) =>
    run(async () => {
      await api("ticket/" + path, auth, body);
      refresh();
    });
  const verify = "fnn-cli payment get_payment --payment-hash " + ticket.payment_hash;
  const active = ["Registered", "Issuing", "Open", "Locked"].includes(
    ticket.status,
  );
  const pillKeys: Partial<Record<Ticket["status"], DictKey>> = {
    Registered: "pill.Registered",
    Open: "pill.Open",
    Issuing: "pill.Issuing",
    Refunding: "pill.Refunding",
  };
  const pillText = pillKeys[ticket.status]
    ? t(pillKeys[ticket.status]!)
    : statusLabel(ticket.status, lang);
  const note = (): string => {
    switch (ticket.status) {
      case "Registered":
        return now < opens
          ? t("pass.noteRegisteredBefore", { when: when(opens, lang) })
          : t("pass.noteRegisteredOpen");
      case "Issuing":
        return t("pass.noteIssuing");
      case "Open":
        return t("pass.noteOpen");
      case "Locked":
        return e.quorum && e.quorum_count === null
          ? t("pass.noteLockedQuorum")
          : t("pass.noteLockedReady");
      case "Refunding":
        return t("pass.noteRefunding");
      case "Settling":
        return t("pass.noteSettling");
      case "Refunded":
        return t("pass.noteRefunded");
      case "Forfeited":
        return t("pass.noteForfeited", { fund: demoLabel(e.id, e.fund, lang) });
      case "Expired":
        return t("pass.noteExpired");
      case "Withdrawn":
        return t("pass.noteWithdrawn");
    }
  };
  return (
    <div className={ticket.qr ? "layout locked" : "layout"}>
      <section className="stack">
        <Heading tag={t("pass.tag", { name: ticket.name })} title={demoLabel(e.id, e.title, lang)} />
        <div className="line">
          <b className="pill">{pillText}</b>
          {ticket.status === "Locked" && (
            <span className="mono">
              {now < e.end
                ? t("pass.toEventEnd", { time: countdown(e.end - now) })
                : t("pass.checkInBeforeClose")}
            </span>
          )}
          {active && !ticket.locked && (
            <span className="mono">
              {t("pass.toConfirm", { time: countdown(e.start - now) })}
            </span>
          )}
        </div>
        <Quorum e={e} />
        <p role="status">
          {now >= e.start &&
          ["Registered", "Issuing", "Open"].includes(ticket.status)
            ? t("pass.confirmationClosed")
            : note()}
        </p>
        {(ticket.status === "Refunded" || ticket.status === "Forfeited") && (
          <div
            role="status"
            className={
              "outcome " +
              (ticket.status === "Refunded" ? "released" : "collected")
            }
          >
            <h2>
              {t(
                ticket.status === "Refunded"
                  ? "pass.outcomeReleased"
                  : "pass.outcomeForfeited",
                { deposit: e.deposit, asset: e.asset },
              )}
            </h2>
            {ticket.fee !== null && (
              <b>
                {t("pass.routingFee", {
                  fee: formatAsset(ticket.fee, e.asset),
                })}
              </b>
            )}
            {ticket.checked && ticket.finished && (
              <span>
                {t("pass.refundedIn", {
                  ms: ticket.finished - ticket.checked,
                })}
              </span>
            )}
            {ticket.wallet &&
              ticket.held_balance !== null &&
              ticket.final_balance !== null && (
                <>
                  <b>
                    {t("pass.spendableChange", {
                      wallet: ticket.wallet === "alice" ? "Alice" : "Bob",
                      before: formatUnits(ticket.held_balance, e.asset),
                      after: formatAsset(ticket.final_balance, e.asset),
                    })}
                  </b>
                  <small>
                    {t(
                      network === "Simulated Fiber"
                        ? "pass.channelObsSim"
                        : "pass.channelObsShared",
                    )}
                  </small>
                </>
              )}
            {(!ticket.wallet || ticket.failed === 1) && (
              <>
                <span>
                  {t(
                    ticket.status === "Refunded"
                      ? "pass.checkNodeRefunded"
                      : "pass.checkNodeForfeited",
                  )}
                </span>
                <CopyButton text={verify} label={t("pass.copyGetPayment")} />
              </>
            )}
          </div>
        )}
        {ticket.locked && (
          <div className="steps">
            <span>
              <Check />
              {statusLabel("Locked", lang)}
            </span>
            {ticket.checked && (
              <span>
                <Check />
                {statusLabel("Checked in", lang)}
              </span>
            )}
            {ticket.finished && (
              <span>
                <Check />
                {statusLabel(ticket.status, lang)}
              </span>
            )}
          </div>
        )}
        {ticket.status === "Registered" &&
          now >= opens &&
          now < e.start &&
          (e.count >= e.capacity ? (
            <p>{t("pass.waitlisted")}</p>
          ) : (
            <button disabled={busy} onClick={() => act("confirm")}>
              {t("pass.getInvoice")} <ArrowRight />
            </button>
          ))}
        {ticket.invoice &&
          (e.count >= e.capacity ? (
            <p>{t("pass.allSeatsTaken")}</p>
          ) : (
            <Payment
              t={ticket}
              auth={auth}
              busy={busy}
              pay={(wallet) => act("pay", { wallet })}
            />
          ))}
        {error}
        <div className="buttons">
          {!disk && (
            <CopyButton text={location.href} label={t("pass.savePrivateLink")} />
          )}
          {active && (
            <a
              className="sub"
              download="showup.ics"
              href={
                "data:text/calendar;charset=utf-8," +
                encodeURIComponent(calendar(e, Date.now(), lang))
              }
            >
              {t("pass.addToCalendar")}
            </a>
          )}
          <a
            className="sub"
            href={link(
              "event/" +
                e.id +
                (ticket.payment_hash ? "?hash=" + ticket.payment_hash : ""),
            )}
            target={disk ? "_self" : "_blank"}
            rel="noopener"
          >
            {t("ledger.title")}
          </a>
        </div>
        {!disk && <small>{t("pass.keepLinkHint")}</small>}
        {ticket.payment_hash && (
          <details className="card">
            <summary>{t("pass.verifyYourself")}</summary>
            <div className="stack">
              <small>{t("pass.verifyYourselfHint")}</small>
              <code>{verify}</code>
              <CopyButton text={verify} label={t("ledger.copyVerifyCmd")} />
              <CopyButton
                text={ticket.payment_hash}
                label={t("pass.copyPaymentHash")}
              />
            </div>
          </details>
        )}
        {active && now < e.start && (
          <Confirm
            label={t("pass.cantMakeIt")}
            disabled={busy}
            detail={t("pass.cantMakeItDetail")}
            accept={() => act("withdraw")}
          />
        )}
      </section>
      <aside>
        <Poster e={e}>
          {ticket.qr ? (
            <div className="admit">
              <button
                className="enlarge"
                aria-label={t("pass.enlargeQr")}
                onClick={() => dialog.current?.showModal()}
              >
                <QRCodeSVG
                  title={t("pass.checkinTicketTitle")}
                  marginSize={4}
                  size={190}
                  value={ticket.qr}
                />
              </button>
              <strong>{ticket.name}</strong>
              <small>{t("pass.tapToEnlarge")}</small>
            </div>
          ) : undefined}
        </Poster>
        {ticket.qr && (
          <dialog
            ref={dialog}
            className="fullqr"
            aria-label={t("pass.fullScreenTicket")}
          >
            <strong>{ticket.name}</strong>
            <QRCodeSVG
              value={ticket.qr}
              marginSize={4}
              size={340}
              title={t("pass.enlargedQrTitle")}
            />
            <form method="dialog">
              <button>{t("common.done")}</button>
            </form>
          </dialog>
        )}
        {active ? (
          <Terms e={e} t={ticket} />
        ) : (
          ticket.timeline.steps.length > 0 && (
            <details className="card" open>
              <summary>{t("terms.holdDetails")}</summary>
              <Timeline value={ticket.timeline} />
            </details>
          )
        )}
      </aside>
    </div>
  );
}
