// Run locally as the service user, with the web service stopped.
import { execFileSync } from "node:child_process";
import { rpc } from "../fiber.ts";
import { liveConfig } from "./start.ts";
import { PublicRuns } from "./run.ts";

async function main() {
  const args = process.argv.slice(2);
  const recancel = args.includes("--recancel");
  if (recancel) args.splice(args.indexOf("--recancel"), 1);
  const [hash] = args;
  if (args.length !== 1 || !/^0x[0-9a-f]{64}$/.test(hash))
    throw Error(
      "Usage: node live/resolve.ts <full deposit payment hash> [--recancel]",
    );
  const state = execFileSync(
    "systemctl",
    ["show", "showup-live.service", "--property=LoadState,ActiveState"],
    { encoding: "utf8", timeout: 5000 },
  )
    .trim()
    .split("\n");
  if (
    !state.includes("LoadState=loaded") ||
    !state.includes("ActiveState=inactive")
  )
    throw Error("Stop showup-live.service first.");
  const { dir } = liveConfig();
  const runs = new PublicRuns(dir, rpc, Date.now, true);
  try {
    const outcome = await runs.resolve(hash, recancel);
    console.log(hash, outcome);
    if (outcome === "returnDue")
      console.log(
        "Restart the service to verify and dispatch the pending return.",
      );
  } finally {
    await runs.close();
  }
}

main().catch((error) => {
  console.error("Resolution refused.", error.message);
  process.exitCode = 1;
});
