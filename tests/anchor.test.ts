import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { test } from "node:test";
import record from "../docs/anchor.json" with { type: "json" };
import { checkAnchor } from "./anchor.ts";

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
  const header = {
    hash: record.blockHash,
    number: "0x164d0d7",
    timestamp: Date.parse(record.blockTime),
  };
  const tx = {
    hash: record.tx,
    inputs: [{ previous_output: { tx_hash: record.fundingTx, index: "0x0" } }],
    outputs: [{ capacity: "0x2540be400" }],
    outputs_data: [record.commitment, "0x"],
  };
  const read = async (method: string) =>
    method === "get_block_hash"
      ? record.genesis
      : { header, transactions: [null, null, tx] };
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
  const tx = {
    hash: r.tx,
    inputs: [{ previous_output: { tx_hash: record.tx, index: "0x1" } }],
    outputs: [{ capacity: "0x2540be400" }],
    outputs_data: [r.commitment, "0x"],
  };
  const read = async (method: string, params: string[]) => {
    if (method === "get_block_hash") return r.genesis;
    assert.equal(method, "get_block_by_number");
    const number = "0x" + r.block.toString(16);
    assert.deepEqual(params, [number]);
    return {
      header: { hash: r.blockHash, number, timestamp: Date.parse(r.blockTime) },
      transactions: { [r.txIndex]: tx },
    };
  };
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
  assert.match(good.stdout, /chain inclusion unchecked/);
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
