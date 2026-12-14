// Real, local testnet only. One Bob payment settles on a successful run.
import { rpc } from "../fiber.ts";
import { walkthrough } from "./walkthrough.ts";

if (process.env.SHOWUP_MOCK_FIBER === "1")
  throw Error("E2E requires real nodes.");
await walkthrough(rpc);
