// Small, dependency-free guided simulation. All receipts are created in this tab.
// The full disk app runs Engine and SQLite. This tour models two fixed workshops.
import {
  verifyLedger,
  verifyExtension,
  headHash,
  anchor,
} from "../verify-ledger.ts";
import type { Head } from "../ledger.ts";
type LedgerRow = Head["payload"]["rows"][number];
type Seat = { name: string; row: LedgerRow; secret: string; routed: boolean };
type Workshop = {
  id: string;
  seats: Seat[];
  ended: boolean;
  closed: number | null;
  payout: Head["payload"]["payout"];
  last?: Head;
};
const base64 = (v: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(v)));
const hex = (v: ArrayBuffer) =>
  "0x" +
  Array.from(new Uint8Array(v), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
const bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n)).buffer;
const workshop = (): Workshop => ({
  id: base64(bytes(24)).replaceAll("/", "_").replaceAll("+", "-"),
  seats: [],
  ended: false,
  closed: null,
  payout: null,
});
const standard = workshop(),
  minimum = workshop();
const main = document.querySelector("main")!,
  nav = document.querySelector("nav")!;
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
let current = standard,
  role = "Dashboard",
  visitor = "",
  busy = false;
let signer: CryptoKeyPair;
async function proof() {
  const data = bytes(32);
  return {
    payment_hash: hex(await crypto.subtle.digest("SHA-256", data)),
    payment_preimage: hex(data),
  };
}
async function lock(w: Workshop, name: string, routed = false) {
  const { payment_hash, payment_preimage } = await proof();
  const steps = ["Invoice issued", "Received", "Locked"].map((outcome) => ({
    at: Date.now(),
    outcome,
  }));
  w.seats.push({
    name,
    routed,
    secret: payment_preimage,
    row: {
      status: "Locked",
      payment_hash,
      checked: false,
      timeline: { steps, expiry: null, side: "Payer" },
    },
  });
}
function resolve(seat: Seat, checked: boolean, forfeit = false) {
  const { row } = seat;
  if (row.status !== "Locked") return;
  row.checked = checked;
  row.status = forfeit ? "Forfeited" : "Refunded";
  if (forfeit) row.payment_preimage = seat.secret;
  seat.secret = "";
  const results = forfeit
    ? ["settle_invoice", "Paid", "Success"]
    : ["cancel_invoice", "Cancelled", "Failed"];
  for (const outcome of results)
    row.timeline.steps.push({ at: Date.now(), outcome });
}
async function snapshot(w: Workshop) {
  const rows = structuredClone(w.seats.map((s) => s.row)).sort((a, b) =>
    a.payment_hash < b.payment_hash ? -1 : 1,
  );
  const old = w.last;
  if (
    old &&
    old.payload.closed === w.closed &&
    old.payload.payout === w.payout &&
    JSON.stringify(old.payload.rows) === JSON.stringify(rows)
  )
    return old;
  const payload: Head["payload"] = {
    version: 3,
    event: w.id,
    seq: (old?.payload.seq ?? 0) + 1,
    prev: old ? await headHash(old) : null,
    generated_at: Math.max(
      Date.now(),
      w.closed ?? 0,
      w.payout?.recorded_at ?? 0,
      old?.payload.generated_at ?? 0,
    ),
    closed: w.closed,
    deposit: 1,
    fund: "Workshop fund",
    simulated: true,
    payout: w.payout,
    rows,
  };
  const publicKey = base64(
    await crypto.subtle.exportKey("spki", signer.publicKey),
  );
  const signature = base64(
    await crypto.subtle.sign(
      "Ed25519",
      signer.privateKey,
      new TextEncoder().encode(JSON.stringify(payload)),
    ),
  );
  const head = { payload, publicKey, signature };
  await verifyLedger(head, w.id);
  if (old) await verifyExtension(old, head);
  w.last = head;
  return head;
}
function button(label: string, action: string, sub = false) {
  return `<button class="${sub ? "sub" : ""}" data-action="${action}">${label}</button>`;
}
const byStatus = (status: string) =>
  current.seats.filter((s) => s.row.status === status);
const escape = (name: string) =>
  name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function render(note = "") {
  const { seats, ended, closed, payout } = current;
  const locked = byStatus("Locked").length,
    released = byStatus("Refunded").length;
  const forfeits = byStatus("Forfeited"),
    amount = forfeits.length;
  const quorum = current === minimum;
  const roles = [
    "Dashboard",
    "Door",
    "Alice",
    "Bob",
    "RSVP",
    "Minimum",
    ...(visitor ? ["My ticket"] : []),
  ];
  nav.innerHTML = roles
    .map(
      (name) =>
        `<button aria-pressed="${name === role}" data-action="go:${name}">${name}</button>`,
    )
    .join("");
  const ticket = ["My ticket", "Alice", "Bob"].includes(role)
    ? seats.find((s) => s.name === (role === "My ticket" ? visitor : role))
    : undefined;
  let body = "";
  if (role === "Door") {
    body = `<h2>Check in by alias</h2><p>Tap a guest to cancel their hold. Leave Bob unscanned to try a no-show.</p>`;
    if (!locked) body += "<p>No more locked seats.</p>";
    seats.forEach(({ name, row }, i) => {
      if (row.status === "Locked")
        body += `<div class="row"><b>${escape(name)}</b>${button("Check in", "check:" + i)}</div>`;
    });
  } else if (role === "RSVP" || (role === "My ticket" && !ticket)) {
    body = ended
      ? "<h2>Registration ended</h2>"
      : visitor
        ? `<h2>${escape(visitor)} · free RSVP</h2><p>Lock 1 CKB for a seat. Miss check-in and the hub collects your deposit.</p>${button("Lock 1 CKB", "lock")}`
        : `<h2>Reserve a seat</h2><p>Registration is free. Confirm by locking a refundable deposit.</p><form><label>Door alias<input required maxlength="32" name="alias" placeholder="Choose an alias"></label><button>RSVP for free</button></form>`;
    if (role === "RSVP" && visitor && seats.some((s) => s.name === visitor))
      body = button("View my ticket", "go:My ticket");
  } else if (ticket) {
    const { name, row, routed } = ticket;
    body = `<h2>${escape(name)} · ${row.status}</h2><p>${row.status === "Locked" ? "1 CKB held. Check in at the door to release it." : row.status === "Refunded" ? "1 CKB released · 0 CKB payer fee. Failed is expected after cancellation." : "1 CKB collected on hub · " + (routed ? "0.001" : "0") + " CKB payer fee"}</p>
   <code>${row.payment_hash}</code><p>${row.timeline.steps.map((s) => s.outcome).join(" → ")}</p>${button("Open door", "go:Door", true)}`;
  } else {
    const guide = quorum
      ? closed
        ? "Minimum missed. Both holds cancelled."
        : "Two locked seats, three required. Advance to cancel both holds."
      : closed
        ? amount
          ? payout
            ? "Payout recorded. Verify the signed ledger below."
            : "Record the simulated payment to the workshop fund."
          : "All deposits released."
        : ended
          ? "Close to settle unscanned deposits."
          : "Start at Door. Check Alice in, leave Bob unscanned, then come back here to close.";
    body = `<h2>${quorum ? (closed ? "Quorum missed" : "Minimum of three") : closed ? "Event closed" : ended ? "Ready to close" : "Guest list"}</h2><p>${guide}</p>`;
    for (const { name, row, routed } of seats) {
      body += `<div class="row"><b>${escape(name)}</b><span>${row.status}</span></div>`;
      if (row.status === "Refunded")
        body += "<small>cancel_invoice · 0 CKB payer fee</small>";
      if (row.status === "Forfeited")
        body += `<small>settle_invoice · ${routed ? "0.001" : "0"} CKB payer fee</small>`;
    }
    if (!closed) {
      if (!quorum && !ended) body += button("Open door", "go:Door");
      body += ended
        ? button("Close event", "close")
        : button("Advance to event end", "end", !quorum);
    } else if (amount)
      body += payout
        ? `<p>Simulated payout · ${amount} CKB · zero fee</p><code>${payout.payment_hash}</code>`
        : button("Record payout", "payout");
  }
  main.innerHTML = `<div class="tag">GUIDED DEMO &nbsp; / &nbsp; ${role.toUpperCase()}</div><h1>${quorum ? "Minimum of three" : "Fiber Builders Night"}</h1>
 <div class="totals">${[
   ["Held", locked],
   ["Released", released],
   ["Forfeited", amount],
 ]
   .map(
     ([label, value]) =>
       `<div>${label}<strong>${value} <small>CKB</small></strong></div>`,
   )
   .join("")}</div>
 ${note ? `<p class="success" role="status">${note}</p>` : ""}
 <section>${body}</section>
 <section><h2>Public ledger</h2><p>Real v3 signatures on simulated payments. This tab creates a new signer each time you reload.</p>
 ${button("Verify ledger signature", "verify", true)}${button("Download", "download", true)}<div id="result" role="status"></div></section>`;
}
async function act(action: string) {
  if (busy) return;
  busy = true;
  try {
    const [cmd, arg] = action.split(":");
    if (cmd === "go") {
      role = arg;
      current = role === "Minimum" ? minimum : standard;
      window.scrollTo(0, 0);
    } else if (cmd === "check") {
      const seat = standard.seats[Number(arg)];
      if (standard.closed || seat.row.status !== "Locked") return;
      resolve(seat, true);
      return render(escape(seat.name) + " · 1 CKB released by cancel_invoice");
    } else if (cmd === "register") {
      const name = $("input") as HTMLInputElement;
      if (
        !name.value.trim() ||
        standard.seats.some(
          (s) => s.name.toLowerCase() === name.value.trim().toLowerCase(),
        )
      ) {
        name.setCustomValidity("Choose a different alias.");
        name.reportValidity();
        name.oninput = () => name.setCustomValidity("");
        return;
      }
      visitor = name.value.trim();
      role = "My ticket";
    } else if (
      cmd === "lock" &&
      !standard.ended &&
      visitor &&
      !standard.seats.some((s) => s.name === visitor)
    ) {
      await lock(standard, visitor);
      role = "My ticket";
    } else if (cmd === "end") {
      current.ended = true;
      if (current === minimum) {
        current.closed = Date.now();
        current.seats.forEach((s) => resolve(s, false));
      }
    } else if (cmd === "close" && current.ended && !current.closed) {
      current.closed = Date.now();
      current.seats.forEach((s) => resolve(s, false, true));
    } else if (cmd === "payout" && current.closed && !current.payout) {
      const amount = byStatus("Forfeited").length * 1e8;
      const { payment_hash, payment_preimage } = await proof();
      current.payout = {
        payment_hash,
        amount,
        fee: 0,
        payment_preimage,
        recorded_at: Math.max(Date.now(), current.closed),
      };
    } else if (cmd === "verify" || cmd === "download") {
      const head = await snapshot(current);
      if (cmd === "download") {
        const file = document.createElement("a");
        file.download = "showup-tour.json";
        file.href =
          "data:application/json," + encodeURIComponent(JSON.stringify(head));
        file.click();
        return;
      }
      const { receipts } = await verifyLedger(head, current.id);
      $("#result").innerHTML =
        `<p class="success">Signature valid · seq ${head.payload.seq} · ${receipts} forfeiture receipt${receipts === 1 ? "" : "s"}${head.payload.payout ? " · Payout preimage verified" : ""}</p>Checkpoint commitment<code>${await anchor(head)}</code>`;
      return;
    }
    render();
  } catch {
    $("#result").textContent =
      "Verification unavailable. Use a browser with Web Crypto Ed25519 support.";
  } finally {
    busy = false;
  }
}
async function start() {
  await lock(standard, "Comet");
  resolve(standard.seats[0], true);
  await lock(standard, "Alice");
  await lock(standard, "Bob", true);
  await lock(minimum, "Luna");
  await lock(minimum, "Orbit", true);
  render();
  document.addEventListener("click", (event) => {
    const target = (event.target as HTMLElement).closest("button");
    if (target?.dataset.action) void act(target.dataset.action);
  });
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    void act("register");
  });
  signer = await crypto.subtle.generateKey("Ed25519", false, [
    "sign",
    "verify",
  ]);
}
void start().catch(() => {
  $("footer").textContent =
    "Use a browser with Web Crypto Ed25519 support to verify receipts.";
});
