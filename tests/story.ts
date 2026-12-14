// Regenerate the simulation without ever selecting a live transport.
// The earlier testnet observations are preserved verbatim from a frozen input.
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { Engine, hour } from "../engine.ts";
import { ckb, type Channel } from "../fiber.ts";
import { verifyExtension, verifyLedger } from "../verify-ledger.ts";
import { formatCKB } from "../web/format.ts";
import { mockHeads } from "./mock-heads.ts";
import { simulator } from "./simulator.ts";

export async function mockStory() {
  const dir = mkdtempSync(tmpdir() + "/showup-story-");
  let now = Date.UTC(2027, 0, 1, 10);
  const clock = () => now;
  const rpc = simulator(0, clock);
  const engine = new Engine(dir, rpc, clock);
  try {
    const start = now + hour,
      end = start + hour;
    const { id, door, owner } = engine.create({
      title: "Workshop",
      venue: "Studio",
      fund: "Workshop fund",
      start,
      end,
      capacity: 2,
      deposit: 1,
    });
    async function capture(step: string) {
      const channels = async (
        node: "alice" | "bob" | "hub",
      ): Promise<Channel[]> => (await rpc(node, "list_channels", {})).channels;
      const spendable = (c: Channel) =>
        Number(c.local_balance) - Number(c.offered_tlc_balance);
      const hub = await channels("hub");
      return {
        step,
        utc: new Date(now).toISOString(),
        alice: spendable((await channels("alice"))[0]),
        bob: spendable((await channels("bob"))[0]),
        hubDirect: Number(hub.find((c) => c.pubkey === "alice")!.local_balance),
        hubRouted: Number(
          hub.find((c) => c.pubkey === "bottle")!.local_balance,
        ),
      };
    }
    async function lock(wallet: "alice" | "bob") {
      now += 1000;
      const { ticket } = engine.register(id, wallet);
      await engine.confirm(ticket);
      await engine.pay(ticket, wallet);
      await engine.sweep();
      const pass = engine.ticket(ticket);
      assert.equal(pass.status, "Locked");
      return pass.qr;
    }
    const opening = await capture("Opening balances");
    const qr = await lock("alice");
    const direct = await capture("Alice locks directly");
    await lock("bob");
    const routed = await capture("Bob locks via Bottle");
    const first = engine.signedLedger(id);
    now = start;
    engine.check(id, door, qr);
    await engine.sweep();
    const released = await capture("Alice checks in");
    now = end;
    engine.close(id, owner);
    await engine.sweep();
    await engine.collectReceipts();
    const settled = await capture("Bob forfeits at close");
    now += 1000;
    const payout = await engine.recordPayout(
      id,
      owner,
      "simulated-payout-" + id + "-1",
    );
    const final = engine.signedLedger(id);
    const { receipts } = await verifyLedger(final, id, engine.ledgerKey);
    await verifyExtension(first, final);
    const changed = structuredClone(final);
    changed.payload.payout!.fee++;
    await assert.rejects(
      verifyLedger(changed, id, engine.ledgerKey),
      /signature/,
    );
    const files = [first, final].map((head, i) => {
      const file = dir + "/" + i + ".json";
      writeFileSync(file, JSON.stringify(head), { mode: 0o600 });
      return file;
    });
    const cli = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./verify.ts", import.meta.url)), ...files],
      {
        env: { ...process.env, SHOWUP_LEDGER_KEY: engine.ledgerKey },
      },
    );
    assert.equal(cli.status, 0);
    const { stats, payerFees } = engine.roster(id, owner, true);
    assert.equal(stats["Door refunds"], 1);
    assert.equal(stats.Forfeited, 1);
    assert.equal(payerFees, ckb / 1000);
    assert.equal(direct.alice, opening.alice - ckb);
    assert.equal(released.alice, opening.alice);
    assert.equal(settled.alice, opening.alice);
    assert.equal(settled.bob, opening.bob - ckb - payerFees);
    assert.equal(routed.bob, settled.bob);
    assert.equal(settled.hubRouted, opening.hubRouted + ckb);
    assert.equal(settled.hubDirect, opening.hubDirect);
    assert.equal(receipts, 1);
    assert.equal(payout.amount, ckb);
    assert.equal(final.payload.simulated, true);
    const summary = {
      mode: "simulated",
      unit: "shannons",
      balances: [opening, direct, routed, released, settled],
      payerFees,
      receipts,
      payoutRecord: { amount: payout.amount, fee: payout.fee },
      sequence: [first.payload.seq, final.payload.seq],
    };
    return { summary, ...(await mockHeads(first, final)) };
  } finally {
    engine.db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

export function renderStory(
  story: Awaited<ReturnType<typeof mockStory>>["summary"],
) {
  const archive = readFileSync(
    new URL("./story-live.md.in", import.meta.url),
    "utf8",
  );
  const rows = story.balances.map(
    ({ step, utc, alice, bob, hubDirect, hubRouted }) =>
      "| " +
      [
        step,
        utc.slice(11, 19),
        ...[alice, bob, hubDirect, hubRouted].map(formatCKB),
      ].join(" | ") +
      " |",
  );
  return (
    archive +
    `
## Reproducible simulation · separate from the live event above

Run \`npm run story -- --mock\` to regenerate this page and the [balance data](story/mock.json). The command preserves the dated testnet account above. It runs the event engine with a fixed clock and simulated Fiber, without a browser or a connection to nodes.

| Simulated step | Fixture time (UTC) | Alice spendable | Bob spendable | Hub direct | Hub via Bottle |
| --- | --- | --- | --- | --- | --- |
${rows.join("\n")}

Balances are in CKB. Bob pays ${formatCKB(story.payerFees)} CKB in simulated routing fees. The hub gains ${formatCKB(story.payoutRecord.amount)} CKB. The simulator supplies a matching payout receipt at zero fee without transferring funds, so the table ends at settlement.

The pinned v3 verifier and CLI checked sequence ${story.sequence.join(" → ")}, ${story.receipts} forfeiture receipt and the payout preimage. Increasing the signed payout fee by one shannon caused verification to fail. The engine discards its random keys, original snapshots and private database. For public verification, [opening](story/opening.json) and [closing](story/anchored.json) preserve the simulated timings, terms and outcomes with deterministic synthetic IDs, proofs and a public fixture signer. Anyone can recreate that signature. The testnet commitment identifies the exact closing bytes. Fixture times are synthetic.

Run \`npm run verify -- docs/story/opening.json docs/story/anchored.json --anchor-record docs/anchor.json\` offline. Add \`--online\` for both CKB testnet RPC checks.
`
  );
}

if (import.meta.main) {
  if (
    process.argv.length > 2 &&
    (process.argv.length !== 3 || process.argv[2] !== "--mock")
  ) {
    console.error("Only simulation is supported. Use npm run story -- --mock.");
    process.exitCode = 1;
  } else {
    const { summary: story, opening, closing } = await mockStory();
    const markdown = renderStory(story);
    mkdirSync("docs/story", { recursive: true });
    writeFileSync(
      "docs/story/mock.json",
      JSON.stringify(story, null, 2) + "\n",
    );
    writeFileSync("docs/STORY.md", markdown);
    writeFileSync(
      "docs/story/opening.json",
      JSON.stringify(opening, null, 2) + "\n",
    );
    writeFileSync(
      "docs/story/anchored.json",
      JSON.stringify(closing, null, 2) + "\n",
    );
    console.log(
      "Simulated Fiber · wrote docs/STORY.md and docs/story/mock.json. Live archive unchanged.",
    );
  }
}
