import { useState } from "react";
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
  go,
  Heading,
  hour,
  link,
  Live,
  Poster,
  useAction,
  when,
  Confirm,
  CopyButton,
  Ledger,
  type Event,
  type Ticket,
  type Roster,
} from "./ui.tsx";

function Terms({ e, deadline }: { e: Event; deadline?: number }) {
  const release =
    deadline ?? Math.max(e.end + 2 * hour, Date.now() + 160 * 60000);
  return (
    <div className="terms">
      <div>
        <ShieldCheck />
        <p>
          <b>Scan in to release {e.deposit} CKB.</b> Withdraw before{" "}
          {when(e.start)} for the same refund.
        </p>
      </div>
      <div>
        <LockKeyhole />
        <p>
          If you miss check-in, the hub collects your deposit for{" "}
          <b>{e.fund}</b> at close. Payout is manual.
        </p>
      </div>
      <div>
        <Clock />
        <p>
          If ShowUp disappears, unsettled holds refund automatically on expiry.
          Target {when(release)}. Channel recovery may take longer.
        </p>
      </div>
    </div>
  );
}
export function RSVP({ e }: { e: Event }) {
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
          <Terms e={e} />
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
                  go("ticket/" + result.ticket);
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
        {(rows) => <Ledger rows={rows} />}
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
  pay,
  busy,
}: {
  t: Ticket;
  pay: (wallet: string) => void;
  busy: boolean;
}) {
  const [mode, set] = useState("Demo wallet");
  const browser = useAction();
  const invoice = t.invoice!;
  const command = "fnn-cli payment send_payment --invoice " + invoice;
  return (
    <div className="card stack">
      <h2>Lock {t.event.deposit} CKB</h2>
      <div className="tabs">
        {["Demo wallet", "Fiber node", "Browser"].map((name) => (
          <button
            key={name}
            aria-pressed={name === mode}
            onClick={() => set(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {mode === "Demo wallet" ? (
        <>
          <small>Custodial testnet wallets · shared funds</small>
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
              <button disabled={busy} onClick={() => pay("bob")}>
                Bob · via Bottle
              </button>
            </div>
          )}
        </>
      ) : mode === "Fiber node" ? (
        <>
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
          <label>
            fnn-cli command
            <textarea rows={3} readOnly value={command} />
          </label>
          <CopyButton text={command} label="Copy command" />
        </>
      ) : (
        <>
          <p>
            Use a funded fiber-js testnet node connected to this page. Keep it
            online through release. Prefer a direct channel and a short hold.
          </p>
          {window.fiber?.sendPayment ? (
            <button
              disabled={browser.busy}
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
                })
              }
            >
              Pay with fiber-js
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
function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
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
  const e = t.event,
    now = Date.now(),
    opens = e.start - e.window * hour;
  const act = (path: string, body = {}) =>
    run(async () => {
      await api("ticket/" + path, auth, body);
      refresh();
    });
  const active = ["Registered", "Issuing", "Open", "Locked"].includes(t.status);
  const notes: Record<Ticket["status"], string> = {
    Registered:
      now < opens
        ? "Return to confirm from " + when(opens)
        : "Lock your deposit to get a door QR.",
    Issuing: "Preparing your invoice with the hub…",
    Open: "Invoice ready. Waiting for payment.",
    Locked: "Show this QR at the door.",
    Refunding: "Releasing your deposit…",
    Settling: "Event closed. Waiting for settlement.",
    Refunded:
      "The hub cancelled the hold. Your wallet may label the payment Failed.",
    Forfeited: "The hub collected your deposit for " + e.fund + ".",
    Expired:
      "This reservation expired. Check your wallet for any outstanding channel release.",
    Withdrawn: "Your reservation was withdrawn.",
  };
  return (
    <div className="layout">
      <section className="stack">
        <Heading tag={t.name + " / Private ticket"} title={e.title} />
        <div className="line">
          <b className="pill">{t.status}</b>
          {t.deadline && active && (
            <span className="mono">
              {countdown(t.deadline - now)} TO EXPIRY
            </span>
          )}
        </div>
        <p role="status">{notes[t.status]}</p>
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
              busy={busy}
              pay={(wallet) => act("pay", { wallet })}
            />
          ))}
        {error}
        <div className="buttons">
          <CopyButton text={location.href} label="Save private link" />
          <a
            className="sub"
            href={link("event/" + e.id)}
            target="_blank"
            rel="noopener"
          >
            Public ledger
          </a>
        </div>
        <small>Keep this link to return to your ticket.</small>
        {t.payment_hash && (
          <details>
            <summary>Payment hash</summary>
            <code>{t.payment_hash}</code>
            <CopyButton text={t.payment_hash} />
          </details>
        )}
        {active && now < e.start && (
          <Confirm
            label="Can’t make it"
            detail="Give up your seat and release any active hold. This ticket won’t work at the door."
            accept={() => act("withdraw")}
          />
        )}
      </section>
      <aside>
        <Poster e={e}>
          {t.qr ? (
            <div className="admit">
              <QRCodeSVG
                title="Check-in ticket"
                marginSize={4}
                size={190}
                value={t.qr}
              />
              <strong>{t.name}</strong>
            </div>
          ) : undefined}
        </Poster>
        {active && <Terms e={e} deadline={t.deadline ?? undefined} />}
      </aside>
    </div>
  );
}
