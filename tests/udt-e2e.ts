// Opt-in. Requires an idle direct channel. Success moves 5 testnet tUSD to the hub.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { matches } from "../assets.ts";
import { Engine } from "../engine.ts";
import { type Channel, rpc } from "../fiber.ts";
import { verifyLedger } from "../verify-ledger.ts";

if (process.env.SHOWUP_MOCK_FIBER === "1")
  throw Error("Real testnet nodes required.");
const amount = 5_000_000;
async function balances(hash?: string) {
  const [alice, hub] = await Promise.all(
    (["alice", "hub"] as const).map(async (node) => {
      const { channels } = await rpc(node, "list_channels", {});
      const ready = channels.filter(
        (c: Channel) =>
          c.state.state_name === "ChannelReady" &&
          matches("tUSD", c.funding_udt_type_script, true),
      );
      assert.equal(ready.length, 1, "Need one ready tUSD channel per node");
      const c: Channel = ready[0];
      return {
        id: c.channel_id,
        local: Number(c.local_balance),
        offered: Number(c.offered_tlc_balance),
        incoming: Number(c.received_tlc_balance),
        held: c.pending_tlcs.some((t) => t.payment_hash === hash),
      };
    }),
  );
  assert.ok(alice.id && alice.id === hub.id, "Expected a direct channel");
  assert.equal(alice.incoming + hub.offered, 0);
  if (hash) assert.ok(alice.held && hub.held);
  return {
    at: new Date().toISOString(),
    alice: alice.local - alice.offered,
    hub: hub.local,
    offered: alice.offered,
    incoming: hub.incoming,
  };
}
const dir = mkdtempSync(tmpdir() + "/showup-udt-");
const engine = new Engine(dir);
let active: string | undefined;
try {
  const start = Date.now() + 30000,
    end = start + 5000;
  const { id, owner, door } = engine.create({
    asset: "tUSD",
    deposit: 5,
    capacity: 2,
    venue: "Studio",
    title: "Direct test",
    fund: "Workshop",
    start,
    end,
    autoClose: false,
  });
  for (const refund of [true, false]) {
    const before = await balances();
    assert.ok(before.alice >= amount && before.offered + before.incoming === 0);
    const { ticket } = engine.register(id, refund ? "Door" : "Absent");
    try {
      await engine.confirm(ticket);
    } finally {
      active = engine.ticket(ticket).payment_hash ?? undefined;
    }
    const { payment_hash } = engine.ticket(ticket);
    assert.ok(payment_hash);
    await engine.checkPayment(ticket);
    await engine.pay(ticket, "alice");
    async function waitFor(status: string) {
      for (let i = 0; i < 80; i++) {
        await engine.sweep();
        await engine.collectReceipts();
        const row = engine.ticket(ticket);
        if (row.failed) throw Error(row.fail_reason ?? "Payment failed");
        if (row.status === status && (status === "Locked" || row.fee !== null))
          return row;
        await sleep(200);
      }
      throw Error("Timed out waiting for " + status);
    }
    async function observe() {
      const { status: invoice } = await rpc("hub", "get_invoice", {
        payment_hash,
      });
      const { status: payment, fee } = await rpc("alice", "get_payment", {
        payment_hash,
      });
      return { invoice, payment, fee };
    }
    const locked = await waitFor("Locked");
    const held = await balances(payment_hash);
    const pending = await observe();
    assert.deepEqual(
      [
        held.alice,
        held.hub,
        held.offered,
        held.incoming,
        pending.invoice,
        pending.payment,
      ],
      [
        before.alice - amount,
        before.hub,
        amount,
        amount,
        "Received",
        "Inflight",
      ],
    );
    if (refund) engine.check(id, door, locked.qr);
    else {
      while (Date.now() < end) await sleep(end - Date.now());
      engine.close(id, owner);
    }
    const row = await waitFor(refund ? "Refunded" : "Forfeited");
    const result = await observe();
    const after = await balances();
    assert.deepEqual(
      [result.invoice, result.payment, row.fee],
      refund ? ["Cancelled", "Failed", 0] : ["Paid", "Success", 0],
    );
    assert.deepEqual(
      [after.alice, after.hub, after.offered, after.incoming],
      [
        before.alice - (refund ? 0 : amount),
        before.hub + (refund ? 0 : amount),
        0,
        0,
      ],
    );
    active = undefined;
    console.log(
      JSON.stringify({ payment_hash, before, held, pending, after, result }),
    );
  }
  const doc = engine.signedLedger(id);
  assert.equal(doc.payload.version, 4);
  assert.equal(doc.payload.simulated, false);
  assert.equal((await verifyLedger(doc)).receipts, 1);
  console.log("Verified testnet tUSD v4 ledger and one settlement receipt.");
} finally {
  try {
    if (active) {
      const { status } = await rpc("hub", "get_invoice", {
        payment_hash: active,
      });
      if (["Open", "Received"].includes(status))
        await rpc("hub", "cancel_invoice", { payment_hash: active });
    }
  } finally {
    engine.db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
