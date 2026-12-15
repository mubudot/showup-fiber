import assert from "node:assert/strict";
import { test } from "node:test";
import { formatUnits, units, tusdScript } from "../assets.ts";
import { hex, panel } from "../fiber.ts";
import { simulator } from "./simulator.ts";

test("simulated channels keep the tUSD fee and hold out of both CKB balances", async () => {
  assert.equal(formatUnits(1000001n, "tUSD"), "1.000001");
  assert.equal(formatUnits(100000001n, "CKB"), "1.00000001");
  assert.equal(
    formatUnits(90071992547409930001n, "tUSD"),
    "90071992547409.930001",
  );
  const rpc = simulator(0);
  const invoice = {
    payment_hash: "fake",
    amount: hex(units(5, "tUSD")),
    final_expiry_delta: 100000,
  };
  await assert.rejects(
    rpc("hub", "new_invoice", { ...invoice, udt_type_script: {} }),
    /Unknown simulated asset/,
  );
  const { invoice_address } = await rpc("hub", "new_invoice", {
    ...invoice,
    udt_type_script: tusdScript,
  });
  await assert.rejects(
    rpc("bob", "send_payment", {
      invoice: invoice_address,
      max_fee_amount: hex(999),
    }),
    /Fee/,
  );
  await rpc("bob", "send_payment", {
    invoice: invoice_address,
    max_fee_amount: hex(1000),
  });
  // A transport without the simulator marker must never advertise tUSD,
  // even when a channel carries the same placeholder script.
  const plain = await panel((...args) => rpc(...args));
  for (const node of plain.nodes) {
    assert.ok(node.channels.length);
    assert.ok(node.channels.every((channel) => channel.asset === "CKB"));
  }
  const balances = async () =>
    (await panel(rpc)).nodes[2].channels.map((c) => [c.asset, c.spendable]);
  assert.deepEqual(await balances(), [
    ["CKB", 500],
    ["tUSD", "494.999"],
  ]);
  await rpc("hub", "cancel_invoice", { payment_hash: invoice.payment_hash });
  assert.deepEqual(await balances(), [
    ["CKB", 500],
    ["tUSD", "500"],
  ]);
});

import { type TestContext } from "node:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { Engine, hour } from "../engine.ts";
import { verifyExtension, verifyLedger } from "../verify-ledger.ts";

function fixture(t: TestContext) {
  const dir = mkdtempSync(tmpdir() + "/showup-asset-");
  let now = Date.now();
  const rpc = simulator(0, () => now);
  const invoices: Record<string, unknown>[] = [];
  let wrongSession = false;
  const engine = new Engine(
    dir,
    Object.assign(
      async (...args: Parameters<typeof rpc>) => {
        if (args[1] === "new_invoice") invoices.push(args[2]!);
        const result = await rpc(...args);
        if (wrongSession && args[0] === "hub" && args[1] === "get_payment")
          return { ...result, udt_type_script: null };
        return result;
      },
      { simulated: true },
    ),
    () => now,
  );
  t.after(() => {
    engine.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const terms = {
    asset: "tUSD",
    title: "Stable deposit",
    venue: "Studio",
    fund: "Workshop",
    deposit: 5,
    capacity: 3,
    start: now + hour,
    end: now + 2 * hour,
  };
  async function lock(id: string, wallet: "alice" | "bob") {
    const { ticket } = engine.register(id, wallet);
    await engine.confirm(ticket);
    await engine.pay(ticket, wallet);
    await engine.sweep();
    assert.equal(engine.ticket(ticket).status, "Locked");
    return ticket;
  }
  return {
    engine,
    terms,
    dir,
    invoices,
    lock,
    advance() {
      now = terms.end;
    },
    swap(value: boolean) {
      wrongSession = value;
    },
  };
}

test("a simulated tUSD door refund, routed forfeit, manual payout and v4 chain agree in base units", async (t) => {
  const { engine: e, terms, lock, advance, swap, invoices, dir } = fixture(t);
  const { id, door, owner } = e.create(terms);
  const alice = await lock(id, "alice"),
    bob = await lock(id, "bob");
  assert.equal(invoices[0].amount, "0x4c4b40");
  assert.deepEqual(invoices[0].udt_type_script, tusdScript);
  assert.equal(await e.inbound("tUSD"), 990);
  assert.equal(await e.inbound(), 1000);
  const first = e.signedLedger(id);
  assert.equal(first.payload.version, 4);
  e.check(id, door, e.ticket(alice).qr);
  await e.sweep();
  await e.collectReceipts();
  const released = e.ticket(alice);
  assert.deepEqual(
    [
      released.status,
      released.held_balance,
      released.final_balance,
      released.fee,
    ],
    ["Refunded", 495000000, 500000000, 0],
  );
  advance();
  e.close(id, owner);
  await e.sweep();
  await e.collectReceipts();
  assert.equal(e.ticket(bob).status, "Forfeited");
  assert.equal(e.roster(id, owner, true).payerFees, 1000);
  const invoice = "simulated-payout-" + id + "-5";
  await assert.rejects(e.recordPayout(id, owner, invoice), /tUSD/);
  await assert.rejects(
    e.recordPayout(id, owner, invoice.slice(0, -1) + "4-tUSD"),
    /cover/,
  );
  swap(true);
  await assert.rejects(
    e.recordPayout(id, owner, invoice + "-tUSD"),
    /matching successful/,
  );
  swap(false);
  const payout = await e.recordPayout(id, owner, invoice + "-tUSD");
  assert.equal(payout.amount, 5000000);
  const final = e.signedLedger(id);
  assert.equal((await verifyLedger(final)).receipts, 1);
  assert.match(await verifyExtension(first, final), /extended/);
  const files = [first, final].map((doc, i) => {
    const path = dir + "/" + i + ".json";
    writeFileSync(path, JSON.stringify(doc));
    return path;
  });
  assert.match(
    execFileSync(process.execPath, ["tests/verify.ts", ...files], {
      encoding: "utf8",
    }),
    /Simulated Fiber · tUSD/,
  );
  for (const change of [
    { asset: "CKB" },
    { decimals: 8 },
    { udt_script: {} },
    { simulated: false },
    { version: 3 },
  ]) {
    const bad = structuredClone(final);
    Object.assign(bad.payload, change);
    await assert.rejects(verifyLedger(bad), /asset|metadata/);
  }
  const { nodes } = await panel(e.rpc);
  assert.deepEqual(
    nodes[0].channels.map((c) => c.local),
    [500, 500, "500", "505"],
  );
  assert.equal(nodes[2].channels[1].spendable, "494.999");
});

test("missing a tUSD minimum restores both balances and never creates a payout", async (t) => {
  const { engine: e, terms, lock, advance } = fixture(t);
  const { id, owner } = e.create({ ...terms, quorum: 3 });
  await lock(id, "alice");
  await lock(id, "bob");
  advance();
  await e.sweep();
  await e.collectReceipts();
  assert.equal(e.event(id).quorum_missed, true);
  assert.equal(e.roster(id, owner, true).stats["Quorum releases"], 2);
  await assert.rejects(e.recordPayout(id, owner, "unused"), /No payable/);
  const { nodes } = await panel(e.rpc);
  for (const n of nodes.slice(1)) assert.equal(n.channels[1].spendable, "500");
  await verifyLedger(e.signedLedger(id));
});

test("unmarked transports and hosted mode reject the simulated tUSD asset", (t) => {
  const { engine: e, terms } = fixture(t);
  for (const bad of [
    { asset: "USD" },
    { asset: null },
    { deposit: 0.000001 },
    { decimals: 8 },
    { udt_script: tusdScript },
  ])
    assert.throws(() => e.create({ ...terms, ...bad }));
  const { id } = e.create(terms);
  const rpc = e.rpc;
  e.rpc = async () => assert.fail("No live call");
  assert.throws(() => e.create(terms), /simulator/);
  assert.throws(() => e.event(id), /Unsupported event asset/);
  assert.throws(() => e.inbound("tUSD"), /Unknown liquidity asset/);
  e.rpc = rpc;
  e.enableHostedMode();
  assert.throws(() => e.create(terms), /simulator/);
});
