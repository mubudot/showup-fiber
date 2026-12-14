const ports = { hub: 18227, alice: 28227, bob: 38227 };
export type NodeName = keyof typeof ports;
export type Wallet = Exclude<NodeName, "hub">;
export type Rpc = (
  node: NodeName,
  method: string,
  params?: Record<string, unknown>,
) => Promise<any>;
export const ckb = 100_000_000;
export const hex = (value: number) => "0x" + value.toString(16);
export const history: {
  at: number;
  node: NodeName;
  method: string;
  ok: boolean;
  ms: number;
}[] = [];
const testnet =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
export class MissingInvoice extends Error {}

async function call(
  node: NodeName,
  method: string,
  params?: Record<string, unknown>,
) {
  const response = await fetch("http://localhost:" + ports[node], {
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
  const { result, error } = await response.json();
  if (error) {
    if (method === "get_invoice" && error.message === "invoice not found")
      throw new MissingInvoice();
    if (
      method === "get_payment" &&
      error.message.includes("Payment session not found")
    )
      return { status: "Unknown" };
    throw new Error("Fiber rejected " + method);
  }
  return result;
}

export const rpc: Rpc = async (node, method, params) => {
  const start = Date.now();
  let ok = false;
  try {
    const info = await call(node, "node_info");
    if (info.version !== "0.10.1" || info.chain_hash !== testnet)
      throw new Error("Check testnet node version");
    const result =
      method === "node_info" ? info : await call(node, method, params);
    ok = true;
    return result;
  } finally {
    if (
      !["node_info", "list_channels", "get_invoice", "get_payment"].includes(
        method,
      )
    ) {
      history.unshift({ at: start, node, method, ok, ms: Date.now() - start });
      history.splice(12);
    }
  }
};
type Channel = {
  state: { state_name: string };
  local_balance: string;
  offered_tlc_balance: string;
  received_tlc_balance: string;
  remote_balance: string;
  funding_udt_type_script: unknown;
};
export async function panel() {
  const nodes = await Promise.all(
    (Object.keys(ports) as NodeName[]).map(async (node) => {
      try {
        const info = await rpc(node, "node_info");
        const { channels } = await rpc(node, "list_channels", {});
        return {
          node,
          version: info.version as string,
          peers: Number(info.peers_count),
          channels: (channels as Channel[])
            .filter((c) => !c.funding_udt_type_script)
            .map((c) => ({
              state: c.state.state_name,
              local: Number(c.local_balance) / ckb,
              remote: Number(c.remote_balance) / ckb,
              spendable:
                (Number(c.local_balance) - Number(c.offered_tlc_balance)) / ckb,
              incoming: Number(c.received_tlc_balance) / ckb,
            })),
        };
      } catch {
        return { node, channels: [] };
      }
    }),
  );
  return { nodes, history };
}
