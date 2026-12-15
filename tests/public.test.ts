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
  const { rpc, f } = lane();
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
      await x.tick(3);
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

test("rolling IP quota, UTC global quota and settlement quota survive reboot", async (t) => {
  const x = setup(t);
  for (let i = 0; i < 3; i++) await x.finish("one");
  await x.restart();
  await assert.rejects(x.runs.start("one"), /per hour/);
  x.advance(3600000);
  await x.finish("one");
  for (let i = 4; i < 40; i++) await x.finish(String(i));
  await assert.rejects(x.runs.start("other"), /Daily/);
  x.advance(86400000);
  for (let i = 0; i < 20; i++) await x.finish(String(i), true);
  await x.restart();
  await assert.rejects(x.runs.start("new"), /Daily/);
  assert.deepEqual((await x.runs.health()).today, {
    runs: 20,
    settledOrReserved: 20,
  });
});

test("public HTTP surface is JSON-only, origin-scoped, bounded and separate from private routes", async (t) => {
  const x = setup(t);
  const host = "api.invalid",
    origin = "https://demo.invalid";
  const server = publicServer(x.runs, "https://" + host, origin, "page");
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

test("a dispatched settlement past the deadline is observed across restart and never cancelled", async (t) => {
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
