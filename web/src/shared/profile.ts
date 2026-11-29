// The user's profile, shared by every screen: the 4 onboarding answers, the calculated targets and
// preferences. Lives in this browser (localStorage); the targets are also written to the diary as goals.
import { useSyncExternalStore } from 'react';

export interface Targets {
  complete: true;
  mode: 'lose' | 'gain' | 'maintain';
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
