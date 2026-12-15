import { assets, matches, formatUnits } from "./assets.ts";
const ports = { hub: 18227, alice: 28227, bob: 38227 };
export type NodeName = keyof typeof ports;
export type Wallet = Exclude<NodeName, "hub">;
export type Rpc = (
  node: NodeName,
  method: string,
  params?: Record<string, unknown>,
) => Promise<any>;
export const ckb = 100_000_000;
export const hex = (value: number | bigint) => "0x" + value.toString(16);
export const history: {
  at: number;
  node: NodeName;
  method: string;
  ok: boolean;
  ms: number;
}[] = [];
export const testnet =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
export class MissingInvoice extends Error {}
export class FiberError extends Error {}
// fnn 0.10.1 formats a missing payment with the queried Hash256.
export function missingSession(message: unknown, hash: unknown) {
  return (
    typeof hash === "string" &&
    /^0x[0-9a-f]{64}$/.test(hash) &&
    typeof message === "string" &&
    (/^payment session not found$/i.test(message) ||
      message ===
        "InvalidParameter: Payment session not found: Hash256(" + hash + ")")
  );
}
// Only expose known diagnostics. RPC errors can embed node addresses or invoices.
export function paymentError(value: unknown) {
  const message = String(value);
  if (/0\.10\.x testnet/.test(message))
    return "Expected a Fiber 0.10.x testnet node.";
  if (/no path|no route|route not found|pathfind/i.test(message))
    return "No path found.";
  if (/insufficient|not enough|balance|liquidity/i.test(message))
    return "Insufficient channel balance.";
  if (/tlc_expiry_limit|expir(y|ed)/i.test(message))
    return "Payment exceeds the route expiry limit or has expired.";
  if (/offline|fetch failed|connect|timeout|timed out/i.test(message))
    return "Node unavailable or timed out.";
  if (/fee/i.test(message)) return "Routing fee limit exceeded.";
  return "Fiber rejected the payment.";
}
const cache = new Map<NodeName, { until: number; info: Promise<any> }>();
function verified(node: NodeName) {
  const cached = cache.get(node);
  if (cached && cached.until > Date.now()) return cached.info;
  const info = call(node, "node_info").then((info) => {
    if (!/^0\.10\.\d+$/.test(info?.version) || info.chain_hash !== testnet)
      throw new FiberError("Expected a Fiber 0.10.x testnet node.");
    return info;
  });
  cache.set(node, { until: Date.now() + 30_000, info });
  return info;
}

async function call(
  node: NodeName,
  method: string,
  params?: Record<string, unknown>,
) {
  const endpoint =
    process.env["FIBER_" + node.toUpperCase() + "_URL"] ??
    "http://localhost:" + ports[node];
  const response = await fetch(endpoint, {
    redirect: "error",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: params ? [params] : [],
    }),
  });
  if (!response.ok) throw new FiberError("Fiber node offline.");
  const { result, error } = await response.json();
  if (error) {
    // v0.10.1 uses the same generic server code for both missing records
    // and other rejections. Never infer absence from the code alone.
    if (
      error.code === -32000 &&
      method === "get_invoice" &&
      error.message === "invoice not found"
    )
      throw new MissingInvoice();
    if (
      error.code === -32000 &&
      method === "get_payment" &&
      missingSession(error.message, params?.payment_hash)
    )
      return { status: "Unknown" };
    throw new FiberError(
      method === "send_payment"
        ? paymentError(error.message)
        : "Fiber rejected " + method,
    );
  }
  // Only the specific missing-session error above represents absence.
  if (method === "get_payment" && result?.status === "Unknown")
    throw new FiberError("Unexpected payment status.");
  return result;
}

export function tracked(call: Rpc): Rpc {
  return async (node, method, params) => {
    const start = Date.now();
    let ok = false;
    try {
      const result = await call(node, method, params);
      ok = true;
      return result;
    } finally {
      if (
        ![
          "list_peers",
          "node_info",
          "list_channels",
          "get_invoice",
          "get_payment",
        ].includes(method)
      ) {
        history.unshift({
          at: start,
          node,
          method,
          ok,
          ms: Date.now() - start,
        });
        history.splice(12);
      }
    }
  };
}
export const rpc: Rpc = /* @__PURE__ */ Object.assign(
  /* @__PURE__ */ tracked(async (node, method, params) => {
    try {
      const info = await verified(node);
      return method === "node_info" ? info : await call(node, method, params);
    } catch (err) {
      if (!(err instanceof MissingInvoice)) cache.delete(node);
      throw err;
    }
  }),
  { verifiedTestnet: true },
);
export type Channel = {
  channel_id: string;
  pubkey: string;
  pending_tlcs: {
    payment_hash: string;
    expiry: string;
    status?: { Outbound?: string; Inbound?: string };
  }[];
  state: { state_name: string };
  local_balance: string;
  offered_tlc_balance: string;
  received_tlc_balance: string;
  remote_balance: string;
  funding_udt_type_script: unknown;
};
export async function panel(transport: Rpc) {
  const live =
    "verifiedTestnet" in transport && transport.verifiedTestnet === true;
  const nodes = await Promise.all(
    (Object.keys(ports) as NodeName[]).map(async (node) => {
      try {
        const info = await transport(node, "node_info");
        const { channels } = await transport(node, "list_channels", {});
        return {
          node,
          version: info.version as string,
          peers: Number(info.peers_count),
          channels: (channels as Channel[]).flatMap((c) => {
            const asset = assets.find((a) =>
              matches(a, c.funding_udt_type_script, live),
            );
            if (
              !asset ||
              (asset === "tUSD" &&
                !live &&
                !("simulated" in transport && transport.simulated === true))
            )
              return [];
            const value = (n: bigint) =>
              asset === "CKB" ? Number(n) / ckb : formatUnits(n, asset);
            const local = BigInt(c.local_balance),
              offered = BigInt(c.offered_tlc_balance);
            return [
              {
                asset,
                state: c.state.state_name,
                local: value(local),
                remote: value(BigInt(c.remote_balance)),
                spendable: value(local - offered),
                incoming: value(BigInt(c.received_tlc_balance)),
                outgoing: value(offered),
              },
            ];
          }),
        };
      } catch {
        return { node, channels: [] };
      }
    }),
  );
  return { nodes, history };
}
