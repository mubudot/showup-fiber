import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { clocks, Engine, hour } from "../engine.ts";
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
  assert.throws(() => e.register(id, "extra"));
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
  assert.equal(e.ticket(b.ticket).status, "Withdrawn");
  assert.ok(!calls.includes("settle_invoice"));
});

test("withdrawal of a locked ticket frees capacity and a private link cannot be scanned", async (t) => {
  const { engine: e, id, ticket, lock, owner } = setup(t);
  await lock();
  e.register(id, "second");
  e.withdraw(ticket);
  await e.sweep();
  assert.equal(e.event(id).count, 1);
  const next = e.register(id, "replacement");
  assert.equal(e.event(id).count, 2);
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
