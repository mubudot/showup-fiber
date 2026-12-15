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
  hour,
  link,
  Live,
  Poster,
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

function Terms({ e, t }: { e: Event; t?: Ticket }) {
  return (
    <div className="terms">
      <div>
        <ShieldCheck />
        <p>
          <b>
            Scan in to release {e.deposit} {e.asset}.
          </b>{" "}
          Withdraw before {when(e.start)} for the same refund.
        </p>
      </div>
      <div>
        <LockKeyhole />
        <p>
          {e.asset === "tUSD" && (
            <b>
              {network === "Simulated Fiber"
                ? "Simulated tUSD only. No live UDT or fiat value. "
                : "Testnet xUDT. No fiat value. "}
            </b>
          )}
          If you miss check-in, the hub collects your deposit for{" "}
          <b>{e.fund}</b> at close. Payout is manual.
        </p>
      </div>
      <div>
        <Clock />
        <p>
          {t?.payer_expiry && (
            <b>Your channel lists expiry at {when(t.payer_expiry)}. </b>
          )}
          Keep your node online. One direct test hold returned early after
          ShowUp stopped. Recovery can take longer and incur on-chain fees.
        </p>
      </div>
      <details>
        <summary>Fiber hold details</summary>
        {t && <Timeline value={t.timeline} />}
        <p>
          Check-in can end from {when(e.end)}.{" "}
          {e.auto_close
            ? "Auto-close at " + when(e.auto_close) + "."
            : "Manual close only."}{" "}
          The watcher requests cancellation after {when(e.cutoff)} if still
          open.
        </p>
        <p>
          Other wallets may lock funds for up to 14 days from payment. Check
          your sending channel for its actual expiry.
        </p>
        {t?.delta && (
          <p>
            Requested final delta from payment is {Math.ceil(t.delta / 1000)}{" "}
            seconds.
            {t.incoming_expiry && (
              <> Hub TLC expires {when(t.incoming_expiry)}.</>
            )}
            {t.payer_expiry && <> Payer TLC expires {when(t.payer_expiry)}.</>}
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
  const { run, error, busy } = useAction();
  const open = e.start - e.window * hour;
  const ended = Date.now() >= e.start || e.closed;
  return (
    <>
      <div className="layout">
        <section>
          <Heading title={e.title} tag="Free RSVP">
            <p>
              {ended
                ? "Registration ended"
                : e.capacity -
                  e.count +
                  " of " +
                  e.capacity +
                  " seats left"}{" "}
              · {when(e.start)}
            </p>
          </Heading>
          <p>
            {e.count} confirmed · {e.interested} interested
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
                Door alias
                <input
                  name="alias"
                  maxLength={48}
                  required
                  placeholder="What should we call you?"
                />
              </label>
              <small>
                {e.count >= e.capacity
                  ? "Join the waitlist. All seats are taken."
                  : "Free RSVP records interest only. The first confirmed deposits get seats."}{" "}
                {Date.now() < open
                  ? "Come back to lock your deposit from " + when(open)
                  : "Lock your deposit before the start to confirm."}
              </small>
              {error}
              <button disabled={busy}>
                RSVP for free <ArrowRight />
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
function Payment({
  t,
  auth,
  pay,
  busy,
}: {
  t: Ticket;
  auth: string;
  pay: (wallet: string) => void;
  busy: boolean;
}) {
  const [mode, set] = useState("Demo wallet");
  const browser = useAction();
  const [submitted, setSubmitted] = useState(false);
  const invoice = t.invoice!;
  const preflight = useAction();
  const [checked, setChecked] = useState("");
  const simulated = network === "Simulated Fiber";
  const [route, selectRoute] = useState<"direct" | "routed">("direct");
  const command = paymentCommand(invoice, t.delta, route, t.event.asset);
  const now = Date.now();
  function budget(wallet: "alice" | "bob") {
    const until = now + expiryLimit(t.delta, wallet);
    return (
      <time dateTime={new Date(until).toISOString()}>
        {new Date(Math.ceil(until / 60000) * 60000).toLocaleString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })}
      </time>
    );
  }
  return (
    <div className="card stack">
      <h2>
        Lock {t.event.deposit} {t.event.asset}
      </h2>
      <div className="costs">
        <b>What this costs you</b>
        <p>
          Scan in at the door or withdraw before start to release{" "}
          {t.event.deposit} {t.event.asset}. A no-show risks the deposit plus
          fees (demo cap 0.01 {t.event.asset}).
        </p>
        {mode === "Browser (experimental)" ? (
          <b>Check your wallet’s expiry and fee before sending.</b>
        ) : (
          <p className="exposure">
            <b>Hold limits if paid now</b>
            <span>Direct · {budget("alice")}</span>
            <span>One router · {budget("bob")}</span>
          </p>
        )}
        <small>
          Channel expiry limits aren’t refund deadlines. Recovery can take
          longer and cost fees.
        </small>
      </div>
      <div className="tabs">
        {(t.event.asset === "tUSD"
          ? simulated
            ? ["Demo wallet"]
            : ["Demo wallet", "Fiber node"]
          : ["Demo wallet", "Fiber node", "Browser (experimental)"]
        ).map((name) => (
          <button
            key={name}
            disabled={browser.busy || busy || submitted}
            aria-pressed={name === mode}
            onClick={() => set(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {submitted ? (
        <p role="status">Submitted · Waiting for the hub…</p>
      ) : mode === "Demo wallet" ? (
        <>
          <small>
            {simulated
              ? "Simulated balances · no real funds"
              : "Custodial testnet wallets · shared funds"}
          </small>
          {t.fail_reason && (
            <p role="alert">
              {t.fail_reason}{" "}
              {t.failed
                ? "Retry or switch wallets."
                : "Checking payment status…"}
            </p>
          )}
          {t.wallet && !t.failed ? (
            <p role="status">Waiting for the hub to receive your deposit…</p>
          ) : (
            <div className="buttons">
              <button disabled={busy} onClick={() => pay("alice")}>
                Alice · direct
              </button>
              {(simulated || t.event.asset === "CKB") && (
                <button disabled={busy} onClick={() => pay("bob")}>
                  Bob · via Bottle
                </button>
              )}
            </div>
          )}
        </>
      ) : mode === "Fiber node" ? (
        <>
          <small>
            {simulated
              ? "Preview only. This invoice works only with the simulated demo wallets."
              : "Choose one command for your route. Both cap fees at 0.01 " +
                t.event.asset +
                ". Other routers may require a longer expiry."}
          </small>
          <QRCodeSVG
            className="qr"
            marginSize={4}
            size={300}
            value={invoice}
            title="Fiber payment invoice"
          />
          <label>
            Testnet invoice
            <textarea rows={3} readOnly value={invoice} />
          </label>
          <CopyButton text={invoice} label="Copy invoice" />
          <button
            className="sub"
            disabled={preflight.busy || busy}
            onClick={() =>
              preflight.run(async () => {
                setChecked("");
                await api("ticket/preflight", auth, {});
                setChecked(new Date().toLocaleTimeString());
              })
            }
          >
            Check before paying
          </button>
          {preflight.error}
          {checked && (
            <small role="status">
              Invoice open and space available at {checked}. This does not
              reserve a seat. Only your node can check its route.
            </small>
          )}
          <small>
            On your own fnn node, append <b>--dry-run true</b> to preview the
            route and fee before sending. The expiry limit does not force a
            route.
          </small>
          <div className="tabs">
            <button
              aria-pressed={route === "direct"}
              onClick={() => selectRoute("direct")}
            >
              Direct (+4 h)
            </button>
            <button
              aria-pressed={route === "routed"}
              onClick={() => selectRoute("routed")}
            >
              One router (+8 h)
            </button>
          </div>
          <label>
            {route === "direct" ? "Direct channel to hub" : "Via one router"}
            <textarea rows={4} readOnly value={command} />
          </label>
          <CopyButton
            key={route}
            text={command}
            label={"Copy " + route + " command"}
          />
        </>
      ) : (
        <>
          <p>
            Experimental only. Requires a custom window.fiber.sendPayment
            adapter and a funded testnet node. Keep the node online.
          </p>
          {!simulated && window.fiber?.sendPayment ? (
            <button
              disabled={browser.busy || Boolean(t.wallet && !t.failed)}
              onClick={() =>
                browser.run(async () => {
                  const result = await window.fiber!.sendPayment({ invoice });
                  if (
                    result.payment_hash !== t.payment_hash ||
                    result.status === "Failed"
                  )
                    throw Error(
                      "Check your browser wallet for the payment result.",
                    );
                  setSubmitted(true);
                })
              }
            >
              Pay with connected adapter
            </button>
          ) : (
            <small>
              No wallet connected. Use the Fiber node tab to copy the invoice
              into your browser wallet.
            </small>
          )}
          {browser.error}
        </>
      )}
      <small>
        Pay once. A held payment stays in flight until release or settlement.
      </small>
    </div>
  );
}
export function Pass({
  t,
  auth,
  refresh,
}: {
  t: Ticket;
  auth: string;
  refresh: () => void;
}) {
  const { busy, run, error } = useAction();
  const dialog = useRef<HTMLDialogElement>(null);
  const e = t.event,
    now = Date.now(),
    opens = e.start - e.window * hour;
  useEffect(() => {
    if (t.qr || t.status === "Refunded" || t.status === "Forfeited")
      window.scrollTo(0, 0);
  }, [t.qr, t.status]);
  const act = (path: string, body = {}) =>
    run(async () => {
      await api("ticket/" + path, auth, body);
      refresh();
    });
  const verify = "fnn-cli payment get_payment --payment-hash " + t.payment_hash;
  const active = ["Registered", "Issuing", "Open", "Locked"].includes(t.status);
  const labels: Partial<Record<Ticket["status"], string>> = {
    Registered: "Interested",
    Open: "Awaiting deposit",
    Issuing: "Preparing",
    Refunding: "Releasing",
  };
  const notes: Record<Ticket["status"], string> = {
    Registered:
      now < opens
        ? "Return to confirm from " + when(opens)
        : "Lock your deposit to get a door QR.",
    Issuing: "Preparing your invoice with the hub…",
    Open: "Invoice ready. Waiting for payment.",
    Locked:
      e.quorum && e.quorum_count === null
        ? "Wait for quorum confirmation before check-in."
        : "Show this QR at the door.",
    Refunding: "Releasing your deposit…",
    Settling: "Event closed. Waiting for settlement.",
    Refunded:
      "The hub cancelled the hold. Your wallet may label the payment Failed. This is expected.",
    Forfeited: "The hub collected your deposit for " + e.fund + ".",
    Expired:
      "This reservation expired. Check your wallet for any outstanding channel release.",
    Withdrawn: "Your reservation was withdrawn.",
  };
  return (
    <div className={t.qr ? "layout locked" : "layout"}>
      <section className="stack">
        <Heading tag={t.name + " / Private ticket"} title={e.title} />
        <div className="line">
          <b className="pill">{labels[t.status] ?? t.status}</b>
          {t.status === "Locked" && (
            <span className="mono">
              {now < e.end
                ? countdown(e.end - now) + " TO EVENT END"
                : "Check in before close"}
            </span>
          )}
          {active && !t.locked && (
            <span className="mono">{countdown(e.start - now)} TO CONFIRM</span>
          )}
        </div>
        <Quorum e={e} />
        <p role="status">
          {now >= e.start &&
          ["Registered", "Issuing", "Open"].includes(t.status)
            ? "Confirmation closed. Late payments will be cancelled."
            : notes[t.status]}
        </p>
        {(t.status === "Refunded" || t.status === "Forfeited") && (
          <div
            role="status"
            className={
              "outcome " + (t.status === "Refunded" ? "released" : "collected")
            }
          >
            <h2>
              {e.deposit} {e.asset}{" "}
              {t.status === "Refunded" ? "released" : "forfeited"}
            </h2>
            {t.fee !== null && <b>{formatAsset(t.fee, e.asset)} routing fee</b>}
            {t.checked && t.finished && (
              <span>
                Refunded in {t.finished - t.checked} ms · Hub confirmation
              </span>
            )}
            {t.wallet &&
              t.held_balance !== null &&
              t.final_balance !== null && (
                <>
                  <b>
                    {t.wallet === "alice" ? "Alice" : "Bob"} spendable ·{" "}
                    {formatUnits(t.held_balance, e.asset)} →{" "}
                    {formatAsset(t.final_balance, e.asset)}
                  </b>
                  <small>
                    {network === "Simulated Fiber" ? "Simulated" : "Shared"}{" "}
                    channel observations. Other payments can affect balances.
                  </small>
                </>
              )}
            {(!t.wallet || t.failed === 1) && (
              <>
                <span>
                  Check your node for{" "}
                  {t.status === "Refunded"
                    ? "Failed and restored spendable funds"
                    : "Success and the routing fee"}
                  .
                </span>
                <CopyButton text={verify} label="Copy get_payment command" />
              </>
            )}
          </div>
        )}
        {t.locked && (
          <div className="steps">
            <span>
              <Check />
              Locked
            </span>
            {t.checked && (
              <span>
                <Check />
                Checked in
              </span>
            )}
            {t.finished && (
              <span>
                <Check />
                {t.status}
              </span>
            )}
          </div>
        )}
        {t.status === "Registered" &&
          now >= opens &&
          now < e.start &&
          (e.count >= e.capacity ? (
            <p>Waitlisted · Check back for a seat before the start.</p>
          ) : (
            <button disabled={busy} onClick={() => act("confirm")}>
              Get deposit invoice <ArrowRight />
            </button>
          ))}
        {t.invoice &&
          (e.count >= e.capacity ? (
            <p>All seats taken. Wait for an opening before paying.</p>
          ) : (
            <Payment
              t={t}
              auth={auth}
              busy={busy}
              pay={(wallet) => act("pay", { wallet })}
            />
          ))}
        {error}
        <div className="buttons">
          {!disk && (
            <CopyButton text={location.href} label="Save private link" />
          )}
          {active && (
            <a
              className="sub"
              download="showup.ics"
              href={
                "data:text/calendar;charset=utf-8," +
                encodeURIComponent(calendar(e))
              }
            >
              Add to calendar
            </a>
          )}
          <a
            className="sub"
            href={link(
              "event/" +
                e.id +
                (t.payment_hash ? "?hash=" + t.payment_hash : ""),
            )}
            target={disk ? "_self" : "_blank"}
            rel="noopener"
          >
            Public ledger
          </a>
        </div>
        {!disk && <small>Keep this link to return to your ticket.</small>}
        {t.payment_hash && (
          <details className="card">
            <summary>Verify yourself</summary>
            <div className="stack">
              <small>
                Run on the sending node. Shared demo wallets need operator
                access. Failed is expected for a released hold.
              </small>
              <code>{verify}</code>
              <CopyButton text={verify} label="Copy verification command" />
              <CopyButton text={t.payment_hash} label="Copy payment hash" />
            </div>
          </details>
        )}
        {active && now < e.start && (
          <Confirm
            label="Can’t make it"
            disabled={busy}
            detail="Give up your seat and release any active hold. This ticket won’t work at the door."
            accept={() => act("withdraw")}
          />
        )}
      </section>
      <aside>
        <Poster e={e}>
          {t.qr ? (
            <div className="admit">
              <button
                className="enlarge"
                aria-label="Enlarge ticket QR"
                onClick={() => dialog.current?.showModal()}
              >
                <QRCodeSVG
                  title="Check-in ticket"
                  marginSize={4}
                  size={190}
                  value={t.qr}
                />
              </button>
              <strong>{t.name}</strong>
              <small>Tap QR to enlarge</small>
            </div>
          ) : undefined}
        </Poster>
        {t.qr && (
          <dialog
            ref={dialog}
            className="fullqr"
            aria-label="Full screen ticket"
          >
            <strong>{t.name}</strong>
            <QRCodeSVG
              value={t.qr}
              marginSize={4}
              size={340}
              title="Enlarged ticket QR"
            />
            <form method="dialog">
              <button>Done</button>
            </form>
          </dialog>
        )}
        {active ? (
          <Terms e={e} t={t} />
        ) : (
          t.timeline.steps.length > 0 && (
            <details className="card" open>
              <summary>Fiber hold details</summary>
              <Timeline value={t.timeline} />
            </details>
          )
        )}
      </aside>
    </div>
  );
}
