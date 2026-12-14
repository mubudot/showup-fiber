import { Engine } from "../engine.ts";
import { dispatch } from "../dispatch.ts";
import { simulator } from "../tests/simulator.ts";
import { workshops, advanceEvent } from "../tests/workshops.ts";
import { initDatabase } from "./disk-runtime.ts";
import { mount } from "./main.tsx";

declare const embeddedSQLite: string;
async function start() {
  await initDatabase(
    Uint8Array.from(atob(embeddedSQLite), (c) => c.charCodeAt(0)).buffer,
  );
  const engine = new Engine("", simulator(65));
  const { paths, id, stable } = await workshops(engine);
  await engine.collectReceipts();
  // A reload starts an unrelated event and invalidates all old role links.
  if (!["#replay", "#verify"].includes(location.hash.split(/[/?]/)[0]))
    history.replaceState(null, "", "#" + paths.Dashboard);
  const advance = (id: string, key: string) => advanceEvent(engine, id, key);
  let running: Promise<void> | undefined;
  function sweep() {
    return (running ??= engine
      .sweep()
      .then(() => engine.collectReceipts())
      .finally(() => {
        running = undefined;
      }));
  }
  setInterval(() => void sweep(), 600);
  const refreshRoles: () => void = mount(paths, async (path, key, body) => {
    const data: any = await dispatch(
      engine,
      "/api/" + path,
      key,
      body,
      advance,
    );
    if (body) {
      await sweep();
      if (path === "events/" + id + "/door/rotate") {
        paths.Door = "door/" + id + "/" + data.door;
        refreshRoles();
      }
      if (path === "events/" + stable.id + "/door/rotate") {
        paths["tUSD Door"] = "door/" + stable.id + "/" + data.door;
        refreshRoles();
      }
      if (path.endsWith("/rsvp"))
        paths[
          path === "events/" + stable.id + "/rsvp" ? "tUSD ticket" : "My ticket"
        ] = "ticket/" + data.ticket;
      if (path === "events")
        paths["My event"] = "manage/" + data.id + "/" + data.owner;
    }
    return data;
  });
}
start().catch((err) => {
  document.getElementById("root")!.textContent =
    "Could not start the simulated sandbox. Open this file in a current browser with JavaScript and WebAssembly enabled.";
  console.error(err);
});
