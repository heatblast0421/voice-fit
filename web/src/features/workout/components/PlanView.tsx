import type { Plan } from '../coach/planner';
import { targetText } from '../coach/planner';
import { EXERCISES } from '../exercises';
import { BackIcon, PlayIcon } from './Icons';

interface Props {
  plan: Plan;
  source: 'ai' | 'offline';
  onStart: () => void;
  onCancel: () => void;
}

/** The workout the coach proposed. Starts when the user says "begin". */
export function PlanView({ plan, source, onStart, onCancel }: Props) {
  const totalSec = plan.items.reduce((s, i) => s + i.restSec, 0);
  return (
    <div className="panel plan">
      <div className="eyebrow">{source === 'ai' ? 'Planned by your AI coach' : 'Your plan'}</div>
      <h2 className="panel-title">{plan.title}</h2>
      <ul className="stat-pills" aria-label="Plan overview">
        <li>
          <b>{plan.items.length}</b> sets
        </li>
        <li>
          <b>~{plan.minutes}</b> min
        </li>
        <li>
          <b>{Math.round(totalSec / 60)}</b> min rest
        </li>
      </ul>
      <ol className="plan-list">
        {plan.items.map((it, i) => (
          <li key={i}>
            <span className="plan-idx">{i + 1}</span>
            <span className="plan-name">{EXERCISES[it.exercise].name}</span>
            <span className="plan-meta">{targetText(it)}</span>
            <span className="plan-rest">{it.restSec}s rest</span>
          </li>
        ))}
      </ol>
      <div className="precheck">
        Before you start: if you’ve had chest pain, dizziness, or a doctor has told you to limit exercise, check with
        them first. Say “it hurts” or “I feel dizzy” at any time and the coach will stop.
      </div>
      <div className="row-actions">
        <button className="btn primary" onClick={onStart}>
          <PlayIcon /> Begin workout
        </button>
        <button className="btn ghost" onClick={onCancel}>
          <BackIcon /> Back
        </button>
      </div>
      <div className="say-hint">Say “begin” when you’re ready</div>
    </div>
  );
}
