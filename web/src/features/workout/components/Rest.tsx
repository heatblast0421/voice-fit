import { useEffect, useRef, useState } from 'react';
import type { SetSummary } from '../events';
import type { PlanItem } from '../coach/planner';
import { targetText } from '../coach/planner';
import { EXERCISES } from '../exercises';
import { line } from '../coach/lines';
import { say, sayLong } from '../voice/speaker';

interface Props {
  seconds: number;
  paused: boolean;
  next: PlanItem;
  last: SetSummary | null;
  setLabel: string;
  onDone: () => void;
}

/** Rest countdown between sets. Says what comes next and counts down the last 3 seconds. */
export function Rest({ seconds, paused, next, last, setLabel, onDone }: Props) {
  const [left, setLeft] = useState(seconds);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const info = EXERCISES[next.exercise];

  useEffect(() => {
    // Queued after the set summary, which is already speaking.
    const t = targetText(next);
    sayLong([
      line(
        `Rest for ${seconds} seconds. Coming up: ${info.name}, ${t}.`,
        `${seconds} second aaram. Uske baad: ${info.name}, ${t}.`,
        `${seconds} सेकंड आराम। उसके बाद: ${info.name}, ${t}।`,
      ),
      info.setupHint,
    ]);
  }, [info, next, seconds]);

  useEffect(() => {
    if (paused) return;
    if (left <= 0) {
      doneRef.current();
      return;
    }
    const id = setTimeout(() => {
      const n = left - 1;
      if (n >= 1 && n <= 3) say([String(n)], { interrupt: true });
      setLeft(n);
    }, 1000);
    return () => clearTimeout(id);
  }, [left, paused]);

  const pct = Math.max(0, Math.min(1, left / seconds));
  return (
    <div className="panel rest">
      <div className="eyebrow">{setLabel} · Rest</div>
      <div
        className="rest-ring"
        style={{ ['--p' as string]: pct }}
        role="timer"
        aria-label={`${left} seconds of rest left`}
      >
        <div className="rest-count">{left}</div>
        <div className="rest-unit">seconds</div>
      </div>
      {paused && <div className="pill soft">Paused · say “resume”</div>}
      {last && (
        <div className="muted">
          Last set: {last.reps} {EXERCISES[last.exercise].kind === 'hold' ? 'sec' : 'reps'} · form {last.avgScore}
        </div>
      )}
      <div className="rest-next">
        <div className="eyebrow">Up next</div>
        <div className="rest-next-name">{info.name}</div>
        <div className="rest-next-target">{targetText(next)}</div>
        <div className="muted small">{info.setupText}</div>
      </div>
      <div className="say-hint">Say “next” to skip the rest, “pause” or “finish”</div>
    </div>
  );
}
