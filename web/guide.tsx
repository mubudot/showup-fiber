import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { go, Live, type Roster } from "./ui.tsx";
import { useI18n, type DictKey } from "./i18n.ts";

const steps: readonly [DictKey, string, string][] = [
  ["guide.step0", "Door", "alice"],
  ["guide.step1", "Dashboard", "advance"],
  ["guide.step2", "Dashboard", "close"],
  ["guide.step3", "Dashboard", "payout"],
  ["guide.step4", "Dashboard", "verify"],
];

export function Guide({
  roles,
  stable,
  route,
}: {
  roles: Record<string, string>;
  stable: boolean;
  route: string;
}) {
  const { t } = useI18n();
  const [, id, auth] = roles.Dashboard.split("/");
  const [hidden, dismiss] = useState(false);
  const [target, focus] = useState<string>();
  const [verified, setVerified] = useState(false);
  useEffect(() => {
    // The checklist appears only after the signed rows match this dashboard.
    const main = document.querySelector("main")!;
    function update() {
      const checks = main.querySelector<HTMLElement>(".checks[data-paid]");
      setVerified(Boolean(checks && route === roles.Dashboard));
      if (target && route === roles[steps.find((s) => s[2] === target)![1]]) {
        const control = main.querySelector<HTMLElement>(
          '[data-step="' + target + '"]:enabled',
        );
        if (control) {
          control.focus({ preventScroll: true });
          control.scrollIntoView({ block: "center" });
          focus(undefined);
        }
      }
    }
    update();
    const observer = new MutationObserver(update);
    observer.observe(main, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "data-paid"],
    });
    return () => observer.disconnect();
  }, [route, roles, target]);
  if (hidden) return null;
  return (
    <Live<Roster> path={"events/" + id + "/manage"} auth={auth} delay={400}>
      {({ event: e, guests, stats }) => {
        const alice = guests.find((g) => g.name === "Alice");
        const done = [
          alice?.checked != null,
          Date.now() >= e.end,
          !!e.closed,
          !!e.payout,
          verified,
        ];
        const index = done.indexOf(false);
        const blocked =
          (!done[0] && (e.closed || alice?.status !== "Locked")) ||
          (e.closed && !stats.Pending && !stats.Forfeited);
        return (
          <section className="guide" aria-label={t("guide.ariaLabel")}>
            <div>
              <small>
                {t(stable ? "guide.stepsStable" : "guide.stepsNative")}
              </small>
              <ol>
                {steps.map(([labelKey], i) => {
                  const name = t(labelKey);
                  return (
                    <li
                      key={labelKey}
                      title={name}
                      aria-label={
                        done[i] ? t("guide.stepDone", { name }) : name
                      }
                      aria-current={index === i ? "step" : undefined}
                      className={done[i] ? "done" : ""}
                    >
                      {done[i] ? <Check /> : i + 1}
                    </li>
                  );
                })}
              </ol>
            </div>
            {blocked ? (
              <b>{t("guide.restart")}</b>
            ) : index < 0 ? (
              stable ? (
                <a href="#verify">{t("guide.verifySaved")}</a>
              ) : (
                <a href="#replay">{t("guide.replayRuns")}</a>
              )
            ) : (
              <>
                <b aria-live="polite">{t(steps[index][0])}</b>
                <button
                  onClick={() => {
                    const [, role, key] = steps[index];
                    focus(key);
                    go(roles[role]);
                  }}
                >
                  {t("guide.go")}
                </button>
              </>
            )}
            <button
              className="dismiss"
              aria-label={t("guide.dismiss")}
              onClick={() => dismiss(true)}
            >
              <X />
            </button>
          </section>
        );
      }}
    </Live>
  );
}
