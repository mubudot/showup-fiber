// Read-only check of the archived testnet commitment. Never accepts a wallet.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { testnet } from "../fiber.ts";
import {
  anchor,
  headHash,
  verifyLedger,
  verifyExtension,
} from "../verify-ledger.ts";
import type { Head } from "../ledger.ts";
import { readFileSync } from "node:fs";
import archive from "../docs/anchor.json" with { type: "json" };

type Read = (method: string, params: string[]) => Promise<any>;
type Record = typeof archive.mock;

export async function matchRecord(snapshot: Head, record: Record) {
  await verifyLedger(snapshot);
  assert.equal(snapshot.payload.simulated, true);
  assert.equal(record.network, "ckb_testnet");
  assert.equal(record.genesis, testnet);
  assert.equal(record.event, snapshot.payload.event);
  assert.equal(record.sequence, snapshot.payload.seq);
  assert.equal(record.head, await headHash(snapshot));
  assert.equal(record.commitment, "0x" + (await anchor(snapshot)));
  assert.equal(record.outputIndex, 0);
  assert.match(record.tx, /^0x[a-f0-9]{64}$/);
}

function capacity(value: string) {
  assert.match(value, /^0x[0-9a-f]{1,16}$/, "Invalid cell capacity");
  return BigInt(value);
}

export async function checkAnchor(read: Read, record: Record = archive) {
  assert.equal(record.network, "ckb_testnet");
  assert.equal(record.genesis, testnet);
  const { event, sequence, head, commitment } = record;
  const hash = createHash("sha256")
    .update(`showup:anchor:v1:${event}:${sequence}:${head}`)
    .digest("hex");
  assert.equal("0x" + hash, commitment);
  assert.ok(
    Number.isSafeInteger(record.feeShannons) && record.feeShannons >= 0,
  );
  assert.equal(await read("get_block_hash", ["0x0"]), record.genesis);
  const height = "0x" + record.block.toString(16);
  const block = await read("get_block_by_number", [height]);
  assert.equal(block.header.hash, record.blockHash);
  assert.equal(block.header.number, height);
  assert.equal(
    new Date(Number(block.header.timestamp)).toISOString(),
    record.blockTime,
  );
  const tx = block.transactions[record.txIndex];
  assert.equal(tx.hash, record.tx);
  assert.equal(tx.inputs.length, 1);
  assert.equal(tx.inputs[0].previous_output.tx_hash, record.fundingTx);
  assert.equal(
    tx.inputs[0].previous_output.index,
    "0x" + record.fundingIndex.toString(16),
  );
  assert.equal(record.outputIndex, 0);
  assert.equal(tx.outputs.length, 2);
  const [anchorCell, change] = tx.outputs;
  const committed = capacity(anchorCell.capacity);
  assert.equal(committed, 10000000000n);
  assert.equal(tx.outputs_data[record.outputIndex], commitment);

  const funding = await read("get_transaction", [record.fundingTx]);
  assert.equal(funding.tx_status.status, "committed");
  assert.equal(funding.transaction.hash, record.fundingTx);
  const input = funding.transaction.outputs[record.fundingIndex];
  assert.ok(input, "Missing funding output");
  const fee = capacity(input.capacity) - committed - capacity(change.capacity);
  assert.equal(fee, BigInt(record.feeShannons), "Anchor fee mismatch");
  assert.match(input.lock.code_hash, /^0x[0-9a-f]{64}$/);
  assert.match(input.lock.args, /^0x(?:[0-9a-f]{2})*$/);
  assert.equal(input.lock.hash_type, "type");
  assert.deepEqual(change.lock, input.lock, "Change lock mismatch");
  assert.deepEqual(anchorCell.lock, input.lock, "Anchor lock mismatch");
}

class RpcUnavailable extends Error {}

async function rpc(endpoint: string, method: string, params: string[]) {
  const unavailable = (): never => {
    throw new RpcUnavailable();
  };
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(20000),
  }).catch(unavailable);
  if (r.status === 408 || r.status === 429 || r.status >= 500)
    throw new RpcUnavailable();
  assert.ok(r.ok, endpoint + " returned " + r.status);
  // Transport can fail mid-body. Malformed JSON and RPC errors must still fail.
  const data = JSON.parse(await r.text().catch(unavailable));
  assert.ok(
    !data.error && data.result,
    endpoint + " missing " + method + " result",
  );
  return data.result;
}

export async function online(record: Record) {
  for (const endpoint of [
    "https://testnet.ckbapp.dev/",
    "https://testnet.ckb.dev/",
  ]) {
    try {
      await checkAnchor(
        (method, params) => rpc(endpoint, method, params),
        record,
      );
    } catch (err) {
      if (!(err instanceof RpcUnavailable)) throw err;
      console.warn(
        endpoint,
        "· RPC unavailable for block",
        record.block,
        "· chain check incomplete · fee and output locks informational only",
      );
      continue;
    }
    console.log(
      endpoint,
      "· testnet block",
      record.block,
      "· output",
      record.outputIndex,
      "matches",
      record.commitment,
      "· fee",
      record.feeShannons,
      "shannons · anchor and change locks match input",
    );
  }
}

if (import.meta.main) {
  const load = (name: string) =>
    JSON.parse(
      readFileSync(
        new URL("../docs/story/" + name + ".json", import.meta.url),
        "utf8",
      ),
    );
  const final = load("anchored");
  console.log(await verifyExtension(load("opening"), final));
  await matchRecord(final, archive.mock);
  assert.equal(archive.mock.fundingTx, archive.tx);
  assert.equal(archive.mock.fundingIndex, 1);
  console.log("Direct run · private snapshot");
  await online(archive);
  console.log(
    "Public simulated story · signatures, receipts, head and commitment verified",
  );
  await online(archive.mock);
}
