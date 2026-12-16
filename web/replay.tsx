import { AnchorRow } from "./anchor.tsx";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { recordingDate, recordings, type Recording } from "./recordings.ts";
import { prose } from "./ui.tsx";
import { useI18n } from "./i18n.ts";

export function Replay() {
  const { t, lang } = useI18n();
  const [run, setRun] = useState(0);
  return (
    <section className="replay stack">
      <div>
        <div className="eyebrow">
          <i />
          {t("replay.eyebrow", {
            date: recordingDate(recordings[run], lang),
          })}
        </div>
        <h1>{t("replay.title")}</h1>
        <p>{t("replay.subtitle")}</p>
      </div>
      <div className="runs" role="group" aria-label={t("replay.runsLabel")}>
        {recordings.map((item, i) => (
          <button
            key={item.id}
            className={run === i ? "" : "sub"}
            aria-pressed={run === i}
            onClick={() => setRun(i)}
          >
            {t(item.nameKey)}
          </button>
        ))}
      </div>
      <Player key={run} run={recordings[run]} />
    </section>
  );
}

function Player({ run }: { run: Recording }) {
  const { t, lang } = useI18n();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const step = run.steps[index];
  const card = useRef<HTMLElement>(null);
  const last = index === run.steps.length - 1;
  function seek(i: number) {
    setPlaying(false);
    setIndex(i);
  }
  useEffect(() => {
    if (!playing || run.steps.length < 2) return;
    const timer = setTimeout(() => {
      if (index + 1 === run.steps.length - 1) setPlaying(false);
      setIndex(index + 1);
    }, 4000);
    return () => clearTimeout(timer);
  }, [playing, index, run]);
  const walletLabel =
    step.wallet === "Hub" ? t("replay.walletHub") : step.wallet;
  return (
    <div className="playback">
      <article className="card stack" ref={card}>
        <div className="line mono">
          <span>
            {t("replay.stepCounter", { n: index + 1, total: run.steps.length })}
          </span>
          {step.observedKey ? t(step.observedKey) : step.observed}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2>{t(step.titleKey)}</h2>
          <div className="balance">
            <div className="mono">
              {t(
                step.wallet === "Hub"
                  ? "replay.balanceLocal"
                  : "replay.balanceSpendable",
                { wallet: walletLabel, asset: run.asset ?? "CKB" },
              )}
            </div>
            <div>
              <span>{step.before}</span>
              <ArrowRight aria-label={t("replay.to")} />
              <strong>{step.after}</strong>
            </div>
          </div>
          <p>{prose(t(step.detailKey), lang)}</p>
        </div>
        <div className="transport">
          <button
            className="sub"
            aria-label={t("replay.prevStep")}
            disabled={index === 0}
            onClick={() => seek(index - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            disabled={run.steps.length < 2}
            onClick={() => {
              if (last) setIndex(0);
              setPlaying(!playing);
            }}
          >
            {last ? (
              <>
                <RotateCcw />
                {t("replay.playAgain")}
              </>
            ) : playing ? (
              <>
                <Pause />
                {t("replay.pause")}
              </>
            ) : (
              <>
                <Play />
                {t("replay.play")}
              </>
            )}
          </button>
          <button
            className="sub"
            aria-label={t("replay.nextStep")}
            disabled={last}
            onClick={() => seek(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="hash">
          <small>{t("replay.paymentHash")}</small>
          <code>{step.hash}</code>
        </div>
      </article>
      <aside className="stack">
        <div>
          <h2>{t(run.nameKey)}</h2>
          <p>{prose(t(run.contextKey), lang)}</p>
        </div>
        <ol aria-label={t("replay.stepsLabel")}>
          {run.steps.map((s, i) => (
            <li key={s.titleKey}>
              <button
                aria-current={i === index ? "step" : undefined}
                onClick={() => {
                  seek(i);
                  card.current?.scrollIntoView({ block: "nearest" });
                }}
              >
                <span>{i < index ? <Check /> : i + 1}</span>
                {t(s.titleKey)}
              </button>
            </li>
          ))}
        </ol>
        <small>{t("replay.source", { source: run.source })}</small>
        {run.id === "direct-payout" && <AnchorRow live />}
      </aside>
    </div>
  );
}
