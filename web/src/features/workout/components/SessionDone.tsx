import { useEffect, useMemo } from 'react';
import type { ExerciseId, SetSummary } from '../events';
import type { Plan } from '../coach/planner';
import { EXERCISES } from '../exercises';
import { line } from '../coach/lines';
import { sayLong } from '../voice/speaker';
import { ScoreRing } from './ScoreRing';
import { describe, estimateSet, sumEstimates, roundKcal } from '../coach/calories';

interface Props {
  plan: Plan;
  results: SetSummary[];
  onHome: () => void;
  calories?: { weightKg: number; defaulted: boolean } | null;
}

export function totals(results: SetSummary[]) {
  const by = new Map<ExerciseId, number>();
  for (const r of results) if (r.reps > 0) by.set(r.exercise, (by.get(r.exercise) ?? 0) + r.reps);
  const scored = results.filter((r) => r.reps > 0);
  const avg = scored.length ? Math.round(scored.reduce((a, r) => a + r.avgScore, 0) / scored.length) : 0;
  return { by, avg };
}

/** End of a planned workout: totals per exercise and an average form score. */
export function SessionDone({ plan, results, onHome, calories = null }: Props) {
  const { by, avg } = useMemo(() => totals(results), [results]);
  const kcal = useMemo(
    () => (calories ? sumEstimates(results.map((r) => estimateSet(r, calories.weightKg))) : null),
    [results, calories],
  );
  const text = kcal && calories ? describe(kcal, calories.weightKg, calories.defaulted) : null;
  const mid = kcal ? roundKcal(kcal.kcal) : 0;

  useEffect(() => {
    const parts = Array.from(by.entries()).map(([id, n]) =>
      EXERCISES[id].kind === 'hold' ? `${n} seconds of plank` : `${n} ${EXERCISES[id].name.toLowerCase()}`,
    );
    const partsHi = Array.from(by.entries()).map(([id, n]) =>
      EXERCISES[id].kind === 'hold' ? `${n} second plank` : `${n} ${EXERCISES[id].name}`,
    );
    const burn = mid > 0;
    sayLong([
      line(
        `Workout complete! ${parts.join(', ')}. Average form score ${avg}.${burn ? ` About ${mid} active calories.` : ''} See you tomorrow.`,
        `Workout poora! ${partsHi.join(', ')}. Average form score ${avg}.${burn ? ` Lagbhag ${mid} active calories.` : ''} Kal phir milte hain.`,
        `वर्कआउट पूरा! ${partsHi.join(', ')}। एवरेज फ़ॉर्म स्कोर ${avg}।${burn ? ` लगभग ${mid} एक्टिव कैलोरीज़।` : ''} कल फिर मिलते हैं।`,
      ),
    ]);
  }, [avg, by, mid]);

  return (
    <div className="panel done">
      <section className="hero-card done-hero">
        <div className="hero-copy">
          <div className="hero-eyebrow">Workout complete</div>
          <h2 className="hero-title">Great work today</h2>
          <ul className="hero-pills">
            <li>{plan.title}</li>
            <li>
              {results.length} of {plan.items.length} sets
            </li>
          </ul>
        </div>
      </section>
      <div className="done-row">
        <ScoreRing score={avg} good={avg >= 80} />
        <ul className="totals">
          {Array.from(by.entries()).map(([id, n]) => (
            <li key={id}>
              <span>{EXERCISES[id].name}</span>
              <b>
                {n} {EXERCISES[id].kind === 'hold' ? 'sec' : 'reps'}
              </b>
            </li>
          ))}
          {by.size === 0 && <li className="muted">No reps were counted this time.</li>}
        </ul>
      </div>
      {text && (
        <div className="kcal-card">
          <div className="eyebrow">Active energy</div>
          <div className="kcal-big">{text.headline}</div>
          {text.range && <div className="muted">{text.range} kcal</div>}
          <div className="muted small">{text.note}</div>
        </div>
      )}
      <div className="row-actions">
        <button className="btn primary" onClick={onHome}>
          Done
        </button>
      </div>
    </div>
  );
}
