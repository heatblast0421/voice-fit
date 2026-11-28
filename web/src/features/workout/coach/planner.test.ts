import { describe, expect, it } from 'vitest';
import { buildPlan, isPlanRequest, parsePlanRequest, planIntro } from './planner';

describe('parsePlanRequest', () => {
  it.each([
    ['ghar pe 10 minute ka workout', { minutes: 10, focus: 'full', easier: false }],
    ['15 min legs workout', { minutes: 15, focus: 'legs', easier: false }],
    ['das minute pet ka workout halka', { minutes: 10, focus: 'core', easier: true }],
    ['पांच मिनट कार्डियो', { minutes: 5, focus: 'cardio', easier: false }],
    ['20 मिनट पैरों का वर्कआउट', { minutes: 20, focus: 'legs', easier: false }],
    ['workout', { minutes: 10, focus: 'full', easier: false }],
    ['100 minute workout', { minutes: 30, focus: 'full', easier: false }],
  ])('"%s"', (text, expected) => {
    expect(parsePlanRequest(text)).toEqual(expected);
  });

  it('spots a plan request but not a single exercise', () => {
    expect(isPlanRequest('ghar pe 10 minute ka workout')).toBe(true);
    expect(isPlanRequest('squat shuru karo')).toBe(false);
  });
});

describe('buildPlan', () => {
  it('fills about the requested time and stays within it', () => {
    for (const minutes of [5, 10, 20]) {
      const plan = buildPlan({ minutes, focus: 'full', easier: false });
      expect(plan.items.length).toBeGreaterThan(1);
      const est = plan.items.reduce((s, i) => s + i.restSec + 15 + i.target * (i.exercise === 'jumping_jack' ? 1.5 : i.exercise === 'lunge' ? 4 : i.exercise === 'squat' ? 3 : 1), 0);
      expect(est).toBeLessThanOrEqual(minutes * 60);
    }
  });

  it('uses lighter targets and longer rest when easier', () => {
    const normal = buildPlan({ minutes: 10, focus: 'legs', easier: false });
    const easy = buildPlan({ minutes: 10, focus: 'legs', easier: true });
    expect(easy.items[0].target).toBeLessThan(normal.items[0].target);
    expect(easy.items[0].restSec).toBeGreaterThan(normal.items[0].restSec);
    expect(easy.items.every((i) => i.exercise === 'squat' || i.exercise === 'lunge')).toBe(true);
  });

  it('speaks a short intro', () => {
    const intro = planIntro(buildPlan({ minutes: 10, focus: 'full', easier: false }));
    expect(intro.en).toContain('10-minute full body');
    expect(intro.en).toContain('First up, Squats, 12 reps');
    expect(intro.roman).toContain('Pehla: Squats, 12 reps');
  });
});

import { estimateMinutes } from './planner';
import { planFitsTime } from './coachApi';

describe('plan length', () => {
  it('the offline plan fills the requested time', () => {
    for (const minutes of [5, 10, 15, 20]) {
      const plan = buildPlan({ minutes, focus: 'full', easier: false });
      expect(planFitsTime(plan, minutes)).toBe(true);
    }
  });
  it('rejects an AI plan that is far too short or too long', () => {
    const short = buildPlan({ minutes: 5, focus: 'legs', easier: false });
    expect(planFitsTime(short, 15)).toBe(false); // ~5 min plan for a 15 min request
    expect(planFitsTime(short, 2)).toBe(false); // way too long for a 2 min request
    expect(estimateMinutes([])).toBe(0);
  });
});
