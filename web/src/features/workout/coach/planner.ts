import type { ExerciseId } from '../events';
import { EXERCISES } from '../exercises';
import { line, type Line } from './lines';

// Keyless workout planner: turns "ghar pe 10 minute legs ka workout, halka"
// into a list of sets. An LLM can replace this later; this stays as the fallback.

export type Focus = 'full' | 'legs' | 'core' | 'cardio';

export interface PlanRequest {
  minutes: number;
  focus: Focus;
  easier: boolean;
}

export interface PlanItem {
  exercise: ExerciseId;
  target: number; // reps, or seconds for a hold
  restSec: number;
}

export interface Plan {
  title: string;
  minutes: number;
  focus: Focus;
  easier: boolean;
  items: PlanItem[];
}

const NUMBER_WORDS: Record<string, number> = {
  paanch: 5, panch: 5, पांच: 5, पाँच: 5, five: 5,
  das: 10, dus: 10, दस: 10, ten: 10,
  pandrah: 15, पंद्रह: 15, fifteen: 15,
  bees: 20, बीस: 20, twenty: 20,
  pachchees: 25, पच्चीस: 25,
  tees: 30, तीस: 30, thirty: 30,
};

const FOCUS_WORDS: Record<Exclude<Focus, 'full'>, string[]> = {
  legs: ['leg', 'legs', 'pair', 'pairon', 'tang', 'taang', 'thigh', 'टांग', 'टाँग', 'पैर', 'पैरों', 'लेग', 'लेग्स'],
  core: ['core', 'abs', 'pet', 'tummy', 'belly', 'पेट', 'कोर', 'एब्स'],
  cardio: ['cardio', 'pasina', 'paseena', 'fat', 'weight', 'vajan', 'wajan', 'stamina', 'कार्डियो', 'पसीना', 'वज़न', 'वजन', 'फैट', 'स्टैमिना'],
};

const EASY_WORDS = ['light', 'gentle', 'easier', 'aasan', 'asaan', 'easy', 'halka', 'beginner', 'shuruaat', 'आसान', 'हल्का', 'शुरुआत', 'बिगिनर'];
const PLAN_WORDS = ['workout', 'plan', 'minute', 'minutes', 'min', 'routine', 'वर्कआउट', 'प्लान', 'मिनट'];

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[.,!?।"'“”‘’\-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** True when the user is asking for a whole workout rather than one exercise. */
export function isPlanRequest(text: string): boolean {
  const w = words(text);
  return w.some((x) => PLAN_WORDS.includes(x));
}

export function parsePlanRequest(text: string, defaultEasier = false): PlanRequest {
  const w = words(text);
  let minutes = 10;
  for (let i = 0; i < w.length; i++) {
    const n = Number(w[i].replace(/[^\d]/g, ''));
    const unitNext = /^(min|mins|minute|minutes|मिनट)/.test(w[i + 1] ?? '');
    const inline = /^\d+(min|m)$/.test(w[i]);
    if ((Number.isFinite(n) && n > 0 && (unitNext || inline)) || (NUMBER_WORDS[w[i]] && unitNext)) {
      minutes = Number.isFinite(n) && n > 0 ? n : NUMBER_WORDS[w[i]];
      break;
    }
  }
  minutes = Math.max(3, Math.min(30, minutes));

  let focus: Focus = 'full';
  for (const [f, list] of Object.entries(FOCUS_WORDS) as [Exclude<Focus, 'full'>, string[]][]) {
    if (w.some((x) => list.includes(x))) {
      focus = f;
      break;
    }
  }
  const easier = defaultEasier || w.some((x) => EASY_WORDS.includes(x));
  return { minutes, focus, easier };
}

const CIRCUITS: Record<Focus, ExerciseId[]> = {
  full: ['squat', 'pushup', 'jumping_jack', 'lunge', 'plank'],
  legs: ['squat', 'lunge', 'squat', 'lunge'],
  core: ['plank', 'pushup', 'plank', 'jumping_jack'],
  cardio: ['jumping_jack', 'squat', 'jumping_jack', 'lunge'],
};

const TARGET = {
  normal: { squat: 12, pushup: 10, lunge: 10, jumping_jack: 20, plank: 30 },
  easier: { squat: 8, pushup: 6, lunge: 6, jumping_jack: 12, plank: 20 },
} satisfies Record<string, Record<ExerciseId, number>>;

// Rough seconds per rep, to fill the requested time.
const SEC_PER_REP: Record<ExerciseId, number> = { squat: 3, pushup: 3, lunge: 4, jumping_jack: 1.5, plank: 1 };

const FOCUS_NAME: Record<Focus, string> = { full: 'Full body', legs: 'Legs', core: 'Core', cardio: 'Cardio' };

export const FOCUS_LABEL = FOCUS_NAME;

export function buildPlan(req: PlanRequest): Plan {
  const targets = req.easier ? TARGET.easier : TARGET.normal;
  const restSec = req.easier ? 40 : 30;
  const budget = req.minutes * 60;
  const items: PlanItem[] = [];
  let used = 0;
  const circuit = CIRCUITS[req.focus];
  for (let i = 0; items.length < 24; i++) {
    const exercise = circuit[i % circuit.length];
    const target = targets[exercise];
    const work = target * SEC_PER_REP[exercise] + 15; // + setup time
    if (items.length > 0 && used + work + restSec > budget) break;
    items.push({ exercise, target, restSec });
    used += work + restSec;
  }
  return {
    title: `${req.minutes}-minute ${FOCUS_NAME[req.focus]}${req.easier ? ' (beginner)' : ''}`,
    minutes: req.minutes,
    focus: req.focus,
    easier: req.easier,
    items,
  };
}

/** Rough total minutes for a list of sets: work time + 15 s setup + rest. */
export function estimateMinutes(items: PlanItem[]): number {
  const sec = items.reduce((t, i) => t + i.target * SEC_PER_REP[i.exercise] + 15 + i.restSec, 0);
  return sec / 60;
}

export function targetText(item: PlanItem): string {
  return EXERCISES[item.exercise].kind === 'hold' ? `${item.target} sec` : `${item.target} reps`;
}

/** What the coach says when the plan is ready. */
export function planIntro(plan: Plan): Line {
  const first = plan.items[0];
  const names = Array.from(new Set(plan.items.map((i) => EXERCISES[i.exercise].name)));
  const firstName = EXERCISES[first.exercise].name;
  const t = targetText(first);
  return line(
    `Your ${plan.title.toLowerCase()} workout is ready: ${names.join(', ')}. ${plan.items.length} sets. First up, ${firstName}, ${t}.`,
    `${plan.title} ready hai: ${names.join(', ')}. Total ${plan.items.length} sets. Pehla: ${firstName}, ${t}.`,
    `${plan.title} रेडी है: ${names.join(', ')}। टोटल ${plan.items.length} सेट्स। पहला: ${firstName}, ${t}।`,
  );
}
