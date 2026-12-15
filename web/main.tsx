import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  AudioLines,
  Check,
  CircleHelp,
  Network,
  Plus,
  Ticket,
  Users,
} from "lucide-react";
import {
  api,
  disk,
  useDiskApi,
  go,
  Heading,
  network,
  hour,
  Live,
  Limitations,
  Liquidity,
  Poster,
  useAction,
  type Roster,
  type Event,
  type Ticket as GuestTicket,
} from "./ui.tsx";
import { Verify } from "./verify.tsx";
import { Guide } from "./guide.tsx";
import { Replay } from "./replay.tsx";
import { Events } from "./events.tsx";
import { RSVP, Pass } from "./guest.tsx";
import { Door, Dashboard, Nodes } from "./host.tsx";
import "./style.css";

const hosted = !disk && location.protocol === "https:";
function local(ms: number) {
  return new Date(ms - new Date(ms).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function Create() {
  const [initial] = useState(
    () => Math.ceil((Date.now() + hour) / 900000) * 900000,
  );
  const [draft, set] = useState({
    title: "",
    venue: "",
    start: local(initial),
    end: local(initial + hour),
    asset: "CKB",
    deposit: "1",
    capacity: "30",
    quorum: "0",
    fund: "Community workshop fund",
    window: "24",
    close: "auto",
  });
  const { busy, run, error } = useAction();
  const props = (key: keyof typeof draft) => ({
    required: true,
    value: draft[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      set({ ...draft, [key]: e.target.value }),
  });
  const event = {
    ...draft,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    start: Date.parse(draft.start),
    end: Date.parse(draft.end),
    asset: draft.asset === "tUSD" ? ("tUSD" as const) : ("CKB" as const),
    deposit: Number(draft.deposit),
    capacity: Number(draft.capacity),
    quorum: Number(draft.quorum),
    window: Number(draft.window),
    autoClose: draft.close === "auto",
  };
  return (
    <div className="layout create">
      <section>
        <Heading tag="Organiser" title="Create event">
          <p>Free to attend. Guests get their deposit back at check-in.</p>
          {!disk && (
            <a className="sub" href="#events">
              My events in this tab
            </a>
          )}
        </Heading>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const { id, owner } = await api("events", "", event);
              go("manage/" + id + "/" + owner);
            });
          }}
        >
          <fieldset>
            <legend>
              <span>01</span> Event details
            </legend>
            <label>
              Event name
              <input
                {...props("title")}
                maxLength={80}
                placeholder="Fiber Builders Night"
              />
            </label>
            <label>
              Venue or meeting place
              <input
                {...props("venue")}
                maxLength={100}
                placeholder="Studio 3, Taipei"
              />
            </label>
            <div className="pair">
              <label>
                Starts
                <input type="datetime-local" {...props("start")} />
              </label>
              <label>
                Ends
                <input type="datetime-local" {...props("end")} />
              </label>
            </div>
            <small>
              Local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}
            </small>
          </fieldset>
          <fieldset>
            {hosted && (
              <small>
                Capped demo · 5 CKB maximum per ticket. Events must end within
                24 hours.
              </small>
            )}
            <legend>
              <span>02</span> Seat & deposit
            </legend>
            {!hosted && (
              <label>
                Deposit asset
                <select {...props("asset")}>
                  <option value="CKB">CKB</option>
                  <option value="tUSD">
                    {network === "Simulated Fiber"
                      ? "tUSD · simulated only"
                      : "tUSD · testnet xUDT"}
                  </option>
                </select>
              </label>
            )}
            <div className="pair">
              <label>
                Capacity
                <span className="field">
                  <input {...props("capacity")} type="number" min="1" />
                  <Users />
                </span>
              </label>
              <label>
                Deposit per guest
                <span className="field">
                  <input {...props("deposit")} type="number" min="1" />
                  <b>{event.asset}</b>
                </span>
              </label>
            </div>
            <small>
              {event.asset === "tUSD"
                ? network !== "Simulated Fiber"
                  ? "Whole testnet tUSD · six decimals · no fiat value"
                  : "Whole tUSD · six decimals · simulated only, no live UDT or fiat value"
                : Number.isSafeInteger(event.deposit) && event.deposit > 0
                  ? "Whole test CKB · no fiat value"
                  : "Enter a whole CKB amount"}
            </small>
            {!hosted && event.capacity > 0 && event.deposit > 0 && (
              <Liquidity
                key={event.asset}
                asset={event.asset}
                seats={event.capacity}
                deposit={event.deposit}
              />
            )}
            <label>
              Minimum seats to run
              <input
                {...props("quorum")}
                type="number"
                min="0"
                max={draft.capacity}
              />
            </label>
            <small>
              Zero disables the minimum. Otherwise check-in waits until start.
              If too few seats are locked, every hold goes to cancellation and
              the event closes.
            </small>
            <div className="pair">
              <label>
                Confirmation opens
                <select {...props("window")}>
                  {[1, 24, 48, 72].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "hour" : "hours"} before
                    </option>
                  ))}
                </select>
              </label>
              <label>
                No-show fund
                <input {...props("fund")} maxLength={80} />
              </label>
            </div>
            <label>
              Close policy
              <select {...props("close")}>
                <option value="auto">Auto-close 1 hour after end</option>
                <option value="manual">Manual only</option>
              </select>
            </label>
            <small>
              Close from the scheduled end to collect no-shows. After 1 h 45
              min, unresolved holds without a settlement attempt are released.
            </small>
            <small>
              Guests see this fund before they RSVP. The hub holds forfeits for
              manual payout.
            </small>
          </fieldset>
          {error}
          <button className="primary" disabled={busy}>
            Create event <ArrowRight />
          </button>
        </form>
      </section>
      <aside>
        <div className="line preview mono">
          <span>
            <Ticket /> TICKET PREVIEW
          </span>
          <span>{event.capacity} SEATS</span>
        </div>
        <Poster
          e={{
            ...event,
            title: draft.title || "Fiber Builders Night",
            venue: draft.venue || "Studio 3, Taipei",
          }}
        />
        <details>
          <summary>
            <CircleHelp /> How deposits work
          </summary>
          <p>
            RSVP is free. Guests lock {event.asset} within {event.window} hours
            of the event. A door scan releases it. Close after the event ends to
            collect deposits from no-shows for {event.fund || "your fund"}.
          </p>
        </details>
      </aside>
    </div>
  );
}
function Page({
  route,
  onTicket,
}: {
  route: string;
  onTicket?: (path: string) => void;
}) {
  const [page, id, key] = route.split("?")[0].split("/");
  if (page === "verify") return <Verify />;
  if (page === "events" && !disk) return <Events />;
  if (page === "nodes") return <Nodes />;
  if (page === "event")
    return (
      <Live<Event> path={"events/" + id}>
        {(e) => <RSVP e={e} onTicket={onTicket} />}
      </Live>
    );
  if (page === "ticket")
    return (
      <Live<GuestTicket> path="ticket" auth={id} delay={750}>
        {(t, refresh) => <Pass t={t} auth={id} refresh={refresh} />}
      </Live>
    );
  if (page === "door") return <Door id={id} auth={key ?? ""} />;
  if (page === "manage")
    return (
      <Live<Roster> path={"events/" + id + "/manage"} auth={key} delay={800}>
        {(data, refresh) => (
          <Dashboard data={data} auth={key} refresh={refresh} />
        )}
      </Live>
    );
  return <Create />;
}
function App({ roles: seeded }: { roles?: Record<string, string> }) {
  // Keep the latest guest link in this tab, alongside the seeded role links.
  const [tickets, setTickets] = useState<Record<string, string>>({});
  const roles: Record<string, string> | undefined = seeded && {
    ...seeded,
    ...tickets,
  };
  const [route, set] = useState(location.hash.slice(1));
  const stable =
    roles &&
    Object.keys(roles).some(
      (k) => k.startsWith("tUSD ") && roles[k] === route.split("?")[0],
    );
  function rememberTicket(path: string) {
    const role = stable ? "tUSD ticket" : "My ticket";
    setTickets((prev) => ({ ...prev, [role]: path }));
  }
  const verifying = route.split(/[/?]/)[0] === "verify";
  const replay = roles && route.split("?")[0].split("/")[0] === "replay";
  useEffect(() => {
    const update = () => {
      set(location.hash.slice(1));
      window.scrollTo(0, 0);
      document.querySelector("main")?.focus();
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return (
    <>
      <header>
        <nav>
          <a className="brand" href="#">
            <span>
              <Check strokeWidth={3.5} />
            </span>
            ShowUp
          </a>
          <span className="net">
            <i />
            {verifying ? (
              "Offline verification"
            ) : replay ? (
              "Archived testnet"
            ) : network === "Simulated Fiber" ? (
              <span className="demo-label">
                <b>Testnet demo</b>
                <span>{network}</span>
              </span>
            ) : (
              network
            )}
          </span>
          {route && (
            <a href="#" aria-label="Create event">
              <Plus />
              <span className="wide">Create event</span>
            </a>
          )}
          {!hosted && !roles && (
            <a href="#nodes" className="node">
              <Network />
              Node panel
            </a>
          )}
          {disk && <small>Reload to reset</small>}
        </nav>
        {roles && (
          <div className="roles" aria-label="Demo roles" role="navigation">
            <a
              className="replay-link"
              href="#replay"
              aria-current={replay ? "page" : undefined}
            >
              Testnet replay
            </a>
            <a href="#verify" aria-current={verifying ? "page" : undefined}>
              Verify a ledger
            </a>
            {(stable
              ? [
                  "Dashboard",
                  "tUSD demo",
                  "tUSD Door",
                  "tUSD Alice",
                  "tUSD Bob",
                  "tUSD RSVP",
                  "tUSD minimum",
                  "tUSD ticket",
                  "Nodes",
                ]
              : [
                  "Dashboard",
                  "tUSD demo",
                  "Door",
                  "Alice",
                  "Bob",
                  "Nova",
                  "RSVP",
                  "Nodes",
                  "Minimum dashboard",
                  "My ticket",
                  "My event",
                ]
            ).map(
              (name) =>
                roles[name] && (
                  <a
                    key={name}
                    href={"#" + roles[name]}
                    aria-current={route === roles[name] ? "page" : undefined}
                  >
                    {name}
                  </a>
                ),
            )}
          </div>
        )}
        {roles?.Dashboard &&
          roles.Door &&
          !replay &&
          !verifying &&
          network === "Simulated Fiber" && (
            <Guide
              key={stable ? "stable" : "native"}
              roles={
                stable
                  ? { Dashboard: roles["tUSD demo"], Door: roles["tUSD Door"] }
                  : roles
              }
              stable={!!stable}
              route={route}
            />
          )}
      </header>
      <main tabIndex={-1}>
        {replay ? (
          <Replay />
        ) : (
          <Page
            route={route}
            key={route}
            onTicket={roles ? rememberTicket : undefined}
          />
        )}
      </main>
      <footer>
        <span>
          <AudioLines /> Powered by Fiber
        </span>{" "}
        {!roles && <a href="#verify">Verify a ledger</a>}
        {verifying && <span>Files stay on this device</span>}
        {replay && <span>Read only</span>}
        <Limitations />
      </footer>
    </>
  );
}
export function mount(
  roles?: Record<string, string>,
  call?: Parameters<typeof useDiskApi>[0],
) {
  if (call) useDiskApi(call);
  const root = createRoot(document.getElementById("root")!);
  const render = () => root.render(<App roles={roles} />);
  render();
  return render;
}
if (!disk) {
  const { roles } = document.documentElement.dataset;
  if (!hosted && network === "Simulated Fiber" && roles) {
    const paths = JSON.parse(atob(roles));
    const render = mount(paths);
    window.addEventListener("sandbox-rotation", (event) => {
      const { id, door } = (event as CustomEvent).detail;
      for (const role of ["Door", "tUSD Door"])
        if (paths[role]?.startsWith("door/" + id + "/")) {
          paths[role] = "door/" + id + "/" + door;
          render();
        }
    });
  } else mount();
}
