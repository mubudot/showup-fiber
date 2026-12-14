import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { app } from "../server.ts";
import { Engine } from "../engine.ts";
import { createHash } from "node:crypto";
import {
  ckb,
  paymentError,
  MissingInvoice,
  type Channel,
  type NodeName,
  type Rpc,
  type Wallet,
} from "../fiber.ts";

const spendable = (c: Channel) =>
  Number(c.local_balance) - Number(c.offered_tlc_balance);

async function channels(rpc: Rpc, role: NodeName): Promise<Channel[]> {
  return (await rpc(role, "list_channels", {})).channels.filter(
    (c: Channel) =>
      c.state.state_name === "ChannelReady" && !c.funding_udt_type_script,
  );
}

// The real adapter checks chain and version before any other method.
export async function preflight(rpc: Rpc) {
  async function inspect(role: NodeName) {
    try {
      const [info, ready, { peers }] = await Promise.all([
        rpc(role, "node_info"),
        channels(rpc, role),
        rpc(role, "list_peers"),
      ]);
      return {
        id: info.pubkey as string,
        ready,
        connected: new Set<string>(
          peers.map((p: { pubkey: string }) => p.pubkey),
        ),
      };
    } catch (err) {
      throw Error(role + " · " + paymentError(err));
    }
  }
  const [hub, alice, bob] = await Promise.all([
    inspect("hub"),
    inspect("alice"),
    inspect("bob"),
  ]);
  const routers = hub.ready.filter((c) =>
    bob.ready.some((b) => b.pubkey === c.pubkey),
  );
  if (routers.length !== 1)
    throw Error(
      "Bob and hub need exactly one common ready CKB router (Bottle).",
    );
  const bottle = routers[0].pubkey;
  const fingerprint = createHash("sha256")
    .update(bottle.replace(/^0x/, ""))
    .digest("hex");
  const matches =
    "simulated" in rpc
      ? bottle === "bottle"
      : process.env.BOTTLE_PUBKEY
        ? bottle === process.env.BOTTLE_PUBKEY
        : fingerprint ===
          "ccebe6e8472bf69450a196d7eee4a1e9ef219a3ec319c053060de0c5a1158244";
  if (!matches) throw Error("Common router does not match Bottle.");
  function check(
    node: typeof hub,
    peer: string,
    label: string,
    required: number,
  ) {
    const links = node.ready.filter((c) => c.pubkey === peer);
    if (links.length !== 1)
      throw Error(label + " · need one ready CKB channel.");
    if (!node.connected.has(peer))
      throw Error(label + " · reconnect the peer.");
    const c = links[0];
    const available =
      node === hub
        ? Number(c.remote_balance) - Number(c.received_tlc_balance)
        : spendable(c);
    if (!(available >= required))
      throw Error(label + " · insufficient spendable CKB.");
  }
  check(alice, hub.id, "Alice → hub", ckb);
  check(hub, alice.id, "hub ← Alice", ckb);
  check(bob, bottle, "Bob → Bottle", ckb + ckb / 100);
  check(hub, bottle, "hub ← Bottle", ckb);
  return { hub: hub.id, alice: alice.id, bottle };
}

// The watcher has stopped before cleanup. Commit cancellation before RPC,
// including on an interrupted run where the temporary database is retained.
export async function releaseOutstanding(dir: string, rpc: Rpc) {
  const db = new DatabaseSync(dir + "/events.sqlite");
  try {
    const rows = db
      .prepare(
        `UPDATE tickets SET secret=NULL,status='Refunding'
      WHERE sent=0 AND payment_hash IS NOT NULL
      AND status IN ('Issuing','Open','Locked','Refunding','Settling')
      RETURNING payment_hash`,
      )
      .all();
    let deferred = 0;
    for (const { payment_hash } of rows) {
      try {
        const invoice = await rpc("hub", "get_invoice", { payment_hash });
        if (["Received", "Open"].includes(invoice.status))
          await rpc("hub", "cancel_invoice", { payment_hash });
      } catch (err) {
        if (!(err instanceof MissingInvoice)) deferred++;
      }
    }
    if (deferred)
      throw Error(
        "Could not confirm all releases. Check the hub and payer channels.",
      );
  } finally {
    db.close();
  }
}

type Options = {
  demo?: boolean;
  keep?: boolean;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
};
export async function walkthrough(
  rpc: Rpc,
  {
    demo = false,
    keep = false,
    now = Date.now,
    wait = sleep,
    log = console.log,
  }: Options = {},
) {
  if (process.env.SHOWUP_ORIGIN !== undefined)
    throw Error("Unset SHOWUP_ORIGIN for this local walkthrough.");
  const { hub, alice, bottle } = await preflight(rpc);
  const simulated = "simulated" in rpc;
  if (simulated && !demo) throw Error("E2E requires real nodes.");
  async function channel(role: NodeName, peer: string) {
    const matches = (await channels(rpc, role)).filter(
      (c) => c.pubkey === peer,
    );
    assert.equal(
      matches.length,
      1,
      "Expected one ready CKB channel for " + role,
    );
    return matches[0];
  }
  async function until<T>(fn: () => Promise<T>, ok: (v: T) => boolean) {
    const stop = Date.now() + 20000;
    do {
      const value = await fn();
      if (ok(value)) return value;
      await sleep(100);
    } while (Date.now() < stop);
    throw Error("Timed out waiting for a confirmed testnet transition");
  }
  const dir = mkdtempSync(tmpdir() + "/showup-e2e-");
  const engine = new Engine(dir, rpc, now);
  const server = app(engine).listen(0, "localhost");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const port = address.port;
  const base = "http://localhost:" + port + "/#";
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

  let success = false;
  try {
    const start = now() + (demo ? 90000 : 16000),
      end = start + (demo ? 30000 : 2000);
    const { id, owner, door } = await api("events", "", {
      title: demo ? "Fiber Builders Night" : "ShowUp routing check",
      venue: demo ? "Studio 3, Taipei" : "Local",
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

      const sent = performance.now();
      await api("ticket/pay", ticket, { wallet });
      const result = await until(
        () => api("ticket", ticket),
        (v) => {
          if (v.failed) throw Error(wallet + " · " + v.fail_reason);
          return v.status === "Locked" && v.payer_expiry && v.incoming_expiry;
        },
      );
      const received = Math.round(performance.now() - sent);
      const held = await channel(wallet, first),
        incoming = await channel("hub", last);
      for (const c of [held, incoming])
        assert.ok(c.pending_tlcs.some((t) => t.payment_hash === payment_hash));
      assert.equal(
        Number(incoming.received_tlc_balance) -
          Number(dest.received_tlc_balance),
        ckb,
      );
      assert.equal(
        result.payer_expiry,
        Number(
          held.pending_tlcs.find((t) => t.payment_hash === payment_hash)!
            .expiry,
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
      log(
        wallet +
          " locked in " +
          received +
          " ms · hash verified on both channels",
      );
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
    if (demo) {
      log("Keep private links in this terminal. Only the RSVP link is public.");
      for (const [label, path] of Object.entries({
        Organiser: "manage/" + id + "/" + owner,
        Door: "door/" + id + "/" + door,
        RSVP: "event/" + id,
        "Alice ticket": "ticket/" + a.ticket,
        "Bob ticket": "ticket/" + b.ticket,
        Nodes: "nodes",
      }))
        log(label + "  " + base + path);
      log(
        "Checking in Alice in 30 seconds. Leave Bob unscanned for the no-show.",
      );
      await wait(30000);
    }
    async function resolve(
      h: Awaited<ReturnType<typeof hold>>,
      settle: boolean,
    ) {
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
      if (simulated) {
        const receipt = await until(
          () => api("ticket", h.ticket),
          (t) => t.fee !== null && (settle || t.final_balance !== null),
        );
        assert.equal(receipt.fee, Number(payment.fee));
        assert.equal(receipt.held_balance, spendable(h.held));
        if (!settle) assert.equal(receipt.final_balance, spendable(after));
      }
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
    if (demo)
      log(
        "Alice released · closing at " +
          new Date(end).toLocaleTimeString() +
          ".",
      );
    await wait(Math.max(0, end - now() + 50));
    const routed = await resolve(b, true);
    const ledger = await api(path + "/ledger");
    assert.deepEqual(ledger.map((r: any) => r.status).sort(), [
      "Forfeited",
      "Refunded",
    ]);
    assert.ok(
      ledger.every(
        (r: any) => r.checked === (r.payment_hash === a.payment_hash),
      ),
    );
    const table = `| Route | Ledger | Hub / payer | Pay → lock (ms) | Action → ledger (ms) | Action → payer balance (ms) | Spendable CKB before → held → after |
| --- | --- | --- | ---: | ---: | ---: | --- |
${direct}
${routed}`;
    if (demo) {
      log(table);
      if (keep) {
        log("Links remain open · press Ctrl+C to stop.");
        await Promise.race([once(process, "SIGINT"), once(process, "SIGTERM")]);
      }
    } else {
      const report = `# ShowUp · three-node testnet run

${new Date().toISOString()} · fnn v0.10.1 · 1 test CKB each

${table}

Measured via HTTP with 100 ms sampling and the app watcher. Durations are observation bounds. The actions were a QR token check-in and event close after the scheduled end. No synthetic payment responses.

Both channel ends showed the corresponding hash and matched the private ticket’s TLC expiries. Other stable holds are excluded by measuring balance changes. Alice regained her original spendable balance. Bob paid the deposit and routing fee. The hub gained exactly 1 CKB on Bob’s route.

${ledger.map((r: any) => "- " + r.status + " · " + r.payment_hash).join("\n")}
`;
      writeFileSync("E2E.md", report);
      log(report);
    }
    success = true;
  } finally {
    server.close();
    await server.drained;
    if (!simulated && (demo || !success)) await releaseOutstanding(dir, rpc);
    if (success || simulated) rmSync(dir, { recursive: true, force: true });
  }
}
