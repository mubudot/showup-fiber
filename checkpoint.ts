import type { Engine, Payout } from "./engine.ts";
import { script } from "./assets.ts";
type Row = ReturnType<Engine["ledger"]>[number];
export function checkpoints(
  publicKey: string,
  sign: (message: string) => string,
) {
  function signed<T>(payload: T) {
    return { payload, publicKey, signature: sign(JSON.stringify(payload)) };
  }
  return {
    publicKey,
    head(
      event: string,
      rows: Row[],
      meta: {
        seq: number;
        prev: string | null;
        generated_at: number;
        closed: number | null;
        asset?: "tUSD";
        liveUdt?: boolean;
        deposit: number;
        fund: string;
        simulated: boolean;
        payout: Payout | null;
      },
    ) {
      return signed({
        ...(meta.asset === "tUSD"
          ? {
              version: 4 as const,
              asset: "tUSD" as const,
              decimals: 6 as const,
              udt_script: script("tUSD", meta.liveUdt)!,
            }
          : { version: 3 as const }),
        event,
        seq: meta.seq,
        prev: meta.prev,
        generated_at: meta.generated_at,
        closed: meta.closed,
        deposit: meta.deposit,
        fund: meta.fund,
        simulated: meta.simulated,
        payout: meta.payout,
        rows,
      });
    },
    snapshot(
      event: string,
      rows: (Omit<Row, "timeline"> & Partial<Pick<Row, "timeline">>)[],
      meta?: { generated_at: number; closed: number | null },
    ) {
      // Fixed field order, sorted rows and no optional formatting.
      const payload = meta
        ? {
            version: 2 as const,
            event,
            generated_at: meta.generated_at,
            closed: meta.closed,
            rows,
          }
        : { version: 1 as const, event, rows };
      return signed(payload);
    },
  };
}
