import { createHash, randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import {
  ckb,
  hex,
  MissingInvoice,
  tracked,
  type NodeName,
  type Wallet,
} from "../fiber.ts";
import { hour } from "../engine.ts";

type Hold = {
  invoice_address: string;
  status: "Open" | "Received" | "Cancelled" | "Paid";
  amount: number;
  delta: number;
  expiry: number;
  wallet?: Wallet;
  receipt?: string;
  fee: number;
};

// No network fallback. Every instance starts with independent channel balances.
export function simulator(latency = 100, now = Date.now) {
  const payoutSeed = randomBytes(32);
  const payouts = new Map<string, string>();
  const holds = new Map<string, Hold>();
  const peers = { hub: ["alice", "bottle"], alice: ["hub"], bob: ["bottle"] };
  function channel(node: NodeName, pubkey: string) {
    const payer =
      node === "hub" ? (pubkey === "alice" ? "alice" : "bob") : node;
    const incoming = node === "hub";
    let local = 500 * ckb,
      pending = 0;
    const pending_tlcs = [];
    for (const [payment_hash, h] of holds) {
      if (h.wallet !== payer) continue;
      const value = incoming ? h.amount : h.amount + h.fee;
      if (h.status === "Paid") local += incoming ? value : -value;
      if (h.status !== "Received") continue;
      pending += value;
      pending_tlcs.push({
        payment_hash,
        expiry: hex(h.expiry + (!incoming && payer === "bob" ? 4 * hour : 0)),
        status: { [incoming ? "Inbound" : "Outbound"]: "Committed" },
      });
    }
    return {
      pubkey,
      channel_id: node + "-" + pubkey,
      state: { state_name: "ChannelReady" },
      local_balance: hex(local),
      remote_balance: hex(1000 * ckb - local),
      offered_tlc_balance: hex(incoming ? 0 : pending),
      received_tlc_balance: hex(incoming ? pending : 0),
      pending_tlcs,
    };
  }
  return Object.assign(
    tracked(async (node, method, p = {}) => {
      const links = peers[node];
      if (method === "node_info")
        return { pubkey: node, version: "0.10.1", peers_count: links.length };
      if (method === "list_peers")
        return { peers: links.map((pubkey) => ({ pubkey })) };
      if (method === "list_channels")
        return { channels: links.map((peer) => channel(node, peer)) };
      if (
        latency &&
        ["send_payment", "settle_invoice", "cancel_invoice"].includes(method)
      )
        await sleep(latency * (node === "bob" ? 3 : 1));
      const hash = String(p.payment_hash);
      if (method === "send_payment" && node !== "hub") {
        const hold = Array.from(holds.values()).find(
          (h) => h.invoice_address === p.invoice,
        );
        if (hold?.status !== "Open") throw Error("Invoice unavailable.");
        const fee = node === "bob" ? ckb / 1000 : 0;
        const c = channel(node, links[0]);
        if (
          Number(c.local_balance) - Number(c.offered_tlc_balance) <
          hold.amount + fee
        )
          throw Error("Insufficient balance.");
        const expiry = now() + hold.delta + 4 * hour;
        Object.assign(hold, { status: "Received", wallet: node, fee, expiry });
        return { status: "Inflight" };
      }
      // Synthetic evidence of a separately paid invoice, never a hub send.
      if (node === "hub" && method === "parse_invoice") {
        const match = /^simulated-payout-([\w-]{32})-([1-9]\d*)$/.exec(
          String(p.invoice),
        );
        if (!match) throw Error("Unknown simulated invoice.");
        const proof = createHash("sha256")
            .update(payoutSeed)
            .update(match[0])
            .digest(),
          payment_hash =
            "0x" + createHash("sha256").update(proof).digest("hex");
        payouts.set(payment_hash, "0x" + proof.toString("hex"));
        return {
          invoice: {
            currency: "Fibt",
            signature: "simulated",
            amount: hex(Number(match[2]) * ckb),
            data: { payment_hash, attrs: [{ hash_algorithm: "sha256" }] },
          },
        };
      }
      if (node === "hub" && method === "get_payment" && payouts.has(hash)) {
        return {
          payment_hash: hash,
          status: "Success",
          fee: hex(0),
          payment_preimage: payouts.get(hash),
        };
      }
      const h = holds.get(hash);
      if (method === "get_payment") {
        if (!h || h.wallet !== node) return { status: "Unknown" };
        return {
          payment_hash: hash,
          payment_preimage: h.receipt,
          status:
            h.status === "Paid"
              ? "Success"
              : h.status === "Cancelled"
                ? "Failed"
                : "Inflight",
          fee: hex(h.status === "Cancelled" ? 0 : h.fee),
        };
      }
      if (node !== "hub") throw Error("Unsupported payer operation.");
      if (method === "new_invoice" && !h) {
        const invoice_address = "simulated-" + hash;
        holds.set(hash, {
          invoice_address,
          status: "Open",
          amount: Number(p.amount),
          delta: Number(p.final_expiry_delta),
          expiry: 0,
          fee: 0,
        });
        return { invoice_address };
      }
      if (!h) throw new MissingInvoice();
      if (method === "cancel_invoice" && h.status !== "Paid")
        h.status = "Cancelled";
      else if (method === "settle_invoice" && h.status === "Received") {
        const secret = Buffer.from(String(p.payment_preimage).slice(2), "hex");
        if ("0x" + createHash("sha256").update(secret).digest("hex") !== hash)
          throw Error("Wrong preimage.");
        h.status = "Paid";
        h.receipt = String(p.payment_preimage);
      } else if (method !== "get_invoice")
        throw Error("Unsupported invoice operation.");
      return { status: h.status, invoice_address: h.invoice_address };
    }),
    { simulated: true },
  );
}
