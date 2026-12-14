import { hour, type Engine } from "../engine.ts";

// Used only by the two disposable simulated sandboxes.
export function advanceEvent(engine: Engine, id: string, auth: string) {
  const e = engine.event(id, auth);
  // Keep a strict start boundary after every already admitted seat.
  const last = engine.db
    .prepare("SELECT MAX(locked) AS latest FROM tickets WHERE event=?")
    .get(id)!;
  const now = Math.max(engine.now(), Number(last.latest) + 1);
  if (!e.closed && now < e.end)
    engine.db
      .prepare("UPDATE events SET start=?,end=?,auto_close=? WHERE id=?")
      .run(Math.min(e.start, now), now, e.auto_close ? now + hour : null, id);
  return engine.event(id);
}

export async function workshops(engine: Engine) {
  const start = Date.now() + 12 * hour;
  const { id, door, owner } = engine.create({
    title: "Fiber Builders Night",
    timeZone: "Asia/Taipei",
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
    timeZone: "Asia/Taipei",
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
  async function stableWorkshop(quorum: number) {
    const event = engine.create({
      title: quorum
        ? "Stable minimum (simulated)"
        : "Stable deposit (simulated)",
      asset: "tUSD",
      deposit: 5,
      timeZone: "Asia/Taipei",
      venue: "Studio 3, Taipei",
      fund: "Workshop fund",
      capacity: 6,
      quorum,
      start,
      end: start + hour,
    });
    for (const wallet of ["alice", "bob"] as const) {
      const alias = wallet === "alice" ? "Alice" : "Bob";
      const { ticket } = engine.register(event.id, alias);
      if (!quorum) paths["tUSD " + alias] = "ticket/" + ticket;
      await engine.confirm(ticket);
      await engine.pay(ticket, wallet);
      await engine.sweep();
    }
    paths[quorum ? "tUSD minimum" : "tUSD demo"] =
      "manage/" + event.id + "/" + event.owner;
    return event;
  }
  const stable = await stableWorkshop(0);
  paths["tUSD Door"] = "door/" + stable.id + "/" + stable.door;
  paths["tUSD RSVP"] = "event/" + stable.id;
  const stableMinimum = await stableWorkshop(3);
  return { paths, id, owner, door, minimum, stable, stableMinimum };
}
