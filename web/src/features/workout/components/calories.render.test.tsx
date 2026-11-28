import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { SetSummary } from '../events';
import { buildPlan } from '../coach/planner';
import { SessionDone } from './SessionDone';
import { SummaryCard } from './SummaryCard';

const mk = (over: Partial<SetSummary>): SetSummary => ({
  exercise: 'squat',
  reps: 12,
  cleanReps: 11,
  avgScore: 88,
  faultCounts: {},
  durationSec: 80,
  activeSec: 70,
  easier: false,
  at: '2026-11-28T00:00:00Z',
  ...over,
});

const results = [
  mk({}),
  mk({ exercise: 'pushup', reps: 10, activeSec: 60 }),
  mk({ exercise: 'jumping_jack', reps: 25, activeSec: 30 }),
  mk({ exercise: 'lunge', reps: 10, activeSec: 50 }),
  mk({ exercise: 'plank', reps: 30, activeSec: undefined }),
];
const plan = buildPlan({ minutes: 10, focus: 'full', easier: false });

describe('calories on screen', () => {
  it('workout-complete screen shows an honest total with range and note', () => {
    const html = renderToString(
      <SessionDone plan={plan} results={results} onHome={() => {}} calories={{ weightKg: 70, defaulted: false }} />,
    );
    expect(html).toContain('Active energy');
    expect(html).toMatch(/About \d+ kcal/);
    expect(html).toMatch(/roughly \d+ to \d+/);
    expect(html).toContain('estimated for 70 kg');
    expect(html).toContain('30% or more');
  });

  it('says so when the weight is a default', () => {
    const html = renderToString(
      <SessionDone plan={plan} results={results} onHome={() => {}} calories={{ weightKg: 60, defaulted: true }} />,
    );
    expect(html).toContain('estimated for 60 kg (add your weight');
  });

  it('shows no calories at all when the user hides them', () => {
    const html = renderToString(<SessionDone plan={plan} results={results} onHome={() => {}} calories={null} />);
    expect(html).not.toContain('kcal');
    expect(html).not.toContain('Active energy');
  });

  it('set summary card shows calories only when enabled', () => {
    const base = { summary: mk({}), previous: null, fixText: null, onAgain: () => {}, onNext: () => {}, onHome: () => {} };
    expect(renderToString(<SummaryCard {...base} calories={{ weightKg: 70, defaulted: false }} />)).toMatch(/About \d+ kcal|Under 5 kcal/);
    expect(renderToString(<SummaryCard {...base} calories={null} />)).not.toContain('kcal');
  });

  it('a realistic 5-set workout lands in a plausible range for a 70 kg adult', () => {
    const html = renderToString(
      <SessionDone plan={plan} results={results} onHome={() => {}} calories={{ weightKg: 70, defaulted: false }} />,
    );
    const m = html.match(/About (\d+) kcal/);
    expect(m).not.toBeNull();
    const kcal = Number(m![1]);
    // ~4 minutes of active exercise at 3-7 METs: roughly 15-45 kcal net
    expect(kcal).toBeGreaterThanOrEqual(10);
    expect(kcal).toBeLessThanOrEqual(60);
  });
});
