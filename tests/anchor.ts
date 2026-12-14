// Read-only check of the archived testnet commitment. Never accepts a wallet.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { testnet } from "../fiber.ts";
import {
  anchor,
  ContinuityError,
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
  if (!r.ok) throw new ContinuityError("RPC returned HTTP " + r.status);
  // Transport can fail mid-body. Malformed JSON and RPC errors must still fail.
  const body = await r.text().catch(unavailable);
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    throw new ContinuityError("Malformed CKB RPC response.");
  }
  if (!data?.result || data.error)
    throw new ContinuityError("RPC missing " + method + " result");
  return data.result;
}

const defaults = ["https://testnet.ckbapp.dev/", "https://testnet.ckb.dev/"];

async function confirm(
  check: (read: Read) => Promise<string>,
  endpoints = defaults,
) {
  let confirmed = 0,
    previous = "";
  for (const endpoint of endpoints) {
    // A custom URL can contain private routing information.
    const label = endpoints === defaults ? endpoint : "Custom RPC";
    try {
      const result = await check((method, params) =>
        rpc(endpoint, method, params),
      );
      if (confirmed && previous !== result)
        throw new ContinuityError(
          "CKB RPCs disagree on the committed output or block.",
        );
      previous = result;
      confirmed++;
      console.log(label, "·", result);
    } catch (err) {
      if (!(err instanceof RpcUnavailable)) throw err;
      console.warn(
        label,
        "· RPC unavailable · chain check incomplete · fee and output locks informational only",
      );
    }
  }
  const count = confirmed + "/" + endpoints.length + " endpoints confirmed";
  if (!confirmed) throw new ContinuityError("INCOMPLETE: " + count);
  if (confirmed < endpoints.length) console.warn("PARTIAL: " + count);
}

export async function online(record: Record) {
  await confirm(async (read) => {
    await checkAnchor(read, record);
    return [
      "testnet block",
      record.block,
      "· output",
      record.outputIndex,
      "matches",
      record.commitment,
      "· fee",
      record.feeShannons,
      "shannons · anchor and change locks match input",
    ].join(" ");
  });
}

export function outputIndex(tx: any, commitment: string) {
  const data = tx?.outputs_data;
  if (
    !Array.isArray(data) ||
    !data.every(
      (v) => typeof v === "string" && /^0x(?:[a-fA-F0-9]{2})*$/.test(v),
    ) ||
    ("outputs" in tx &&
      (!Array.isArray(tx.outputs) || tx.outputs.length !== data.length))
  )
    throw new ContinuityError("Invalid CKB transaction outputs_data.");
  const index = data.findIndex((v) => v.toLowerCase() === "0x" + commitment);
  if (index < 0)
    throw new ContinuityError(
      "No exact checkpoint commitment in CKB outputs_data.",
    );
  return index;
}

export async function verifyTransaction(
  hash: string,
  commitment: string,
  url?: string,
) {
  const digest = /^0x[a-f0-9]{64}$/;
  if (!digest.test(hash)) throw new ContinuityError("Invalid --ckb-tx hash.");
  if (url && (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)))
    throw new ContinuityError("Provide an HTTP(S) --ckb-rpc URL.");
  await confirm(
    async (read) => {
      if ((await read("get_block_hash", ["0x0"])) !== testnet)
        throw new ContinuityError("Wrong CKB testnet genesis.");
      const { transaction, tx_status } = await read("get_transaction", [hash]);
      if (
        tx_status?.status !== "committed" ||
        transaction?.hash !== hash ||
        !Array.isArray(transaction.outputs)
      )
        throw new ContinuityError(
          "Requested transaction is not committed or malformed.",
        );
      const index = outputIndex(transaction, commitment);
      const block = tx_status.block_hash;
      if (typeof block !== "string" || !digest.test(block))
        throw new ContinuityError("Invalid committed block hash.");
      const header = await read("get_header", [block]);
      const uint = /^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/;
      const { number, timestamp } = header;
      if (
        header.hash !== block ||
        typeof number !== "string" ||
        !uint.test(number) ||
        typeof timestamp !== "string" ||
        !uint.test(timestamp) ||
        Number(timestamp) > 8.64e15 ||
        (tx_status.block_number != null && tx_status.block_number !== number) ||
        (await read("get_block_hash", [number])) !== block
      )
        throw new ContinuityError("Invalid or non-canonical CKB block header.");
      return [
        "CKB testnet ·",
        hash,
        "· outputs_data[" + index + "] matches · committed block",
        BigInt(number).toString(),
        block,
        "·",
        new Date(Number(timestamp)).toISOString(),
      ].join(" ");
    },
    url ? [url] : defaults,
  );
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
  try {
    await online(archive);
    console.log(
      "Public simulated story · signatures, receipts, head and commitment verified",
    );
    await online(archive.mock);
  } catch (error) {
    console.error(
      error instanceof ContinuityError
        ? error.message
        : "CKB anchor verification failed.",
    );
    process.exitCode = 1;
  }
}
