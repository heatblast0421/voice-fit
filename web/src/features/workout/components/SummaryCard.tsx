import type { SetSummary } from '../events';
import { EXERCISES } from '../exercises';
import { ScoreRing } from './ScoreRing';
import { describe, estimateSet } from '../coach/calories';

interface Props {
  summary: SetSummary;
  previous: SetSummary | null;
  fixText: string | null;
  onAgain: () => void;
  onNext: () => void;
  onHome: () => void;
  calories?: { weightKg: number; defaulted: boolean } | null;
}

/** End-of-set card: big count, a score ring, progress vs last time, one thing to fix. */
export function SummaryCard({ summary, previous, fixText, onAgain, onNext, onHome, calories = null }: Props) {
  const info = EXERCISES[summary.exercise];
  const isHold = info.kind === 'hold';
  const clean = summary.reps > 0 && summary.cleanReps === summary.reps;

  return (
    <div className="stage-card summary" role="dialog" aria-label="Set complete">
      <div className="eyebrow">Set complete</div>
      <div className="summary-row">
        <ScoreRing score={summary.avgScore} good={clean} />
        <div>
          <div className="summary-big">
            {summary.reps} <span>{isHold ? 'sec' : info.name.toLowerCase()}</span>
          </div>
          <div className="muted">
            {isHold
              ? `${summary.cleanReps} sec with good form`
              : `${summary.cleanReps} of ${summary.reps} reps with good form`}
          </div>
          {previous && previous.reps > 0 && (
            <div className="muted">
              Last time: {previous.reps}
              {summary.reps > previous.reps ? <span className="up"> · +{summary.reps - previous.reps}</span> : null}
            </div>
          )}
        </div>
      </div>
      {calories &&
        summary.reps > 0 &&
        (() => {
          const t = describe(estimateSet(summary, calories.weightKg), calories.weightKg, calories.defaulted);
          return (
            <div className="kcal-line">
              <b>{t.headline}</b> {t.range && <span className="muted">({t.range})</span>}
              <div className="muted small">{t.note}</div>
            </div>
          );
        })()}
      <div className={`summary-fix${fixText ? ' fix' : ' good'}`}>
        {fixText ? `Work on: ${fixText}` : 'Form was spot on'}
      </div>
      <div className="row-actions">
        <button className="btn primary" onClick={onAgain}>
          Do another set
        </button>
        <button className="btn" onClick={onNext}>
          Next exercise
        </button>
        <button className="btn ghost" onClick={onHome}>
          Home
        </button>
      </div>
      <div className="say-hint">Say “start”, “next” or “finish”</div>
    </div>
  );
}
