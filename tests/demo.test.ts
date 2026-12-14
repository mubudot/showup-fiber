import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { panel } from "../fiber.ts";
import { simulator } from "./simulator.ts";
import { preflight, walkthrough } from "./walkthrough.ts";

test("local demo checks both routes, refunds Alice, settles Bob and updates the panel", async () => {
  const rpc = simulator(0);
  const lines: string[] = [];
  let time = Date.now();
  await walkthrough(rpc, {
    demo: true,
    now: () => time,
    wait: async (ms) => {
      time += ms;
    },
    log: (l) => lines.push(l),
  });
  const output = lines.join("\n");
  assert.match(output, /Alice direct .*Refunded .*500 → 499 → 500/);
  assert.match(output, /Bob via Bottle .*Forfeited .*500 → 498.999 → 498.999/);
  for (const path of ["manage", "door", "event", "ticket", "nodes"])
    assert.ok(output.includes("/#" + path));
  const { nodes, history } = await panel(rpc);
  assert.equal(nodes[2].channels[0].spendable, 498.999);
  assert.equal(nodes[0].channels[1].local, 501);
  assert.ok(history.some((h) => h.method === "settle_invoice" && h.ok));
});
test("preflight detects disconnected Bottle and insufficient capacity before sending", async () => {
  const rpc = simulator();
  for (const method of ["list_peers", "list_channels"]) {
    await assert.rejects(
      preflight(
        Object.assign(
          async (...args: Parameters<typeof rpc>) => {
            const result = await rpc(...args);
            if (args[0] === "bob" && args[1] === method) {
              if (method === "list_peers") result.peers = [];
              else result.channels[0].local_balance = "0x0";
            }
            return result;
          },
          { simulated: true },
        ),
      ),
      method === "list_peers" ? /Bob → Bottle · reconnect/ : /insufficient/,
    );
  }
});
test("simulation requires explicit demo entry point and refuses hosted mode", () => {
  for (const args of [
    ["tests/demo.ts", "--mock"],
    ["server.ts"],
    ["tests/e2e.ts"],
  ]) {
    const child = spawnSync(process.execPath, args, {
      timeout: 3000,
      encoding: "utf8",
      env: {
        ...process.env,
        SHOWUP_MOCK_FIBER: "1",
        SHOWUP_ORIGIN: "https://demo.invalid",
      },
    });
    assert.equal(child.status, 1);
    assert.match(child.stderr, /SHOWUP_ORIGIN|requires real nodes/);
  }
});
