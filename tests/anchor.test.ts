import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
    inputs: [{ previous_output: { tx_hash: record.fundingTx } }],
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
