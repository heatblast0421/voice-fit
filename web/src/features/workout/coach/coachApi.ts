import type { SetSummary } from '../events';
import { buildPlan, estimateMinutes, parsePlanRequest, type Plan } from './planner';
import { ORDER } from '../exercises';

// Talks to our optional API service (/api/workout). Every call falls back to the
// offline coach when the service is missing, has no key, or fails.

export interface Health {
  llm: boolean;
  sarvam: boolean;
  /** A Sarvam key is set but Sarvam refused it. */
  sarvamRejected?: boolean;
}

let healthCache: Promise<Health> | null = null;

export function getHealth(): Promise<Health> {
  if (!healthCache) {
    healthCache = fetch('/api/workout/health', { signal: AbortSignal.timeout(3000) })
      .then((r) => (r.ok ? r.json() : { llm: false, sarvam: false }))
      .then((h) => ({ llm: !!h.llm, sarvam: !!h.sarvam, sarvamRejected: !!h.sarvamRejected }))
      .catch(() => ({ llm: false, sarvam: false }));
  }
  return healthCache;
}

function validPlan(p: unknown): p is Plan {
  if (!p || typeof p !== 'object') return false;
  const plan = p as Plan;
  return (
    typeof plan.title === 'string' &&
    Array.isArray(plan.items) &&
    plan.items.length > 0 &&
    plan.items.length <= 24 &&
    plan.items.every(
      (i) =>
        ORDER.includes(i.exercise) &&
        Number.isFinite(i.target) &&
        i.target > 0 &&
        i.target <= 120 &&
        Number.isFinite(i.restSec) &&
        i.restSec >= 10 &&
        i.restSec <= 180,
    )
  );
}

/** Accept an AI plan only if it lasts within about -30% / +25% of the minutes asked for. */
export function planFitsTime(plan: Plan, minutes: number): boolean {
  const m = estimateMinutes(plan.items);
  return m >= minutes * 0.7 && m <= minutes * 1.25;
}

export async function makePlan(
  text: string,
  easier: boolean,
  lang: 'en' | 'hi' = 'en',
): Promise<{ plan: Plan; source: 'ai' | 'offline'; say?: string }> {
  const req = parsePlanRequest(text, easier);
  const offline = buildPlan(req);
  const h = await getHealth();
  if (!h.llm) return { plan: offline, source: 'offline' };
  try {
    const r = await fetch('/api/workout/plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, request: req, lang }),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw new Error(String(r.status));
    const data = await r.json();
    if (!validPlan(data.plan)) throw new Error('invalid plan');
    const plan: Plan = { ...offline, ...data.plan, minutes: req.minutes, focus: req.focus, easier: req.easier };
    // A plan far shorter or longer than asked is not what the user wanted: use the offline plan, which fills the time.
    if (!planFitsTime(plan, req.minutes)) throw new Error('plan does not fit the requested time');
    return { plan, source: 'ai', say: typeof data.say === 'string' ? data.say : undefined };
  } catch (err) {
    console.warn('AI plan failed, using offline plan', err);
    return { plan: offline, source: 'offline' };
  }
}

/** Optional AI set review: one or two short Hinglish sentences. Null = use the offline summary. */
export async function aiSetReview(
  summary: SetSummary,
  previous: SetSummary | null,
  lang: 'en' | 'hi' = 'en',
): Promise<string | null> {
  const h = await getHealth();
  if (!h.llm) return null;
  try {
    const r = await fetch('/api/workout/coach', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ summary, previous, lang }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return null;
    const data = await r.json();
    return typeof data.say === 'string' && data.say.trim() ? data.say.trim() : null;
  } catch {
    return null;
  }
}

/** A tailored spoken explanation of one live correction (null when no AI key, or too slow). */
export async function aiCueDetail(
  exercise: string,
  fault: string,
  bottomDeg: number | null,
  lang: 'en' | 'hi',
): Promise<string | null> {
  const h = await getHealth();
  if (!h.llm) return null;
  try {
    const r = await fetch('/api/workout/cue', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ exercise, fault, bottomDeg, lang }),
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return null;
    const data = await r.json();
    return typeof data.say === 'string' && data.say.trim() ? data.say.trim() : null;
  } catch {
    return null;
  }
}
