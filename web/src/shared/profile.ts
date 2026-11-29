// The user's profile, shared by every screen: the 4 onboarding answers, the calculated targets and
// preferences. Lives in this browser (localStorage); the targets are also written to the diary as goals.
import { useSyncExternalStore } from 'react';

export type GoalType = 'lose' | 'gain' | 'recomp' | 'maintain';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active';

/** The four goals and what each one does to the calorie target. */
export const GOALS: { id: GoalType; label: string; text: string }[] = [
  { id: 'lose', label: 'Weight loss', text: 'Lose fat with a daily calorie deficit (at most 500 kcal, never below a safe minimum).' },
  { id: 'gain', label: 'Muscle gain', text: 'Build size with a small surplus (+300 kcal) and high protein.' },
  { id: 'recomp', label: 'Recomposition', text: 'Lose fat and build muscle together: a small deficit (up to 250 kcal) and very high protein.' },
  { id: 'maintain', label: 'Maintain', text: 'Stay at your current weight: eat at maintenance.' },
];

/** The activity levels (the same four as MyFitnessPal) and the multiplier each applies to BMR. */
export const ACTIVITIES: { id: Activity; label: string; factor: number; text: string }[] = [
  { id: 'sedentary', label: 'Sedentary', factor: 1.2, text: 'Desk job or mostly sitting, little or no exercise.' },
  { id: 'light', label: 'Lightly active', factor: 1.375, text: 'On your feet some of the day, or light exercise and walks 1 to 3 days a week.' },
  { id: 'moderate', label: 'Active', factor: 1.55, text: 'Exercise 3 to 5 days a week, or a job with regular movement.' },
  { id: 'active', label: 'Very active', factor: 1.725, text: 'Hard training 6 to 7 days a week, or a physical job.' },
];

export interface Targets {
  complete: true;
  mode: GoalType;
  goal_type: GoalType;
  activity: Activity;
  activity_factor: number;
  /** Calories a day against maintenance: negative is a deficit. */
  adjustment_kcal: number;
  weekly_change_kg: number;
  weekly_change_pct: number;
  bf_pct: number;
  /** True when body fat is guessed from BMI, age and sex rather than entered. */
  bf_estimated: boolean;
  /** Change in body fat, in percentage points a week. */
  bf_change_per_week: number;
  fat_mass_kg: number;
  lean_mass_kg: number;
  ffmi: number;
  ffmi_normalized: number;
  target_kcal: number;
  target_protein: number;
  bmr: number;
  tdee: number;
  bmi: number;
  goal_weight_kg: number;
  weeks_to_goal: number | null;
  notes: string[];
}

export interface Profile {
  age?: number;
  height_cm?: number;
  weight_kg?: number;
  goal_weight_kg?: number;
  goal_type?: GoalType;
  activity?: Activity;
  /** Optional: with it, body fat, FFMI and the weekly body-fat change are measured, not guessed. */
  body_fat_pct?: number;
  sex?: 'male' | 'female';
  targets?: Targets | null;
  /** Coach language: 'en' = English (default), 'hi' = Hinglish. */
  lang: 'hi' | 'en';
  /** True once the user picked the language themselves (older saves defaulted to Hinglish without asking). */
  langChosen?: boolean;
}

const KEY = 'bolofit.profile.v2';
const DEFAULT: Profile = { lang: 'en' };
const listeners = new Set<() => void>();

function read(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT;
    const saved = { ...DEFAULT, ...JSON.parse(raw) } as Profile;
    return saved.langChosen ? saved : { ...saved, lang: 'en' }; // English first unless the user chose Hinglish
  } catch {
    return DEFAULT;
  }
}

let current = read();

export function getProfile(): Profile {
  return current;
}

export function setProfile(patch: Partial<Profile>) {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage blocked: lasts until reload */ }
  listeners.forEach((l) => l());
}

export function resetProfile() {
  current = { lang: current.lang, langChosen: current.langChosen };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export function useProfile(): Profile {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => current,
  );
}

export const FIELDS = ['age', 'height_cm', 'weight_kg', 'goal_weight_kg'] as const;
export type Field = (typeof FIELDS)[number];

export const isComplete = (p: Profile) => FIELDS.every((f) => typeof p[f] === 'number') && !!p.targets?.complete;

/** Diary goals from the targets: protein from the coach, fat 25 % of calories, carbs the rest, water 35 ml/kg. */
export function goalsFrom(t: Targets, weightKg: number) {
  const fat = Math.round((t.target_kcal * 0.25) / 9);
  const carbs = Math.max(50, Math.round((t.target_kcal - t.target_protein * 4 - fat * 9) / 4));
  const water = Math.min(4000, Math.max(2000, Math.round((weightKg * 35) / 250) * 250));
  return { kcal: t.target_kcal, protein: t.target_protein, fat, carbs, water };
}

/** The profile fields the coach service needs to work out targets (used by chat and the Profile form). */
export function coachProfile(p: Profile) {
  return {
    age: p.age, height_cm: p.height_cm, weight_kg: p.weight_kg, goal_weight_kg: p.goal_weight_kg,
    goal_type: p.goal_type, activity: p.activity, body_fat_pct: p.body_fat_pct, sex: p.sex,
  };
}
