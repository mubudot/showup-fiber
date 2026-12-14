// Real, local testnet only. One Bob payment settles on a successful run.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { app } from "../server.ts";
import { Engine } from "../engine.ts";
import { rpc, ckb, type NodeName, type Wallet } from "../fiber.ts";

type Channel = {
  pubkey: string;
  state: { state_name: string };
  local_balance: string;
  offered_tlc_balance: string;
  received_tlc_balance: string;
  funding_udt_type_script: unknown;
  pending_tlcs: { payment_hash: string; expiry: string }[];
};
async function channels(role: NodeName): Promise<Channel[]> {
  return (await rpc(role, "list_channels", {})).channels.filter(
    (c: Channel) =>
      c.state.state_name === "ChannelReady" && !c.funding_udt_type_script,
  );
}
async function channel(role: NodeName, peer: string) {
  const matches = (await channels(role)).filter((c) => c.pubkey === peer);
  assert.equal(matches.length, 1, "Expected one ready CKB channel for " + role);
  return matches[0];
}
const spendable = (c: Channel) =>
  Number(c.local_balance) - Number(c.offered_tlc_balance);
async function until<T>(fn: () => Promise<T>, ok: (v: T) => boolean) {
  const stop = Date.now() + 20000;
  do {
    const value = await fn();
    if (ok(value)) return value;
    await sleep(100);
  } while (Date.now() < stop);
  throw Error("Timed out waiting for a confirmed testnet transition");
}
const hub = (await rpc("hub", "node_info")).pubkey;
const alice = (await rpc("alice", "node_info")).pubkey;
const bobPeers = (await channels("bob")).map((c) => c.pubkey);
const routers = (await channels("hub")).filter((c) =>
  bobPeers.includes(c.pubkey),
);
assert.equal(routers.length, 1, "Expected one common Bob and hub router");
const bottle = routers[0].pubkey;
if (process.env.BOTTLE_PUBKEY)
  assert.ok(bottle === process.env.BOTTLE_PUBKEY, "Router is not Bottle");
const dir = mkdtempSync(tmpdir() + "/showup-e2e-");
const server = app(new Engine(dir)).listen(0, "localhost");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address === "object");
const port = address.port;
async function api(path: string, auth = "", input?: object) {
  const response = await fetch("http://localhost:" + port + "/api/" + path, {
    method: input ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + auth,
    },
    body: JSON.stringify(input),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
const hashes: string[] = [];
let success = false;
try {
  const start = Date.now() + 16000,
    end = start + 2000;
  const { id, owner } = await api("events", "", {
    title: "ShowUp routing check",
    venue: "Local",
    start,
    end,
    capacity: 2,
    deposit: 1,
    fund: "Workshop fund",
  });
  const path = "events/" + id;
  async function hold(wallet: Wallet) {
    const first = wallet === "alice" ? hub : bottle,
      last = wallet === "alice" ? alice : bottle;
    const before = await channel(wallet, first),
      dest = await channel("hub", last);
    // Another stable hold may be under read-only observation. Measure
    // deltas on this route and match this test's hash on both endpoints.
    const { ticket } = await api(path + "/rsvp", "", { name: wallet });
    const { payment_hash, invoice } = await api("ticket/confirm", ticket, {});
    assert.ok(invoice);
    hashes.push(payment_hash);
    const sent = performance.now();
    await api("ticket/pay", ticket, { wallet });
    const result = await until(
      () => api("ticket", ticket),
      (v) => v.status === "Locked" && v.payer_expiry && v.incoming_expiry,
    );
    const received = Math.round(performance.now() - sent);
    const held = await channel(wallet, first),
      incoming = await channel("hub", last);
    for (const c of [held, incoming])
      assert.ok(c.pending_tlcs.some((t) => t.payment_hash === payment_hash));
    assert.equal(
      Number(incoming.received_tlc_balance) - Number(dest.received_tlc_balance),
      ckb,
    );
    assert.equal(
      result.payer_expiry,
      Number(
        held.pending_tlcs.find((t) => t.payment_hash === payment_hash)!.expiry,
      ),
    );
    assert.equal(
      result.incoming_expiry,
      Number(
        incoming.pending_tlcs.find((t) => t.payment_hash === payment_hash)!
          .expiry,
      ),
    );
    assert.ok(spendable(before) - spendable(held) >= ckb);
    console.log(wallet, "locked in", received, "ms");
    return {
      wallet,
      first,
      last,
      received,
      before,
      held,
      dest,
      payment_hash,
      ticket,
      qr: result.qr,
    };
  }
  const a = await hold("alice"),
    b = await hold("bob");
  async function resolve(h: Awaited<ReturnType<typeof hold>>, settle: boolean) {
    const action = performance.now();
    if (settle) await api(path + "/close", owner, {});
    else await api(path + "/check", owner, { qr: h.qr });
    const result = await until(
      () => api("ticket", h.ticket),
      (v) => v.status === (settle ? "Forfeited" : "Refunded"),
    );
    const elapsed = Math.round(performance.now() - action);
    const params = { payment_hash: h.payment_hash };
    const invoice = await rpc("hub", "get_invoice", params);
    assert.equal(invoice.status, settle ? "Paid" : "Cancelled");
    const payment = await until(
      () => rpc(h.wallet, "get_payment", params),
      (p) => p.status === (settle ? "Success" : "Failed"),
    );
    const debit = settle ? ckb + Number(payment.fee) : 0;
    const after = await until(
      () => channel(h.wallet, h.first),
      (c) =>
        c.offered_tlc_balance === h.before.offered_tlc_balance &&
        spendable(c) === spendable(h.before) - debit,
    );
    const verified = Math.round(performance.now() - action);
    await until(
      () => channel("hub", h.last),
      (c) =>
        c.received_tlc_balance === h.dest.received_tlc_balance &&
        Number(c.local_balance) ===
          Number(h.dest.local_balance) + (settle ? ckb : 0),
    );
    const balance = [h.before, h.held, after]
      .map((c) => spendable(c) / ckb)
      .join(" → ");
    return (
      "| " +
      [
        settle ? "Bob via Bottle" : "Alice direct",
        result.status,
        invoice.status + " / " + payment.status,
        h.received,
        elapsed,
        verified,
        balance,
      ].join(" | ") +
      " |"
    );
  }
  const direct = await resolve(a, false);
  await sleep(Math.max(0, end - Date.now() + 50));
  const routed = await resolve(b, true);
  const ledger = await api(path + "/ledger");
  assert.deepEqual(ledger.map((r: any) => r.status).sort(), [
    "Forfeited",
    "Refunded",
  ]);
  assert.ok(
    ledger.every((r: any) => r.checked === (r.payment_hash === a.payment_hash)),
  );
  const report = `# ShowUp · three-node testnet run

${new Date().toISOString()} · fnn v0.10.1 · 1 test CKB each

| Route | Ledger | Hub / payer | Pay → lock (ms) | Action → ledger (ms) | Action → payer balance (ms) | Spendable CKB before → held → after |
| --- | --- | --- | ---: | ---: | ---: | --- |
${direct}
${routed}

Measured via HTTP with 100 ms sampling and the app watcher. Durations are observation bounds. The actions were a QR token check-in and event close after the scheduled end. No synthetic payment responses.

Both channel ends showed the corresponding hash and matched the private ticket’s TLC expiries. Other stable holds are excluded by measuring balance changes. Alice regained her original spendable balance. Bob paid the deposit and routing fee. The hub gained exactly 1 CKB on Bob’s route.

${ledger.map((r: any) => "- " + r.status + " · " + r.payment_hash).join("\n")}
`;
  writeFileSync("E2E.md", report);
  console.log(report);
  success = true;
} finally {
  if (!success)
    for (const payment_hash of hashes) {
      const invoice = await rpc("hub", "get_invoice", { payment_hash });
      if (["Received", "Open"].includes(invoice.status))
        await rpc("hub", "cancel_invoice", { payment_hash });
    }
  server.close();
  await once(server, "close");
  if (success) rmSync(dir, { recursive: true, force: true });
}
