import { useEffect, useState } from "react";
import { api, Heading, network, when, type Roster } from "./ui.tsx";

// No discovery, polling or automatic saving. Only persist explicitly selected
// owner links in this tab. Validate before constructing links or sending auth.
const storageKey = "showup:events:" + network;
type Bookmark = { id: string; owner: string };
function load(): Bookmark[] | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
    const valid = (s: unknown) =>
      typeof s === "string" && /^[\w-]{32}$/.test(s);
    if (
      Array.isArray(saved) &&
      saved.every((b) => valid(b?.id) && valid(b.owner))
    )
      return saved;
  } catch {}
  return null;
}
function store(items: Bookmark[]) {
  try {
    if (items.length) sessionStorage.setItem(storageKey, JSON.stringify(items));
    else sessionStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}
export function SaveEvent({ id, owner }: Bookmark) {
  const [items, set] = useState(load);
  const saved = items?.some((b) => b.id === id);
  return (
    <details>
      <summary>My events</summary>
      <p>
        This tab can remember private dashboard links. Anyone with access can
        close events. Use only on a trusted device.
      </p>
      {items === null ? (
        <small>Storage unavailable. Keep your private link separately.</small>
      ) : (
        <div className="buttons">
          <button
            className="sub"
            onClick={() => {
              const next = saved
                ? items.filter((b) => b.id !== id)
                : [...items, { id, owner }];
              set(store(next) ? next : null);
            }}
          >
            {saved ? "Forget this event" : "Save in this tab"}
          </button>
          <a className="sub" href="#events">
            View my events ({items.length})
          </a>
        </div>
      )}
    </details>
  );
}
export function Events() {
  const [items, set] = useState(load);
  const [summaries, show] = useState(new Map<string, Roster | null>());
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    for (const { id, owner } of items ?? []) {
      api("events/" + id + "/manage", owner)
        .catch(() => null)
        .then((data) => {
          if (active) show((old) => new Map(old).set(id, data));
        });
    }
    return () => {
      active = false;
    };
  }, [items]);
  const visible =
    items?.map((b) => summaries.get(b.id)).filter((s): s is Roster => !!s) ??
    [];
  return (
    <section className="narrow stack">
      <Heading tag="Organiser" title="My events">
        <p>
          Private to this tab. Totals reflect available dashboards when you open
          this list.
        </p>
      </Heading>
      {(!items || error) && (
        <p role="alert">
          Storage unavailable. Keep private dashboard links separately.
        </p>
      )}
      {items?.length === 0 && (
        <p>Open a dashboard and choose My events to save a link.</p>
      )}
      {visible.length > 0 && (
        <b>
          {visible.reduce((sum, s) => sum + s.stats["Checked in"], 0)} checked
          in{" "}
          {(["CKB", "tUSD"] as const).map((asset) => {
            const entries = visible.filter((s) => s.event.asset === asset);
            return entries.length ? (
              <span key={asset}>
                {" "}
                ·{" "}
                {entries
                  .reduce((sum, s) => sum + BigInt(s.money.Forfeited), 0n)
                  .toString()}{" "}
                {asset} forfeited
              </span>
            ) : null;
          })}
        </b>
      )}
      {items?.map(({ id, owner }, i) => {
        const data = summaries.get(id);
        return (
          <article className="card" key={id}>
            {data ? (
              <>
                <small>
                  {when(data.event.start)} ·{" "}
                  {data.event.closed
                    ? data.event.quorum_missed
                      ? "Minimum missed"
                      : data.money.Forfeited && !data.event.payout
                        ? "Payout pending"
                        : "Closed"
                    : Date.now() >= data.event.end
                      ? "Close due"
                      : "Open"}
                </small>
                <h2>
                  <a href={"#manage/" + id + "/" + owner}>{data.event.title}</a>
                </h2>
                <p>
                  {data.event.count} / {data.event.capacity} seats ·{" "}
                  {data.money.Held} held · {data.money.Released} released ·{" "}
                  {data.money.Forfeited} forfeited ({data.event.asset})
                </p>
              </>
            ) : (
              <p>
                Event {i + 1} · {data === null ? "Unavailable" : "Loading…"}
              </p>
            )}
            <button
              className="sub"
              onClick={() => {
                const next = items.filter((b) => b.id !== id);
                if (store(next)) set(next);
                else fail(true);
              }}
            >
              Forget
            </button>
          </article>
        );
      })}
      <a className="button" href="#">
        Create another event
      </a>
    </section>
  );
}
