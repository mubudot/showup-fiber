import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { panel } from "../fiber.ts";
import { simulator } from "./simulator.ts";
import { preflight, walkthrough } from "./walkthrough.ts";

test("local demo checks both routes, refunds Alice, settles Bob and updates the panel", async () => {
  let time = Date.now();
  const now = () => time;
  const rpc = simulator(0, now);
  const lines: string[] = [];
  await walkthrough(rpc, {
    demo: true,
    now,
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
    ["tests/sandbox.ts"],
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

test("offline preflight gives a single actionable line and cannot fall back to simulation", () => {
  const env = { ...process.env };
  delete env.SHOWUP_MOCK_FIBER;
  delete env.SHOWUP_ORIGIN;
  for (const name of ["HUB", "ALICE", "BOB"])
    env["FIBER_" + name + "_URL"] = "http://localhost:1";
  const child = spawnSync(process.execPath, ["tests/demo.ts"], {
    env,
    encoding: "utf8",
    timeout: 8000,
  });
  assert.equal(child.status, 1);
  assert.match(
    child.stderr.trim(),
    /^Demo stopped · (hub|alice|bob) · Node unavailable or timed out\.$/,
  );
});

test("interrupted demo clears secrets before cleanup and skips dispatched settlements", async (t) => {
  const { Engine, hour } = await import("../engine.ts");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { DatabaseSync } = await import("node:sqlite");
  const { releaseOutstanding } = await import("./walkthrough.ts");
  const dir = mkdtempSync(tmpdir() + "/showup-interrupt-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const rpc = simulator(0);
  const e = new Engine(dir, rpc);
  const { id } = e.create({
    start: Date.now() + hour,
    end: Date.now() + 2 * hour,
    title: "Test",
    venue: "Studio",
    capacity: 2,
    deposit: 1,
    fund: "Events",
  });
  const a = await e.confirm(e.register(id, "a").ticket);
  const b = await e.confirm(e.register(id, "b").ticket);
  e.db
    .prepare(
      "UPDATE tickets SET sent=1,status='Settling',secret=NULL WHERE payment_hash=?",
    )
    .run(b.payment_hash);
  e.db.close();
  const db = new DatabaseSync(dir + "/events.sqlite", { readOnly: true });
  t.after(() => db.close());
  const calls: string[] = [];
  await releaseOutstanding(dir, async (n, m, p) => {
    assert.equal(
      db
        .prepare("SELECT COUNT(*) n FROM tickets WHERE secret IS NOT NULL")
        .get()!.n,
      0,
    );
    assert.equal(p!.payment_hash, a.payment_hash);
    calls.push(m);
    return rpc(n, m, p);
  });
  assert.deepEqual(calls, ["get_invoice", "cancel_invoice"]);
});

test("interactive sandbox seeds all roles and only the organiser can advance", async (t) => {
  const { sandbox } = await import("./sandbox.ts");
  const { server, engine, id, owner, door, minimum, paths } = await sandbox(
    0,
    0,
  );
  t.after(async () => {
    server.close();
    await server.drained;
  });
  const { guests, event } = engine.roster(id, owner);
  assert.deepEqual(
    guests.map((g) => g.status),
    ["Refunded", "Locked", "Locked", "Registered"],
  );
  assert.equal(event.capacity - event.count, 3);
  assert.ok(event.start > Date.now() + 11 * 3600000);
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  assert.ok(paths["Minimum dashboard"].includes(minimum.id));
  assert.equal(engine.roster(minimum.id, minimum.owner).stats.Locked, 2);
  const advance = (auth: string, event = id) =>
    fetch(
      "http://localhost:" + addr.port + "/api/events/" + event + "/advance",
      {
        method: "POST",
        headers: {
          authorization: "Bearer " + auth,
          "content-type": "application/json",
        },
        body: "{}",
      },
    );
  assert.equal((await advance(minimum.owner, minimum.id)).status, 200);
  await engine.sweep();
  const cancelled = engine.roster(minimum.id, minimum.owner);
  assert.equal(cancelled.event.quorum_count, 2);
  assert.equal(cancelled.stats["Quorum releases"], 2);
  assert.equal(cancelled.money.Forfeited, 0);
  assert.equal((await advance(door)).status, 403);
  assert.throws(() => engine.close(id, owner), /Wait/);
  assert.equal((await advance(owner)).status, 200);
  assert.ok(engine.close(id, owner).closed);
  await engine.sweep();
  assert.equal(engine.roster(id, owner).money.Forfeited, 2);
});

test("the normal web build excludes disk storage, signing, encryption and simulation", async () => {
  const { build } = await import("esbuild");
  const bundle = await build({
    entryPoints: ["web/main.tsx"],
    write: false,
    bundle: true,
    metafile: true,
    jsx: "automatic",
    outdir: "dist",
    loader: { ".woff2": "file" },
  });
  for (const input of Object.keys(bundle.metafile.inputs))
    assert.doesNotMatch(
      input,
      /disk-runtime|sql\.js|@noble\/(?!hashes\/)|simulator\.ts|engine\.ts|workshops\.ts/,
    );
});

test("disk runtime shares hashes, door codes, sealed records and v3 signatures with Node", async () => {
  const node = await import("../runtime.ts"),
    disk = await import("../web/disk-runtime.ts");
  const key = disk.engineKey();
  assert.equal(disk.mac(key, "door"), node.mac(key, "door"));
  for (const [sender, receiver] of [
    [node, disk],
    [disk, node],
  ] as const) {
    const { sealed, hash } = sender.seal(key);
    assert.equal(
      receiver.receiptHash(receiver.unseal(key, hash, sealed)),
      hash,
    );
    assert.throws(() => receiver.unseal(key, "other", sealed));
  }
  const signed = disk
    .ledgerSigner()
    .head(disk.token(), [], {
      seq: 1,
      prev: null,
      generated_at: 1,
      closed: null,
      deposit: 1,
      fund: "Workshop",
      simulated: true,
      payout: null,
    });
  await (await import("../verify-ledger.ts")).verifyLedger(signed);
});
