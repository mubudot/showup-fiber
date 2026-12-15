import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { app } from "../server.ts";
import { Engine, hour } from "../engine.ts";
import { ckb, MissingInvoice, type Rpc } from "../fiber.ts";

const fixed = Date.UTC(2026, 11, 15, 10);
const input = {
  title: "Lab",
  venue: "Room",
  fund: "Events",
  start: fixed + hour,
  end: fixed + 2 * hour,
  capacity: 10,
  deposit: 5,
};
const origin = "https://demo.invalid";
function fixture(t: TestContext) {
  const dir = mkdtempSync(tmpdir() + "/showup-http-");
  const hashes = new Set<string>();
  let sends = 0;
  const rpc: Rpc = async (_, method, args) => {
    const hash = String(args?.payment_hash);
    if (method === "get_invoice" && !hashes.has(hash))
      throw new MissingInvoice();
    if (method === "new_invoice") hashes.add(hash);
    if (method === "send_payment") {
      assert.equal(Number(args!.max_fee_amount), ckb / 100);
      sends++;
    }
    return {
      status: method === "get_payment" ? "Inflight" : "Open",
      invoice_address: "invoice",
    };
  };
  const open = () => new Engine(dir, rpc, () => fixed);
  const e = open();
  t.after(() => rmSync(dir, { recursive: true }));
  return { open, e, sends: () => sends };
}
test("hosted deposit, concurrency, routing fee and persistent spend ceilings", async (t) => {
  const { e, open, sends } = fixture(t);
  e.enableHostedMode();
  assert.throws(() => e.create({ ...input, deposit: 6 }), /5 CKB/);
  assert.throws(
    () => e.create({ ...input, end: input.end + 24 * hour }),
    /24 hours/,
  );
  const { id } = e.create(input);
  const tickets = [];
  for (let i = 0; i < 5; i++) {
    const { ticket } = e.register(id, "demo");
    await e.confirm(ticket);
    tickets.push(ticket);
  }
  await Promise.all(tickets.slice(0, 2).map((k) => e.pay(k, "alice")));
  await assert.rejects(e.pay(tickets[2], "alice"), /two active/);
  await Promise.all(tickets.slice(2, 4).map((k) => e.pay(k, "bob")));
  e.withdraw(tickets[0]);
  e.db.close();
  const next = open();
  next.enableHostedMode();
  // Simulate an acknowledged cancellation, freeing just the concurrent slot.
  next.finish(
    String(
      next.db.prepare("SELECT id FROM tickets WHERE withdrawn=1").get()!.id,
    ),
    "Refunded",
  );
  await assert.rejects(next.pay(tickets[4], "alice"), /budget exhausted/);
  assert.equal(sends(), 4);
  next.db.close();
});
for (const hosted of [false, true])
  test("HTTP origin, auth and abuse controls, hosted=" + hosted, async (t) => {
    const { e } = fixture(t);
    // Keep the multi-tab burst in a single rate-limit window.
    t.mock.method(Date, "now", e.now);
    const server = app(e, hosted ? origin : "").listen(0, "localhost");
    await once(server, "listening");
    t.after(async () => {
      server.close();
      await server.drained;
    });
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const host = hosted ? "demo.invalid" : "localhost";
    const send = (
      path: string,
      body?: object,
      headers: Record<string, string> = {},
      method = body ? "POST" : "GET",
    ) =>
      new Promise<number>((resolve, reject) => {
        const req = request(
          {
            hostname: "localhost",
            port: address.port,
            path: "/api/" + path,
            method,
            headers: {
              host,
              "content-type": "application/json; charset=utf-8",
              ...headers,
            },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode!);
          },
        );
        req.on("error", reject);
        req.end(JSON.stringify(body));
      });
    assert.equal(await send("events", input, { host: "other.invalid" }), 403);
    assert.equal(
      await send("events", input, { origin: "https://other.invalid" }),
      403,
    );
    assert.equal(
      await send("events", input, {
        origin: hosted ? origin : "http://localhost",
      }),
      200,
    );
    const { id, door, owner } = e.create(input);
    const headers = { authorization: "Bearer " + door };
    assert.equal(await send("events/" + id, undefined, {}, "PUT"), 404);
    assert.equal(
      await send("events/" + id + "/roster", undefined, headers),
      200,
    );
    assert.equal(
      await send("events/" + id + "/manage", undefined, headers),
      403,
    );
    assert.equal(await send("events/" + id + "/close", {}, headers), 403);
    assert.equal(await send("events/" + id + "/advance", {}, headers), 404);
    const payout = "events/" + id + "/payout";
    for (const key of [door, e.register(id, "guest").ticket, ""])
      assert.equal(
        await send(payout, {}, { authorization: "Bearer " + key }),
        403,
      );
    assert.equal(
      await send(payout, {}, { authorization: "Bearer " + owner }),
      hosted ? 403 : 409,
    );
    const rotate = "events/" + id + "/door/rotate";
    assert.equal(await send(rotate, {}, headers), 403);
    assert.equal(await send(rotate, {}), 403);
    assert.equal(
      await send(rotate, {}, { authorization: "Bearer " + owner }),
      200,
    );
    assert.equal(
      await send("events/" + id + "/roster", undefined, headers),
      403,
    );
    assert.equal(
      await send("events/" + id + "/check", { qr: "old" }, headers),
      403,
    );
    const fresh = e.roster(id, owner, true).door!;
    assert.equal(
      await send("events/" + id + "/roster", undefined, {
        authorization: "Bearer " + fresh,
      }),
      200,
    );
    assert.equal(
      await send("events/" + id + "/inbound", undefined, headers),
      403,
    );
    if (hosted) {
      assert.equal(await send("inbound"), 403);
      // Six tabs polling every 750ms, plus independent POST ceilings.
      for (let i = 0; i < 480; i++)
        assert.equal(await send("events/" + id), 200);
      assert.equal(await send("nodes"), 403);
      for (const [path, limit] of [
        ["events", 2],
        ["events/" + id + "/rsvp", 12],
        ["ticket/preflight", 12],
        ["ticket/pay", 4],
        ["ticket/confirm", 8],
      ] as const) {
        for (let i = 0; i < limit; i++)
          assert.notEqual(await send(path, { ...input, name: "demo" }), 429);
        assert.equal(await send(path, { ...input, name: "demo" }), 429);
      }
    }
  });

test("advance hook cannot be attached to a non-simulated server", (t) => {
  const { e } = fixture(t);
  t.after(() => e.db.close());
  assert.throws(() => app(e, undefined, () => ({})), /requires simulated/);
  assert.throws(
    () => app(e, undefined, undefined, () => ({})),
    /local sandbox/,
  );
});
