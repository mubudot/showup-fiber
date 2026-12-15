import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { clocks, Engine, hour, settleMargin } from "../engine.ts";
import { MissingInvoice, type Rpc } from "../fiber.ts";

function setup(t: TestContext) {
  const dir = mkdtempSync(tmpdir() + "/showup-");
  let now = 100 * hour;
  const states = new Map<string, string>();
  const calls: string[] = [];
  let drop = "";
  const rpc: Rpc = async (_, method, args) => {
    const hash = String(args!.payment_hash);
    calls.push(method);
    if (method === "get_invoice" && !states.has(hash))
      throw new MissingInvoice();
    if (method === "new_invoice") {
      assert.ok(!("payment_preimage" in args!));
      assert.equal(args!.hash_algorithm, "sha256");
      assert.ok(!states.has(hash));
      states.set(hash, "Open");
    }
    if (method === "cancel_invoice") states.set(hash, "Cancelled");
    if (method === "settle_invoice") {
      const secret = Buffer.from(
        String(args!.payment_preimage).slice(2),
        "hex",
      );
      assert.equal(
        "0x" + createHash("sha256").update(secret).digest("hex"),
        hash,
      );
      states.set(hash, "Paid");
    }
    if (drop === method) {
      drop = "";
      throw Error("Lost RPC response");
    }
    return { status: states.get(hash), invoice_address: "invoice" };
  };
  const open = () => new Engine(dir, rpc, () => now);
  let engine = open();
  t.after(() => {
    engine.db.close();
    rmSync(dir, { recursive: true });
  });
  const input = {
    title: "Workshop",
    venue: "Desk",
    start: now + hour,
    end: now + 2 * hour,
    capacity: 2,
    deposit: 2,
    fund: "Lab",
  };
  const { id, owner } = engine.create(input);
  const { ticket } = engine.register(id, "alias");
  async function lock() {
    const r = await engine.confirm(ticket);
    states.set(r.payment_hash!, "Received");
    await engine.sweep();
    return engine.ticket(ticket).qr!;
  }
  return {
    engine,
    input,
    id,
    owner,
    ticket,
    lock,
    calls,
    states,
    advance: (h: number) => (now += h * hour),
    drop: (m: string) => (drop = m),
    restart: () => {
      engine.db.close();
      engine = open();
      return engine;
    },
  };
}

test("clock units, floor and grace", () => {
  const now = 100;
  assert.deepEqual(clocks(now, now), {
    expiry: "0x2580",
    final_expiry_delta: "0x927c00",
    deadline: now + 9600000,
  });
  const long = clocks(now + 72 * hour + 1, now);
  assert.equal(Number(long.expiry), 74 * 3600 + 1);
  assert.equal(Number(long.final_expiry_delta), Number(long.expiry) * 1000);
});
test("free RSVP, capacity, confirmation boundary and withdrawal", async (t) => {
  const { engine: e, input, advance, calls } = setup(t);
  const { id } = e.create({
    ...input,
    start: input.start + 24 * hour,
    end: input.end + 24 * hour,
    capacity: 1,
  });
  const { ticket } = e.register(id, "guest");
  e.register(id, "extra");
  assert.equal(e.event(id).count, 0);
  await assert.rejects(e.confirm(ticket));
  assert.deepEqual(calls, []);
  advance(1);
  await Promise.all([e.confirm(ticket), e.confirm(ticket)]);
  assert.equal(calls.filter((m) => m === "new_invoice").length, 1);
  e.withdraw(ticket);
  await e.sweep();
  assert.equal(e.ticket(ticket).status, "Withdrawn");
  e.register(id, "extra");
  assert.throws(() => e.create({ ...input, window: 73 }));
});
test("check-in wins before close and survives a restart during refund", async (t) => {
  const {
    engine: e,
    id,
    owner,
    lock,
    ticket,
    advance,
    restart,
    calls,
    drop,
  } = setup(t);
  const qr = await lock();
  assert.throws(() => e.check(id, "wrong", qr));
  assert.throws(() => e.check(id, owner, "foreign"));
  assert.throws(() => e.close(id, owner));
  advance(2);
  assert.throws(() => e.withdraw(ticket));
  assert.equal(e.check(id, owner, qr).duplicate, false);
  e.close(id, owner);
  assert.equal(e.check(id, owner, qr).duplicate, true);
  drop("cancel_invoice");
  await assert.rejects(
    e.sync(String(e.db.prepare("SELECT id FROM tickets").get()!.id)),
  );
  const next = restart();
  await next.sweep();
  assert.equal(next.ticket(ticket).status, "Refunded");
  assert.ok(!calls.includes("settle_invoice"));
  assert.deepEqual(Object.keys(next.ledger(id)[0]), [
    "payment_hash",
    "status",
    "checked",
    "timeline",
  ]);
});
test("only no-shows settle, exactly once across lost acknowledgement and repeated close", async (t) => {
  const {
    engine: e,
    lock,
    id,
    owner,
    advance,
    ticket,
    restart,
    calls,
    drop,
  } = setup(t);
  const qr = await lock();
  assert.equal(
    e.db.prepare("SELECT length(secret) n FROM tickets").get()!.n,
    60,
  );
  assert.ok(!("secret" in e.ticket(ticket)));
  advance(2);
  e.close(id, owner);
  e.close(id, owner);
  assert.throws(() => e.check(id, owner, qr));
  const next = restart();
  drop("settle_invoice");
  await assert.rejects(
    next.sync(String(next.db.prepare("SELECT id FROM tickets").get()!.id)),
  );
  await next.sweep();
  assert.equal(next.ticket(ticket).status, "Forfeited");
  assert.equal(calls.filter((m) => m === "settle_invoice").length, 1);
  assert.equal(
    next.db.prepare("SELECT secret FROM tickets").get()!.secret,
    null,
  );
});
test("recover lost new_invoice response and observe external payment after restart", async (t) => {
  const { engine: e, ticket, drop, restart, states, calls } = setup(t);
  drop("new_invoice");
  await assert.rejects(e.confirm(ticket));
  const next = restart();
  await next.sweep();
  assert.equal(next.ticket(ticket).invoice, "invoice");
  states.set(next.ticket(ticket).payment_hash!, "Received");
  await next.sweep();
  assert.equal(next.ticket(ticket).status, "Locked");
  assert.equal(calls.filter((m) => m === "new_invoice").length, 1);
  next.withdraw(ticket);
  await next.sweep();
  assert.equal(next.ticket(ticket).status, "Refunded");
});
test("expired, unpaid and free reservations cannot be forfeited", async (t) => {
  const { engine: e, id, owner, ticket, advance, lock, calls } = setup(t);
  await lock();
  const b = e.register(id, "second");
  await e.confirm(b.ticket);
  advance(5);
  e.close(id, owner);
  await e.sweep();
  assert.equal(e.ticket(ticket).status, "Refunded");
  assert.equal(e.ticket(b.ticket).status, "Expired");
  assert.ok(!calls.includes("settle_invoice"));
});

test("withdrawal of a locked ticket frees capacity and a private link cannot be scanned", async (t) => {
  const { engine: e, id, ticket, lock, owner } = setup(t);
  await lock();
  e.register(id, "second");
  e.withdraw(ticket);
  await e.sweep();
  assert.equal(e.event(id).count, 0);
  const next = e.register(id, "replacement");
  assert.equal(e.event(id).interested, 2);
  assert.throws(() => e.check(id, owner, next.ticket));
});
test("a concurrent send is never replayed or marked failed by an early poll", async (t) => {
  const { engine: e, ticket, calls } = setup(t);
  await e.confirm(ticket);
  await Promise.all([e.pay(ticket, "alice"), e.sweep(), e.pay(ticket, "bob")]);
  assert.equal(calls.filter((m) => m === "send_payment").length, 1);
  assert.equal(e.ticket(ticket).wallet, "alice");
});
test("a late close never releases a preimage after expiry", async (t) => {
  const { engine: e, lock, id, owner, advance, ticket, calls } = setup(t);
  await lock();
  advance(2);
  e.close(id, owner);
  advance(3);
  await e.sweep();
  assert.equal(e.ticket(ticket).status, "Refunded");
  assert.ok(!calls.includes("settle_invoice"));
});

test("first receipt at start or after end is cancelled without admission, even after downtime", async (t) => {
  for (const delay of [1, 2, 3]) {
    const { engine, ticket, states, restart, advance, calls, id, owner } =
      setup(t);
    const invoice = await engine.confirm(ticket);
    advance(delay);
    states.set(invoice.payment_hash!, "Received");
    const e = restart();
    if (delay === 3) e.close(id, owner);
    await e.sweep();
    const result = e.ticket(ticket);
    assert.equal(result.locked, null);
    assert.equal(result.status, "Refunded");
    advance(2);
    e.close(id, owner);
    await e.sweep();
    assert.ok(calls.includes("cancel_invoice"));
    assert.ok(!calls.includes("settle_invoice"));
  }
});

test("cancellation erases sealed secrets before an offline hub can acknowledge", async (t) => {
  for (const action of ["check", "withdraw", "expire"]) {
    const { engine: e, ticket, lock, id, owner, advance, restart } = setup(t);
    if (action === "check") e.check(id, owner, await lock());
    if (action === "withdraw") {
      await lock();
      e.withdraw(ticket);
    }
    if (action === "expire") {
      await e.confirm(ticket);
      advance(1);
    }
    const rpc = e.rpc;
    e.rpc = async (node, method, args) => {
      if (method === "cancel_invoice") throw Error("offline");
      return rpc(node, method, args);
    };
    const row = () => e.db.prepare("SELECT id,secret FROM tickets").get()!;
    if (action !== "expire") assert.equal(row().secret, null);
    await assert.rejects(e.sync(String(row().id)), /offline/);
    assert.equal(row().secret, null);
    const next = restart();
    await next.sweep();
    assert.equal(
      next.ticket(ticket).status,
      action === "expire" ? "Expired" : "Refunded",
    );
  }
});

test("dispatch survives Received, restart and deadline without cancellation or replay", async (t) => {
  const {
    engine: e,
    lock,
    id,
    owner,
    advance,
    ticket,
    restart,
    calls,
    states,
  } = setup(t);
  await lock();
  advance(2);
  e.close(id, owner);
  const rpc = e.rpc;
  let attempts = 0;
  e.rpc = async (node, method, args) => {
    if (method === "settle_invoice") {
      attempts++;
      return {};
    }
    return rpc(node, method, args);
  };
  await e.sweep();
  assert.equal(attempts, 1);
  const next = restart();
  await next.sweep();
  advance(3);
  await next.sweep();
  assert.equal(next.ticket(ticket).status, "Settling");
  assert.ok(
    !calls.includes("cancel_invoice") && !calls.includes("settle_invoice"),
  );
  states.set(next.ticket(ticket).payment_hash!, "Paid");
  await next.sweep();
  assert.equal(next.ticket(ticket).status, "Forfeited");
});

test("the last 15 minutes are protected at close and at dispatch", async (t) => {
  for (const closeAt of [2, 3.75]) {
    const { engine: e, lock, id, owner, advance, ticket, calls } = setup(t);
    await lock();
    advance(closeAt);
    e.close(id, owner);
    assert.equal(
      e.ticket(ticket).status,
      closeAt === 2 ? "Settling" : "Refunding",
    );
    advance(3.75 - closeAt);
    await e.sweep();
    assert.equal(e.ticket(ticket).status, "Refunded");
    assert.ok(!calls.includes("settle_invoice"));
  }
});

test("free interest and unpaid invoices cannot squat a seat or oversell simultaneous receipts", async (t) => {
  const { engine: e, input, states, owner } = setup(t);
  const { id, owner: host } = e.create({ ...input, capacity: 1 });
  for (let n = 0; n < 10; n++) e.register(id, "free");
  const contenders = [
    e.register(id, "a"),
    e.register(id, "b"),
    e.register(id, "c"),
  ];
  for (const { ticket } of contenders) await e.confirm(ticket);
  assert.equal(e.event(id).count, 0);
  assert.equal(e.event(id).interested, 13);
  for (const { ticket } of contenders.slice(1))
    states.set(e.ticket(ticket).payment_hash!, "Received");
  await e.sweep();
  const guests = contenders.map((c) => e.ticket(c.ticket));
  assert.deepEqual(guests.map((g) => g.status).sort(), [
    "Locked",
    "Open",
    "Refunded",
  ]);
  const { ticket } = e.register(id, "waitlist");
  await assert.rejects(e.confirm(ticket), /taken/);
  assert.equal(e.event(id).count, 1);
  e.check(id, host, guests.find((g) => g.qr)!.qr);
  await e.sweep();
  assert.equal(e.event(id).count, 1);
});

test("ledger sorts by hash and distinguishes unpaid cancellation, withdrawal and paid release", async (t) => {
  const { engine: e, id, lock, ticket, advance, owner } = setup(t);
  const unpaid = e.register(id, "unpaid").ticket;
  await e.confirm(unpaid);
  const withdrawn = e.register(id, "withdrawn").ticket;
  await e.confirm(withdrawn);
  e.withdraw(withdrawn);
  e.check(id, owner, await lock());
  advance(1);
  await e.sweep();
  const ledger = e.ledger(id);
  const hashes = [ticket, withdrawn, unpaid].map(
    (key) => e.ticket(key).payment_hash!,
  );
  assert.deepEqual(
    ledger.map((r) => r.payment_hash),
    [...hashes].sort(),
  );
  assert.deepEqual(
    hashes.map((h) => ledger.find((r) => r.payment_hash === h)!.status),
    ["Refunded", "Withdrawn", "Expired"],
  );
  assert.deepEqual(
    ledger.map((r) => r.checked),
    ledger.map((r) => r.status === "Refunded"),
  );
});

test("demo failures surface the route error and allow a single concurrent switch only after verification", async (t) => {
  const { engine: e, ticket, states } = setup(t);
  const invoice = await e.confirm(ticket);
  const rpc = e.rpc;
  const sent: string[] = [];
  let prior = "Inflight";
  e.rpc = async (node, method, args) => {
    if (method === "send_payment") {
      sent.push(node);
      if (node === "bob") throw Error("No path found for private details");
      return { status: "Inflight" };
    }
    if (method === "get_payment") return { status: prior };
    return rpc(node, method, args);
  };
  const first = await e.pay(ticket, "bob");
  assert.equal(first.fail_reason, "No path found.");
  await e.sweep();
  await e.pay(ticket, "alice");
  assert.deepEqual(sent, ["bob"]);
  prior = "Unknown";
  await e.sweep();
  assert.equal(e.ticket(ticket).failed, 1);
  states.set(invoice.payment_hash!, "Received");
  await assert.rejects(e.pay(ticket, "alice"), /unavailable/);
  states.set(invoice.payment_hash!, "Open");
  await Promise.all([e.pay(ticket, "alice"), e.pay(ticket, "alice")]);
  assert.deepEqual(sent, ["bob", "alice"]);
  assert.equal(e.ticket(ticket).failed, 0);
  assert.equal(e.ticket(ticket).fail_reason, null);
});
test("asynchronous payer failure reports its cause", async (t) => {
  const { engine: e, ticket } = setup(t);
  await e.confirm(ticket);
  const rpc = e.rpc;
  e.rpc = async (n, m, a) =>
    m === "get_payment"
      ? { status: "Failed", failed_error: "Insufficient balance" }
      : rpc(n, m, a);
  await e.pay(ticket, "alice");
  await e.sweep();
  assert.equal(e.ticket(ticket).fail_reason, "Insufficient channel balance.");
});

test("door staff can admit but cannot manage, close, or scan another event", async (t) => {
  const { engine: e, id, owner, lock, advance, input, restart } = setup(t);
  const door = e.roster(id, owner, true).door!;
  assert.notEqual(owner, door);
  assert.ok(!JSON.stringify(e.event(id)).includes(door));
  assert.equal(e.roster(id, door).door, undefined);
  assert.throws(() => e.roster(id, door, true));
  assert.throws(() => e.roster(e.create(input).id, door));
  const qr = await lock();
  const next = restart();
  advance(2);
  assert.throws(() => next.close(id, door), /organiser/);
  assert.equal(next.check(id, door, qr).duplicate, false);
  assert.equal(next.check(id, door, qr).duplicate, true);
  next.close(id, owner);
});

test("reserve multi-hop headroom and show actual channel expiries instead of the invoice clock", async (t) => {
  const { engine: e, input, ticket, states } = setup(t);
  assert.throws(
    () => e.create({ ...input, end: input.start + 12 * 24 * hour }),
    /Shorten/,
  );
  e.create({ ...input, end: input.start + (12 * 24 - 26) * hour });
  const invoice = await e.confirm(ticket);
  const rpc = e.rpc;
  const expiry = invoice.deadline! + 6 * hour;
  let limit = 0;
  e.rpc = async (n, m, a) => {
    if (m === "list_channels")
      return {
        channels: [
          {
            pending_tlcs: [
              {
                payment_hash: invoice.payment_hash,
                expiry: n === "hub" ? expiry : expiry + 4 * hour,
                status: { [n === "hub" ? "Inbound" : "Outbound"]: "Committed" },
              },
            ],
          },
        ],
      };
    if (m === "send_payment") limit = Number(a!.tlc_expiry_limit);
    return rpc(n, m, a);
  };
  await e.pay(ticket, "bob");
  assert.equal(limit, invoice.delta! + 8 * hour);
  states.set(invoice.payment_hash!, "Received");
  await e.sweep();
  assert.equal(e.ticket(ticket).incoming_expiry, expiry);
  assert.equal(e.ticket(ticket).payer_expiry, expiry + 4 * hour);
});

test("auto-close settles after one hour, manual opt-out releases after cutoff and missed windows fail back", async (t) => {
  for (const [autoClose, delay] of [
    [true, 3],
    [false, 3],
    [true, 4],
  ] as const) {
    const { engine: e, input, states, advance, calls, restart } = setup(t);
    const { id } = e.create({ ...input, autoClose });
    const { ticket } = e.register(id, "guest");
    const inv = await e.confirm(ticket);
    states.set(inv.payment_hash!, "Received");
    await e.sweep();
    advance(delay);
    const next = restart();
    await next.sweep();
    if (!autoClose) {
      assert.equal(next.ticket(ticket).status, "Locked");
      advance(0.75);
      await next.sweep();
    }
    const settled = autoClose && delay === 3;
    assert.ok(next.event(id).closed);
    assert.equal(
      next.ticket(ticket).status,
      settled ? "Forfeited" : "Refunded",
    );
    assert.equal(calls.includes("settle_invoice"), settled);
  }
});

test("migration releases legacy late locks and treats old settlement attempts as irreversible", async (t) => {
  const {
    engine: e,
    ticket,
    lock,
    advance,
    id,
    owner,
    restart,
    calls,
    input,
    states,
  } = setup(t);
  await lock();
  const another = e.create(input);
  const late = e.register(another.id, "late").ticket;
  const inv = await e.confirm(late);
  states.set(inv.payment_hash!, "Received");
  await e.sweep();
  advance(2);
  e.close(id, owner);
  e.db
    .prepare("UPDATE tickets SET locked=? WHERE event=?")
    .run(input.start, another.id);
  e.db.exec(
    "ALTER TABLE tickets DROP COLUMN sent; ALTER TABLE events DROP COLUMN auto_close",
  );
  const next = restart();
  assert.equal(next.event(another.id).auto_close, null);
  assert.equal(next.ticket(late).status, "Refunding");
  assert.equal(
    next.db
      .prepare("SELECT count(*) n FROM tickets WHERE secret IS NOT NULL")
      .get()!.n,
    0,
  );
  await next.sweep();
  assert.equal(next.ticket(late).status, "Refunded");
  assert.equal(next.ticket(ticket).status, "Settling");
  assert.deepEqual(
    calls.filter((m) => m === "settle_invoice" || m === "cancel_invoice"),
    ["cancel_invoice"],
  );
});

test("host counts separate a paid withdrawal from attendance and unpaid withdrawal", async (t) => {
  const { engine: e, id, owner, ticket, lock } = setup(t);
  await lock();
  e.withdraw(ticket);
  e.withdraw(e.register(id, "unpaid").ticket);
  await e.sweep();
  const { event, stats } = e.roster(id, owner, true);
  assert.equal(event.count, 0);
  assert.equal(stats.Tickets, 2);
  assert.equal(stats.Withdrawn, 1);
  assert.equal(stats["Withdrawal refunds"], 1);
  assert.equal(stats["Checked in"], 0);
  assert.equal(stats["Door refunds"], 0);
  assert.equal(stats["Other refunds"], 0);
});

test("organiser CKB totals reconcile paid holds through pending releases and settlement", async (t) => {
  const { engine: e, id, ticket, owner, states, advance, lock } = setup(t);
  const verify = (
    Held: number,
    Released: number,
    Forfeited: number,
    Pending: number,
  ) => {
    const { money } = e.roster(id, owner, true);
    assert.deepEqual(money, { Held, Released, Forfeited, Pending });
    assert.equal(
      Object.values(money).reduce((a, b) => a + b),
      4,
    );
  };
  const qr = await lock();
  const b = e.register(id, "absent").ticket;
  const invoice = await e.confirm(b);
  const unpaid = e.register(id, "unpaid").ticket;
  await e.confirm(unpaid);
  states.set(invoice.payment_hash!, "Received");
  await e.sweep();
  e.withdraw(unpaid);
  verify(4, 0, 0, 0);
  e.check(id, owner, qr);
  verify(2, 0, 0, 2);
  await e.sweep();
  assert.equal(e.ticket(ticket).status, "Refunded");
  verify(2, 2, 0, 0);
  advance(2);
  e.close(id, owner);
  verify(0, 2, 0, 2);
  await e.sweep();
  verify(0, 2, 2, 0);
});

test("external CLI matches the direct expiry budget and demo fee cap applies locally", async (t) => {
  const { paymentCommand } = await import("../payment.ts");
  const { engine: e, ticket } = setup(t);
  const invoice = await e.confirm(ticket);
  let sent: Record<string, unknown> | undefined;
  const call = e.rpc;
  e.rpc = async (n, m, p) => {
    if (m === "send_payment") sent = p;
    return call(n, m, p);
  };
  await e.pay(ticket, "alice");
  assert.ok(sent);
  assert.equal(Number(sent.max_fee_amount), 1000000);
  assert.equal(Number(sent.tlc_expiry_limit), invoice.delta! + 4 * hour);
  assert.equal(
    paymentCommand(invoice.invoice!, invoice.delta),
    "fnn-cli payment send_payment --invoice invoice --tlc-expiry-limit " +
      Number(sent.tlc_expiry_limit) +
      " --max-fee-amount 1000000",
  );
});

test("Ed25519 snapshot binds the event and rows, survives restart and preserves door credentials", async (t) => {
  const { verify, hkdfSync, createPrivateKey, createPublicKey } =
    await import("node:crypto");
  const { engine: e, lock, id, owner, restart } = setup(t);
  await lock();
  const door = e.roster(id, owner, true).door;
  const { publicKey, payload, signature } = e.signedLedger(id);
  const seed = hkdfSync("sha256", e.key, "", "showup:ledger:ed25519:v1", 32);
  const fromSeed = createPrivateKey({
    format: "der",
    type: "pkcs8",
    key: Buffer.concat([
      Buffer.from("302e020100300506032b657004220420", "hex"),
      Buffer.from(seed),
    ]),
  });
  assert.equal(
    createPublicKey(fromSeed)
      .export({ format: "der", type: "spki" })
      .toString("base64"),
    publicKey,
  );
  const key = createPublicKey({
    format: "der",
    type: "spki",
    key: Buffer.from(publicKey, "base64"),
  });
  assert.equal(key.asymmetricKeyType, "ed25519");
  const valid = (data: unknown) =>
    verify(
      null,
      Buffer.from(JSON.stringify(data)),
      key,
      Buffer.from(signature, "base64"),
    );
  assert.ok(valid(payload));
  assert.ok(!valid({ ...payload, event: "another" }));
  assert.ok(!valid({ ...payload, rows: [] }));
  assert.deepEqual(Object.keys(payload.rows[0]), [
    "payment_hash",
    "status",
    "checked",
    "timeline",
  ]);
  const next = restart();
  assert.equal(next.ledgerKey, publicKey);
  assert.equal(next.signedLedger(id).signature, signature);
  assert.equal(next.roster(id, owner, true).door, door);
  payload.rows[0].checked = true;
  assert.ok(!valid(payload));
});

test("receipts require both confirmed forfeiture and a matching successful payer preimage", async (t) => {
  const { engine: e, id, owner, advance, ticket, states, restart } = setup(t);
  const { payment_hash } = await e.confirm(ticket);
  await e.pay(ticket, "bob");
  states.set(payment_hash!, "Received");
  await e.sweep();
  const rpc = e.rpc;
  let reads = 0,
    proof = "",
    success = false;
  e.rpc = async (node, method, args) => {
    if (method === "settle_invoice") {
      proof = String(args!.payment_preimage);
      return {};
    }
    if (method === "get_payment") {
      reads++;
      return {
        payment_hash,
        status: success ? "Success" : "Inflight",
        payment_preimage: proof,
      };
    }
    return rpc(node, method, args);
  };
  const empty = async () => {
    await e.collectReceipts();
    assert.equal(
      e.db.prepare("SELECT COUNT(*) AS n FROM receipts").get()!.n,
      0,
    );
    assert.ok(!("payment_preimage" in e.signedLedger(id).payload.rows[0]));
  };
  await empty();
  advance(2);
  e.close(id, owner);
  await empty();
  await e.sweep();
  assert.equal(e.ticket(ticket).status, "Settling");
  assert.equal(e.db.prepare("SELECT secret FROM tickets").get()!.secret, null);
  await empty();
  assert.equal(reads, 0);
  states.set(payment_hash!, "Paid");
  await e.sweep();
  assert.equal(e.ticket(ticket).status, "Forfeited");
  await empty();
  assert.equal(reads, 1);
  success = true;
  const valid = proof;
  proof = "0x" + "00".repeat(32);
  await empty();
  proof = valid;
  await e.collectReceipts();
  assert.equal(
    restart().signedLedger(id).payload.rows[0].payment_preimage,
    valid,
  );
});

test("cancellation without an observed payer TLC never enters receipt collection", async (t) => {
  const { engine: e, id, ticket, states, owner } = setup(t);
  const { payment_hash } = await e.confirm(ticket);
  await e.pay(ticket, "alice");
  states.set(payment_hash!, "Received");
  await e.sweep();
  e.check(id, owner, e.ticket(ticket).qr);
  await e.collectReceipts();
  await e.sweep();
  assert.equal(e.ticket(ticket).status, "Refunded");
  let reads = 0;
  e.rpc = async () => {
    reads++;
  };
  await e.collectReceipts();
  assert.equal(reads, 0);
  assert.equal(e.db.prepare("SELECT COUNT(*) AS n FROM receipts").get()!.n, 0);
  assert.ok(!("payment_preimage" in e.ledger(id)[0]));
});

test("external invoice preflight rechecks admission after RPC and never sends", async (t) => {
  const { engine: e, ticket, calls, advance, states } = setup(t);
  await assert.rejects(e.checkPayment(ticket));
  const { payment_hash } = await e.confirm(ticket);
  assert.ok((await e.checkPayment(ticket)).available);
  states.set(payment_hash!, "Received");
  await assert.rejects(e.checkPayment(ticket));
  states.set(payment_hash!, "Open");
  const pending = e.checkPayment(ticket);
  advance(1);
  await assert.rejects(pending);
  assert.ok(!calls.includes("send_payment"));
});

test("minimum seats validate and legacy events stay ungated across migrations", (t) => {
  const { engine: e, input, id, restart } = setup(t);
  for (const quorum of [-1, 0.1, 3, "1", null, NaN]) {
    assert.throws(() => e.create({ ...input, quorum }), /Minimum seats/);
  }
  e.db.exec(
    "ALTER TABLE events DROP COLUMN quorum; ALTER TABLE events DROP COLUMN quorum_count; ALTER TABLE tickets DROP COLUMN quorum_release",
  );
  assert.equal(restart().event(id).quorum, 0);
  assert.equal(restart().event(id).quorum_count, null);
});

test("a quorum miss wipes all secrets before RPC and survives an interrupted cancellation", async (t) => {
  const { engine: e, input, states, advance, restart, calls } = setup(t);
  const { id, door, owner } = e.create({ ...input, quorum: 2 });
  const tickets = ["Comet", "Orbit", "Nova", "Free"].map(
    (name) => e.register(id, name).ticket,
  );
  const [first, late, unpaid, free] = tickets;
  const a = await e.confirm(first);
  const b = await e.confirm(late);
  await e.confirm(unpaid);
  states.set(a.payment_hash!, "Received");
  await e.sweep();
  const qr = e.ticket(first).qr;
  assert.throws(() => e.check(id, door, qr), /opens at event start/);
  advance(1);
  states.set(b.payment_hash!, "Received");
  let reads = 0;
  const rpc = e.rpc;
  let remaining = -1;
  e.rpc = async (n, m, p) => {
    if (!reads++)
      remaining = Number(
        e.db
          .prepare(
            "SELECT COUNT(*) AS n FROM tickets WHERE event=? AND secret IS NOT NULL",
          )
          .get(id)!.n,
      );
    if (m === "cancel_invoice") throw Error("offline");
    return rpc(n, m, p);
  };
  await e.sweep();
  assert.ok(reads);
  assert.equal(remaining, 0);
  assert.equal(e.ticket(free).status, "Expired");
  assert.equal(e.ticket(late).locked, null);
  assert.equal(e.roster(id, owner, true).money.Pending, 4);
  assert.equal(e.event(id).quorum_count, 1);
  assert.equal(e.event(id).quorum_missed, true);
  assert.throws(() => e.check(id, door, qr), /Quorum not met/);
  advance(1);
  const next = restart();
  assert.ok(next.close(id, owner).quorum_missed);
  await next.sweep();
  const { stats, money } = next.roster(id, owner, true);
  assert.deepEqual(money, { Held: 0, Released: 4, Pending: 0, Forfeited: 0 });
  assert.equal(stats["Quorum releases"], 2);
  assert.equal(stats["Other refunds"], 0);
  assert.equal(next.ticket(unpaid).status, "Expired");
  assert.equal(calls.filter((m) => m === "cancel_invoice").length, 3);
  assert.ok(!calls.includes("settle_invoice"));
});

test("the first scan or manual close decides a missed quorum even without a sweep", async (t) => {
  const { engine: e, input, states, advance, calls } = setup(t);
  const events = [];
  for (let i = 0; i < 2; i++) {
    const event = e.create({ ...input, quorum: 2 });
    const { ticket } = e.register(event.id, "Orbit");
    const { payment_hash } = await e.confirm(ticket);
    states.set(payment_hash!, "Received");
    await e.sweep();
    events.push({ ...event, ticket, qr: e.ticket(ticket).qr });
  }
  advance(1);
  const [a, b] = events;
  assert.throws(() => e.check(a.id, a.door, a.qr), /Quorum not met/);
  assert.equal(e.ticket(a.ticket).status, "Refunding");
  advance(1);
  assert.ok(e.close(b.id, b.owner).quorum_missed);
  await e.sweep();
  assert.equal(e.ticket(b.ticket).status, "Refunded");
  assert.ok(!calls.includes("settle_invoice"));
});

test("only pre-start admitted seats count, then a met quorum permits scans and timely close", async (t) => {
  const { engine: e, input, states, advance, restart, calls } = setup(t);
  const { id, owner, door } = e.create({ ...input, quorum: 2 });
  const guests = [];
  for (const name of ["Comet", "Orbit"]) {
    const { ticket } = e.register(id, name);
    const { payment_hash } = await e.confirm(ticket);
    states.set(payment_hash!, "Received");
    guests.push(ticket);
  }
  await e.sweep();
  advance(1);
  e.check(id, door, e.ticket(guests[0]).qr);
  await e.sweep();
  const next = restart();
  advance(1);
  assert.equal(next.close(id, owner).quorum_count, 2);
  await next.sweep();
  assert.deepEqual(next.roster(id, owner).money, {
    Held: 0,
    Released: 2,
    Forfeited: 2,
    Pending: 0,
  });
  assert.equal(calls.filter((m) => m === "settle_invoice").length, 1);
});

test("withdrawal and an in-flight invoice response cannot rescue missed quorum", async (t) => {
  const { engine: e, input, states, advance, calls } = setup(t);
  const { id, owner } = e.create({ ...input, quorum: 1 });
  const { ticket } = e.register(id, "Comet");
  const a = await e.confirm(ticket);
  states.set(a.payment_hash!, "Received");
  await e.sweep();
  e.withdraw(ticket);
  const other = e.register(id, "Orbit").ticket;
  const b = await e.confirm(other);
  states.set(b.payment_hash!, "Received");
  const pending = e.sweep();
  advance(1);
  await pending;
  await e.sweep();
  const { event, stats } = e.roster(id, owner);
  assert.equal(event.quorum_count, 0);
  assert.equal(stats["Withdrawal refunds"], 1);
  assert.equal(stats["Quorum releases"], 1);
  assert.ok(!calls.includes("settle_invoice"));
});

test("a quorum miss while new_invoice is outstanding cancels the late result", async (t) => {
  const { engine: e, input, advance, calls } = setup(t);
  const { id } = e.create({ ...input, quorum: 1 });
  const { ticket } = e.register(id, "Orbit");
  const rpc = e.rpc;
  let deliver!: () => void;
  const pending = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  e.rpc = async (n, m, p) => {
    if (m === "new_invoice") await pending;
    return rpc(n, m, p);
  };
  const issuing = e.confirm(ticket);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(e.ticket(ticket).status, "Issuing");
  advance(1);
  const sweep = e.sweep();
  assert.equal(e.ticket(ticket).status, "Refunding");
  assert.equal(
    e.db.prepare("SELECT secret FROM tickets WHERE event=?").get(id)!.secret,
    null,
  );
  deliver();
  await Promise.all([issuing, sweep]);
  assert.equal(e.ticket(ticket).status, "Expired");
  assert.ok(calls.includes("cancel_invoice"));
  assert.ok(!calls.includes("settle_invoice"));
});

test("a missed event restores both simulated balances including the routed fee", async (t) => {
  const { simulator } = await import("./simulator.ts");
  const { panel } = await import("../fiber.ts");
  const { engine: e, input, advance } = setup(t);
  e.rpc = simulator(0, e.now);
  const { id, owner } = e.create({ ...input, capacity: 3, quorum: 3 });
  for (const wallet of ["alice", "bob"]) {
    const { ticket } = e.register(id, wallet);
    await e.confirm(ticket);
    await e.pay(ticket, wallet);
    await e.sweep();
  }
  const balances = async () =>
    (await panel(e.rpc)).nodes.slice(1).map((n) => n.channels[0].spendable);
  assert.deepEqual(await balances(), [498, 497.999]);
  advance(1);
  await e.sweep();
  assert.deepEqual(await balances(), [500, 500]);
  assert.equal(e.roster(id, owner).money.Released, 4);
});

test("owner activity logs each ticket RPC once without credentials or preimages", async (t) => {
  const { engine: e, id, owner, ticket, lock, calls, advance, drop } = setup(t);
  const qr = await lock();
  const secret = e.reveal(
    e.row(String(e.db.prepare("SELECT id FROM tickets").get()!.id)),
  );
  advance(2);
  e.close(id, owner);
  drop("settle_invoice");
  await e.sweep();
  e.db.exec("UPDATE tickets SET fee=1");
  const { door, activity } = e.roster(id, owner, true);
  assert.deepEqual(
    e.db
      .prepare("SELECT method FROM rpc_log ORDER BY seq")
      .all()
      .map((r) => r.method),
    calls,
  );
  assert.ok(
    activity!.some(
      (a) =>
        a.method === "settle_invoice" &&
        a.outcome === "Error" &&
        a.fee === null &&
        a.ms >= 0,
    ),
  );
  assert.ok(activity!.some((a) => a.outcome === "Received"));
  const log = JSON.stringify(e.db.prepare("SELECT * FROM rpc_log").all());
  for (const value of [
    secret.slice(2),
    ticket,
    owner,
    door!,
    qr,
    "alias",
    "Lost RPC response",
  ])
    assert.ok(!log.includes(value));
  assert.equal(e.roster(id, door!).activity, undefined);
  assert.throws(() => e.roster(id, door!, true));
  assert.ok(!("activity" in e.event(id)));
});

test("hub inbound shares a cached read and excludes pending, non-ready and UDT balances", async (t) => {
  const { engine: e, advance } = setup(t);
  let reads = 0;
  const ready = {
    state: { state_name: "ChannelReady" },
    remote_balance: "0x11e1a300",
    received_tlc_balance: "0x5f5e100",
  };
  e.rpc = async () => {
    if (++reads > 1) throw Error();
    return {
      channels: [
        ready,
        ready,
        { ...ready, state: { state_name: "Closed" } },
        { ...ready, funding_udt_type_script: {} },
      ],
    };
  };
  assert.deepEqual(await Promise.all([e.inbound(), e.inbound()]), [4, 4]);
  assert.equal(reads, 1);
  advance(1);
  assert.equal(await e.inbound(), null);
});

test("only matched terminal payer sessions supply fee and shared channel observations", async (t) => {
  const { simulator } = await import("./simulator.ts");
  const { engine: e, id, owner, advance, restart, input } = setup(t);
  const rpc = simulator(0, e.now);
  e.rpc = rpc;
  for (const wallet of ["alice", "bob"]) {
    const { ticket } = e.register(id, wallet);
    await e.confirm(ticket);
    await e.pay(ticket, wallet);
    await e.sweep();
    const locked = e.ticket(ticket);
    assert.equal(locked.fee, null);
    assert.ok(!("payer_channel" in locked));
    e.check(id, owner, locked.qr);
    await e.sweep();
    e.rpc = async (n, m, p) =>
      m === "get_payment"
        ? { status: "Failed", payment_hash: "other", fee: "0x1" }
        : rpc(n, m, p);
    await e.collectReceipts();
    assert.equal(e.ticket(ticket).fee, null);
    e.rpc = rpc;
    await e.collectReceipts();
    const result = e.ticket(ticket);
    assert.equal(result.fee, 0);
    assert.equal(result.held_balance, wallet === "alice" ? 498e8 : 49799900000);
    assert.equal(result.final_balance, 500e8);
  }
  const next = e.create({ ...input, capacity: 1 });
  const { ticket } = e.register(next.id, "orbit");
  await e.confirm(ticket);
  await e.pay(ticket, "bob");
  await e.sweep();
  advance(2);
  e.close(next.id, next.owner);
  await e.sweep();
  await e.collectReceipts();
  const roster = e.roster(next.id, next.owner, true);
  assert.equal(roster.payerFees, 100000);
  assert.equal(roster.money.Forfeited * 1e8, 200000000);
  assert.ok(roster.activity!.every((a) => a.node !== "hub" || a.fee === null));
  assert.deepEqual(
    roster
      .activity!.filter((a) => a.fee !== null)
      .map((a) => [a.method, a.node, a.outcome, a.fee]),
    [["get_payment", "bob", "Success", 100000]],
  );
  e.db.exec("UPDATE tickets SET fee=NULL WHERE status='Forfeited'");
  assert.equal(e.roster(next.id, next.owner, true).payerFees, null);
  e.db.exec("UPDATE tickets SET fee=100000 WHERE status='Forfeited'");
  assert.equal(restart().ticket(ticket).fee, 100000);
});

test("door migration preserves the original token until owner rotation, including across restart", async (t) => {
  const { createHmac } = await import("node:crypto");
  const { id, owner, engine: e, lock, restart, ticket } = setup(t);
  const qr = await lock();
  const key = e.ledgerKey;
  const legacy = createHmac("sha256", e.key)
    .update("showup:door:" + id)
    .digest()
    .subarray(0, 24)
    .toString("base64url");
  e.db.exec("ALTER TABLE events DROP COLUMN door_epoch");
  const migrated = restart();
  assert.equal(migrated.roster(id, owner, true).door, legacy);
  assert.ok(!("door_epoch" in migrated.event(id)));
  assert.throws(() => migrated.rotateDoor(id, legacy));
  const { door } = migrated.rotateDoor(id, owner);
  assert.notEqual(door, legacy);
  const current = restart();
  assert.equal(current.ledgerKey, key);
  assert.equal(current.ticket(ticket).qr, qr);
  assert.throws(() => current.check(id, legacy, qr));
  assert.equal(current.roster(id, owner, true).door, door);
  assert.equal(current.check(id, door, qr).duplicate, false);
  assert.notEqual(current.rotateDoor(id, owner).door, door);
  assert.throws(() => current.roster(id, door));
});

test("a backward clock after close cannot invalidate the snapshot", async (t) => {
  const { engine: e, id, owner, advance } = setup(t);
  advance(2);
  const closed = e.close(id, owner).closed;
  advance(-1);
  const doc = e.signedLedger(id);
  assert.equal(doc.payload.generated_at, closed);
  await (await import("../verify-ledger.ts")).verifyLedger(doc);
});

test("receipt pairing ignores a later non-ready match and skips failed wallets", async (t) => {
  const { engine: e, id, ticket, states } = setup(t);
  const next = e.register(id, "other").ticket;
  for (const token of [ticket, next]) {
    const { payment_hash } = await e.confirm(token);
    e.db
      .prepare(
        "UPDATE tickets SET wallet='alice',failed=? WHERE payment_hash=?",
      )
      .run(Number(token === next), payment_hash);
    states.set(payment_hash!, "Received");
  }
  let reads = 0;
  const original = e.rpc;
  e.rpc = async (n, m, p) => {
    if (m !== "list_channels") return original(n, m, p);
    if (n === "alice") reads++;
    const c = {
      channel_id: "first",
      state: { state_name: "ChannelReady" },
      local_balance: 50,
      offered_tlc_balance: 10,
      pending_tlcs: [...states.keys()].map((payment_hash) => ({
        payment_hash,
        expiry: 99,
        status: { Outbound: "Committed", Inbound: "Committed" },
      })),
    };
    return {
      channels: [
        c,
        { ...c, channel_id: "second", state: { state_name: "Closed" } },
      ],
    };
  };
  await e.sweep();
  assert.equal(reads, 1);
  assert.equal(e.ticket(ticket).held_balance, 40);
  assert.equal(e.ticket(next).held_balance, null);
});

test("tiny fees and delayed quorum decisions have explicit display text", async () => {
  const { formatCKB, quorumTime } = await import("../web/format.ts");
  assert.deepEqual([0, 1, 100000, 100000001].map(formatCKB), [
    "0",
    "0.00000001",
    "0.001",
    "1.00000001",
  ]);
  assert.equal(quorumTime(1), "Quorum check in 00:00:01");
  for (const ms of [0, -1000]) assert.equal(quorumTime(ms), "Deciding quorum…");
});

test("durable public timelines distinguish hub and payer without private arguments", async (t) => {
  const { engine: e, lock, id, owner, ticket, advance, restart } = setup(t);
  const qr = await lock();
  e.check(id, owner, qr);
  await e.sweep();
  const refund = e.ticket(ticket).timeline;
  assert.deepEqual(
    refund.steps.map((x) => x.outcome),
    ["Invoice issued", "Received", "Locked", "cancel_invoice", "Cancelled"],
  );
  assert.deepEqual(e.ledger(id)[0].timeline, refund);
  const other = e.register(id, "secret alias").ticket;
  e.rpc = (await import("./simulator.ts")).simulator(0, e.now);
  await e.confirm(other);
  await e.pay(other, "bob");
  await e.sweep();
  advance(2);
  e.close(id, owner);
  await e.sweep();
  assert.equal(e.ticket(other).timeline.steps.at(-1)?.outcome, "Paid");
  await e.collectReceipts();
  const before = e.ticket(other);
  const next = restart();
  const view = next
    .ledger(id)
    .find((x) => x.payment_hash === before.payment_hash)!;
  assert.deepEqual(view.timeline, before.timeline);
  assert.equal(view.timeline.expiry, before.payer_expiry);
  assert.deepEqual(
    view.timeline.steps.map((x) => x.outcome),
    [
      "Invoice issued",
      "Received",
      "Locked",
      "settle_invoice",
      "Paid",
      "Success",
    ],
  );
  for (const row of next.ledger(id)) {
    const times = row.timeline.steps.map((s) => s.at);
    assert.deepEqual(
      times,
      times.toSorted((a, b) => a - b),
    );
    for (const v of [
      owner,
      ticket,
      other,
      qr,
      "alias",
      "preimage",
      "token",
      view.payment_preimage!,
    ])
      assert.ok(!JSON.stringify(row.timeline).includes(v));
  }
});

test("owner activity uses call time even when a slower older RPC finishes last", (t) => {
  const { engine: e, id, owner } = setup(t);
  const insert = e.db.prepare(
    "INSERT INTO rpc_log(event,payment_hash,at,node,method,outcome,ms) VALUES(?,?,?,'hub',?,'OK',0)",
  );
  for (const [time, method] of [
    [10, "cancel_invoice"],
    [40, "get_invoice"],
    [30, "get_invoice"],
    [20, "settle_invoice"],
  ] as const)
    insert.run(id, "hash", time, method);
  assert.deepEqual(
    e.roster(id, owner, true).activity!.map((a) => a.at),
    [40, 20, 10],
  );
});

test("local payout requires final forfeits, a native invoice and a successful matching hub session", async (t) => {
  const { engine: e, id, owner, lock, advance, restart, input } = setup(t);
  const record = () => e.recordPayout(id, owner, "invoice");
  await assert.rejects(record(), /Close/);
  await lock();
  const empty = e.create(input);
  advance(2);
  e.close(empty.id, empty.owner);
  await assert.rejects(
    e.recordPayout(empty.id, empty.owner, "invoice"),
    /No payable/,
  );
  e.close(id, owner);
  await assert.rejects(record(), /pending/);
  await e.sweep();
  const secret = (await import("node:crypto")).randomBytes(32);
  const payment_hash = "0x" + createHash("sha256").update(secret).digest("hex");
  const invoice = {
    amount: "0xbebc200",
    currency: "Fibt",
    signature: "signed",
    data: { payment_hash, attrs: [{ hash_algorithm: "sha256" }] },
  };
  const result = {
    payment_hash,
    status: "Success",
    fee: "0x1",
    payment_preimage: "0x" + secret.toString("hex"),
  };
  let parsed: object = invoice,
    payment: object = result;
  e.rpc = async (n, m) => {
    assert.equal(n, "hub");
    if (m === "parse_invoice") return { invoice: parsed };
    assert.equal(m, "get_payment");
    return payment;
  };
  for (const invalid of [
    { amount: 1 },
    { currency: "Fibb" },
    { signature: null },
    {
      data: {
        payment_hash,
        attrs: [{ hash_algorithm: "sha256" }, { udt_script: {} }],
      },
    },
    { data: { ...invoice.data, payment_hash: e.ledger(id)[0].payment_hash } },
  ]) {
    parsed = { ...invoice, ...invalid };
    await assert.rejects(
      record(),
      "amount" in invalid
        ? /cover all forfeits/
        : invalid.data?.payment_hash === e.ledger(id)[0].payment_hash
          ? /ticket invoice/
          : /signed SHA-256/,
    );
  }
  parsed = invoice;
  for (const invalid of [
    { status: "Inflight" },
    { payment_hash: "other" },
    { fee: null },
    { amount: 1 },
    { payment_preimage: payment_hash },
  ]) {
    payment = { ...result, ...invalid };
    await assert.rejects(
      record(),
      "payment_preimage" in invalid
        ? /Invalid payout preimage/
        : /matching successful hub payment/,
    );
  }
  payment = result;
  const race = await Promise.allSettled([record(), record()]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(record(), /already/);
  assert.deepEqual(restart().event(id).payout, {
    payment_hash,
    amount: 2e8,
    fee: 1,
    payment_preimage: result.payment_preimage,
    recorded_at: input.end,
  });
});

test("signed checkpoints persist, reuse identical views and append late receipts", async (t) => {
  const { engine: e, id, owner, ticket, advance, restart } = setup(t);
  const rpc = (await import("./simulator.ts")).simulator(0, e.now);
  e.rpc = rpc;
  const first = e.signedLedger(id);
  assert.equal(first.payload.seq, 1);
  assert.equal(first.payload.prev, null);
  await e.confirm(ticket);
  await e.pay(ticket, "alice");
  await e.sweep();
  advance(2);
  e.close(id, owner);
  await e.sweep();
  const closed = e.signedLedger(id);
  assert.equal(closed.payload.seq, 2);
  assert.equal(
    closed.payload.prev,
    createHash("sha256").update(JSON.stringify(first)).digest("hex"),
  );
  await e.collectReceipts();
  const proof = e.signedLedger(id);
  assert.equal(proof.payload.seq, 3);
  assert.ok(proof.payload.rows[0].payment_preimage);
  assert.deepEqual(e.signedLedger(id, 2), closed);
  await e.recordPayout(id, owner, "simulated-payout-" + id + "-3");
  const paid = e.signedLedger(id);
  assert.equal(paid.payload.seq, 4);
  const { verifyLedger, verifyExtension } = await import("../verify-ledger.ts");
  await verifyExtension(closed, proof);
  await verifyExtension(proof, paid);
  assert.match(
    (await verifyLedger(paid)).timing,
    /Simulated Fiber .*payout preimage verified/,
  );
  advance(1);
  const next = restart();
  next.rpc = rpc;
  assert.deepEqual(next.signedLedger(id), paid);
  assert.deepEqual(next.signedLedger(id, 1), first);
  assert.throws(() => next.signedLedger(id, 5), /not found/);
});

test("one beneficiary receipt cannot cover two different events", async (t) => {
  const { engine: e, id, owner, ticket, advance, input } = setup(t);
  e.rpc = (await import("./simulator.ts")).simulator(0, e.now);
  const second = e.create(input);
  for (const key of [ticket, e.register(second.id, "guest").ticket]) {
    await e.confirm(key);
    await e.pay(key, "alice");
    await e.sweep();
  }
  advance(2);
  e.close(id, owner);
  e.close(second.id, second.owner);
  await e.sweep();
  const invoice = "simulated-payout-" + id + "-4";
  await e.recordPayout(id, owner, invoice);
  await assert.rejects(
    e.recordPayout(second.id, second.owner, invoice),
    /already/,
  );
  assert.equal(e.event(second.id).payout, null);
});

test("unchanged ledger reads coexist with a reserved SQLite writer", async (t) => {
  const { engine: e, id } = setup(t);
  const saved = e.signedLedger(id);
  const { DatabaseSync } = await import("node:sqlite");
  const writer = new DatabaseSync(e.db.location()!);
  try {
    writer.exec("BEGIN IMMEDIATE");
    assert.deepEqual(e.signedLedger(id), saved);
  } finally {
    writer.close();
  }
});

test("stale Received cannot trigger dispatch at the exact settlement margin", async (t) => {
  const { engine: e, id, owner, lock, advance, ticket, calls } = setup(t);
  await lock();
  advance(2);
  e.close(id, owner);
  assert.equal(e.ticket(ticket).status, "Settling");
  // Isolate the invoice guard from the independent event cutoff.
  e.db.prepare("UPDATE tickets SET deadline=?").run(e.now() + settleMargin);
  await e.sweep();
  assert.ok(!calls.includes("settle_invoice"));
  assert.equal(e.ticket(ticket).status, "Refunded");
});

test("door rejects Fiber invoices across all network prefixes", (t) => {
  const { engine, input } = setup(t);
  const { id, door } = engine.create(input);
  for (const prefix of ["fibt1", "fibD1", "fibm1"])
    assert.throws(
      () => engine.check(id, door, prefix + "sample"),
      /Payment invoice/,
    );
});

test("event time zone survives restart and legacy events retain a UTC fallback", (t) => {
  const { engine, input, id, restart } = setup(t);
  engine.db.exec(
    "ALTER TABLE events DROP COLUMN time_zone;ALTER TABLE events DROP COLUMN asset;ALTER TABLE events DROP COLUMN asset_decimals;ALTER TABLE events DROP COLUMN udt_script",
  );
  const reopened = restart();
  assert.equal(reopened.event(id).time_zone, null);
  const legacy = reopened.event(id);
  assert.deepEqual(
    [legacy.asset, legacy.asset_decimals, legacy.udt_script],
    ["CKB", 8, null],
  );
  for (const timeZone of ["Invalid/Zone", false, ""])
    assert.throws(
      () => reopened.create({ ...input, timeZone }),
      /Invalid event time zone/,
    );
  const local = reopened.create({ ...input, timeZone: "Asia/Taipei" });
  assert.equal(restart().event(local.id).time_zone, "Asia/Taipei");
});
