import { useEffect, useState } from "react";
import { api, Heading, network, when, type Roster } from "./ui.tsx";
import { demoLabel, useI18n } from "./i18n.ts";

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
  const { t } = useI18n();
  const [items, set] = useState(load);
  const saved = items?.some((b) => b.id === id);
  return (
    <details>
      <summary>{t("events.summary")}</summary>
      <p>{t("events.saveDesc")}</p>
      {items === null ? (
        <small>{t("events.storageUnavailableSave")}</small>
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
            {saved ? t("events.forgetThis") : t("events.saveInTab")}
          </button>
          <a className="sub" href="#events">
            {t("events.viewCount", { n: items.length })}
          </a>
        </div>
      )}
    </details>
  );
}
export function Events() {
  const { t, lang } = useI18n();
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
      <Heading tag={t("create.tag")} title={t("events.summary")}>
        <p>{t("events.listDesc")}</p>
      </Heading>
      {(!items || error) && (
        <p role="alert">{t("events.storageUnavailableList")}</p>
      )}
      {items?.length === 0 && <p>{t("events.empty")}</p>}
      {visible.length > 0 && (
        <b>
          {t("events.checkedInTotal", {
            n: visible.reduce((sum, s) => sum + s.stats["Checked in"], 0),
          })}
          {(["CKB", "tUSD"] as const)
            .map((asset) => {
              const entries = visible.filter((s) => s.event.asset === asset);
              if (!entries.length) return "";
              const total = entries.reduce(
                (sum, s) => sum + BigInt(s.money.Forfeited),
                0n,
              );
              return t("events.forfeitedTotal", {
                total: total.toString(),
                asset,
              });
            })
            .join("")}
        </b>
      )}
      {items?.map(({ id, owner }, i) => {
        const data = summaries.get(id);
        return (
          <article className="card" key={id}>
            {data ? (
              <>
                <small>
                  {when(data.event.start, lang)} ·{" "}
                  {data.event.closed
                    ? data.event.quorum_missed
                      ? t("events.stateMinimumMissed")
                      : data.money.Forfeited && !data.event.payout
                        ? t("events.statePayoutPending")
                        : t("events.stateClosed")
                    : Date.now() >= data.event.end
                      ? t("events.stateCloseDue")
                      : t("events.stateOpen")}
                </small>
                <h2>
                  <a href={"#manage/" + id + "/" + owner}>{demoLabel(id, data.event.title, lang)}</a>
                </h2>
                <p>
                  {t("events.cardSummary", {
                    count: data.event.count,
                    capacity: data.event.capacity,
                    held: data.money.Held,
                    released: data.money.Released,
                    forfeited: data.money.Forfeited,
                    asset: data.event.asset,
                  })}
                </p>
              </>
            ) : (
              <p>
                {t("events.itemFallback", {
                  n: i + 1,
                  state:
                    data === null
                      ? t("events.unavailable")
                      : t("common.loading"),
                })}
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
              {t("events.forget")}
            </button>
          </article>
        );
      })}
      <a className="button" href="#">
        {t("events.createAnother")}
      </a>
    </section>
  );
}
