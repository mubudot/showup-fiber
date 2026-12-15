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
import { recordings } from "./recordings.ts";

export function Replay() {
  const [run, setRun] = useState(0);
  return (
    <section className="replay stack">
      <div>
        <div className="eyebrow">
          <i />
          Fiber testnet · {recordings[run].date ?? "14 Dec 2026"} · fnn 0.10.1
        </div>
        <h1>Testnet replay</h1>
        <p>Read-only archive · 4 seconds per step · No payments</p>
      </div>
      <div className="runs" role="group" aria-label="Recorded runs">
        {recordings.map(({ name }, i) => (
          <button
            key={name}
            className={run === i ? "" : "sub"}
            aria-pressed={run === i}
            onClick={() => setRun(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <Player key={run} run={recordings[run]} />
    </section>
  );
}

function Player({ run }: { run: (typeof recordings)[number] }) {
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
  return (
    <div className="playback">
      <article className="card stack" ref={card}>
        <div className="line mono">
          <span>
            Step {index + 1} / {run.steps.length}
          </span>
          {step.observed}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2>{step.title}</h2>
          <div className="balance">
            <div className="mono">
              {step.wallet} {step.wallet === "Hub" ? "local" : "spendable"} ·
              test {run.asset ?? "CKB"}
            </div>
            <div>
              <span>{step.before}</span>
              <ArrowRight aria-label="to" />
              <strong>{step.after}</strong>
            </div>
          </div>
          <p>{step.detail}</p>
        </div>
        <div className="transport">
          <button
            className="sub"
            aria-label="Previous step"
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
                Play again
              </>
            ) : playing ? (
              <>
                <Pause />
                Pause
              </>
            ) : (
              <>
                <Play />
                Play
              </>
            )}
          </button>
          <button
            className="sub"
            aria-label="Next step"
            disabled={last}
            onClick={() => seek(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="hash">
          <small>Fiber payment hash</small>
          <code>{step.hash}</code>
        </div>
      </article>
      <aside className="stack">
        <div>
          <h2>{run.name}</h2>
          <p>{run.context}</p>
        </div>
        <ol aria-label="Replay steps">
          {run.steps.map(({ title }, i) => (
            <li key={title}>
              <button
                aria-current={i === index ? "step" : undefined}
                onClick={() => {
                  seek(i);
                  card.current?.scrollIntoView({ block: "nearest" });
                }}
              >
                <span>{i < index ? <Check /> : i + 1}</span>
                {title}
              </button>
            </li>
          ))}
        </ol>
        <small>Source · {run.source}</small>
        {run.name === "Direct payout" && <AnchorRow live />}
      </aside>
    </div>
  );
}
