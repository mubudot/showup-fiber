import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { rpc } from "../fiber.ts";
import { PublicRuns } from "./run.ts";
import { publicServer } from "./http.ts";
import { httpsOrigin, withLive } from "./page.ts";

export function startPublic() {
  const env = process.env;
  const origin = httpsOrigin(env.SHOWUP_ORIGIN),
    pages = httpsOrigin(env.SHOWUP_PAGES_ORIGIN);
  const { dir, local } = liveConfig();
  const html = withLive(readFileSync("dist/showup.html", "utf8"), origin);
  const server = publicServer(new PublicRuns(dir, rpc), origin, pages, html);
  server.listen(Number(env.PORT ?? 4173), local);
  for (const sig of ["SIGTERM", "SIGINT"])
    process.once(sig, () => server.close());
}

export function liveConfig() {
  const env = process.env;
  const dir = env.SHOWUP_DATA;
  if (!dir || !isAbsolute(dir) || env.SHOWUP_MOCK_FIBER !== undefined)
    throw Error(
      "Set an absolute public data directory and unset the simulator.",
    );
  const local = [127, 0, 0, 1].join(".");
  for (const [i, name] of ["HUB", "ALICE", "BOB"].entries()) {
    const key = "FIBER_" + name + "_URL";
    if (env[key] !== undefined) throw Error("Live RPC endpoints are fixed.");
    env[key] = "http://" + local + ":" + String(i + 1) + "8227";
  }
  return { dir, local };
}
