import { setTimeout as sleep } from "node:timers/promises";
import { rpc } from "../fiber.ts";
import { simulator } from "./simulator.ts";
import { walkthrough } from "./walkthrough.ts";

try {
  const mock = process.argv.includes("--mock");
  if (mock !== (process.env.SHOWUP_MOCK_FIBER === "1"))
    throw Error(
      "Use npm run demo:mock for simulation. Unset SHOWUP_MOCK_FIBER for testnet.",
    );
  process.umask(0o077);
  console.log(
    mock
      ? "Simulated Fiber · local only"
      : "Fiber testnet · Bob will spend 1 test CKB plus routing fees.",
  );
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  await walkthrough(mock ? simulator() : rpc, {
    demo: true,
    wait: (ms) => sleep(ms, undefined, { signal: controller.signal }),
    keep: process.argv.includes("--keep"),
  });
} catch (error) {
  console.error("Demo stopped · " + (error as Error).message.split("\n")[0]);
  process.exitCode = 1;
}
