// Read-only check of the archived testnet commitment. Never accepts a wallet.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import record from "../docs/anchor.json" with { type: "json" };

type Read = (method: string, params: string[]) => Promise<any>;
export async function checkAnchor(read: Read) {
  const { event, sequence, head, commitment } = record;
  const hash = createHash("sha256")
    .update(`showup:anchor:v1:${event}:${sequence}:${head}`)
    .digest("hex");
  assert.equal("0x" + hash, commitment);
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
  assert.equal(tx.outputs_data[record.outputIndex], commitment);
}

if (import.meta.main) {
  for (const endpoint of [
    "https://testnet.ckbapp.dev/",
    "https://testnet.ckb.dev/",
  ]) {
    await checkAnchor(async (method, params) => {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(20000),
      });
      assert.ok(r.ok, endpoint + " returned " + r.status);
      const data = await r.json();
      assert.ok(data.result, endpoint + " missing " + method + " result");
      return data.result;
    });
    console.log(
      endpoint,
      "· testnet block",
      record.block,
      "· output",
      record.outputIndex,
      "matches",
      record.commitment,
    );
  }
}
