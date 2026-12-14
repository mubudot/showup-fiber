import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { Engine, hour } from "../engine.ts";
import { app } from "../server.ts";
import { simulator } from "./simulator.ts";

export async function sandbox(port: number, latency = 100) {
  if (process.env.SHOWUP_ORIGIN !== undefined)
    throw Error("Unset SHOWUP_ORIGIN for the local sandbox.");
  const dir = mkdtempSync(tmpdir() + "/showup-sandbox-");
  const engine = new Engine(dir, simulator(latency));
  // Only this disposable server can move an event. Keep wall clocks and
  // other events unchanged. Closing still uses the normal owner action.
  const server = app(engine, undefined, (id, auth) => {
    const e = engine.event(id, auth);
    // Keep a strict start boundary after every already admitted seat.
    const last = engine.db
      .prepare("SELECT MAX(locked) AS latest FROM tickets WHERE event=?")
      .get(id)!;
    if (engine.now() <= Number(last.latest))
      throw Error("A seat just locked. Try advancing again.");
    const now = engine.now();
    if (!e.closed && now < e.end)
      engine.db
        .prepare("UPDATE events SET start=?,end=?,auto_close=? WHERE id=?")
        .run(Math.min(e.start, now), now, e.auto_close ? now + hour : null, id);
    return engine.event(id);
  });
  server.drained.then(() => rmSync(dir, { recursive: true, force: true }));
  try {
    const start = Date.now() + 12 * hour;
    const { id, door, owner } = engine.create({
      title: "Fiber Builders Night",
      venue: "Studio 3, Taipei",
      fund: "Workshop fund",
      start,
      end: start + hour,
      capacity: 6,
      deposit: 1,
    });
    const paths: Record<string, string> = {
      Dashboard: "manage/" + id + "/" + owner,
      Door: "door/" + id + "/" + door,
      RSVP: "event/" + id,
      Nodes: "nodes",
    };
    for (const name of ["Comet", "Alice", "Bob", "Nova"]) {
      const { ticket } = engine.register(id, name);
      paths[name] = "ticket/" + ticket;
      if (name === "Nova") continue;
      await engine.confirm(ticket);
      await engine.pay(ticket, name === "Bob" ? "bob" : "alice");
      await engine.sweep();
      if (name === "Comet") {
        engine.check(id, door, engine.ticket(ticket).qr);
        await engine.sweep();
      }
    }
    const minimum = engine.create({
      title: "Minimum of three",
      venue: "Studio 3, Taipei",
      fund: "Workshop fund",
      start,
      end: start + hour,
      capacity: 6,
      quorum: 3,
      deposit: 1,
    });
    for (const wallet of ["alice", "bob"]) {
      const { ticket } = engine.register(
        minimum.id,
        wallet === "alice" ? "Luna" : "Orbit",
      );
      await engine.confirm(ticket);
      await engine.pay(ticket, wallet);
      await engine.sweep();
    }
    paths["Minimum dashboard"] = "manage/" + minimum.id + "/" + minimum.owner;
    paths["Minimum door"] = "door/" + minimum.id + "/" + minimum.door;
    paths["Minimum RSVP"] = "event/" + minimum.id;
    server.listen(port, "localhost");
    await once(server, "listening");
    return { server, paths, engine, id, owner, door, minimum };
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
