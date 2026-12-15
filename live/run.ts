// Deliberately separate from the event API. One dedicated, direct CKB lane.
// The HTTP caller supplies neither payment parameters nor an invoice.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import {
  ckb,
  hex,
  testnet,
  MissingInvoice,
  missingSession,
  type Rpc,
  type NodeName,
} from "../fiber.ts";
import { digest, mac, seal, unseal, token, receiptHash } from "../runtime.ts";
import { invoiceAsset } from "../assets.ts";

const hour = 3600000;
const day = 24 * hour;
const recoveryWait = 120000;
const maxCancelAttempts = 3;
const hashPattern = /^0x[0-9a-f]{64}$/;
export const limits = Object.freeze({
  amount: 1,
  reserve: 10,
  concurrent: 1,
  perHour: 3,
  perClientDay: 6,
  perDay: 200,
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
  cancelAt: number | null;
  cancelAttempts: number;
  sentAt: number | null;
  retireAt: number | null;
  priorHash: string | null;
  seen: number;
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
// fnn 0.10.1 list_channels includes historical TLCs. Only the final ACK
// removes one from consideration. A malformed status cannot prove a hold.
function activeTlcs(entries: unknown) {
  if (!Array.isArray(entries)) return null;
  return entries.filter((tlc) => {
    const status = tlc?.status;
    return !(
      status &&
      Object.keys(status).length === 1 &&
      (status.Outbound === "RemoveAckConfirmed" ||
        status.Inbound === "RemoveAckConfirmed")
    );
  });
}
function committed(
  entries: ReturnType<typeof activeTlcs>,
  direction: "Outbound" | "Inbound",
  hash: string,
) {
  if (entries?.length !== 1) return false;
  const [tlc] = entries;
  return (
    tlc?.payment_hash === hash &&
    tlc.status?.[direction] === "Committed" &&
    Object.keys(tlc.status).length === 1
  );
}
const unsafeInvoice = "Return invoice mismatch. Operator review required.";
class InvalidInvoice extends Error {}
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
  private operator: boolean;
  constructor(dir: string, rpc: Rpc, now = Date.now, operator = false) {
    this.operator = operator;
    this.rpc = rpc;
    this.now = now;
    if (!operator) mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = dir + "/live.sqlite",
      key = dir + "/live.key";
    if (operator && (!existsSync(file) || !existsSync(key)))
      throw Error("Existing live data required.");
    if (!existsSync(key)) {
      if (existsSync(file)) throw Error("Restore the public demo key.");
      writeFileSync(key, Buffer.from(token()), { flag: "wx", mode: 0o600 });
    }
    this.key = readFileSync(key);
    expect(this.key.length === 32);
    this.db = new DatabaseSync(file);
    // An offline review must not apply service boot recovery to any row.
    this.db.exec("PRAGMA synchronous=FULL; PRAGMA busy_timeout=2000;");
    if (!operator)
      this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS runs(
        id TEXT PRIMARY KEY, hash TEXT UNIQUE NOT NULL, sealed BLOB, client TEXT NOT NULL,
        phase TEXT NOT NULL, created INTEGER NOT NULL, deadline INTEGER NOT NULL,
        actionAt INTEGER, decision TEXT, attempt INTEGER, returnHash TEXT UNIQUE, returnAt INTEGER, pause TEXT,
        beforeAlice INTEGER NOT NULL, beforeHub INTEGER NOT NULL, channel TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
      CREATE UNIQUE INDEX IF NOT EXISTS single_active ON runs(done) WHERE done=0;
      CREATE TABLE IF NOT EXISTS audit(hash TEXT, time INTEGER, action TEXT);`);
    // Additive and restartable, including when opening a pre-upgrade paused run.
    const columns = new Set(
      this.db
        .prepare("PRAGMA table_info(runs)")
        .all()
        .map((c) => c.name),
    );
    for (const definition of [
      "cancelAt INTEGER",
      "cancelAttempts INTEGER NOT NULL DEFAULT 0",
      "sentAt INTEGER",
      "retireAt INTEGER",
      "priorHash TEXT",
      "seen INTEGER NOT NULL DEFAULT 0",
    ])
      if (!columns.has(definition.split(" ")[0]))
        this.db.exec("ALTER TABLE runs ADD COLUMN " + definition);
    // Older workers persisted a single claim even if they crashed before RPC.
    const r = this.active();
    if (r && r.cancelAt !== null && r.cancelAttempts === 0)
      this.change(r, { cancelAttempts: 1 });
    if (operator) {
      // Keep operator audit and terminal transition in one autocommit statement.
      this.db.function("review_time", () => this.now());
      this.db
        .exec(`CREATE TEMP TRIGGER operator_finish AFTER UPDATE OF done ON runs
        WHEN OLD.done=0 AND NEW.done=1 BEGIN
        INSERT INTO audit VALUES(NEW.hash,review_time(),'operator resolved ' || NEW.phase);
        INSERT INTO audit VALUES(NEW.hash,review_time(),NEW.phase);
        END;`);
      return;
    }
    if (r && ["starting", "paying", "held", "closing"].includes(r.phase))
      this.cancel(r, "restart");
  }
  // Claim a transition from exactly the state inspected before awaiting RPC.
  // Every dispatch is downstream of a durable, single-row compare-and-swap.
  private change(r: Row, fields: Partial<Row & { done: number }>) {
    const assignments = Object.keys(fields)
      .map((k) => k + "=?")
      .join(",");
    const result = this.db
      .prepare(
        `UPDATE runs SET ${assignments}
      WHERE id=? AND done=0 AND phase=? AND attempt IS ? AND pause IS ?
        AND returnHash IS ? AND priorHash IS ? AND sentAt IS ? AND seen=?
        AND cancelAt IS ? AND cancelAttempts=? AND retireAt IS ?`,
      )
      .run(
        ...Object.values(fields),
        r.id,
        r.phase,
        r.attempt,
        r.pause,
        r.returnHash,
        r.priorHash,
        r.sentAt,
        r.seen,
        r.cancelAt,
        r.cancelAttempts,
        r.retireAt,
      );
    expect(result.changes === 1);
    Object.assign(r, fields);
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
      count(*) FILTER(WHERE created>? AND client=?) AS recent,
      count(*) FILTER(WHERE created>? AND client=?) AS rollingDay FROM runs`,
      )
      .get(
        midnight,
        midnight,
        midnight,
        now - hour,
        client,
        now - day,
        client,
      )!;
    return {
      runs: Number(row.runs),
      settledOrReserved: Number(row.settledOrReserved),
      recent: Number(row.recent),
      rollingDay: Number(row.rollingDay),
    };
  }
  private log(r: Row, action: string) {
    this.db
      .prepare("INSERT INTO audit VALUES(?,?,?)")
      .run(r.hash, this.now(), action);
  }
  private pause(r: Row, reason: string) {
    if (r.pause) return;
    this.change(r, { pause: reason });
    this.reviewAt = this.now() + 30000;
    this.log(r, reason);
  }
  private finish(r: Row, phase: "cancelled" | "refunded" | "returned") {
    if (phase === "returned" && r.returnHash && (this.operator || !r.seen))
      this.log(r, "reconciled without payment receipt " + r.returnHash);
    this.change(r, {
      phase,
      done: 1,
      sealed: null,
      pause: null,
      // An operator repair or an unsent invoice is not a payment receipt.
      ...((this.operator || !r.seen) && phase === "returned"
        ? { returnHash: null }
        : {}),
    });
    this.reviewAt = 0;
    if (!this.operator) this.log(r, phase);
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
    const alice = activeTlcs(x.pending_tlcs),
      hub = activeTlcs(y.pending_tlcs);
    s.idle =
      !ao && !ho && !ai && !hi && alice?.length === 0 && hub?.length === 0;
    s.held =
      !!hash &&
      ao === ckb &&
      hi === ckb &&
      !ai &&
      !ho &&
      committed(alice, "Outbound", hash) &&
      committed(hub, "Inbound", hash);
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
  async start(prefix: string) {
    const client = mac(this.key, "network/" + prefix);
    const admit = () => {
      const r = this.active();
      if (r?.pause) throw new Refusal(r.pause, 503);
      if (r)
        throw new Refusal(
          "Another live run is active. Try again shortly.",
          429,
        );
      const u = this.usage(this.now(), client);
      if (u.rollingDay >= limits.perClientDay)
        throw new Refusal(
          "Six runs per network in 24 hours. Try again later.",
          429,
        );
      if (u.recent >= limits.perHour)
        throw new Refusal(
          "Three runs per hour per network. Try again later.",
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
      WHERE id=? AND done=0 AND phase='held' AND deadline>? AND pause IS NULL`,
      )
      .run(
        close ? "closing" : "cancelling",
        action,
        now + (close ? limits.noShowSeconds * 1000 : 0),
        Number(close),
        digest(key),
        now + (close ? 25000 : 0),
      );
    if (result.changes !== 1)
      throw new Refusal("Hold unavailable or decision already made.");
    return this.read(key);
  }
  private async invoice(to: "alice" | "hub", payee: string, hash?: string) {
    const { invoice_address, invoice } = await this.rpc(to, "new_invoice", {
      ...terms,
      ...(hash ? { payment_hash: hash } : {}),
    });
    const expected = hash ?? invoice?.data?.payment_hash;
    const verify = (value: unknown) => {
      try {
        verifiedInvoice(value, expected, payee);
      } catch {
        throw new InvalidInvoice();
      }
    };
    verify(invoice);
    expect(
      typeof invoice_address === "string" && invoice_address.startsWith("fibt"),
    );
    const parsed = await this.rpc(
      to === "hub" ? "alice" : "hub",
      "parse_invoice",
      { invoice: invoice_address },
    );
    verify(parsed?.invoice);
    return { hash: expected as string, invoice: invoice_address };
  }
  private async send(
    from: "alice" | "hub",
    bill: { hash: string; invoice: string },
    returning?: Row,
  ) {
    const reply = await this.rpc(from, "send_payment", {
      invoice: bill.invoice,
      ...payment,
    });
    if (returning) this.change(returning, { seen: 1 });
    expect(reply.payment_hash === bill.hash && reply.status !== "Failed");
  }
  private cancel(r: Row, why: string) {
    this.change(r, { phase: "cancelling", sealed: null, decision: why });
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
    const returning = r.phase === "returnDue" || r.phase === "returning";
    // Recheck persisted pauses on the first tick after boot, then every 30 s.
    if (r.pause && (returning || r.phase === "cancelling")) {
      if (this.now() < this.reviewAt) return;
      this.reviewAt = this.now() + 30000;
    }
    if (returning) {
      await this.rebalance(r);
      return;
    }
    if (
      this.now() >= r.deadline &&
      r.phase !== "cancelling" &&
      r.phase !== "settling"
    )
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
      this.change(r, { phase: "paying" });
      await this.send("alice", bill);
      return;
    }
    const result = await this.rpc("hub", "get_invoice", key).catch((err) => {
      if (
        err instanceof MissingInvoice &&
        r.phase === "cancelling" &&
        r.decision !== "check-in"
      )
        return { status: "Missing" };
      throw err;
    });
    if (r.phase === "settling") {
      await this.observeSettlement(r, result);
      return;
    }
    const status = result.status;
    if (status === "Paid") {
      this.pause(r, "Unexpected payment. Operator review required.");
      return;
    }
    if (["Cancelled", "Expired", "Missing"].includes(status)) {
      await this.confirmCancellation(r);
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
    if (status !== "Received" || r.phase === "held") return;
    if (r.phase === "closing" && this.now() < r.actionAt!) return;
    if (!(await this.matchingHold(r, result))) return;
    const now = this.now();
    if (now >= r.deadline) {
      this.cancel(r, "timeout");
      return;
    }
    if (r.phase === "paying") {
      this.change(r, { phase: "held" });
      this.cached = undefined;
    } else if (r.phase === "closing") {
      if (this.usage(now).settledOrReserved >= limits.settledPerDay) {
        this.cancel(r, "limit");
        return;
      }
      const payment_preimage = unseal(this.key, r.hash, r.sealed!);
      this.change(r, { phase: "settling", sealed: null, attempt: now });
      this.log(r, "settle dispatched");
      await this.rpc("hub", "settle_invoice", { ...key, payment_preimage });
    }
  }
  private async matchingHold(r: Row, bill: any) {
    if (bill.status !== "Received") return false;
    const [s, p] = await Promise.all([
      this.snapshot(r.hash),
      this.rpc("alice", "get_payment", { payment_hash: r.hash }),
    ]);
    if (
      !s.held ||
      s.channel !== r.channel ||
      s.alice !== r.beforeAlice - ckb ||
      s.hub !== r.beforeHub ||
      p.status !== "Inflight" ||
      p.payment_hash !== r.hash
    )
      return false;
    verifiedInvoice(bill.invoice, r.hash, s.hubKey);
    return true;
  }
  private async confirmCancellation(r: Row) {
    const p = await this.rpc("alice", "get_payment", { payment_hash: r.hash });
    if (
      ((p.status === "Unknown" && !r.attempt && r.decision !== "check-in") ||
        (p.status === "Failed" && p.payment_hash === r.hash)) &&
      this.restored(r, await this.snapshot())
    ) {
      const phase =
        r.decision === "check-in" && p.status === "Failed"
          ? "refunded"
          : "cancelled";
      this.finish(r, phase);
      return phase;
    }
    if (this.now() >= r.deadline)
      this.pause(r, "Cancellation pending. Operator review required.");
  }
  private async observeSettlement(r: Row, bill: any, recancel = false) {
    expect(r.attempt !== null && !r.returnHash);
    const key = { payment_hash: r.hash };
    // Space claims from the last actual attempt. Never catch up in a burst.
    const eligible = recancel
      ? this.operator && r.cancelAttempts === maxCancelAttempts
      : r.cancelAttempts < maxCancelAttempts &&
        (r.cancelAt === null || this.now() >= r.cancelAt + recoveryWait);
    if (
      eligible &&
      this.now() >= r.deadline + recoveryWait &&
      (await this.matchingHold(r, bill))
    ) {
      // Stay in settling. A crash spends this attempt, including the manual one.
      this.change(r, {
        cancelAt: this.now(),
        cancelAttempts: r.cancelAttempts + 1,
      });
      this.log(
        r,
        (this.operator ? "operator " : "") +
          "settlement cancel claimed " +
          r.cancelAttempts,
      );
      try {
        await this.rpc("hub", "cancel_invoice", key);
      } catch {
        this.log(r, "settlement cancel unconfirmed");
      }
      // A late settle can win. Ignore even a successful cancellation reply.
      bill = await this.rpc("hub", "get_invoice", key);
    }
    if (bill.status === "Paid") {
      const s = await this.snapshot();
      if (!s.ready || s.channel !== r.channel) return;
      verifiedInvoice(bill.invoice, r.hash, s.hubKey);
      this.change(r, {
        phase: "returnDue",
        sealed: null,
        returnAt: this.now(),
      });
      this.log(r, "settled");
      return "returnDue";
    }
    if (["Cancelled", "Expired"].includes(bill.status))
      return this.confirmCancellation(r);
    if (r.cancelAttempts >= maxCancelAttempts) {
      const reason =
        "Settlement cancellation unconfirmed. Operator review required.";
      if (r.pause !== reason) {
        this.change(r, { pause: reason });
        this.log(r, reason);
      }
    } else if (this.now() >= r.deadline)
      this.pause(r, "Settlement pending. Waiting for confirmation.");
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
  private due(r: Row, s: Snapshot) {
    return (
      s.ready &&
      s.idle &&
      s.channel === r.channel &&
      s.alice === r.beforeAlice - ckb &&
      s.hub === r.beforeHub + ckb
    );
  }
  private async paymentSession(hash: string) {
    // The adapter maps fnn's missing-session error to Unknown. A transport
    // failure or a generic RPC rejection must never authorize a replacement.
    try {
      return await this.rpc("hub", "get_payment", { payment_hash: hash });
    } catch (error) {
      if (error instanceof Error && missingSession(error.message, hash))
        return { status: "Unknown" };
      throw error;
    }
  }
  private async retired(r: Row, hash: string, payee: string) {
    const bill = await this.rpc("alice", "get_invoice", { payment_hash: hash });
    verifiedInvoice(bill.invoice, hash, payee);
    if (bill.status === "Open") return false;
    if (
      ["Cancelled", "Expired"].includes(bill.status) &&
      (await this.paymentSession(hash)).status === "Unknown"
    )
      return true;
    if (!r.seen) this.change(r, { seen: 1 });
    return false;
  }
  private async recoverMissing(r: Row) {
    const hash = r.returnHash!;
    if (r.seen) return;
    const ref = { payment_hash: hash };
    const bill = await this.rpc("alice", "get_invoice", ref);
    if (!["Open", "Cancelled", "Expired"].includes(bill.status)) {
      this.change(r, { seen: 1 });
      return;
    }
    if (r.sentAt === null) {
      // Older rows have no dispatch timestamp. Start a full observation window.
      this.change(r, { sentAt: this.now() });
      return;
    }
    if (this.now() < r.sentAt + recoveryWait) return;
    const payer = await this.rpc("alice", "get_payment", {
      payment_hash: r.hash,
    });
    if (!completed(payer, r.hash)) return;
    const s = await this.snapshot();
    const restored = this.restored(r, s);
    if (!restored && !this.due(r, s)) return;
    verifiedInvoice(bill.invoice, hash, s.aliceKey);
    if (bill.status === "Open" && r.retireAt === null) {
      this.change(r, { retireAt: this.now() });
      this.log(r, "retire unsent return " + hash);
      await this.rpc("alice", "cancel_invoice", ref).catch(() => {});
    }
    // Prove the old invoice can no longer be paid, even after a lost reply.
    if (!(await this.retired(r, hash, s.aliceKey))) return;
    const current = await this.snapshot();
    if (restored && this.restored(r, current)) {
      this.log(r, "balance restored outside the unsent return");
      this.finish(r, "returned");
      return "returned";
    }
    if (restored || this.restored(r, current)) {
      this.change(r, { seen: 1 });
      return;
    }
    if (!this.due(r, current) || r.priorHash) return;
    // One replacement at most. Only the worker can dispatch it.
    this.change(r, {
      phase: "returnDue",
      priorHash: hash,
      returnHash: null,
      sentAt: null,
      retireAt: null,
    });
    this.log(r, "unsent return retired " + hash);
    return "returnDue";
  }
  private async rebalance(r: Row) {
    if (this.now() - r.returnAt! >= 60000)
      this.pause(r, "Return unconfirmed. Operator review required.");
    if (r.phase === "returnDue") {
      expect(r.returnHash === null);
      if (r.seen) return;
      const p = await this.rpc("alice", "get_payment", {
        payment_hash: r.hash,
      });
      if (p.status === "Failed") {
        this.pause(r, "Settlement mismatch. Operator review required.");
        return;
      }
      if (!completed(p, r.hash)) return;
      const s = await this.snapshot();
      if (r.pause === unsafeInvoice) return;
      if (r.priorHash && this.restored(r, s)) {
        // Someone restored liquidity while the replacement was queued.
        this.change(r, { seen: 1 });
        return;
      }
      if (!this.due(r, s)) return;
      let bill;
      try {
        bill = await this.invoice("alice", s.aliceKey);
        if (bill.hash === r.hash || bill.hash === r.priorHash)
          throw new InvalidInvoice();
      } catch (error) {
        if (!(error instanceof InvalidInvoice)) throw error;
        this.change(r, { pause: unsafeInvoice });
        this.log(r, unsafeInvoice);
        this.reviewAt = this.now() + 30000;
        return;
      }
      if (r.priorHash && !(await this.retired(r, r.priorHash, s.aliceKey)))
        return;
      if (r.priorHash) {
        const latest = await this.snapshot();
        if (this.restored(r, latest)) this.change(r, { seen: 1 });
        if (!this.due(r, latest)) return;
      }
      this.change(r, {
        phase: "returning",
        returnHash: bill.hash,
        sentAt: this.now(),
      });
      this.log(r, "return dispatched");
      await this.send("hub", bill, r);
      return;
    }
    const hash = r.returnHash!;
    const p = await this.paymentSession(hash);
    if (p.status === "Unknown") return this.recoverMissing(r);
    if (!r.seen) this.change(r, { seen: 1 });
    if (p.status === "Failed") {
      this.pause(r, "Return failed. Operator review required.");
      return;
    }
    if (!completed(p, hash)) return;
    const bill = await this.rpc("alice", "get_invoice", { payment_hash: hash });
    const s = await this.snapshot();
    if (bill.status === "Paid" && this.restored(r, s)) {
      verifiedInvoice(bill.invoice, hash, s.aliceKey);
      this.finish(r, "returned");
    }
  }
  // Offline recovery may cancel an overdue hold or retire an unpaid invoice.
  // A paid deposit or replacement always goes back to the worker for dispatch.
  async resolve(hash: string, recancel = false) {
    if (!this.operator || !hashPattern.test(hash))
      throw Error("Offline operator and full deposit hash required.");
    const r = this.active();
    if (!r?.pause || r.hash !== hash)
      throw Error("No paused run matches this deposit hash.");
    if (recancel && r.phase !== "settling")
      throw Error("Only a paused settlement can be re-cancelled.");
    const key = { payment_hash: hash };
    const bill = await this.rpc("hub", "get_invoice", key);
    if (r.phase === "settling") {
      const phase = await this.observeSettlement(r, bill, recancel);
      if (!phase) throw Error("Deposit outcome unresolved.");
      return phase;
    }
    const paid = bill.status === "Paid";
    if (
      paid
        ? !r.attempt || !["returnDue", "returning"].includes(r.phase)
        : !["Cancelled", "Expired"].includes(bill.status) || r.returnHash
    )
      throw Error("Deposit outcome unresolved.");
    const payer = await this.rpc("alice", "get_payment", key);
    const failed = payer.status === "Failed" && payer.payment_hash === hash;
    if (
      !failed &&
      !(paid ? completed(payer, hash) : payer.status === "Unknown")
    )
      throw Error("Payer status unresolved.");
    if (r.returnHash) {
      const ref = { payment_hash: r.returnHash };
      const p = await this.paymentSession(r.returnHash);
      if (p.status === "Unknown") {
        const phase = await this.recoverMissing(r);
        if (phase) return phase;
        throw Error("Unsent return unconfirmed. Resume observation.");
      }
      if (!r.seen) this.change(r, { seen: 1 });
      if (p.status !== "Failed" || p.payment_hash !== r.returnHash)
        throw Error("Return not definitively failed. Resume observation.");
      const invoice = await this.rpc("alice", "get_invoice", ref);
      if (!["Open", "Cancelled", "Expired"].includes(invoice.status))
        throw Error("Return invoice unresolved.");
    }
    const s = await this.snapshot();
    if (!this.restored(r, s))
      throw Error("Original idle channel and exact balances required.");
    verifiedInvoice(bill.invoice, hash, s.hubKey);
    const phase = paid ? "returned" : "cancelled";
    this.finish(r, phase);
    return phase;
  }
  async close() {
    await this.current;
    if (this.db.isOpen) this.db.close();
  }
}
