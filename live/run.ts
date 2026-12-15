// Deliberately separate from the event API. One dedicated, direct CKB lane.
// The HTTP caller supplies neither payment parameters nor an invoice.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import {
  ckb,
  hex,
  testnet,
  MissingInvoice,
  type Rpc,
  type NodeName,
} from "../fiber.ts";
import { digest, mac, seal, unseal, token, receiptHash } from "../runtime.ts";
import { invoiceAsset } from "../assets.ts";

const hour = 3600000;
const day = 24 * hour;
const hashPattern = /^0x[0-9a-f]{64}$/;
export const limits = Object.freeze({
  amount: 1,
  reserve: 10,
  concurrent: 1,
  perHour: 3,
  perDay: 40,
  settledPerDay: 20,
  timeoutSeconds: 120,
  noShowSeconds: 15,
});
const delta = 9600000;
const terms = {
  amount: hex(ckb),
  currency: "Fibt",
  hash_algorithm: "sha256",
  expiry: hex(300),
  final_expiry_delta: hex(delta),
  allow_mpp: false,
};
const payment = {
  max_fee_amount: hex(0),
  tlc_expiry_limit: hex(delta + 4 * hour),
  max_parts: hex(1),
};
type Phase =
  | "starting"
  | "paying"
  | "held"
  | "closing"
  | "cancelling"
  | "settling"
  | "returnDue"
  | "returning"
  | "refunded"
  | "returned"
  | "cancelled";
type Row = {
  id: string;
  hash: string;
  sealed: Uint8Array | null;
  phase: Phase;
  created: number;
  deadline: number;
  actionAt: number | null;
  decision: string | null;
  attempt: number | null;
  returnHash: string | null;
  returnAt: number | null;
  pause: string | null;
  beforeAlice: number;
  beforeHub: number;
  channel: string;
};
type Snapshot = {
  nodes: Record<NodeName, boolean>;
  ready: boolean;
  alice: number | null;
  hub: number | null;
  channel: string;
  aliceKey: string;
  hubKey: string;
  idle: boolean;
  held: boolean;
};
export class Refusal extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}
function expect(ok: unknown): asserts ok {
  if (!ok) throw Error("Unexpected Fiber response");
}
function amount(value: unknown) {
  expect(
    typeof value === "string" &&
      /^0x[0-9a-f]+$/i.test(value) &&
      Number.isSafeInteger(Number(value)),
  );
  return Number(value);
}
function verifiedInvoice(i: any, hash: string, payee: string) {
  expect(
    i?.currency === "Fibt" &&
      i.signature &&
      i.data?.payment_hash === hash &&
      hashPattern.test(hash) &&
      amount(i.amount) === ckb &&
      invoiceAsset("CKB", i, true),
  );
  const attrs = i.data.attrs;
  for (const [key, value] of [
    ["payee_public_key", payee],
    ["hash_algorithm", "sha256"],
  ]) {
    const found = attrs.filter((a: object) => Object.hasOwn(a, key));
    expect(found.length === 1 && found[0][key] === value);
  }
}
function completed(p: any, hash: string) {
  return (
    p?.payment_hash === hash &&
    p.status === "Success" &&
    amount(p.fee) === 0 &&
    hashPattern.test(p.payment_preimage) &&
    receiptHash(p.payment_preimage) === hash
  );
}
function empty(): Snapshot {
  return {
    nodes: { hub: false, alice: false, bob: false },
    ready: false,
    alice: null,
    hub: null,
    channel: "",
    aliceKey: "",
    hubKey: "",
    idle: false,
    held: false,
  };
}
export class PublicRuns {
  private db: DatabaseSync;
  private key: Buffer;
  private rpc: Rpc;
  private now: () => number;
  private current?: Promise<void>;
  private cached?: { at: number; value: Promise<Snapshot> };
  private admitting = false;
  private reviewAt = 0;
  constructor(dir: string, rpc: Rpc, now = Date.now) {
    this.rpc = rpc;
    this.now = now;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = dir + "/live.sqlite",
      key = dir + "/live.key";
    if (!existsSync(key)) {
      if (existsSync(file)) throw Error("Restore the public demo key.");
      writeFileSync(key, Buffer.from(token()), { flag: "wx", mode: 0o600 });
    }
    this.key = readFileSync(key);
    expect(this.key.length === 32);
    this.db = new DatabaseSync(file);
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=2000;
      CREATE TABLE IF NOT EXISTS runs(
        id TEXT PRIMARY KEY, hash TEXT UNIQUE NOT NULL, sealed BLOB, client TEXT NOT NULL,
        phase TEXT NOT NULL, created INTEGER NOT NULL, deadline INTEGER NOT NULL,
        actionAt INTEGER, decision TEXT, attempt INTEGER, returnHash TEXT UNIQUE, returnAt INTEGER, pause TEXT,
        beforeAlice INTEGER NOT NULL, beforeHub INTEGER NOT NULL, channel TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
      CREATE UNIQUE INDEX IF NOT EXISTS single_active ON runs(done) WHERE done=0;
      CREATE TABLE IF NOT EXISTS audit(hash TEXT, time INTEGER, action TEXT);
      UPDATE runs SET phase='cancelling',decision='restart',sealed=NULL
        WHERE done=0 AND phase IN ('starting','paying','held','closing');`);
  }
  private active() {
    return this.db.prepare("SELECT * FROM runs WHERE done=0").get() as
      Row | undefined;
  }
  private usage(now: number, client = "") {
    const midnight = Math.floor(now / day) * day;
    const row = this.db
      .prepare(
        `SELECT count(*) FILTER(WHERE created>=?) AS runs,
      count(*) FILTER(WHERE attempt>=? OR returnAt>=?) AS settledOrReserved,
      count(*) FILTER(WHERE created>? AND client=?) AS recent FROM runs`,
      )
      .get(midnight, midnight, midnight, now - hour, client)!;
    return {
      runs: Number(row.runs),
      settledOrReserved: Number(row.settledOrReserved),
      recent: Number(row.recent),
    };
  }
  private log(r: Row, action: string) {
    this.db
      .prepare("INSERT INTO audit VALUES(?,?,?)")
      .run(r.hash, this.now(), action);
  }
  private pause(r: Row, reason: string) {
    if (
      !this.db
        .prepare("UPDATE runs SET pause=? WHERE id=? AND pause IS NULL")
        .run(reason, r.id).changes
    )
      return;
    this.log(r, reason);
  }
  private finish(r: Row, phase: "cancelled" | "refunded" | "returned") {
    this.db
      .prepare(
        "UPDATE runs SET phase=?,done=1,sealed=NULL,pause=NULL WHERE id=?",
      )
      .run(phase, r.id);
    this.log(r, phase);
    this.cached = undefined;
  }
  private async snapshot(hash?: string): Promise<Snapshot> {
    const s = empty();
    const check = async (n: NodeName) => {
      try {
        const info = await this.rpc(n, "node_info");
        expect(
          info?.chain_hash === testnet &&
            /^0\.10\.\d+$/.test(info.version) &&
            typeof info.pubkey === "string" &&
            info.pubkey,
        );
        const [{ channels }, { peers }] = await Promise.all([
          this.rpc(n, "list_channels", {}),
          this.rpc(n, "list_peers"),
        ]);
        expect(Array.isArray(channels));
        s.nodes[n] = true;
        return {
          key: info.pubkey as string,
          channels,
          peers: new Set<string>(peers.map((p: any) => p.pubkey)),
        };
      } catch {
        return null;
      }
    };
    const [a, h] = await Promise.all([
      check("alice"),
      check("hub"),
      check("bob"),
    ]);
    if (
      !a ||
      !h ||
      a.key === h.key ||
      !a.peers.has(h.key) ||
      !h.peers.has(a.key)
    )
      return s;
    const match = (cs: any[], peer: string) =>
      cs.filter(
        (c) =>
          c.pubkey === peer &&
          c.state?.state_name === "ChannelReady" &&
          c.enabled === true &&
          !c.is_one_way &&
          c.funding_udt_type_script == null,
      );
    const left = match(a.channels, h.key),
      right = match(h.channels, a.key);
    if (left.length !== 1 || right.length !== 1) return s;
    const [x, y] = [left[0], right[0]];
    if (!x.channel_id || x.channel_id !== y.channel_id) return s;
    const [al, hl, ao, ho, ai, hi] = [
      x.local_balance,
      y.local_balance,
      x.offered_tlc_balance,
      y.offered_tlc_balance,
      x.received_tlc_balance,
      y.received_tlc_balance,
    ].map(amount);
    s.ready = true;
    s.aliceKey = a.key;
    s.hubKey = h.key;
    s.channel = x.channel_id;
    s.alice = al - ao;
    s.hub = hl - ho;
    s.idle = !ao && !ho && !ai && !hi;
    s.held =
      !!hash &&
      ao === ckb &&
      hi === ckb &&
      !ai &&
      !ho &&
      [x, y].every((c) =>
        c.pending_tlcs.some((t: any) => t.payment_hash === hash),
      );
    return s;
  }
  async health() {
    const now = this.now();
    if (!this.cached || now - this.cached.at >= 2500)
      this.cached = { at: now, value: this.snapshot().catch(empty) };
    const s = await this.cached.value;
    const r = this.active(),
      { runs, settledOrReserved } = this.usage(this.now());
    const reserveOk = s.alice !== null && s.alice >= (limits.reserve + 1) * ckb;
    const reason =
      r?.pause ??
      (!s.ready
        ? "Direct testnet channel unavailable."
        : !r && !s.idle
          ? "Channel busy."
          : !reserveOk
            ? "Payer reserve reached."
            : runs >= limits.perDay || settledOrReserved >= limits.settledPerDay
              ? "Daily limit reached."
              : null);
    return {
      nodes: s.nodes,
      channelReady: s.ready,
      spendable: {
        alice: s.alice === null ? null : s.alice / ckb,
        hub: s.hub === null ? null : s.hub / ckb,
      },
      reserveOk,
      limits,
      today: { runs, settledOrReserved },
      active: !!r,
      paused: !!reason,
      reason,
    };
  }
  read(key: string) {
    const r = this.db
      .prepare("SELECT * FROM runs WHERE id=?")
      .get(digest(key)) as Row | undefined;
    if (!r) throw new Refusal("Unknown run.", 404);
    return {
      phase: r.phase,
      paymentHash: r.hash,
      returnHash: r.returnHash,
      deadline: r.deadline,
      closesAt: r.actionAt,
      reason: r.pause,
    };
  }
  async start(ip: string) {
    const client = mac(this.key, "ip/" + ip);
    const admit = () => {
      const r = this.active();
      if (r?.pause) throw new Refusal(r.pause, 503);
      if (r)
        throw new Refusal(
          "Another live run is active. Try again shortly.",
          429,
        );
      const u = this.usage(this.now(), client);
      if (u.recent >= limits.perHour)
        throw new Refusal(
          "Three runs per hour per address. Try again later.",
          429,
        );
      if (
        u.runs >= limits.perDay ||
        u.settledOrReserved >= limits.settledPerDay
      )
        throw new Refusal("Daily limit reached. Try after midnight UTC.", 429);
    };
    if (this.admitting) throw new Refusal("Another run is starting.", 429);
    this.admitting = true;
    try {
      admit();
      const s = await this.snapshot();
      if (!s.ready || !s.idle || s.alice === null || s.hub === null)
        throw new Refusal("Direct testnet channel unavailable or busy.", 503);
      if (s.alice < (limits.reserve + 1) * ckb)
        throw new Refusal(
          "Payer reserve reached. At least 11 test CKB required.",
          503,
        );
      const key = token(),
        { hash, sealed } = seal(this.key);
      this.db.exec("BEGIN IMMEDIATE");
      try {
        admit();
        const now = this.now();
        this.db
          .prepare("DELETE FROM runs WHERE done=1 AND created<?")
          .run(now - 7 * day);
        this.db.prepare("DELETE FROM audit WHERE time<?").run(now - 30 * day);
        this.db
          .prepare(
            `INSERT INTO runs(id,hash,sealed,client,phase,created,deadline,beforeAlice,beforeHub,channel)
          VALUES(?,?,?,?,'starting',?,?,?,?,?)`,
          )
          .run(
            digest(key),
            hash,
            sealed,
            client,
            now,
            now + limits.timeoutSeconds * 1000,
            s.alice,
            s.hub,
            s.channel,
          );
        this.db.exec("COMMIT");
      } catch (e) {
        this.db.exec("ROLLBACK");
        throw e;
      }
      this.cached = undefined;
      return { key, ...this.read(key) };
    } finally {
      this.admitting = false;
    }
  }
  decide(key: string, action: "check-in" | "no-show") {
    const now = this.now(),
      close = action === "no-show";
    const result = this.db
      .prepare(
        `UPDATE runs SET phase=?,decision=?,actionAt=?,sealed=CASE WHEN ? THEN sealed ELSE NULL END
      WHERE id=? AND phase='held' AND deadline>? AND pause IS NULL`,
      )
      .run(
        close ? "closing" : "cancelling",
        action,
        now + (close ? limits.noShowSeconds * 1000 : 0),
        Number(close),
        digest(key),
        now + (close ? 25000 : 0),
      );
    if (!result.changes)
      throw new Refusal("Hold unavailable or decision already made.");
    return this.read(key);
  }
  private async invoice(to: "alice" | "hub", payee: string, hash?: string) {
    const { invoice_address, invoice } = await this.rpc(to, "new_invoice", {
      ...terms,
      ...(hash ? { payment_hash: hash } : {}),
    });
    const expected = hash ?? invoice.data.payment_hash;
    verifiedInvoice(invoice, expected, payee);
    expect(
      typeof invoice_address === "string" && invoice_address.startsWith("fibt"),
    );
    const parsed = await this.rpc(
      to === "hub" ? "alice" : "hub",
      "parse_invoice",
      { invoice: invoice_address },
    );
    verifiedInvoice(parsed.invoice, expected, payee);
    return { hash: expected as string, invoice: invoice_address };
  }
  private async send(
    from: "alice" | "hub",
    bill: { hash: string; invoice: string },
  ) {
    const reply = await this.rpc(from, "send_payment", {
      invoice: bill.invoice,
      ...payment,
    });
    expect(reply.payment_hash === bill.hash && reply.status !== "Failed");
  }
  private cancel(r: Row, why: string) {
    this.db
      .prepare(
        "UPDATE runs SET phase='cancelling',sealed=NULL,decision=? WHERE id=?",
      )
      .run(why, r.id);
    r.decision = why;
    r.phase = "cancelling";
  }
  tick(): Promise<void> {
    return (this.current ??= this.step()
      .catch(() => {
        const r = this.active();
        if (!r) return;
        if (r.phase === "starting" || r.phase === "paying")
          this.cancel(r, "interrupted");
        if (r.phase === "returnDue" || r.phase === "returning")
          this.pause(r, "Return unconfirmed. Operator review required.");
        else if (this.now() >= r.deadline)
          this.pause(r, "Recovery pending. Waiting for testnet nodes.");
      })
      .finally(() => {
        this.current = undefined;
      }));
  }
  private async step() {
    const r = this.active();
    if (!r) return;
    const key = { payment_hash: r.hash };
    if (r.phase === "returnDue" || r.phase === "returning") {
      // An unresolved return keeps the lane occupied. Back off when paused.
      if (r.pause && this.now() < this.reviewAt) return;
      if (r.pause) this.reviewAt = this.now() + 30000;
      return this.rebalance(r);
    }
    if (this.now() >= r.deadline && r.phase !== "cancelling")
      this.cancel(r, "timeout");
    if (r.phase === "starting") {
      const s = await this.snapshot();
      expect(this.restored(r, s));
      const bill = await this.invoice("hub", s.hubKey, r.hash);
      if (this.now() >= r.deadline) {
        this.cancel(r, "timeout");
        return;
      }
      // Commit each dispatch before yielding to RPC. Never retry a send.
      this.db.prepare("UPDATE runs SET phase='paying' WHERE id=?").run(r.id);
      await this.send("alice", bill);
      return;
    }
    const result = await this.rpc("hub", "get_invoice", key).catch((err) => {
      if (err instanceof MissingInvoice && r.phase === "cancelling")
        return { status: "Missing" };
      throw err;
    });
    const status = result.status;
    if (status === "Paid") {
      if (!r.attempt) {
        this.pause(r, "Unexpected payment. Operator review required.");
        return;
      }
      this.db
        .prepare(
          "UPDATE runs SET phase='returnDue',sealed=NULL,returnAt=? WHERE id=?",
        )
        .run(this.now(), r.id);
      this.log(r, "settled");
      return;
    }
    if (["Cancelled", "Expired", "Missing"].includes(status)) {
      const p = await this.rpc("alice", "get_payment", key);
      if (
        (p.status === "Unknown" ||
          (p.status === "Failed" && p.payment_hash === r.hash)) &&
        this.restored(r, await this.snapshot())
      ) {
        this.finish(
          r,
          r.decision === "check-in" && p.status === "Failed"
            ? "refunded"
            : "cancelled",
        );
      } else if (this.now() >= r.deadline)
        this.pause(r, "Cancellation pending. Operator review required.");
      return;
    }
    if (r.phase === "cancelling" || this.now() >= r.deadline) {
      if (this.now() >= r.deadline + 15000)
        this.pause(r, "Cancellation pending. Operator review required.");
      if (r.phase !== "cancelling") this.cancel(r, "timeout");
      await this.rpc("hub", "cancel_invoice", key);
      return;
    }
    if (
      status === "Open" &&
      r.phase === "paying" &&
      this.now() - r.created >= 20000
    ) {
      this.cancel(r, "unpaid");
      return;
    }
    if (status !== "Received" || r.phase === "settling" || r.phase === "held")
      return;
    if (r.phase === "closing" && this.now() < r.actionAt!) return;
    const [s, p] = await Promise.all([
      this.snapshot(r.hash),
      this.rpc("alice", "get_payment", key),
    ]);
    if (
      !s.held ||
      s.channel !== r.channel ||
      s.alice !== r.beforeAlice - ckb ||
      s.hub !== r.beforeHub ||
      p.status !== "Inflight" ||
      p.payment_hash !== r.hash
    )
      return;
    verifiedInvoice(result.invoice, r.hash, s.hubKey);
    const now = this.now();
    if (now >= r.deadline) {
      this.cancel(r, "timeout");
      return;
    }
    if (r.phase === "paying") {
      this.db.prepare("UPDATE runs SET phase='held' WHERE id=?").run(r.id);
      this.cached = undefined;
    } else if (r.phase === "closing") {
      if (this.usage(now).settledOrReserved >= limits.settledPerDay) {
        this.cancel(r, "limit");
        return;
      }
      const payment_preimage = unseal(this.key, r.hash, r.sealed!);
      this.db
        .prepare(
          "UPDATE runs SET phase='settling',sealed=NULL,attempt=? WHERE id=?",
        )
        .run(now, r.id);
      this.log(r, "settle dispatched");
      await this.rpc("hub", "settle_invoice", { ...key, payment_preimage });
    }
  }
  private restored(r: Row, s: Snapshot) {
    return (
      s.ready &&
      s.channel === r.channel &&
      s.idle &&
      s.alice === r.beforeAlice &&
      s.hub === r.beforeHub
    );
  }
  private async rebalance(r: Row) {
    if (this.now() - r.returnAt! >= 60000)
      this.pause(r, "Return unconfirmed. Operator review required.");
    if (r.phase === "returnDue") {
      if (this.now() - r.returnAt! >= 60000) return;
      const p = await this.rpc("alice", "get_payment", {
        payment_hash: r.hash,
      });
      if (p.status === "Failed") {
        this.pause(r, "Settlement mismatch. Operator review required.");
        return;
      }
      if (!completed(p, r.hash)) return;
      const s = await this.snapshot();
      if (
        !s.ready ||
        !s.idle ||
        s.channel !== r.channel ||
        s.alice !== r.beforeAlice - ckb ||
        s.hub !== r.beforeHub + ckb
      )
        return;
      // Alice generates a normal invoice with its own random preimage.
      const bill = await this.invoice("alice", s.aliceKey);
      expect(bill.hash !== r.hash);
      this.db
        .prepare("UPDATE runs SET phase='returning',returnHash=? WHERE id=?")
        .run(bill.hash, r.id);
      this.log(r, "return dispatched");
      await this.send("hub", bill);
      return;
    }
    const key = { payment_hash: r.returnHash! };
    const p = await this.rpc("hub", "get_payment", key);
    if (p.status === "Failed") {
      this.pause(r, "Return failed. Operator review required.");
      return;
    }
    if (!completed(p, r.returnHash!)) return;
    const bill = await this.rpc("alice", "get_invoice", key);
    const s = await this.snapshot();
    if (bill.status === "Paid" && this.restored(r, s)) {
      verifiedInvoice(bill.invoice, r.returnHash!, s.aliceKey);
      this.finish(r, "returned");
    }
  }
  async close() {
    await this.current;
    if (this.db.isOpen) this.db.close();
  }
}
