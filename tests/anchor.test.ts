import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { test } from "node:test";
import record from "../docs/anchor.json" with { type: "json" };
import { checkAnchor, online } from "./anchor.ts";

function fixture(r: typeof record.mock) {
  const cell = (amount: bigint) => ({
    capacity: "0x" + amount.toString(16),
    lock: {
      code_hash: "0x" + "ab".repeat(32),
      hash_type: "type",
      args: "0x1234",
    },
  });
  const direct = r.tx === record.tx;
  const funding = {
    tx_status: { status: "committed" },
    transaction: {
      hash: r.fundingTx,
      outputs: direct
        ? [cell(1_000_000_000_000n)]
        : [cell(10_000_000_000n), cell(989_999_999_008n)],
    },
  };
  const header = {
    hash: r.blockHash,
    number: "0x" + r.block.toString(16),
    timestamp: Date.parse(r.blockTime),
  };
  const tx = {
    hash: r.tx,
    inputs: [
      {
        previous_output: {
          tx_hash: r.fundingTx,
          index: direct ? "0x0" : "0x1",
        },
      },
    ],
    outputs: [
      cell(10_000_000_000n),
      cell(direct ? 989_999_999_008n : 979_999_998_008n),
    ],
    outputs_data: [r.commitment, "0x"],
  };
  const read = async (method: string, params: string[]) => {
    if (method === "get_block_hash") return r.genesis;
    if (method === "get_transaction") {
      assert.deepEqual(params, [r.fundingTx]);
      return funding;
    }
    assert.equal(method, "get_block_by_number");
    assert.deepEqual(params, [header.number]);
    return { header, transactions: { [r.txIndex]: tx } };
  };
  return { header, tx, funding, read };
}

test("the anchor binds the published live story, chain, transaction and exact output", async () => {
  const report = readFileSync("docs/STORY.md", "utf8").split(
    "## Reproducible simulation",
  )[0];
  for (const field of [
    record.head,
    record.event,
    record.commitment.slice(2),
    "sequence-" + record.sequence,
  ])
    assert.ok(report.includes(field));
  assert.ok(readFileSync("fiber.ts", "utf8").includes(record.genesis));
  const { header, tx, read } = fixture(record);
  await checkAnchor(read);
  await assert.rejects(checkAnchor(async () => "other genesis"));
  for (const object of [header, tx]) {
    const saved = object.hash;
    object.hash = "wrong hash";
    await assert.rejects(checkAnchor(read));
    object.hash = saved;
  }
  tx.outputs_data.reverse();
  await assert.rejects(checkAnchor(read));
  tx.outputs_data[0] = record.commitment + "00";
  await assert.rejects(checkAnchor(read));
});

test("mock anchor checks the faucet change, capacity and exact output in the committed block", async () => {
  const r = record.mock;
  assert.equal(r.fundingTx, record.tx);
  assert.equal(r.fundingIndex, 1);
  const { tx, read } = fixture(r);
  await checkAnchor(read, r);
  for (const change of [
    { fundingIndex: 0 },
    { outputIndex: 1 },
    { tx: record.tx },
    { genesis: "wrong" },
    { head: record.head },
    { sequence: 1 },
  ])
    await assert.rejects(checkAnchor(read, { ...r, ...change }));
  tx.outputs[0].capacity = "0x1";
  await assert.rejects(checkAnchor(read, r));
});

test("both anchors reject a one-shannon fee or change edit and redirected outputs", async () => {
  for (const r of [record, record.mock]) {
    const { tx, read } = fixture(r);
    await assert.rejects(
      checkAnchor(read, { ...r, feeShannons: r.feeShannons + 1 }),
      /Anchor fee mismatch/,
    );
    const [anchorCell, change] = tx.outputs;
    const saved = change.capacity;
    change.capacity = "0x" + (BigInt(saved) - 1n).toString(16);
    await assert.rejects(checkAnchor(read, r), /Anchor fee mismatch/);
    change.capacity = saved;
    change.lock.args = "0xabcd";
    await assert.rejects(checkAnchor(read, r), /Change lock mismatch/);
    change.lock.args = "0x1234";
    anchorCell.lock.hash_type = "data";
    await assert.rejects(checkAnchor(read, r), /Anchor lock mismatch/);
  }
});

test("funding must be committed, match the outpoint and supply the selected cell", async () => {
  const { funding, read } = fixture(record.mock);
  funding.tx_status.status = "pending";
  await assert.rejects(checkAnchor(read, record.mock));
  funding.tx_status.status = "committed";
  funding.transaction.hash = record.mock.tx;
  await assert.rejects(checkAnchor(read, record.mock));
  funding.transaction.hash = record.tx;
  funding.transaction.outputs.pop();
  await assert.rejects(
    checkAnchor(read, record.mock),
    /Missing funding output/,
  );
});

test("only RPC outages make fees and locks informational", async (t) => {
  const { read, tx } = fixture(record);
  const warnings = t.mock.method(console, "warn", () => {});
  const logs = t.mock.method(console, "log", () => {});
  let mode = "offline";
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const { method, params } = JSON.parse(String(init.body));
      if (method === "get_transaction") {
        if (mode === "offline") throw new TypeError("offline");
        if (mode === "error") return Response.json({ error: { code: -1 } });
      }
      return Response.json({ result: await read(method, params) });
    },
  );
  await online(record);
  assert.equal(logs.mock.callCount(), 0);
  assert.equal(warnings.mock.callCount(), 2);
  for (const call of warnings.mock.calls)
    assert.match(
      call.arguments.join(" "),
      /RPC unavailable.*informational only/,
    );
  mode = "error";
  await assert.rejects(online(record), /missing get_transaction result/);
  mode = "online";
  tx.outputs[1].lock.args = "0x";
  await assert.rejects(online(record), /Change lock mismatch/);
  assert.equal(warnings.mock.callCount(), 2);
});

test("CLI binds both simulated signatures to the mock record, rejecting a shannon, event or sequence swap", (t) => {
  const dir = mkdtempSync(tmpdir() + "/showup-anchor-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (snapshot: unknown, data = record) => {
    writeFileSync(dir + "/closing", JSON.stringify(snapshot));
    writeFileSync(dir + "/record", JSON.stringify(data));
    return spawnSync(
      process.execPath,
      [
        "tests/verify.ts",
        "docs/story/opening.json",
        dir + "/closing",
        "--anchor-record",
        dir + "/record",
      ],
      { encoding: "utf8" },
    );
  };
  const snapshot = JSON.parse(readFileSync("docs/story/anchored.json", "utf8"));
  const good = run(snapshot);
  assert.equal(good.status, 0, good.stderr);
  assert.ok(good.stdout.includes(record.mock.tx));
  assert.match(good.stdout, /chain inclusion unchecked.*informational only/);
  for (const change of [
    { sequence: 1 },
    { event: record.event },
    { head: record.head },
    { commitment: record.commitment },
  ]) {
    const bad = run(snapshot, {
      ...record,
      mock: { ...record.mock, ...change },
    });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /record mismatch/);
  }
  snapshot.payload.payout.fee++;
  assert.equal(run(snapshot).status, 1);
});
