import {
  type Asset,
  decimals,
  scale,
  script,
  matches,
  invoiceAsset,
  paymentAsset,
  units,
} from "./assets.ts";
import type { Head } from "./ledger.ts";
import {
  database,
  engineKey,
  ledgerSigner,
  defaultRpc,
  token,
  digest,
  equal,
  mac,
  seal,
  unseal,
  receiptHash,
} from "./runtime.ts";
import { expiryLimit } from "./payment.ts";
import {
  ckb,
  hex,
  MissingInvoice,
  paymentError,
  type Rpc,
  type Channel,
  type NodeName,
  type Wallet,
} from "./fiber.ts";

export const hour = 3600000;
export const settleMargin = 15 * 60_000;
const demoFee = ckb / 100;
const closeWindow = 2 * hour - settleMargin;

export const clocks = (end: number, now: number) => {
  const seconds = Math.max(160 * 60, Math.ceil((end + 2 * hour - now) / 1000));
  return {
    expiry: hex(seconds),
    final_expiry_delta: hex(seconds * 1000),
    deadline: now + seconds * 1000,
  };
};
export class Problem extends Error {
  code: number;
  constructor(message: string, code = 409) {
    super(message);
    this.code = code;
  }
}
function requireThat(
  value: unknown,
  message: string,
  code = 409,
): asserts value {
  if (!value) throw new Problem(message, code);
}
function label(value: unknown, max: number) {
  requireThat(
    typeof value === "string" && value.trim() && value.trim().length <= max,
    "Enter a short, non-empty label.",
    400,
  );
  return value.trim();
}
export type Payout = {
  payment_hash: string;
  amount: number;
  fee: number;
  payment_preimage: string;
  recorded_at: number;
};
function baseAmount(value: unknown) {
  const n =
    typeof value === "number" ||
    (typeof value === "string" && /^(0x[0-9a-f]+|[0-9]+)$/i.test(value))
      ? Number(value)
      : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
export type EventData = {
  id: string;
  title: string;
  venue: string;
  time_zone: string | null;
  start: number;
  end: number;
  capacity: number;
  deposit: number;
  asset: Asset;
  asset_decimals: number;
  udt_script: string | null;
  fund: string;
  window: number;
  closed: number | null;
  auto_close: number | null;
  quorum: number;
  quorum_count: number | null;
};
export type Status =
  | "Registered"
  | "Issuing"
  | "Open"
  | "Locked"
  | "Refunding"
  | "Settling"
  | "Refunded"
  | "Forfeited"
  | "Withdrawn"
  | "Expired";
type Row = {
  id: string;
  event: string;
  name: string;
  qr: string;
  status: Status;
  payment_hash: string | null;
  secret: Buffer | null;
  invoice: string | null;
  deadline: number | null;
  delta: number | null;
  incoming_expiry: number | null;
  payer_expiry: number | null;
  payer_channel: string | null;
  held_balance: number | null;
  final_balance: number | null;
  fee: number | null;
  checked: number | null;
  locked: number | null;
  finished: number | null;
  wallet: Wallet | null;
  failed: number;
  fail_reason: string | null;
  issued: number | null;
  dispatched: number | null;
  hub_result: "Cancelled" | "Paid" | "Expired" | null;
  payer_at: number | null;
  sent: number;
  received: number | null;
  withdrawn: number;
  quorum_release: number;
};
// Only first observations and dispatch intent survive the temporary RPC log.
type Stamps = Pick<
  Row,
  | "issued"
  | "received"
  | "locked"
  | "dispatched"
  | "sent"
  | "finished"
  | "hub_result"
  | "payer_at"
  | "status"
  | "payer_expiry"
  | "incoming_expiry"
>;
function timeline(r: Stamps) {
  const steps: { at: number; outcome: string }[] = [];
  function add(at: number | null, outcome: string) {
    if (at !== null) steps.push({ at, outcome });
  }
  add(r.issued, "Invoice issued");
  add(r.received, "Received");
  add(r.locked, "Locked");
  add(r.dispatched, r.sent ? "settle_invoice" : "cancel_invoice");
  if (r.hub_result) add(r.finished, r.hub_result);
  add(r.payer_at, r.status === "Forfeited" ? "Success" : "Failed");
  return {
    steps,
    expiry: r.payer_expiry ?? r.incoming_expiry,
    side: r.payer_expiry ? "Payer" : "Hub",
  };
}
function spendable(c: Channel, asset: Asset, live: boolean) {
  const value = Number(c.local_balance) - Number(c.offered_tlc_balance);
  return c.state?.state_name === "ChannelReady" &&
    matches(asset, c.funding_udt_type_script, live) &&
    Number.isSafeInteger(value) &&
    value >= 0
    ? value
    : null;
}
const terminal = ["Refunded", "Forfeited", "Withdrawn", "Expired"];
export class Engine {
  db: ReturnType<typeof database>;
  key: Buffer;
  private signer: ReturnType<typeof ledgerSigner>;
  rpc: Rpc;
  now: () => number;
  jobs = new Map<string, Promise<void>>();
  sending = new Set<string>();
  private hosted = false;
  enableHostedMode() {
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS demo_budget(id INTEGER PRIMARY KEY, used INTEGER NOT NULL); INSERT OR IGNORE INTO demo_budget VALUES(1,0)",
    );
    this.hosted = true;
  }
  private reserveDemo(wallet: Wallet, event: EventData) {
    requireThat(
      event.deposit <= 5 && event.end - this.now() <= 24 * hour,
      "Demo limit is 5 CKB and 24 hours to event end.",
    );
    const active = this.db
      .prepare(
        "SELECT COUNT(*) n FROM tickets WHERE wallet=? AND failed=0 AND status IN ('Open','Locked','Settling','Refunding')",
      )
      .get(wallet)!;
    requireThat(
      Number(active.n) < 2,
      "This demo wallet has two active payments. Try later.",
      429,
    );
    // Charge every attempt, even failed or refunded ones. A crash after this
    // durable reservation can waste budget but cannot create more.
    const amount = event.deposit * ckb + demoFee;
    const result = this.db
      .prepare("UPDATE demo_budget SET used=used+? WHERE id=1 AND used+?<=?")
      .run(amount, amount, 25 * ckb);
    requireThat(
      result.changes === 1,
      "Demo budget exhausted. Use your own testnet node.",
      429,
    );
  }
  constructor(dir = "data", call: Rpc = defaultRpc, now = Date.now) {
    this.key = engineKey(dir);
    this.signer = ledgerSigner(this.key);
    this.rpc = call;
    this.now = now;
    this.db = database(dir);
    this.db.exec(`
   PRAGMA journal_mode=WAL;
   PRAGMA synchronous=FULL;
   CREATE TEMP TABLE rpc_log(
     seq INTEGER PRIMARY KEY, event TEXT, payment_hash TEXT, at INTEGER,
     node TEXT, method TEXT, outcome TEXT, ms INTEGER);
   CREATE INDEX temp.rpc_event ON rpc_log(event,seq);
   CREATE INDEX temp.rpc_ticket ON rpc_log(payment_hash,method,seq);
   CREATE TABLE IF NOT EXISTS events(
    id TEXT PRIMARY KEY,owner TEXT NOT NULL,title TEXT,venue TEXT,start INTEGER,end INTEGER,
    capacity INTEGER,deposit INTEGER,fund TEXT,window INTEGER,closed INTEGER);
   CREATE TABLE IF NOT EXISTS tickets(
    id TEXT PRIMARY KEY,event TEXT REFERENCES events(id),name TEXT,qr TEXT UNIQUE,status TEXT,
    payment_hash TEXT UNIQUE,secret BLOB,invoice TEXT,deadline INTEGER,checked INTEGER,
    locked INTEGER,finished INTEGER,wallet TEXT,failed INTEGER DEFAULT 0);
   CREATE INDEX IF NOT EXISTS roster ON tickets(event);
   CREATE TABLE IF NOT EXISTS ledger_chain(
     event TEXT REFERENCES events(id), seq INTEGER, hash TEXT NOT NULL,
     state TEXT NOT NULL, snapshot TEXT NOT NULL, PRIMARY KEY(event,seq));
   CREATE TABLE IF NOT EXISTS payouts(
     event TEXT PRIMARY KEY REFERENCES events(id), payment_hash TEXT UNIQUE NOT NULL,
     amount INTEGER NOT NULL, fee INTEGER NOT NULL, payment_preimage TEXT NOT NULL, recorded_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS receipts(payment_hash TEXT PRIMARY KEY REFERENCES tickets(payment_hash), preimage TEXT NOT NULL);
  `);
    const columns = this.db.prepare("PRAGMA table_info(tickets)").all();
    const addColumn = (name: string, spec: string) => {
      if (!columns.some((c) => c.name === name))
        this.db.exec(`ALTER TABLE tickets ADD COLUMN ${name} ${spec}`);
    };
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const eventColumns = this.db.prepare("PRAGMA table_info(events)").all();
      for (const [name, spec] of [
        ["time_zone", "TEXT"],
        ["asset", "TEXT NOT NULL DEFAULT 'CKB'"],
        ["asset_decimals", "INTEGER NOT NULL DEFAULT 8"],
        ["udt_script", "TEXT"],
        ["auto_close", "INTEGER"],
        ["door_epoch", "INTEGER NOT NULL DEFAULT 0"],
        ["quorum", "INTEGER NOT NULL DEFAULT 0"],
        ["quorum_count", "INTEGER"],
      ]) {
        if (!eventColumns.some((c) => c.name === name))
          this.db.exec(`ALTER TABLE events ADD COLUMN ${name} ${spec}`);
      }
      addColumn("quorum_release", "INTEGER NOT NULL DEFAULT 0");
      // Legacy Settling rows may already have released their preimages.
      if (!columns.some((c) => c.name === "sent")) {
        addColumn("sent", "INTEGER DEFAULT 0");
        this.db.exec(`
          UPDATE tickets SET sent=1,secret=NULL WHERE status='Settling';
          UPDATE tickets SET status='Refunding',secret=NULL
          WHERE status='Locked' AND locked >= (SELECT start FROM events WHERE id=tickets.event);
        `);
      }
      addColumn("delta", "INTEGER");
      addColumn("incoming_expiry", "INTEGER");
      addColumn("payer_expiry", "INTEGER");
      addColumn("payer_channel", "TEXT");
      addColumn("held_balance", "INTEGER");
      addColumn("final_balance", "INTEGER");
      addColumn("issued", "INTEGER");
      addColumn("dispatched", "INTEGER");
      addColumn("hub_result", "TEXT");
      addColumn("payer_at", "INTEGER");
      addColumn("fee", "INTEGER");
      addColumn("fail_reason", "TEXT");
      addColumn("received", "INTEGER");
      addColumn("withdrawn", "INTEGER DEFAULT 0");
      this.db.exec(
        "UPDATE tickets SET secret=NULL WHERE status='Refunding' AND secret IS NOT NULL",
      );
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    for (const row of this.db
      .prepare(
        "SELECT secret,payment_hash FROM tickets WHERE secret IS NOT NULL",
      )
      .all())
      this.reveal(row as Row);
  }
  private get live() {
    return this.rpc === defaultRpc;
  }
  private checkUdt(
    event: Pick<EventData, "asset" | "deposit">,
    hash: string | null,
    response: any,
    address?: string | null,
  ) {
    if (!this.live || event.asset !== "tUSD") return;
    const i = response?.invoice;
    requireThat(
      i?.currency === "Fibt" &&
        i.signature &&
        i.data?.payment_hash === hash &&
        typeof response.invoice_address === "string" &&
        response.invoice_address.startsWith("fibt") &&
        (!address || address === response.invoice_address) &&
        baseAmount(i.amount) === Number(units(event.deposit, event.asset)) &&
        invoiceAsset(event.asset, i, true) &&
        i.data.attrs.some((a: any) => a.hash_algorithm === "sha256"),
      "Unexpected testnet tUSD invoice.",
    );
  }
  private get supportsTusd() {
    return (
      !this.hosted &&
      (this.live || ("simulated" in this.rpc && this.rpc.simulated === true))
    );
  }
  create(input: Record<string, unknown>) {
    const { asset = "CKB" } = input;
    requireThat(
      asset === "CKB" || (asset === "tUSD" && this.supportsTusd),
      "tUSD is available only with local testnet nodes or the simulator.",
      400,
    );
    requireThat(
      !["udt_script", "udt_type_script", "asset_decimals", "decimals"].some(
        (k) => k in input,
      ),
      "Asset parameters are fixed.",
      400,
    );
    const {
      start,
      end,
      capacity,
      deposit,
      window = 24,
      autoClose = true,
      quorum = 0,
    } = input;
    requireThat(
      typeof autoClose === "boolean",
      "Choose an automatic or manual close.",
      400,
    );
    requireThat(
      typeof start === "number" &&
        typeof end === "number" &&
        Number.isSafeInteger(start) &&
        Number.isSafeInteger(end) &&
        start > this.now() &&
        end > start &&
        end < 8.64e15,
      "Choose a future start and a later end.",
      400,
    );
    requireThat(
      typeof window === "number" &&
        Number.isInteger(window) &&
        window >= 1 &&
        window <= 72,
      "Choose a window of 1–72 hours.",
      400,
    );
    requireThat(
      // Leave two days below fnn's 14 day ceiling for forwarding and privacy padding.
      Number(clocks(end, start - window * hour).final_expiry_delta) <=
        12 * 24 * hour,
      "Shorten the event or confirmation window for Fiber.",
      400,
    );
    requireThat(
      typeof deposit === "number" &&
        Number.isSafeInteger(deposit) &&
        deposit > 0 &&
        Number.isSafeInteger(deposit * scale(asset)),
      "Enter a positive whole " + asset + " deposit.",
      400,
    );
    requireThat(
      typeof capacity === "number" &&
        Number.isSafeInteger(capacity) &&
        capacity > 0,
      "Enter a positive seat count.",
      400,
    );
    requireThat(
      typeof quorum === "number" &&
        Number.isSafeInteger(quorum) &&
        quorum >= 0 &&
        quorum <= capacity,
      "Minimum seats must be a whole number from zero to capacity.",
      400,
    );
    if (this.hosted)
      requireThat(
        deposit <= 5 && end - this.now() <= 24 * hour,
        "Demo limit is 5 CKB and 24 hours to event end.",
        400,
      );
    let timeZone: string | null = null;
    if (input.timeZone !== undefined) {
      requireThat(
        typeof input.timeZone === "string" && input.timeZone.length <= 80,
        "Invalid event time zone.",
        400,
      );
      try {
        timeZone = new Intl.DateTimeFormat("en", {
          timeZone: input.timeZone,
        }).resolvedOptions().timeZone;
      } catch {
        requireThat(false, "Invalid event time zone.", 400);
      }
    }
    const id = token(),
      owner = token();
    this.db
      .prepare(
        "INSERT INTO events(id,owner,title,venue,start,end,capacity,deposit,fund,window,auto_close,quorum,time_zone,asset,asset_decimals,udt_script) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      )
      .run(
        id,
        digest(owner),
        label(input.title, 80),
        label(input.venue, 100),
        start,
        end,
        capacity,
        deposit,
        label(input.fund, 80),
        window,
        autoClose ? end + hour : null,
        quorum,
        timeZone,
        asset,
        decimals(asset),
        asset === "CKB" ? null : JSON.stringify(script(asset, this.live)),
      );
    return { id, owner, door: this.doorToken(id) };
  }
  rotateDoor(id: string, owner: string) {
    this.event(id, owner);
    this.db
      .prepare(
        "UPDATE events SET door_epoch=door_epoch+1 WHERE id=? AND owner=?",
      )
      .run(id, digest(owner));
    return { door: this.doorToken(id) };
  }
  // Epoch zero preserves the original HMAC for all existing events.
  private doorToken(id: string) {
    const event = this.db
      .prepare("SELECT door_epoch FROM events WHERE id=?")
      .get(id);
    requireThat(event, "Event not found.", 404);
    const epoch = Number(event.door_epoch);
    return mac(this.key, "showup:door:" + id + (epoch ? ":" + epoch : ""));
  }
  private doorEvent(id: string, auth: string) {
    return this.event(
      id,
      equal(digest(auth), digest(this.doorToken(id))) ? undefined : auth,
    );
  }
  event(id: string, owner?: string) {
    const e = this.db.prepare("SELECT * FROM events WHERE id=?").get(id) as
      (EventData & { owner: string; door_epoch: number }) | undefined;
    requireThat(e, "Event not found.", 404);
    requireThat(
      (e.asset === "CKB" || (e.asset === "tUSD" && this.supportsTusd)) &&
        e.asset_decimals === decimals(e.asset) &&
        e.udt_script ===
          (e.asset === "CKB"
            ? null
            : JSON.stringify(script(e.asset, this.live))),
      "Unsupported event asset.",
    );
    const { owner: hash, door_epoch, ...data } = e;
    if (owner !== undefined)
      requireThat(
        equal(hash, digest(owner)),
        "Use your private organiser link.",
        403,
      );
    const totals = this.db
      .prepare(
        `SELECT
      COUNT(*) FILTER (WHERE status IN ('Locked','Settling','Forfeited') OR checked IS NOT NULL) seats,
      COUNT(*) FILTER (WHERE status IN ('Registered','Issuing','Open')) interested
      FROM tickets WHERE event=?`,
      )
      .get(id)!;
    return {
      ...data,
      payout: this.payout(id),
      quorum_missed:
        data.quorum_count !== null && data.quorum_count < data.quorum,
      cutoff: data.end + closeWindow,
      count: Number(totals.seats),
      interested: Number(totals.interested),
    };
  }
  private payout(id: string) {
    const row = this.db
      .prepare(
        "SELECT payment_hash,amount,fee,payment_preimage,recorded_at FROM payouts WHERE event=?",
      )
      .get(id);
    return row ? ({ ...row } as Payout) : null;
  }
  // Local only. A hosted event owner must never be able to probe unrelated
  // hub payments or publish their preimages. No outbound send or retry here.
  async recordPayout(id: string, owner: string, input: unknown) {
    const event = this.event(id, owner);
    requireThat(
      !this.hosted,
      "Payout recording requires a private local hub.",
      403,
    );
    requireThat(event.closed !== null, "Close the event first.");
    requireThat(!event.payout, "Payout already recorded.");
    const rows = this.ledger(id);
    requireThat(
      rows.every((row) => terminal.includes(row.status)),
      "Wait for all pending invoices.",
    );
    const minimum = Number(
      BigInt(rows.filter((row) => row.status === "Forfeited").length) *
        units(event.deposit, event.asset),
    );
    requireThat(
      Number.isSafeInteger(minimum) && minimum > 0,
      "No payable forfeits or total out of range.",
    );
    // fnn 0.10.1 get_payment supplies no amount or asset. Use the original
    // fixed-amount invoice and explicitly distinguish its claim in the UI.
    const invoice = label(input, 7000);
    const { invoice: parsed } = await this.rpc("hub", "parse_invoice", {
      invoice,
    });
    const payment_hash = parsed?.data?.payment_hash;
    const attrs = parsed?.data?.attrs;
    requireThat(
      parsed?.currency === "Fibt" &&
        parsed.signature &&
        invoiceAsset(event.asset, parsed, this.live) &&
        typeof payment_hash === "string" &&
        /^0x[0-9a-f]{64}$/.test(payment_hash) &&
        attrs.some((a: any) => a?.hash_algorithm === "sha256"),
      "Use a signed SHA-256 " + event.asset + " invoice.",
      400,
    );
    const amount = baseAmount(parsed.amount);
    requireThat(
      amount !== null && amount >= minimum,
      "Invoice must cover all forfeits.",
    );
    requireThat(
      !this.db
        .prepare("SELECT 1 FROM tickets WHERE payment_hash=?")
        .get(payment_hash),
      "Cannot use a ticket invoice.",
    );
    const result = await this.rpc("hub", "get_payment", { payment_hash });
    const fee = baseAmount(result?.fee),
      proof = result?.payment_preimage;
    requireThat(
      result?.payment_hash === payment_hash &&
        result.status === "Success" &&
        fee !== null &&
        (result.amount === undefined || baseAmount(result.amount) === amount) &&
        paymentAsset(event.asset, result, this.live),
      "No matching successful hub payment.",
    );
    requireThat(
      typeof proof === "string" &&
        /^0x[0-9a-f]{64}$/i.test(proof) &&
        receiptHash(proof) === payment_hash,
      "Invalid payout preimage.",
    );
    // Closed, fully terminal tickets cannot change the amount. Both the
    // event and hash are unique even when two requests race across RPCs.
    const saved = this.db
      .prepare("INSERT OR IGNORE INTO payouts VALUES(?,?,?,?,?,?)")
      .run(
        id,
        payment_hash,
        amount,
        fee,
        proof,
        Math.max(event.closed, this.now()),
      );
    requireThat(saved.changes === 1, "Payout already recorded.");
    return this.payout(id)!;
  }
  get ledgerKey() {
    return this.signer.publicKey;
  }
  // Checkpoint on demand. Only a changed public view creates a new head.
  // No RPC, await or snapshot signing on the ticket watcher path.
  signedLedger(id: string, sequence?: number): Head {
    if (sequence !== undefined) {
      const record = this.db
        .prepare("SELECT snapshot FROM ledger_chain WHERE event=? AND seq=?")
        .get(id, sequence);
      requireThat(record, "Snapshot not found.", 404);
      return JSON.parse(String(record.snapshot));
    }
    // Compare a consistent read snapshot without taking the writer lock.
    // If changed, re-read both state and head under the write transaction.
    return this.checkpoint(id, false) ?? this.checkpoint(id, true)!;
  }
  private checkpoint(id: string, write: boolean) {
    this.db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
    try {
      const { closed, deposit, fund, payout, asset } = this.event(id);
      const rows = this.ledger(id);
      const view = {
        closed,
        deposit,
        fund,
        simulated: "simulated" in this.rpc,
        ...(asset === "tUSD"
          ? { asset, ...(this.live ? { liveUdt: true } : {}) }
          : {}),
        payout,
      };
      const state = digest(JSON.stringify({ ...view, rows }));
      const last = this.db
        .prepare(
          "SELECT hash,state,snapshot FROM ledger_chain WHERE event=? ORDER BY seq DESC LIMIT 1",
        )
        .get(id);
      const prior: Head | undefined = last && JSON.parse(String(last.snapshot));
      let head;
      if (prior && last?.state === state) head = prior;
      else if (write) {
        const seq = (prior?.payload.seq ?? 0) + 1;
        head = this.signer.head(id, rows, {
          ...view,
          seq,
          prev: last ? String(last.hash) : null,
          generated_at: Math.max(
            this.now(),
            closed ?? 0,
            payout?.recorded_at ?? 0,
            prior?.payload.generated_at ?? 0,
          ),
        });
        const snapshot = JSON.stringify(head);
        this.db
          .prepare("INSERT INTO ledger_chain VALUES(?,?,?,?,?)")
          .run(id, seq, digest(snapshot), state, snapshot);
      }
      this.db.exec("COMMIT");
      return head;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  ledger(id: string) {
    this.event(id);
    const rows = this.db
      .prepare(
        `SELECT t.payment_hash,t.status,t.checked IS NOT NULL AS checked,r.preimage,
        t.issued,t.received,t.locked,t.dispatched,t.sent,t.finished,t.hub_result,t.payer_at,t.payer_expiry,t.incoming_expiry
        FROM tickets t LEFT JOIN receipts r ON t.payment_hash=r.payment_hash AND t.status='Forfeited' AND t.sent=1
        WHERE event=? AND t.payment_hash IS NOT NULL ORDER BY t.payment_hash`,
      )
      .all(id) as (Stamps & {
      payment_hash: string;
      status: Status;
      checked: number;
      preimage: string | null;
    })[];
    return rows.map((row) => {
      const { payment_hash, status, checked, preimage } = row;
      return {
        payment_hash,
        status,
        checked: Boolean(checked),
        timeline: timeline(row),
        ...(preimage && status === "Forfeited"
          ? { payment_preimage: preimage }
          : {}),
      };
    });
  }
  // Optional payer evidence. Never delay the watcher or infer a balance
  // from the deposit. A failed attempt alone cannot identify a refund.
  async collectReceipts() {
    const rows = this.db
      .prepare(
        `SELECT event,wallet,payment_hash,status,payer_channel,final_balance FROM tickets
      WHERE wallet IS NOT NULL AND failed=0 AND finished>? AND (
        (status='Forfeited' AND sent=1 AND (fee IS NULL OR payment_hash NOT IN (SELECT payment_hash FROM receipts)))
        OR (status='Refunded' AND payer_expiry IS NOT NULL AND (fee IS NULL OR (payer_channel IS NOT NULL AND final_balance IS NULL)))
      ) ORDER BY (SELECT MAX(seq) FROM rpc_log
         WHERE payment_hash=tickets.payment_hash AND method='get_payment'), finished DESC LIMIT 6`,
      )
      .all(this.now() - 60000) as (Pick<
      Row,
      "event" | "status" | "payer_channel" | "final_balance"
    > & { wallet: Wallet; payment_hash: string })[];
    await Promise.all(
      rows.map(async (r) => {
        const { wallet, payment_hash } = r;
        const result = await this.ticketRpc(r, wallet, "get_payment", {
          payment_hash,
        }).catch(() => null);
        const refund = r.status === "Refunded";
        const { asset } = this.event(r.event);
        if (
          result?.payment_hash !== payment_hash ||
          !paymentAsset(asset, result, this.live) ||
          result.status !== (refund ? "Failed" : "Success")
        )
          return;
        this.db
          .prepare(
            "UPDATE tickets SET payer_at=? WHERE payment_hash=? AND payer_at IS NULL",
          )
          .run(this.now(), payment_hash);
        const fee = baseAmount(result.fee);
        if (fee !== null)
          this.db
            .prepare(
              "UPDATE tickets SET fee=? WHERE payment_hash=? AND fee IS NULL",
            )
            .run(fee, payment_hash);
        if (refund) {
          if (!r.payer_channel || r.final_balance !== null) return;
          const data = await this.ticketRpc(
            r,
            wallet,
            "list_channels",
            {},
          ).catch(() => null);
          const c = data?.channels?.find(
            (c: Channel) =>
              c.channel_id && digest(c.channel_id) === r.payer_channel,
          );
          if (
            !c ||
            c.pending_tlcs.some(
              (t: Channel["pending_tlcs"][number]) =>
                t.payment_hash === payment_hash &&
                t.status?.Outbound !== "RemoveAckConfirmed",
            )
          )
            return;
          const balance = spendable(c, asset, this.live);
          if (balance !== null)
            this.db
              .prepare(
                "UPDATE tickets SET final_balance=? WHERE payment_hash=? AND final_balance IS NULL",
              )
              .run(balance, payment_hash);
          return;
        }
        const proof = result?.payment_preimage;
        if (
          typeof proof !== "string" ||
          !/^0x[0-9a-f]{64}$/i.test(proof) ||
          receiptHash(proof) !== payment_hash
        )
          return;
        this.db
          .prepare(
            `INSERT OR IGNORE INTO receipts(payment_hash,preimage)
        SELECT payment_hash,? FROM tickets WHERE payment_hash=? AND status='Forfeited' AND sent=1`,
          )
          .run(proof, payment_hash);
      }),
    );
  }
  // Retain a bounded window in temporary SQLite. Polls never fsync or
  // accumulate on disk. Log only known outcomes, never arguments or errors.
  private async ticketRpc(
    r: Pick<Row, "event" | "payment_hash">,
    node: NodeName,
    method: string,
    params: Record<string, unknown>,
  ) {
    const at = this.now(),
      start = performance.now();
    let outcome = "Error";
    try {
      const result = await this.rpc(node, method, params);
      const status = result?.status;
      outcome = [
        "Open",
        "Received",
        "Paid",
        "Expired",
        "Cancelled",
        "Inflight",
        "Failed",
        "Success",
        "Unknown",
      ].includes(status)
        ? status
        : "OK";
      return result;
    } catch (error) {
      if (error instanceof MissingInvoice) outcome = "Missing";
      throw error;
    } finally {
      const ms = Math.round(performance.now() - start);
      try {
        const { lastInsertRowid } = this.db
          .prepare(
            "INSERT INTO rpc_log(event,payment_hash,at,node,method,outcome,ms) VALUES(?,?,?,?,?,?,?)",
          )
          .run(r.event, r.payment_hash, at, node, method, outcome, ms);
        if (Number(lastInsertRowid) % 128 === 0)
          this.db
            .prepare("DELETE FROM rpc_log WHERE seq<=?")
            .run(Number(lastInsertRowid) - 2048);
      } catch {
        /* Diagnostics must never change an RPC result. */
      }
    }
  }
  private activity(id: string) {
    return this.db
      .prepare(
        `SELECT seq,at,node,method,payment_hash,outcome,ms,
        (SELECT fee FROM tickets WHERE payment_hash=recent.payment_hash AND wallet=recent.node AND method='get_payment' AND ((status='Forfeited' AND outcome='Success') OR (status='Refunded' AND outcome='Failed'))) fee FROM (
      SELECT *,row_number() OVER(PARTITION BY payment_hash,node,method,outcome ORDER BY at DESC,seq DESC) AS n
      FROM rpc_log WHERE event=?
    ) recent WHERE n=1 ORDER BY at DESC, seq DESC LIMIT 24`,
      )
      .all(id) as {
      seq: number;
      fee: number | null;
      at: number;
      node: NodeName;
      method: string;
      payment_hash: string;
      outcome: string;
      ms: number;
    }[];
  }
  private liquidityCache = new Map<
    Asset,
    { until: number; read: Promise<number | null> }
  >();
  inbound(asset: Asset = "CKB") {
    requireThat(
      asset === "CKB" || (asset === "tUSD" && this.supportsTusd),
      "Unknown liquidity asset.",
      400,
    );
    const now = this.now();
    const cached = this.liquidityCache.get(asset);
    if (cached && now < cached.until) return cached.read;
    const read = this.rpc("hub", "list_channels", {})
      .then(({ channels }: { channels: Channel[] }) => {
        let total = 0;
        for (const c of channels) {
          if (
            c.state.state_name !== "ChannelReady" ||
            !matches(asset, c.funding_udt_type_script, this.live)
          )
            continue;
          total += Math.max(
            0,
            Number(c.remote_balance) - Number(c.received_tlc_balance),
          );
        }
        return Number.isSafeInteger(total) ? total / scale(asset) : null;
      })
      .catch(() => null);
    this.liquidityCache.set(asset, { until: now + 10000, read });
    return read;
  }
  roster(id: string, auth: string, manage = false) {
    const event = manage ? this.event(id, auth) : this.doorEvent(id, auth);
    const guests = this.db
      .prepare(
        `SELECT name,qr,status,checked,locked,finished,withdrawn,quorum_release,
        (SELECT ms FROM rpc_log WHERE payment_hash=tickets.payment_hash AND method='cancel_invoice'
        AND outcome!='Error' ORDER BY seq DESC LIMIT 1) AS cancel_ms,
        (received IS NOT NULL OR locked IS NOT NULL) AS paid FROM tickets WHERE event=? ORDER BY rowid`,
      )
      .all(id) as (Pick<
      Row,
      | "name"
      | "qr"
      | "status"
      | "checked"
      | "locked"
      | "finished"
      | "withdrawn"
      | "quorum_release"
    > & { paid: number; cancel_ms: number | null })[];
    const refunds = guests.filter((g) => g.status === "Refunded");
    const stats = {
      Tickets: guests.length,
      Interested: event.interested,
      Locked: guests.filter((g) => g.status === "Locked").length,
      "Checked in": guests.filter((g) => g.checked !== null).length,
      "Door refunds": refunds.filter((g) => g.checked !== null).length,
      "Withdrawal refunds": refunds.filter((g) => g.withdrawn).length,
      "Quorum releases": refunds.filter((g) => g.quorum_release).length,
      "Other refunds": refunds.filter(
        (g) => g.checked === null && !g.withdrawn && !g.quorum_release,
      ).length,
      Withdrawn: guests.filter((g) => g.status === "Withdrawn").length,
      Expired: guests.filter((g) => g.status === "Expired").length,
      Pending: guests.filter(
        (g) => g.paid && (g.status === "Refunding" || g.status === "Settling"),
      ).length,
      Forfeited: guests.filter((g) => g.status === "Forfeited").length,
    };
    // Fees are known only for verified terminal payer sessions. Count every
    // forfeit, even when its RPC has already fallen out of the activity feed.
    const fees = manage
      ? this.db
          .prepare(
            `SELECT count(fee) known, total(fee) amount FROM tickets
       WHERE event=? AND status='Forfeited'`,
          )
          .get(id)
      : undefined;
    return {
      event,
      stats,
      payerFees:
        fees &&
        Number(fees.known) === stats.Forfeited &&
        Number.isSafeInteger(fees.amount)
          ? Number(fees.amount)
          : null,
      money: {
        Held: stats.Locked * event.deposit,
        Released: refunds.length * event.deposit,
        Forfeited: stats.Forfeited * event.deposit,
        Pending: stats.Pending * event.deposit,
      },
      guests,
      ledger: this.ledger(id),
      activity: manage ? this.activity(id) : undefined,
      door: manage ? this.doorToken(id) : undefined,
    };
  }
  register(event: string, name: unknown) {
    const e = this.event(event);
    requireThat(
      !e.closed && e.quorum_count === null && this.now() < e.start,
      "Registration has ended.",
    );

    const ticket = token();
    this.db
      .prepare(
        "INSERT INTO tickets(id,event,name,qr,status) VALUES (?,?,?,?,'Registered')",
      )
      .run(digest(ticket), event, label(name, 48), token());
    return { ticket };
  }
  row(id: string) {
    const row = this.db.prepare("SELECT * FROM tickets WHERE id=?").get(id) as
      Row | undefined;
    requireThat(row, "Ticket not found.", 404);
    return row;
  }
  ticket(ticket: string) {
    const record = this.row(digest(ticket));
    const {
      id,
      secret,
      sent,
      qr,
      invoice,
      payer_channel,
      issued,
      dispatched,
      hub_result,
      payer_at,
      ...row
    } = record;
    const event = this.event(row.event);
    return {
      ...row,
      event,
      timeline: timeline(record),
      qr: row.status === "Locked" ? qr : null,
      invoice:
        row.status === "Open" &&
        event.quorum_count === null &&
        this.now() < event.start
          ? invoice
          : null,
    };
  }
  reveal(row: Row) {
    return unseal(this.key, row.payment_hash!, row.secret!);
  }
  async confirm(ticket: string) {
    const id = digest(ticket),
      row = this.row(id),
      e = this.event(row.event);
    if (row.status === "Registered") {
      const now = this.now();
      requireThat(
        now >= e.start - e.window * hour &&
          now < e.start &&
          e.quorum_count === null &&
          !e.closed,
        "Confirmation is outside the event window.",
      );
      requireThat(
        e.count < e.capacity,
        "All seats are taken. Try again if a guest withdraws.",
      );
      const { hash, sealed } = seal(this.key);
      // Save the hash before the RPC. A lost response can be recovered by hash.
      this.db
        .prepare(
          "UPDATE tickets SET status='Issuing',payment_hash=?,secret=?,deadline=? WHERE id=?",
        )
        .run(hash, sealed, clocks(e.end, now).deadline, id);
    }
    await this.sync(id);
    return this.ticket(ticket);
  }
  async checkPayment(ticket: string) {
    const before = this.ticket(ticket);
    requireThat(before.invoice, "Invoice unavailable.");
    const hub = await this.ticketRpc(
      { event: before.event.id, payment_hash: before.payment_hash },
      "hub",
      "get_invoice",
      {
        payment_hash: before.payment_hash,
      },
    );
    this.checkUdt(before.event, before.payment_hash, hub, before.invoice);
    // A competing payment or withdrawal may have won during the lookup.
    const t = this.ticket(ticket);
    requireThat(
      hub.status === "Open" &&
        t.invoice &&
        !t.event.closed &&
        t.event.count < t.event.capacity &&
        (!t.wallet || t.failed) &&
        !this.sending.has(digest(ticket)),
      "Invoice or seat unavailable. Check your payment status.",
    );
    return { available: true };
  }
  async pay(ticket: string, wallet: unknown) {
    const id = digest(ticket),
      row = this.row(id);
    requireThat(
      wallet === "alice" || wallet === "bob",
      "Unknown demo wallet.",
      400,
    );
    if (this.sending.has(id) || row.locked || (row.wallet && !row.failed))
      return this.ticket(ticket);
    this.sending.add(id);
    try {
      requireThat(row.status === "Open", "Invoice unavailable.");
      const params = { payment_hash: row.payment_hash };
      if (row.wallet) {
        const prior = await this.ticketRpc(
          row,
          row.wallet,
          "get_payment",
          params,
        );
        requireThat(
          ["Failed", "Unknown"].includes(prior.status),
          "Previous payment is still pending.",
        );
      }
      const hub = await this.ticketRpc(row, "hub", "get_invoice", params);
      const current = this.row(id);
      const event = this.event(current.event);
      requireThat(
        hub.status === "Open" &&
          current.status === "Open" &&
          event.quorum_count === null &&
          this.now() < event.start &&
          event.count < event.capacity,
        "Invoice or seat unavailable.",
      );
      this.checkUdt(event, row.payment_hash, hub, row.invoice);
      if (this.hosted) this.reserveDemo(wallet, event);
      // Persist before send. Never auto-replay a possibly accepted payment.
      this.db
        .prepare(
          "UPDATE tickets SET wallet=?,failed=0,fail_reason=NULL WHERE id=?",
        )
        .run(wallet, id);
      try {
        const sent = await this.ticketRpc(row, wallet, "send_payment", {
          invoice: row.invoice,
          max_fee_amount: hex(scale(event.asset) / 100),
          tlc_expiry_limit: hex(expiryLimit(row.delta, wallet)),
        });
        if (sent.status === "Failed") throw Error(sent.failed_error);
      } catch (err) {
        // A transport failure can hide a successful send. Only the watcher
        // enables retry, after checking the payer and the open invoice.
        this.db
          .prepare("UPDATE tickets SET fail_reason=? WHERE id=?")
          .run(paymentError(err), id);
      }
    } finally {
      this.sending.delete(id);
    }
    return this.ticket(ticket);
  }
  withdraw(ticket: string) {
    const id = digest(ticket),
      r = this.row(id);
    if (
      terminal.includes(r.status) ||
      r.status === "Refunding" ||
      r.status === "Settling"
    )
      return this.ticket(ticket);
    const event = this.event(r.event);
    requireThat(
      event.quorum_count === null && this.now() < event.start,
      "Withdrawal closed at event start.",
    );
    if (r.payment_hash) {
      this.db
        .prepare(
          "UPDATE tickets SET status='Refunding',withdrawn=1,secret=NULL WHERE id=?",
        )
        .run(id);
    } else this.finish(id, "Withdrawn");
    return this.ticket(ticket);
  }
  check(id: string, auth: string, qr: unknown) {
    const e = this.decideQuorum(this.doorEvent(id, auth), this.now());
    requireThat(!e.quorum_missed, "Cancelled · Quorum not met.");
    requireThat(
      !e.quorum || e.quorum_count !== null,
      "Check-in opens at event start after quorum is confirmed.",
    );
    requireThat(typeof qr === "string", "Scan a ShowUp ticket.", 400);
    requireThat(
      !/^fib[tdm]1/i.test(qr) || qr.length === 32,
      "Payment invoice. Scan the door ticket instead.",
      400,
    );
    const r = this.db
      .prepare("SELECT * FROM tickets WHERE event=? AND qr=?")
      .get(id, qr) as Row | undefined;
    requireThat(r, "Ticket does not match this event.", 404);
    if (r.checked) return { checked: r.checked, duplicate: true };
    requireThat(
      !["Issuing", "Open"].includes(r.status),
      "Deposit unconfirmed. Wait for the door QR and scan again.",
    );
    requireThat(
      !e.closed &&
        r.status === "Locked" &&
        this.now() < (e.auto_close ?? e.cutoff) &&
        this.now() + settleMargin < r.deadline!,
      "No active hold for this ticket.",
    );
    const checked = this.now();
    this.db
      .prepare(
        "UPDATE tickets SET checked=?,status='Refunding',secret=NULL WHERE id=?",
      )
      .run(checked, r.id);
    return { checked, duplicate: false };
  }
  close(id: string, owner: string) {
    return this.closeEvent(this.event(id, owner));
  }
  // Freeze the admitted roster once. No RPC can interleave the count,
  // closure and destruction of every undispatched secret on a miss.
  private decideQuorum(e: ReturnType<Engine["event"]>, now: number) {
    if (!e.quorum || e.quorum_count !== null || e.closed || now < e.start)
      return e;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const count = Number(
        this.db
          .prepare(
            "SELECT COUNT(*) n FROM tickets WHERE event=? AND status='Locked' AND locked<?",
          )
          .get(e.id, e.start)!.n,
      );
      const missed = count < e.quorum;
      this.db
        .prepare("UPDATE events SET quorum_count=?,closed=? WHERE id=?")
        .run(count, missed ? now : null, e.id);
      if (missed) {
        this.db
          .prepare(
            `UPDATE tickets SET status='Expired',finished=? WHERE event=? AND status='Registered'`,
          )
          .run(now, e.id);
        this.db
          .prepare(
            `UPDATE tickets SET secret=NULL,status='Refunding',quorum_release=1
          WHERE event=? AND sent=0 AND status IN ('Issuing','Open','Locked')`,
          )
          .run(e.id);
      }
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
    return this.event(e.id);
  }
  private closeEvent(event: ReturnType<Engine["event"]>) {
    const now = this.now();
    const e = this.decideQuorum(event, now);
    if (e.closed) return e;
    const { id } = e;
    requireThat(now >= e.end, "Wait until the scheduled end to close.");
    // Only previously confirmed holds qualify. Unknown or late payments fail back.
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare("UPDATE events SET closed=? WHERE id=?").run(now, id);
      this.db
        .prepare(
          `UPDATE tickets SET status=CASE
    WHEN status='Registered' THEN 'Expired'
    WHEN status='Locked' AND checked IS NULL AND ? < ? AND deadline>? THEN 'Settling'
    ELSE 'Refunding' END WHERE event=? AND status IN ('Registered','Issuing','Open','Locked')`,
        )
        .run(now, e.cutoff, now + settleMargin, id);
      this.db
        .prepare(
          "UPDATE tickets SET secret=NULL WHERE event=? AND status='Refunding'",
        )
        .run(id);
      this.db
        .prepare(
          "UPDATE tickets SET finished=? WHERE event=? AND status='Expired' AND finished IS NULL",
        )
        .run(now, id);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    return this.event(id);
  }
  sync(id: string) {
    const running = this.jobs.get(id);
    if (running) return running;
    const job = this.reconcile(id).finally(() => this.jobs.delete(id));
    this.jobs.set(id, job);
    return job;
  }
  async sweep() {
    const now = this.now();
    for (const row of this.db
      .prepare(
        "SELECT id FROM events WHERE closed IS NULL AND quorum>0 AND quorum_count IS NULL AND start<=?",
      )
      .all(now))
      this.decideQuorum(this.event(String(row.id)), now);
    const due = this.db
      .prepare(
        "SELECT id FROM events WHERE closed IS NULL AND COALESCE(auto_close,end+?)<=?",
      )
      .all(closeWindow, this.now());
    for (const row of due) this.closeEvent(this.event(String(row.id)));
    // Avoid repeatedly scanning every free RSVP in the worker pool.
    this.db
      .prepare(
        "UPDATE tickets SET status='Expired',finished=? WHERE status='Registered' AND event IN (SELECT id FROM events WHERE start<=?)",
      )
      .run(this.now(), this.now());
    const rows = this.db
      .prepare(
        "SELECT id FROM tickets WHERE status IN ('Issuing','Open','Locked','Refunding','Settling')",
      )
      .all();
    // Bound concurrent RPC calls even if the node is offline.
    const worker = async () => {
      for (let r = rows.pop(); r; r = rows.pop()) {
        try {
          await this.sync(String(r.id));
        } catch {
          console.warn("Ticket reconciliation deferred. Check local nodes.");
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, rows.length) }, worker));
  }
  finish(id: string, status: Status, hub: Row["hub_result"] = null) {
    this.db
      .prepare(
        "UPDATE tickets SET status=?,finished=?,hub_result=?,secret=NULL WHERE id=?",
      )
      .run(status, this.now(), hub, id);
  }
  private finalStatus(r: Row, status: string) {
    if (status === "Paid") this.finish(r.id, "Forfeited", status);
    else if (status === "Cancelled" || status === "Expired")
      this.finish(
        r.id,
        r.locked || r.received
          ? "Refunded"
          : r.withdrawn
            ? "Withdrawn"
            : "Expired",
        status,
      );
    else return false;
    return true;
  }
  private async recordExpiry(r: Row) {
    const { asset } = this.event(r.event);
    let channelHash: string | null = null,
      held: number | null = null;
    const expiry = async (
      node: "hub" | Wallet,
      direction: "Inbound" | "Outbound",
    ) => {
      const { channels } = await this.ticketRpc(r, node, "list_channels", {});
      let latest = 0;
      for (const channel of channels ?? [])
        for (const tlc of channel.pending_tlcs ?? []) {
          if (
            matches(asset, channel.funding_udt_type_script, this.live) &&
            tlc.payment_hash === r.payment_hash &&
            tlc.status?.[direction] &&
            tlc.status[direction] !== "RemoveAckConfirmed"
          ) {
            latest = Math.max(latest, Number(tlc.expiry));
            if (direction === "Outbound" && channel.channel_id) {
              const balance = spendable(channel, asset, this.live);
              if (balance !== null) {
                held = balance;
                channelHash = digest(channel.channel_id);
              }
            }
          }
        }
      return latest || null;
    };
    const [incoming, payer] = await Promise.all([
      expiry("hub", "Inbound").catch(() => null),
      r.wallet && !r.failed
        ? expiry(r.wallet, "Outbound").catch(() => null)
        : null,
    ]);
    this.db
      .prepare(
        "UPDATE tickets SET incoming_expiry=COALESCE(?,incoming_expiry),payer_expiry=COALESCE(?,payer_expiry),payer_channel=COALESCE(payer_channel,?),held_balance=COALESCE(held_balance,?) WHERE id=?",
      )
      .run(incoming, payer, channelHash, held, r.id);
  }
  async reconcile(id: string) {
    let r = this.row(id);
    if (terminal.includes(r.status)) return;
    let e = this.event(r.event);
    if (r.status === "Registered") {
      if (this.now() >= e.start) this.finish(id, "Expired");
      return;
    }
    const params = { payment_hash: r.payment_hash };
    let invoice;
    try {
      invoice = await this.ticketRpc(r, "hub", "get_invoice", params);
    } catch (err) {
      if (!(err instanceof MissingInvoice) || r.invoice) throw err;
      r = this.row(id);
      if (r.status !== "Issuing" || this.now() >= e.start) {
        this.finish(id, r.withdrawn ? "Withdrawn" : "Expired");
        return;
      }
      const { deadline, ...timing } = clocks(e.end, this.now());
      this.db
        .prepare("UPDATE tickets SET deadline=?,delta=? WHERE id=?")
        .run(deadline, Number(timing.final_expiry_delta), id);
      invoice = await this.ticketRpc(r, "hub", "new_invoice", {
        ...params,
        ...timing,
        amount: hex(units(e.deposit, e.asset)),
        ...(e.asset === "tUSD"
          ? { udt_type_script: script(e.asset, this.live) }
          : {}),
        currency: "Fibt",
        hash_algorithm: "sha256",
      });
      invoice.status = "Open";
    }
    this.checkUdt(e, r.payment_hash, invoice, r.invoice);
    // A scan, withdrawal, quorum decision or close can commit during the RPC.
    if (e.quorum) e = this.decideQuorum(this.event(r.event), this.now());
    r = this.row(id);
    const status = invoice.status;
    if (this.finalStatus(r, status) || r.sent) return;
    if (status !== "Received" && status !== "Open") return;
    if (!r.invoice)
      this.db
        .prepare(
          "UPDATE tickets SET invoice=?,issued=COALESCE(issued,?) WHERE id=?",
        )
        .run(invoice.invoice_address, this.now(), id);
    const now = this.now();
    if (status === "Received" && !r.received)
      this.db.prepare("UPDATE tickets SET received=? WHERE id=?").run(now, id);
    if (
      r.status === "Refunding" ||
      now >= e.cutoff ||
      // Received can outlive the TLC. Never dispatch past the safety margin.
      now + settleMargin >= r.deadline! ||
      (!r.locked && (now >= e.start || e.quorum_count !== null)) ||
      // Unpaid invoices cannot reserve seats. Recount after the RPC and
      // commit admission without yielding, including concurrent last-seat races.
      (status === "Received" &&
        !r.locked &&
        this.event(r.event).count >= e.capacity) ||
      (status === "Open" && r.locked)
    ) {
      this.db
        .prepare(
          "UPDATE tickets SET status='Refunding',secret=NULL,dispatched=COALESCE(dispatched,?) WHERE id=?",
        )
        .run(now, id);
      await this.ticketRpc(r, "hub", "cancel_invoice", params);
    } else if (r.status === "Settling" && status === "Received") {
      // Acknowledgement can precede Paid, or be lost. After dispatch only observe.
      const payment_preimage = this.reveal(r);
      this.db
        .prepare(
          "UPDATE tickets SET sent=1,secret=NULL,dispatched=? WHERE id=?",
        )
        .run(now, id);
      await this.ticketRpc(r, "hub", "settle_invoice", {
        ...params,
        payment_preimage,
      });
    } else if (status === "Received") {
      this.db
        .prepare(
          "UPDATE tickets SET status='Locked',locked=COALESCE(locked,?) WHERE id=?",
        )
        .run(now, id);
      if (!r.incoming_expiry || (r.wallet && !r.failed && !r.payer_expiry))
        await this.recordExpiry(r);
      return;
    } else {
      this.db.prepare("UPDATE tickets SET status=? WHERE id=?").run("Open", id);
      if (r.wallet && !r.failed && !this.sending.has(id)) {
        const result = await this.ticketRpc(r, r.wallet, "get_payment", params);
        if (result.status === "Failed" || result.status === "Unknown")
          this.db
            .prepare(
              "UPDATE tickets SET failed=1,fail_reason=? WHERE id=? AND status='Open' AND wallet=?",
            )
            .run(
              result.failed_error
                ? paymentError(result.failed_error)
                : (r.fail_reason ??
                    (result.status === "Unknown"
                      ? "No payment session found."
                      : "Payment failed.")),
              id,
              r.wallet,
            );
      }
      return;
    }
    const final = await this.ticketRpc(r, "hub", "get_invoice", params);
    this.checkUdt(e, r.payment_hash, final, r.invoice);
    this.finalStatus(this.row(id), final.status);
  }
}
