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
  networkLabel,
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
import { applyDocumentLang, en, roleLabel, setDemoWorkshops, useI18n, zh } from "./i18n.ts";
import "./style.css";

const STABLE_ROLES = [
  "Dashboard",
  "tUSD demo",
  "tUSD Door",
  "tUSD Alice",
  "tUSD Bob",
  "tUSD RSVP",
  "tUSD minimum",
  "tUSD ticket",
  "Nodes",
];
const NATIVE_ROLES = [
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
];
const hosted = !disk && location.protocol === "https:";
function local(ms: number) {
  return new Date(ms - new Date(ms).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label={t("nav.language")}>
      <button
        type="button"
        className="lang-btn"
        aria-pressed={lang === "en"}
        onClick={() => setLang("en")}
      >
        EN
      </button>
      <span aria-hidden="true">/</span>
      <button
        type="button"
        className="lang-btn"
        aria-pressed={lang === "zh"}
        onClick={() => setLang("zh")}
      >
        中文
      </button>
    </div>
  );
}
function Create() {
  const { t, lang } = useI18n();
  const [initial] = useState(
    () => Math.ceil((Date.now() + hour) / 900000) * 900000,
  );
  const [draft, set] = useState(() => ({
    title: "",
    venue: "",
    start: local(initial),
    end: local(initial + hour),
    asset: "CKB",
    deposit: "1",
    capacity: "30",
    quorum: "0",
    fund: t("create.defaultFund"),
    window: "24",
    close: "auto",
  }));
  useEffect(() => {
    set((prev) =>
      prev.fund === en["create.defaultFund"] ||
      prev.fund === zh["create.defaultFund"]
        ? { ...prev, fund: t("create.defaultFund") }
        : prev,
    );
  }, [lang]);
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
        <Heading tag={t("create.tag")} title={t("create.title")}>
          <p>{t("create.subtitle")}</p>
          {!disk && (
            <a className="sub" href="#events">
              {t("create.myEvents")}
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
              <span>01</span> {t("create.sectionDetails")}
            </legend>
            <label>
              {t("create.eventName")}
              <input
                {...props("title")}
                maxLength={80}
                placeholder={t("create.eventNamePlaceholder")}
              />
            </label>
            <label>
              {t("create.venue")}
              <input
                {...props("venue")}
                maxLength={100}
                placeholder={t("create.venuePlaceholder")}
              />
            </label>
            <div className="pair">
              <label>
                {t("create.starts")}
                <input type="datetime-local" {...props("start")} />
              </label>
              <label>
                {t("create.ends")}
                <input type="datetime-local" {...props("end")} />
              </label>
            </div>
            <small>
              {t("create.localTime", {
                tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
              })}
            </small>
          </fieldset>
          <fieldset>
            {hosted && <small>{t("create.cappedDemo")}</small>}
            <legend>
              <span>02</span> {t("create.sectionDeposit")}
            </legend>
            {!hosted && (
              <label>
                {t("create.depositAsset")}
                <select {...props("asset")}>
                  <option value="CKB">CKB</option>
                  <option value="tUSD">
                    {t(
                      network === "Simulated Fiber"
                        ? "create.tusdSimulated"
                        : "create.tusdTestnet",
                    )}
                  </option>
                </select>
              </label>
            )}
            <div className="pair">
              <label>
                {t("create.capacity")}
                <span className="field">
                  <input {...props("capacity")} type="number" min="1" />
                  <Users />
                </span>
              </label>
              <label>
                {t("create.depositPerGuest")}
                <span className="field">
                  <input {...props("deposit")} type="number" min="1" />
                  <b>{event.asset}</b>
                </span>
              </label>
            </div>
            <small>
              {event.asset === "tUSD"
                ? t(
                    network !== "Simulated Fiber"
                      ? "create.hintTusdTestnet"
                      : "create.hintTusdSimulated",
                  )
                : Number.isSafeInteger(event.deposit) && event.deposit > 0
                  ? t("create.hintCkbValid")
                  : t("create.hintCkbInvalid")}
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
              {t("create.quorum")}
              <input
                {...props("quorum")}
                type="number"
                min="0"
                max={draft.capacity}
              />
            </label>
            <small>{t("create.quorumHint")}</small>
            <div className="pair">
              <label>
                {t("create.confirmationOpens")}
                <select {...props("window")}>
                  {[1, 24, 48, 72].map((n) => (
                    <option key={n} value={n}>
                      {t(
                        n === 1 ? "create.hourBefore" : "create.hoursBefore",
                        { n },
                      )}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("create.noShowFund")}
                <input {...props("fund")} maxLength={80} />
              </label>
            </div>
            <label>
              {t("create.closePolicy")}
              <select {...props("close")}>
                <option value="auto">{t("create.autoClose")}</option>
                <option value="manual">{t("create.manualOnly")}</option>
              </select>
            </label>
            <small>{t("create.closeHint")}</small>
            <small>{t("create.fundHint")}</small>
          </fieldset>
          {error}
          <button className="primary" disabled={busy}>
            {t("create.submit")} <ArrowRight />
          </button>
        </form>
      </section>
      <aside>
        <div className="line preview mono">
          <span>
            <Ticket /> {t("create.ticketPreview")}
          </span>
          <span>{t("create.seatsCount", { n: event.capacity })}</span>
        </div>
        <Poster
          e={{
            ...event,
            title: draft.title || t("create.eventNamePlaceholder"),
            venue: draft.venue || t("create.venuePlaceholder"),
          }}
        />
        <details>
          <summary>
            <CircleHelp /> {t("create.howDepositsWork")}
          </summary>
          <p>
            {t("create.howDepositsBody", {
              asset: event.asset,
              window: event.window,
              fund: event.fund || t("create.yourFund"),
            })}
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
  const { t, lang } = useI18n();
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
    applyDocumentLang(lang);
  }, [lang]);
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
              t("nav.offlineVerification")
            ) : replay ? (
              t("nav.archivedTestnet")
            ) : network === "Simulated Fiber" ? (
              <span className="demo-label">
                <b>{t("nav.testnetDemo")}</b>
                <span>{networkLabel(lang)}</span>
              </span>
            ) : (
              networkLabel(lang)
            )}
          </span>
          {route && (
            <a href="#" aria-label={t("nav.createEvent")}>
              <Plus />
              <span className="wide">{t("nav.createEvent")}</span>
            </a>
          )}
          {!hosted && !roles && (
            <a href="#nodes" className="node">
              <Network />
              {t("nav.nodePanel")}
            </a>
          )}
          {disk && <small>{t("nav.reloadToReset")}</small>}
          <LangSwitch />
        </nav>
        {roles && (
          <div className="roles" aria-label={t("nav.demoRoles")} role="navigation">
            <a
              className="replay-link"
              href="#replay"
              aria-current={replay ? "page" : undefined}
            >
              {t("nav.testnetReplay")}
            </a>
            <a href="#verify" aria-current={verifying ? "page" : undefined}>
              {t("nav.verifyLedger")}
            </a>
            {(stable ? STABLE_ROLES : NATIVE_ROLES).map(
              (name) =>
                roles[name] && (
                  <a
                    key={name}
                    href={"#" + roles[name]}
                    aria-current={route === roles[name] ? "page" : undefined}
                  >
                    {roleLabel(name, lang)}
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
          <AudioLines /> {t("footer.poweredBy")}
        </span>{" "}
        {!roles && <a href="#verify">{t("nav.verifyLedger")}</a>}
        {verifying && <span>{t("footer.filesLocal")}</span>}
        {replay && <span>{t("footer.readOnly")}</span>}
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
  setDemoWorkshops(roles);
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
