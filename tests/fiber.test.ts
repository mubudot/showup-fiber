import assert from "node:assert/strict";
import { test } from "node:test";
import { rpc } from "../fiber.ts";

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
