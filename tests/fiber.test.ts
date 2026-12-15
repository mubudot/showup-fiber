import assert from "node:assert/strict";
import { test } from "node:test";
import { missingSession, rpc, testnet } from "../fiber.ts";

test("coalesces node checks, expires cache and fails closed on a different chain or minor", async (t) => {
  const chain =
    "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
  let version = "0.10.9",
    chain_hash = chain,
    checks = 0,
    now = 1000;
  t.mock.method(Date, "now", () => now);
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      const { method } = JSON.parse(String(options.body));
      if (method === "node_info") checks++;
      return Response.json(
        method === "send_payment"
          ? { error: { message: "No path found (private details)" } }
          : { result: { version, chain_hash } },
      );
    },
  );
  await Promise.all([rpc("hub", "get_invoice"), rpc("hub", "get_invoice")]);
  await rpc("hub", "node_info");
  assert.equal(checks, 1);
  await assert.rejects(rpc("bob", "send_payment"), {
    message: "No path found.",
  });
  assert.equal(checks, 2);
  now += 31_000;
  chain_hash = "other";
  await assert.rejects(rpc("hub", "get_invoice"), /testnet/);
  chain_hash = chain;
  version = "0.11.0";
  await assert.rejects(rpc("hub", "node_info"), /testnet/);
  version = "0.10.0";
  await rpc("hub", "node_info");
  assert.equal(checks, 5);
});

test("only the exact missing-session diagnostic with the requested lowercase hash matches", () => {
  const hash = "0x" + "ab".repeat(32);
  const message = (id: string) =>
    "InvalidParameter: Payment session not found: Hash256(" + id + ")";
  assert.ok(missingSession(message(hash), hash));
  assert.ok(missingSession("Payment session not found", hash));
  assert.equal(missingSession(message("0x" + "cd".repeat(32)), hash), false);
  const upper = "0x" + "AB".repeat(32);
  assert.equal(missingSession(message(upper), hash), false);
  assert.equal(missingSession(message(upper), upper), false);
  assert.equal(missingSession(message(hash) + " suffix", hash), false);
});

test("the RPC adapter only maps the matching server error to Unknown and rejects a raw Unknown result", async (t) => {
  const payment_hash = "0x" + "ab".repeat(32);
  const message =
    "InvalidParameter: Payment session not found: Hash256(" +
    payment_hash +
    ")";
  let reply: unknown;
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      const { method, params } = JSON.parse(String(options.body));
      if (method === "node_info")
        return Response.json({
          result: { version: "0.10.1", chain_hash: testnet },
        });
      assert.equal(method, "get_payment");
      assert.equal(params[0].payment_hash, payment_hash);
      return Response.json(reply);
    },
  );
  const lookup = () => rpc("alice", "get_payment", { payment_hash });
  reply = { error: { code: -32000, message } };
  assert.deepEqual(await lookup(), { status: "Unknown" });
  for (const error of [
    { code: -32001, message },
    {
      code: -32000,
      message: message.replace(payment_hash, "0x" + "cd".repeat(32)),
    },
    {
      code: -32000,
      message: message.replace(payment_hash, "0x" + "AB".repeat(32)),
    },
    { code: -32000, message: message + " suffix" },
  ]) {
    reply = { error };
    await assert.rejects(lookup(), /Fiber rejected get_payment/);
  }
  reply = { result: { status: "Unknown" } };
  await assert.rejects(lookup(), /Unexpected payment status/);
});
