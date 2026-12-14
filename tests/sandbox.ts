import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { advanceEvent, workshops } from "./workshops.ts";
import { Engine } from "../engine.ts";
import { app } from "../server.ts";
import { simulator } from "./simulator.ts";

export async function sandbox(port: number, latency = 100) {
  if (process.env.SHOWUP_ORIGIN !== undefined)
    throw Error("Unset SHOWUP_ORIGIN for the local sandbox.");
  const dir = mkdtempSync(tmpdir() + "/showup-sandbox-");
  const engine = new Engine(dir, simulator(latency));
  let seeded: Awaited<ReturnType<typeof workshops>>;
  const server = app(
    engine,
    undefined,
    (id, auth) => advanceEvent(engine, id, auth),
    () => ({
      ...seeded.paths,
      "tUSD Door":
        "door/" +
        seeded.stable.id +
        "/" +
        engine.roster(seeded.stable.id, seeded.stable.owner, true).door,
      Door:
        "door/" +
        seeded.id +
        "/" +
        engine.roster(seeded.id, seeded.owner, true).door,
    }),
  );
  server.drained.then(() => rmSync(dir, { recursive: true, force: true }));
  try {
    seeded = await workshops(engine);
    server.listen(port, "localhost");
    await once(server, "listening");
    return { server, engine, ...seeded };
  } catch (error) {
    server.close();
    await server.drained;
    throw error;
  }
}

if (import.meta.main) {
  if (process.env.SHOWUP_MOCK_FIBER !== "1")
    throw Error("Use npm run demo:sandbox for simulated Fiber.");
  process.umask(0o077);
  const port = Number(process.env.PORT || 4173);
  const { server, paths } = await sandbox(port);
  console.log("Simulated Fiber · local only · Ctrl+C to discard");
  for (const [label, path] of Object.entries(paths))
    console.log(label, "http://localhost:" + port + "/#" + path);
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => server.close());
}
