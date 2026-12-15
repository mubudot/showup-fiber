import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { once } from "node:events";
import { request } from "node:http";
import { PublicRuns } from "../live/run.ts";
import { DatabaseSync } from "node:sqlite";
import { clientPrefix, publicServer } from "../live/http.ts";
import { withLive, httpsOrigin } from "../live/page.ts";
import { lane } from "./public-fixture.ts";

function setup(t: TestContext) {
  const dir = mkdtempSync(tmpdir() + "/showup-public-");
  const { rpc, f, sessions, bills } = lane();
  let now = Date.UTC(2026, 11, 15, 10);
  let runs = new PublicRuns(dir, rpc, () => now);
  const tick = async (n = 1) => {
    for (let i = 0; i < n; i++) await runs.tick();
  };
  const restart = async () => {
    await runs.close();
    runs = new PublicRuns(dir, rpc, () => now);
  };
  async function hold(ip = "visitor") {
    const { key } = await runs.start(ip);
    await tick(2);
    assert.equal(runs.read(key).phase, "held");
    return key;
  }
  async function finish(ip: string, settle = false) {
    const key = await hold(ip);
    runs.decide(key, settle ? "no-show" : "check-in");
    now += 16000;
    await tick(5);
    assert.equal(runs.read(key).phase, settle ? "returned" : "refunded");
  }
  t.after(async () => {
    await runs.close();
    rmSync(dir, { force: true, recursive: true });
  });
  return {
    get runs() {
      return runs;
    },
    dir,
    rpc,
    bills,
    sessions,
    now: () => now,
    operator: () => new PublicRuns(dir, rpc, () => now, true),
    tick,
    restart,
    f,
    hold,
    finish,
    advance: (ms: number) => (now += ms),
  };
}

test("public direct hold requires both matching TLCs and only its owner can release it", async (t) => {
  const x = setup(t),
    r = x.runs;
  const [a, b] = await Promise.allSettled([r.start("one"), r.start("two")]);
  assert.equal(a.status, "fulfilled");
  assert.equal(b.status, "rejected");
  const { key } = a.value;
  assert.throws(() => r.decide("other", "no-show"), /unavailable/);
  await Promise.all([r.tick(), r.tick(), r.tick()]);
  assert.equal(x.f.sends, 1);
  const hash = x.f.held;
  x.f.held = "mismatch";
  await r.tick();
  assert.equal(r.read(key).phase, "paying");
  x.f.held = hash;
  await r.tick();
  assert.equal(r.read(key).phase, "held");
  assert.deepEqual((await r.health()).spendable, { alice: 29, hub: 15 });
  await assert.rejects(r.start("two"), /active/);
  r.decide(key, "check-in");
  assert.throws(() => r.decide(key, "no-show"));
  await x.tick(3);
  assert.equal(r.read(key).phase, "refunded");
  assert.equal(x.f.cancels, 1);
  assert.deepEqual((await r.health()).spendable, { alice: 30, hub: 15 });
});

test("check-in refunds exactly once with fnn retaining both RemoveAckConfirmed records", async (t) => {
  const x = setup(t);
  x.f.alice = 499;
  x.f.hub = 51;
  const key = await x.hold();
  const hash = x.runs.read(key).paymentHash;
  x.runs.decide(key, "check-in");
  await x.tick();
  assert.equal(x.bills.get(hash).status, "Cancelled");
  assert.equal(x.sessions.get(hash).status, "Failed");
  assert.equal(x.sessions.get(hash).failed_error, "InvoiceCancelled");
  assert.equal(x.sessions.get(hash).fee, "0x0");
  for (const n of ["alice", "hub"] as const) {
    const [channel] = (await x.rpc(n, "list_channels", {})).channels;
    assert.equal(channel.offered_tlc_balance, "0x0");
    assert.equal(channel.received_tlc_balance, "0x0");
    assert.deepEqual(channel.pending_tlcs, [
      {
        id: "0x1e",
        amount: "0x5f5e100",
        payment_hash: hash,
        status: {
          [n === "alice" ? "Outbound" : "Inbound"]: "RemoveAckConfirmed",
        },
      },
    ]);
  }
  await Promise.all([x.runs.tick(), x.runs.tick()]);
  await x.restart();
  await x.tick(2);
  assert.equal(x.runs.read(key).phase, "refunded");
  const health = await x.runs.health();
  assert.equal(health.paused, false);
  assert.equal(health.active, false);
  assert.deepEqual(health.spendable, { alice: 499, hub: 51 });
  assert.equal(x.f.cancelCalls, 1);
  assert.equal(x.f.settles, 0);
  assert.equal(x.f.returnCalls, 0);
  const db = new DatabaseSync(x.dir + "/live.sqlite", { readOnly: true });
  try {
    assert.equal(
      db
        .prepare(
          "SELECT count(*) AS n FROM audit WHERE hash=? AND action='refunded'",
        )
        .get(hash)?.n,
      1,
    );
  } finally {
    db.close();
  }
  await x.finish("next", true);
  assert.equal(x.f.removed.length, 3);
  assert.deepEqual(x.f.removed[2].alice, { Inbound: "RemoveAckConfirmed" });
  assert.deepEqual(x.f.removed[2].hub, { Outbound: "RemoveAckConfirmed" });
});

test("an upgraded worker rechecks a paused cancellation on boot and every 30 seconds until restored", async (t) => {
  for (const retry of [false, true]) {
    const x = setup(t);
    const key = await x.hold();
    const hash = x.runs.read(key).paymentHash;
    x.runs.decide(key, "check-in");
    await x.tick();
    const removed = x.f.removed[0];
    removed.hub = { Inbound: "LocalRemoved" };
    x.advance(120000);
    await x.tick();
    const reason = "Cancellation pending. Operator review required.";
    assert.equal(x.runs.read(key).reason, reason);
    removed.hub = { Inbound: "RemoveAckConfirmed" };
    if (retry) x.sessions.get(hash).payment_hash = "other";
    await x.restart();
    assert.equal(x.runs.read(key).phase, "cancelling");
    assert.equal(x.runs.read(key).reason, reason);
    await x.tick();
    if (retry) {
      assert.ok((await x.runs.health()).paused);
      x.sessions.get(hash).payment_hash = hash;
      x.bills.get(hash).status = "Expired";
      x.advance(29999);
      await x.tick();
      assert.equal(x.runs.read(key).phase, "cancelling");
      x.advance(1);
      await x.tick();
    }
    assert.equal(x.runs.read(key).phase, "refunded");
    assert.equal((await x.runs.health()).paused, false);
    assert.equal(x.f.cancelCalls, 1);
    assert.equal(x.f.returnCalls, 0);
  }
});

test("only exact removal acknowledgements permit idle, and only a matched committed pair proves a hold", async (t) => {
  const x = setup(t);
  const { key } = await x.runs.start("first");
  await x.tick();
  for (const status of [
    { Outbound: "RemoveAckConfirmed" },
    { Outbound: "RemoteRemoved" },
    { Inbound: "Committed" },
    { Outbound: "Committed", extra: true },
    null,
  ]) {
    x.f.outbound = status;
    await x.tick();
    assert.equal(x.runs.read(key).phase, "paying");
  }
  x.f.outbound = { Outbound: "Committed" };
  x.f.inbound = { Inbound: "RemoveAckConfirmed" };
  await x.tick();
  assert.equal(x.runs.read(key).phase, "paying");
  x.f.inbound = { Inbound: "Committed" };
  await x.tick();
  assert.equal(x.runs.read(key).phase, "held");
  x.runs.decide(key, "check-in");
  await x.tick();
  const removed = x.f.removed[0];
  for (const status of [
    null,
    {},
    "RemoveAckConfirmed",
    { Unknown: "RemoveAckConfirmed" },
    { Outbound: "RemoveAckConfirmed", Inbound: "RemoveAckConfirmed" },
    { Outbound: "Future" },
    ...[
      "LocalAnnounced",
      "Committed",
      "RemoteRemoved",
      "RemoveWaitPrevAck",
      "RemoveWaitAck",
    ].map((Outbound) => ({ Outbound })),
  ]) {
    removed.alice = status;
    await x.tick();
    assert.equal(x.runs.read(key).phase, "cancelling");
  }
  removed.alice = { Outbound: "RemoveAckConfirmed" };
  for (const Inbound of [
    "RemoteAnnounced",
    "AnnounceWaitPrevAck",
    "AnnounceWaitAck",
    "Committed",
    "LocalRemoved",
  ]) {
    removed.hub = { Inbound };
    await x.tick();
    assert.equal(x.runs.read(key).phase, "cancelling");
  }
  removed.hub = { Inbound: "RemoveAckConfirmed" };
  x.f.held = removed.payment_hash;
  x.f.outbound = { Outbound: "RemoveAckConfirmed" };
  x.f.inbound = { Inbound: "RemoveAckConfirmed" };
  await x.tick();
  assert.equal(x.runs.read(key).phase, "cancelling");
  x.f.held = "";
  const invoice = x.bills.get(removed.payment_hash);
  x.bills.delete(removed.payment_hash);
  await x.tick();
  assert.equal(x.runs.read(key).phase, "cancelling");
  x.bills.set(removed.payment_hash, invoice);
  const payment = x.sessions.get(removed.payment_hash);
  payment.status = "Unknown";
  await x.tick();
  assert.equal(x.runs.read(key).phase, "cancelling");
  payment.status = "Failed";
  await x.tick();
  assert.equal(x.runs.read(key).phase, "refunded");
});

test("no-show requires an explicit choice, settles once and returns a distinct normal payment", async (t) => {
  const x = setup(t),
    key = await x.hold();
  x.f.lostSettle = x.f.lostReturn = true;
  x.runs.decide(key, "no-show");
  await x.tick();
  assert.equal(x.f.settles, 0);
  x.advance(15000);
  await x.tick();
  assert.equal(x.f.settles, 1);
  await x.restart();
  await x.tick(2);
  assert.ok((await x.runs.health()).paused);
  await x.restart();
  await x.tick(4);
  const r = x.runs.read(key);
  assert.equal(r.phase, "returned");
  assert.notEqual(r.paymentHash, r.returnHash);
  assert.equal(x.f.returns, 1);
  assert.equal(x.f.settles, 1);
  assert.ok(!JSON.stringify(r).includes(x.f.secret));
  const h = await x.runs.health();
  assert.equal(h.paused, false);
  assert.deepEqual(h.spendable, { alice: 30, hub: 15 });
  assert.equal(h.today.settledOrReserved, 1);
});

test("a failed return pauses admission durably even after the daily reset", async (t) => {
  const x = setup(t);
  x.f.failedReturn = true;
  const key = await x.hold();
  x.runs.decide(key, "no-show");
  x.advance(16000);
  await x.tick(5);
  await x.restart();
  x.advance(86400000);
  await x.tick(3);
  const h = await x.runs.health();
  assert.ok(h.paused);
  assert.match(h.reason!, /Return/);
  await assert.rejects(x.runs.start("other"), /Return/);
  assert.equal(x.f.returns, 1);
});

test("abandonment, restart and interrupted sends actively cancel", async (t) => {
  const x = setup(t);
  for (const mode of ["idle", "restart", "lost", "outage"]) {
    x.f.lostDeposit = mode === "lost";
    const { key } = await x.runs.start(mode);
    await x.tick(2);
    if (mode === "restart") await x.restart();
    if (mode === "outage") x.f.offline = true;
    if (mode !== "restart") x.advance(120001);
    await x.tick(4);
    if (mode === "outage") {
      assert.ok((await x.runs.health()).paused);
      x.f.offline = false;
      x.advance(30000);
      await x.tick(); // cancel after reconnect
      x.advance(30000);
      await x.tick(); // verify the resulting node state
    }
    assert.equal(x.runs.read(key).phase, "cancelled", mode);
  }
  assert.equal(x.f.cancels, 4);
  assert.equal(x.f.returns, 0);
});

test("public mode rejects wrong network, low reserve, unavailable channel and invoice substitution", async (t) => {
  const x = setup(t);
  x.f.alice = 10;
  await assert.rejects(x.runs.start("a"), /reserve/);
  x.f.alice = 11;
  x.f.ready = false;
  await assert.rejects(x.runs.start("a"), /channel/);
  x.f.ready = true;
  x.f.disconnect = true;
  await assert.rejects(x.runs.start("a"), /channel/);
  x.f.disconnect = false;
  x.f.wrongNetwork = true;
  await assert.rejects(x.runs.start("a"), /channel/);
  x.f.wrongNetwork = false;
  for (const change of ["amount", "asset", "target", "hash"]) {
    x.f.alter = change;
    const { key } = await x.runs.start(change);
    await x.tick(3);
    assert.equal(x.runs.read(key).phase, "cancelled");
  }
  assert.equal(x.f.sends, 0);
});

test("200 starts per UTC day, run 201 refused and settlement and network caps survive reboot", async (t) => {
  const x = setup(t);
  for (let i = 0; i < 3; i++) await x.finish("one");
  await x.restart();
  await assert.rejects(x.runs.start("one"), /per hour/);
  x.advance(3600000);
  await x.finish("one");
  for (let i = 4; i < 200; i++) await x.finish(String(i));
  await x.restart();
  const full = await x.runs.health();
  assert.equal(full.limits.perDay, 200);
  assert.deepEqual(full.today, { runs: 200, settledOrReserved: 0 });
  assert.equal(full.reason, "Daily limit reached.");
  await assert.rejects(x.runs.start("other"), {
    status: 429,
    message: /Daily limit reached/,
  });
  assert.equal((await x.runs.health()).today.runs, 200);
  assert.equal(x.f.sends, 200);
  x.advance(86400000);
  for (let i = 0; i < 20; i++) await x.finish(String(i), true);
  await x.restart();
  await assert.rejects(x.runs.start("new"), /Daily/);
  assert.deepEqual((await x.runs.health()).today, {
    runs: 20,
    settledOrReserved: 20,
  });
});

async function httpFixture(t: TestContext) {
  const x = setup(t);
  const host = "api.invalid",
    origin = "https://demo.invalid";
  const server = publicServer(x.runs, "https://" + host, origin, "page", x.now);
  server.listen(0, "localhost");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const send = (
    path: string,
    method = "GET",
    payload = "",
    headers: Record<string, string> = {},
  ) =>
    new Promise<{ status: number; body: string; cors?: string }>(
      (resolve, reject) => {
        const req = request(
          {
            hostname: "localhost",
            port: address.port,
            path,
            method,
            headers: {
              host,
              origin,
              "X-Real-IP": [192, 0, 2, 7].join("."),
              "Content-Type": "application/json",
              ...headers,
            },
          },
          (res) => {
            let body = "";
            res.on("data", (c) => (body += c));
            res.on("end", () =>
              resolve({
                status: res.statusCode!,
                body,
                cors: res.headers["access-control-allow-origin"],
              }),
            );
          },
        );
        req.on("error", reject);
        req.end(payload);
      },
    );
  return { x, server, origin, send };
}

test("public HTTP surface is JSON-only, origin-scoped, bounded and separate from private routes", async (t) => {
  const { x, server, origin, send } = await httpFixture(t);
  try {
    const path = "/api/run";
    for (const p of [
      "/api/nodes",
      "/api/events",
      "/api/channels",
      "/api/run/pay",
      "/api/run?wallet=bob",
      "/main.js",
    ])
      assert.equal((await send(p, "POST", "{}")).status, 404);
    assert.equal((await send(path, "OPTIONS")).cors, origin);
    assert.equal(
      (await send(path, "POST", "{}", { origin: "https://unlisted.invalid" }))
        .status,
      403,
    );
    assert.equal(
      (await send(path, "POST", "{}", { host: "unlisted.invalid" })).status,
      403,
    );
    assert.equal(
      (await send(path, "POST", "{}", { "Content-Type": "text/plain" })).status,
      415,
    );
    assert.equal((await send(path, "POST", " ".repeat(65))).status, 413);
    for (const payload of [
      '{"payer":"bob"}',
      '{"amount":2}',
      '{"invoice":"secret"}',
      "[]",
      "null",
    ])
      assert.equal((await send(path, "POST", payload)).status, 400);
    const res = await send(path, "POST", "{}");
    assert.equal(res.status, 201);
    const auth = { Authorization: "Bearer " + JSON.parse(res.body).key };
    await x.tick(2);
    assert.equal((await send(path)).status, 403);
    const state = await send(path, "GET", "", auth);
    assert.equal(state.status, 200);
    assert.doesNotMatch(
      state.body + (await send("/api/health")).body,
      /private|secret|preimage|sealed|invoice|channel_id|pubkey|Bearer/i,
    );
    assert.equal(
      (await send(path + "/check-in", "POST", "{}", auth)).status,
      200,
    );
    await x.tick(2);
    for (const n of [8, 9])
      await x.finish(clientPrefix([192, 0, 2, n].join(".")));
    assert.equal((await send(path, "POST", "{}")).status, 429);
  } finally {
    server.close();
    await server.drained;
  }
});

test("live HTML restricts connect-src to one configured HTTPS origin", () => {
  for (const origin of [
    "",
    "http://example.invalid",
    "https://x.invalid/",
    "https://x.invalid;",
    ["https://a", "b.invalid"].join("@"),
    "https://*.invalid",
    "https://a.invalid:443",
  ])
    assert.throws(() => httpsOrigin(origin));
  const html = withLive(
    "<meta content=\"default-src 'none';\"><body></body></html>",
    "https://api.invalid",
  );
  assert.ok(html.includes("connect-src https://api.invalid;"));
  assert.ok(html.includes("Live testnet run"));
  assert.throws(() => withLive(html, "https://other.invalid"));
  assert.doesNotMatch(html, /FIBER_|localhost|private_key/);
});

test("a substituted return payee never triggers a hub payment or unlocks the lane", async (t) => {
  const x = setup(t);
  const key = await x.hold();
  x.runs.decide(key, "no-show");
  x.advance(16000);
  await x.tick(2);
  assert.equal(x.runs.read(key).phase, "returnDue");
  x.f.alter = "target";
  await x.tick(3);
  assert.ok((await x.runs.health()).paused);
  assert.equal(x.f.returns, 0);
  await x.restart();
  x.advance(90000);
  x.f.alter = "";
  await x.tick(3);
  await assert.rejects(x.runs.start("visitor"), /Return/);
  assert.equal(x.f.returns, 0);
});

test("a boot before issuance spends nothing and a restart before close voids a no-show choice", async (t) => {
  const x = setup(t);
  const first = await x.runs.start("visitor");
  await x.restart();
  await x.tick();
  assert.equal(x.runs.read(first.key).phase, "cancelled");
  assert.equal(x.f.sends, 0);
  const second = await x.hold();
  x.runs.decide(second, "no-show");
  await x.restart();
  x.advance(20000);
  await x.tick(3);
  assert.equal(x.runs.read(second).phase, "cancelled");
  assert.equal(x.f.settles, 0);
});

test("after 90 seconds of RPC outage the paused worker sends one return and confirms it", async (t) => {
  const x = setup(t),
    key = await x.hold();
  x.runs.decide(key, "no-show");
  x.advance(16000);
  await x.tick(2);
  assert.equal(x.runs.read(key).phase, "returnDue");
  x.f.offline = true;
  for (let i = 0; i < 3; i++) {
    await x.tick();
    assert.ok((await x.runs.health()).paused);
    x.advance(30000);
  }
  x.f.offline = false;
  await Promise.all([x.runs.tick(), x.runs.tick()]);
  assert.equal(x.runs.read(key).phase, "returning");
  assert.ok(x.runs.read(key).returnHash);
  assert.equal(x.f.returns, 1);
  x.advance(29999);
  await x.tick();
  assert.ok((await x.runs.health()).paused);
  await assert.rejects(x.runs.start("other"), /Return/);
  x.advance(1);
  await x.tick(3);
  assert.equal(x.runs.read(key).phase, "returned");
  assert.equal(x.f.returns, 1);
  assert.equal((await x.runs.health()).paused, false);
});

test("overdue returns still require the original idle channel and exact deltas", async (t) => {
  const x = setup(t),
    key = await x.hold();
  x.runs.decide(key, "no-show");
  x.advance(16000);
  await x.tick(2);
  x.advance(61000);
  x.f.hub++;
  await x.tick();
  assert.ok((await x.runs.health()).paused);
  x.f.hub--;
  x.f.held = "another";
  x.advance(30000);
  await x.tick();
  x.f.held = "";
  x.advance(29999);
  await x.tick();
  assert.equal(x.f.returns, 0);
  x.advance(1);
  await x.tick();
  assert.equal(x.f.returns, 1);
  await x.restart();
  await x.tick();
  assert.equal(x.runs.read(key).phase, "returned");
  assert.equal(x.f.returns, 1);
});

test("a dispatched settlement inside the recovery grace period is observed across restart", async (t) => {
  const x = setup(t),
    key = await x.hold();
  x.f.delay = true;
  x.runs.decide(key, "no-show");
  x.advance(16000);
  await x.tick();
  x.advance(130000);
  await x.tick(3);
  await x.restart();
  await x.tick();
  assert.equal(x.runs.read(key).phase, "settling");
  assert.ok((await x.runs.health()).paused);
  assert.equal(x.f.cancels, 0);
  x.f.completeSettlement();
  for (let i = 0; i < 3; i++) {
    x.advance(30000);
    await x.tick();
  }
  assert.equal(x.runs.read(key).phase, "returned");
  assert.equal(x.f.cancels, 0);
  assert.equal(x.f.settles, 1);
  assert.equal(x.f.returns, 1);
});

test("network prefixes share rolling hourly and 24-hour limits across UTC midnight and restarts", async (t) => {
  const x = setup(t);
  const v4 = (n: number) => [192, 0, 2, n].join(".");
  const v6 = (n: number) => ["2001", "db8", "0", "3", "", String(n)].join(":");
  assert.equal(
    clientPrefix(v4(1)),
    clientPrefix(["", "", "ffff", v4(5)].join(":")),
  );
  assert.equal(
    clientPrefix(v4(2)),
    clientPrefix(["", "", "ffff", "c000", "2ff"].join(":")),
  );
  assert.notEqual(clientPrefix(v4(2)), clientPrefix([192, 0, 3, 2].join(".")));
  assert.equal(
    clientPrefix(v6(3)),
    clientPrefix(["2001", "0DB8", "0", "03", "9", "a", "b", "c"].join(":")),
  );
  assert.notEqual(
    clientPrefix(v6(3)),
    clientPrefix(["2001", "db8", "0", "4", "", "3"].join(":")),
  );
  assert.throws(() => clientPrefix(v6(1) + "%scope"));
  for (const addr of [v4, v6]) {
    for (let i = 1; i <= 3; i++) await x.finish(clientPrefix(addr(i)));
    await assert.rejects(x.runs.start(clientPrefix(addr(4))), /per hour/);
  }
  x.advance(3600000);
  for (const addr of [v4, v6])
    for (let i = 4; i <= 6; i++) await x.finish(clientPrefix(addr(i)));
  x.advance(14 * 3600000);
  await x.restart();
  for (const addr of [v4, v6])
    await assert.rejects(x.runs.start(clientPrefix(addr(7))), /24 hours/);
  x.advance(9 * 3600000);
  for (const addr of [v4, v6]) await x.finish(clientPrefix(addr(7)));
});

test("offline resolution requires a paused matching deposit and verified manual recovery, with atomic audit", async (t) => {
  const x = setup(t),
    key = await x.hold();
  const hash = x.runs.read(key).paymentHash;
  await assert.rejects(x.runs.resolve(hash), /Offline/);
  x.f.failedReturn = true;
  x.runs.decide(key, "no-show");
  x.advance(16000);
  await x.tick(5);
  const other = x.runs.read(key).returnHash!;
  await x.runs.close();
  const op = new PublicRuns(
    x.dir,
    async (n, method, args) => {
      assert.match(
        method,
        /^(get_invoice|get_payment|node_info|list_channels|list_peers)$/,
      );
      return x.rpc(n, method, args);
    },
    Date.now,
    true,
  );
  try {
    await assert.rejects(op.resolve(other), /No paused/);
    await assert.rejects(op.resolve(hash), /exact balances/);
    x.f.alice++;
    x.f.hub--;
    x.f.held = "other";
    await assert.rejects(op.resolve(hash), /idle channel/);
    x.f.held = "";
    const payment = await x.rpc("hub", "get_payment", { payment_hash: other });
    payment.status = "Inflight";
    await assert.rejects(op.resolve(hash), /definitively failed/);
    payment.status = "Failed";
    assert.equal(await op.resolve(hash), "returned");
    await assert.rejects(op.resolve(hash), /No paused/);
  } finally {
    await op.close();
  }
  const db = new DatabaseSync(x.dir + "/live.sqlite", { readOnly: true });
  try {
    assert.deepEqual(
      db
        .prepare(
          "SELECT action FROM audit WHERE hash=? ORDER BY rowid DESC LIMIT 2",
        )
        .all(hash)
        .map((r) => r.action),
      ["returned", "operator resolved returned"],
    );
  } finally {
    db.close();
  }
  await x.restart();
  assert.equal(x.runs.read(key).phase, "returned");
  assert.equal((await x.runs.health()).active, false);
  assert.equal(x.f.returns, 1);
});

test("offline review leaves open holds alone and cannot clear an ambiguous settlement", async (t) => {
  const x = setup(t),
    key = await x.hold();
  const hash = x.runs.read(key).paymentHash;
  const op = new PublicRuns(x.dir, x.rpc, Date.now, true);
  try {
    await assert.rejects(op.resolve(hash), /No paused/);
    assert.equal(x.runs.read(key).phase, "held");
    x.f.delay = true;
    x.runs.decide(key, "no-show");
    x.advance(16000);
    await x.tick();
    x.advance(120000);
    await x.tick();
    await assert.rejects(op.resolve(hash), /outcome unresolved/);
    assert.equal(x.runs.read(key).phase, "settling");
  } finally {
    await op.close();
  }
});

test("operator resolution records cancellation only after the held payment has failed and funds are back", async (t) => {
  const x = setup(t),
    key = await x.hold();
  const hash = x.runs.read(key).paymentHash;
  x.runs.decide(key, "check-in");
  x.f.offline = true;
  x.advance(121000);
  await x.tick();
  await x.runs.close();
  x.f.offline = false;
  const op = new PublicRuns(x.dir, x.rpc, Date.now, true);
  try {
    await assert.rejects(op.resolve(hash), /outcome unresolved/);
    await x.rpc("hub", "cancel_invoice", { payment_hash: hash });
    assert.equal(await op.resolve(hash), "cancelled");
    assert.equal(op.read(key).phase, "cancelled");
    assert.equal(x.f.cancels, 1);
    assert.equal(x.f.returns, 0);
  } finally {
    await op.close();
  }
});

async function dispatchSettlement(x: ReturnType<typeof setup>) {
  const key = await x.hold();
  x.runs.decide(key, "no-show");
  x.advance(16000);
  await x.tick();
  assert.equal(x.runs.read(key).phase, "settling");
  return key;
}

test("a settlement lost before delivery claims one cancellation and waits for confirmed failure", async (t) => {
  const x = setup(t);
  x.f.rejectSettle = true;
  const key = await dispatchSettlement(x);
  const hash = x.runs.read(key).paymentHash;
  x.advance(224000 - 1);
  await x.tick(2);
  assert.equal(x.f.cancelCalls, 0);
  assert.ok((await x.runs.health()).paused);
  x.advance(1);
  x.f.delayedFailure = true;
  await Promise.all([x.runs.tick(), x.runs.tick()]);
  assert.equal(x.f.cancelCalls, 1);
  assert.equal(x.runs.read(key).phase, "settling");
  await x.restart();
  await x.tick(2);
  await assert.rejects(x.runs.start("other"));
  x.sessions.get(hash).status = "Failed";
  x.f.hub++;
  await x.tick();
  assert.ok((await x.runs.health()).active);
  x.f.hub--;
  await x.tick(3);
  assert.equal(x.runs.read(key).phase, "cancelled");
  assert.equal((await x.runs.health()).active, false);
  assert.equal(x.f.cancels, 1);
  assert.equal(x.f.cancelCalls, 1);
  assert.equal(x.f.settles, 1);
  assert.equal(x.f.returns, 0);
});

test("a lost settlement cancel retries after two minutes, even across a legacy upgrade", async (t) => {
  const x = setup(t);
  x.f.rejectSettle = x.f.discardCancel = true;
  const key = await dispatchSettlement(x);
  x.advance(224000);
  await x.tick(2);
  assert.equal(x.f.cancelCalls, 1);
  assert.ok((await x.runs.health()).paused);
  await x.runs.close();
  const db = new DatabaseSync(x.dir + "/live.sqlite");
  try {
    db.exec("ALTER TABLE runs DROP COLUMN cancelAttempts");
  } finally {
    db.close();
  }
  await x.restart();
  x.f.discardCancel = false;
  x.advance(119999);
  await x.tick(2);
  assert.equal(x.f.cancelCalls, 1);
  x.advance(1);
  await Promise.all([x.runs.tick(), x.runs.tick()]);
  await x.tick(3);
  assert.equal(x.runs.read(key).phase, "cancelled");
  assert.equal((await x.runs.health()).active, false);
  assert.equal(x.f.cancelCalls, 2);
  assert.equal(x.f.cancels, 1);
  assert.equal(x.f.settles, 1);
  assert.equal(x.f.returns, 0);
  const audit = new DatabaseSync(x.dir + "/live.sqlite", { readOnly: true });
  try {
    assert.equal(
      audit.prepare("SELECT cancelAttempts FROM runs").get()?.cancelAttempts,
      2,
    );
  } finally {
    audit.close();
  }
});

test("Paid between cancellation attempts takes the normal return path exactly once", async (t) => {
  const x = setup(t);
  x.f.delay = x.f.discardCancel = true;
  const key = await dispatchSettlement(x);
  x.advance(224000);
  await x.tick();
  assert.equal(x.f.cancelCalls, 1);
  x.f.completeSettlement();
  x.advance(120000);
  await x.tick();
  assert.equal(x.runs.read(key).phase, "returnDue");
  await x.restart();
  await x.tick();
  x.advance(30000);
  await x.tick(3);
  assert.equal(x.runs.read(key).phase, "returned");
  assert.equal(x.f.cancelCalls, 1);
  assert.equal(x.f.cancels, 0);
  assert.equal(x.f.settles, 1);
  assert.equal(x.f.returnCalls, 1);
  assert.equal(x.f.returns, 1);
});

async function exhaustCancellations(x: ReturnType<typeof setup>) {
  x.f.rejectSettle = x.f.discardCancel = true;
  const key = await dispatchSettlement(x);
  const hash = x.runs.read(key).paymentHash;
  x.advance(224000);
  await x.tick();
  await x.runs.close();
  const early = x.operator();
  try {
    await assert.rejects(early.resolve(hash, true), /outcome unresolved/);
  } finally {
    await early.close();
  }
  await x.restart();
  x.advance(600000);
  x.f.inbound = { Inbound: "RemoveAckConfirmed" };
  await x.tick();
  assert.equal(x.f.cancelCalls, 1);
  x.f.inbound = { Inbound: "Committed" };
  x.f.held = "other";
  await x.tick();
  x.f.held = hash;
  x.sessions.get(hash).status = "Failed";
  await x.tick();
  assert.equal(x.f.cancelCalls, 1);
  x.sessions.get(hash).status = "Inflight";
  await x.tick(3);
  assert.equal(x.f.cancelCalls, 2);
  await x.restart();
  x.advance(119999);
  await x.tick();
  assert.equal(x.f.cancelCalls, 2);
  x.advance(1);
  await x.tick();
  await x.restart();
  x.advance(600000);
  await x.tick(3);
  assert.equal(x.f.cancelCalls, 3);
  assert.match((await x.runs.health()).reason!, /Operator review/);
  await assert.rejects(x.runs.start("other"));
  await assert.rejects(x.runs.resolve(hash, true), /Offline operator/);
  await x.runs.close();
  return { key, hash };
}

test("three failed cancels pause the lane and only an offline matching hold allows one extra claim", async (t) => {
  const x = setup(t);
  const { key, hash } = await exhaustCancellations(x);
  x.f.discardCancel = false;
  const op = x.operator();
  try {
    await assert.rejects(op.resolve(hash), /outcome unresolved/);
    x.f.hub++;
    await assert.rejects(op.resolve(hash, true), /outcome unresolved/);
    x.f.hub--;
    x.sessions.get(hash).payment_hash = "other";
    await assert.rejects(op.resolve(hash, true), /outcome unresolved/);
    x.sessions.get(hash).payment_hash = hash;
    x.f.held = "other";
    await assert.rejects(op.resolve(hash, true));
    x.f.held = hash;
    assert.equal(x.f.cancelCalls, 3);
    assert.equal(await op.resolve(hash, true), "cancelled");
    assert.equal(op.read(key).phase, "cancelled");
    assert.equal(x.f.cancelCalls, 4);
    assert.equal(x.f.cancels, 1);
    assert.equal(x.f.settles, 1);
    assert.equal(x.f.returns, 0);
  } finally {
    await op.close();
  }
});

test("a lost manual cancel also consumes its claim across resolver restarts", async (t) => {
  const x = setup(t);
  const { hash } = await exhaustCancellations(x);
  for (let i = 0; i < 2; i++) {
    const op = x.operator();
    try {
      await assert.rejects(op.resolve(hash, true), /outcome unresolved/);
    } finally {
      await op.close();
    }
    x.advance(120000);
    x.f.discardCancel = false;
  }
  await x.restart();
  await x.tick(2);
  assert.ok((await x.runs.health()).paused);
  assert.equal(x.f.cancelCalls, 4);
  assert.equal(x.f.cancels, 0);
});

test("a landed or racing settlement wins over timeout and receives only one return", async (t) => {
  for (const late of [false, true]) {
    const x = setup(t);
    x.f.delay = x.f.settleWins = late;
    x.f.lostSettle = !late;
    const key = await dispatchSettlement(x);
    x.advance(300000);
    await x.tick(5);
    assert.equal(x.runs.read(key).phase, "returned");
    assert.equal(x.f.cancelCalls, Number(late));
    assert.equal(x.f.cancels, 0);
    assert.equal(x.f.settles, 1);
    assert.equal(x.f.returns, 1);
  }
});

test("the stopped-service resolver can cancel a missing settlement or queue a confirmed payment", async (t) => {
  for (const paid of [true, false]) {
    const x = setup(t);
    x.f.delay = paid;
    x.f.rejectSettle = !paid;
    const key = await dispatchSettlement(x);
    x.advance(120000);
    await x.tick();
    const hash = x.runs.read(key).paymentHash;
    await x.runs.close();
    const op = x.operator();
    try {
      await assert.rejects(op.resolve(hash), /outcome unresolved/);
      assert.equal(x.f.cancelCalls, 0);
      x.advance(120000);
      if (paid) x.f.completeSettlement();
      assert.equal(await op.resolve(hash), paid ? "returnDue" : "cancelled");
      assert.equal(x.f.returnCalls, 0);
    } finally {
      await op.close();
    }
    await x.restart();
    await x.tick();
    x.advance(30000);
    await x.tick(2);
    assert.equal(x.runs.read(key).phase, paid ? "returned" : "cancelled");
    assert.equal(x.f.cancels, Number(!paid));
    assert.equal(x.f.returns, Number(paid));
  }
});

async function rejectedReturn(x: ReturnType<typeof setup>) {
  x.f.rejectReturns = 1;
  const key = await dispatchSettlement(x);
  await x.tick(2);
  const row = x.runs.read(key);
  assert.equal(row.phase, "returning");
  assert.ok(row.returnHash);
  assert.ok(row.reason);
  return { key, old: row.returnHash, hash: row.paymentHash };
}

test("a rejected send with no hub session retires the invoice before a single replacement", async (t) => {
  for (const status of ["Open", "Cancelled", "Expired"]) {
    const x = setup(t);
    x.f.missingThrows = status === "Open";
    const { key, old } = await rejectedReturn(x);
    x.bills.get(old).status = status;
    x.advance(119999);
    await x.tick();
    assert.equal(x.f.retirements, 0);
    assert.equal(x.f.returnCalls, 1);
    x.advance(30000);
    await x.tick();
    assert.equal(x.runs.read(key).phase, "returnDue");
    assert.equal(x.f.retirements, Number(status === "Open"));
    assert.notEqual(x.bills.get(old).status, "Open");
    await x.restart();
    x.f.lostReturn = true;
    await Promise.all([x.runs.tick(), x.runs.tick()]);
    assert.notEqual(x.runs.read(key).returnHash, old);
    assert.equal(x.f.returnCalls, 2);
    await x.restart();
    await x.tick(3);
    assert.equal(x.runs.read(key).phase, "returned");
    assert.equal(x.f.returns, 1);
    assert.deepEqual((await x.runs.health()).spendable, { alice: 30, hub: 15 });
    assert.equal((await x.runs.health()).today.settledOrReserved, 1);
  }
});

test("a second missing session cannot cause a third send, even across restarts", async (t) => {
  const x = setup(t);
  const { key } = await rejectedReturn(x);
  x.f.rejectReturns = 2;
  for (let i = 0; i < 5; i++) {
    x.advance(180000);
    await x.restart();
    await x.tick(3);
  }
  assert.equal(x.f.returnCalls, 2);
  assert.equal(x.f.returns, 0);
  assert.equal(x.runs.read(key).phase, "returning");
  assert.ok((await x.runs.health()).paused);
});

test("a session, paid invoice or restored balances preclude a replacement return", async (t) => {
  for (const evidence of [
    "session",
    "paid",
    "restored",
    "receipt",
    "received",
  ]) {
    const x = setup(t);
    const { old, key } = await rejectedReturn(x);
    if (evidence === "session")
      x.sessions.set(old, { status: "Inflight", payment_hash: old });
    if (evidence === "paid") x.bills.get(old).status = "Paid";
    if (evidence === "received") x.bills.get(old).status = "Received";
    if (evidence === "restored") {
      x.f.alice++;
      x.f.hub--;
    }
    if (evidence === "receipt")
      x.sessions.get(x.runs.read(key).paymentHash).payment_preimage = "";
    x.advance(140000);
    await x.tick();
    if (evidence === "session") x.sessions.delete(old);
    if (["paid", "received"].includes(evidence))
      x.bills.get(old).status = "Open";
    await x.restart();
    for (let i = 0; i < 4; i++) {
      x.advance(35000);
      await x.tick();
    }
    assert.equal(x.f.returnCalls, 1, evidence);
    assert.equal(x.f.returns, 0);
    assert.equal(
      x.runs.read(key).phase,
      evidence === "restored" ? "returned" : "returning",
    );
  }
});

test("old return is checked again after restart and a prior session blocks the replacement", async (t) => {
  const x = setup(t);
  const { key, old } = await rejectedReturn(x);
  x.advance(130000);
  await x.tick();
  assert.equal(x.runs.read(key).phase, "returnDue");
  x.sessions.set(old, { status: "Inflight", payment_hash: old });
  await x.restart();
  await x.tick();
  x.sessions.delete(old);
  await x.restart();
  await x.tick();
  assert.equal(x.f.returnCalls, 1);
  assert.ok((await x.runs.health()).paused);
});

test("ambiguous RPC errors and unrelated missing-session hashes cannot authorize a new send", async (t) => {
  const x = setup(t);
  const { hash } = await rejectedReturn(x);
  for (const message of [
    "not found",
    "RPC offline",
    "InvalidParameter: Payment session not found: Hash256(" + hash + ")",
  ]) {
    x.f.returnLookupError = message;
    x.advance(160000);
    await x.tick();
    assert.ok((await x.runs.health()).paused);
    assert.equal(x.f.retirements, 0);
    assert.equal(x.f.returnCalls, 1);
  }
});

test("offline review retires a definitively unsent return without sending funds", async (t) => {
  const x = setup(t);
  const { key, hash } = await rejectedReturn(x);
  x.f.missingThrows = true;
  await x.runs.close();
  const op = x.operator();
  try {
    await assert.rejects(op.resolve(hash), /unconfirmed/);
    x.advance(120000);
    assert.equal(await op.resolve(hash), "returnDue");
    assert.equal(x.f.retirements, 1);
    assert.equal(x.f.returnCalls, 1);
  } finally {
    await op.close();
  }
  await x.restart();
  await x.tick();
  x.advance(30000);
  await x.tick(3);
  assert.equal(x.runs.read(key).phase, "returned");
  assert.equal(x.f.returns, 1);
});

test("polling is bounded per individual address and independent of prefix start quotas", async (t) => {
  const { x, send, server } = await httpFixture(t);
  const addr = (n: number) => ({ "X-Real-IP": [192, 0, 2, n].join(".") });
  const start = (n: number) => send("/api/run", "POST", "{}", addr(n));
  const health = (n: number) => send("/api/health", "GET", "", addr(n));
  try {
    const res = await start(1);
    assert.equal(res.status, 201);
    await x.tick(2);
    const auth = { Authorization: "Bearer " + JSON.parse(res.body).key };
    for (let i = 0; i < 30; i++) {
      const replies = await Promise.all(
        Array.from({ length: 10 }, (_, k) =>
          i % 2
            ? health(k + 1)
            : send("/api/run", "GET", "", { ...addr(k + 1), ...auth }),
        ),
      );
      assert.ok(replies.every((reply) => reply.status === 200));
      if (i < 29) x.advance(2000);
    }
    // Each client has used 30 of 900 read requests in this fixed minute.
    for (let i = 0; i < 87; i++) {
      const burst = await Promise.all(
        Array.from({ length: 10 }, () => health(1)),
      );
      assert.ok(burst.every((reply) => reply.status === 200));
    }
    assert.equal((await health(1)).status, 429);
    assert.equal((await health(2)).status, 200);
    assert.equal(
      (await send("/api/run/check-in", "POST", "{}", { ...auth, ...addr(1) }))
        .status,
      200,
    );
    await x.tick(3);
    assert.equal((await x.runs.health()).today.runs, 1);
    x.advance(2000);
    assert.equal((await health(1)).status, 200);
    for (const n of [2, 3]) {
      const run = await start(n);
      assert.equal(run.status, 201);
      await x.tick(2);
      x.runs.decide(JSON.parse(run.body).key, "check-in");
      await x.tick(3);
    }
    assert.equal((await start(200)).status, 429);
    assert.equal((await x.runs.health()).today.runs, 3);
    const limits = JSON.parse((await health(2)).body).limits;
    assert.equal(limits.perDay, 200);
    assert.equal(limits.perHour, 3);
    assert.equal(limits.perClientDay, 6);
    assert.equal(limits.settledPerDay, 20);
  } finally {
    server.close();
    await server.drained;
  }
});

test("a full global polling budget still admits Pages preflights and decisions", async (t) => {
  const { x, send, origin, server } = await httpFixture(t);
  try {
    const key = await x.hold();
    const auth = { Authorization: "Bearer " + key };
    for (let i = 0; i < 120; i++) {
      const replies = await Promise.all(
        Array.from({ length: 50 }, (_, k) =>
          send("/api/run", "GET", "", {
            ...auth,
            "X-Real-IP": [192, 0, 2, k + 1].join("."),
          }),
        ),
      );
      assert.ok(replies.every((r) => r.status === 200));
    }
    assert.equal((await send("/api/health")).status, 429);
    for (const action of ["check-in", "no-show"]) {
      const res = await send("/api/run/" + action, "OPTIONS");
      assert.equal(res.status, 204);
      assert.equal(res.cors, origin);
    }
    for (let i = 2; i < 180; i++)
      assert.equal((await send("/api/run", "OPTIONS")).status, 204);
    assert.equal((await send("/api/run", "OPTIONS")).status, 429);
    assert.equal(
      (await send("/api/run/check-in", "POST", "{}", auth)).status,
      200,
    );
  } finally {
    server.close();
    await server.drained;
  }
});

test("page downloads have an independent bounded minute budget per address", async (t) => {
  const { x, send, server } = await httpFixture(t);
  try {
    assert.equal(
      (await send("/", "GET", "", { "X-Real-IP": "invalid" })).status,
      403,
    );
    for (let i = 0; i < 120; i++) assert.equal((await send("/")).status, 200);
    assert.equal((await send("/")).status, 429);
    assert.equal(
      (await send("/", "GET", "", { "X-Real-IP": [192, 0, 2, 8].join(".") }))
        .status,
      200,
    );
    assert.equal((await send("/api/health")).status, 200);
    assert.equal((await send("/api/run", "OPTIONS")).status, 204);
    x.advance(60000);
    assert.equal((await send("/")).status, 200);
  } finally {
    server.close();
    await server.drained;
  }
});

test("competing offline recovery claims dispatch a single cancellation", async (t) => {
  const x = setup(t);
  x.f.rejectSettle = true;
  const key = await dispatchSettlement(x);
  const hash = x.runs.read(key).paymentHash;
  x.advance(120000);
  await x.tick();
  await x.runs.close();
  x.advance(120000);
  const first = x.operator(),
    second = x.operator();
  try {
    const results = await Promise.allSettled([
      first.resolve(hash),
      second.resolve(hash),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(first.read(key).phase, "cancelled");
    assert.equal(x.f.cancelCalls, 1);
    assert.equal(x.f.settles, 1);
  } finally {
    await first.close();
    await second.close();
  }
});

test("an upgrade retains the old return hash and starts a new wait before replacing a missing session", async (t) => {
  const x = setup(t);
  const { key, old } = await rejectedReturn(x);
  await x.runs.close();
  const db = new DatabaseSync(x.dir + "/live.sqlite");
  try {
    for (const name of [
      "cancelAt",
      "cancelAttempts",
      "sentAt",
      "retireAt",
      "priorHash",
      "seen",
    ])
      db.exec("ALTER TABLE runs DROP COLUMN " + name);
  } finally {
    db.close();
  }
  x.advance(600000);
  await x.restart();
  await x.tick();
  assert.equal(x.runs.read(key).returnHash, old);
  assert.equal(x.f.retirements, 0);
  await x.restart();
  x.advance(120000);
  for (let i = 0; i < 3; i++) {
    await x.tick();
    x.advance(30000);
  }
  assert.equal(x.runs.read(key).phase, "returned");
  assert.equal(x.f.returns, 1);
  assert.deepEqual((await x.runs.health()).today, {
    runs: 1,
    settledOrReserved: 1,
  });
});

test("restored liquidity while a replacement is queued prevents further dispatch", async (t) => {
  const x = setup(t);
  const { key } = await rejectedReturn(x);
  x.advance(120000);
  await x.tick();
  assert.equal(x.runs.read(key).phase, "returnDue");
  x.f.alice++;
  x.f.hub--;
  await x.restart();
  await x.tick();
  x.f.alice--;
  x.f.hub++;
  await x.restart();
  await x.tick();
  assert.equal(x.f.returnCalls, 1);
  assert.ok((await x.runs.health()).paused);
});
