// Demo profile: when the diary has demo history (see services/diary-api/src/seed.js) and this browser has
// no profile yet, fill in the demo user (28 y, 172 cm, latest logged weight, goal 68 kg) and calculate the
// targets the normal way, so the Today ring and Analytics look like an app in real use. Runs once per browser.
import { useEffect } from 'react';
import { coachApi } from '../coach/api';
import { api as diaryApi } from '../diary/api';
import { useConversation } from '../engine/conversation';
import { getProfile, isComplete, setProfile, type Targets } from './profile';

const FLAG = 'bolofit.demoProfile.v1';
const DEMO = { age: 28, height_cm: 172, goal_weight_kg: 68 };

function alreadyRan(): boolean {
  try { return localStorage.getItem(FLAG) === '1'; } catch { return true; }
}
function markRan() {
  try { localStorage.setItem(FLAG, '1'); } catch { /* storage blocked: nothing to remember */ }
}

/** Fill in the demo user now (used by "Skip setup"), whatever was stored before. Returns false if there is no demo history. */
export async function fillDemoProfile(applyTargets: (t: Targets, kg: number) => Promise<void>): Promise<boolean> {
  try {
    const h = await diaryApi.history(14);
    const kg = h.weights.at(-1)?.kg ?? 74;
    const vals = { ...DEMO, weight_kg: kg };
    const t = await coachApi.targets(vals);
    if (!('complete' in t) || !t.complete) return false;
    setProfile(vals);
    await applyTargets(t, kg);
    markRan();
    return true;
  } catch {
    return false;
  }
}

export function useDemoProfile() {
  const { applyTargets } = useConversation();
  useEffect(() => {
    if (alreadyRan() || isComplete(getProfile())) return;
    let cancelled = false;
    void (async () => {
      try {
        const h = await diaryApi.history(14);
        const kg = h.weights.at(-1)?.kg;
        if (!kg || cancelled) return; // no demo history (DEMO_HISTORY=0): leave the profile empty
        const vals = { ...DEMO, weight_kg: kg };
        const t = await coachApi.targets(vals);
        if (cancelled || !('complete' in t) || !t.complete) return;
        setProfile(vals);
        await applyTargets(t, kg);
        markRan();
      } catch {
        /* a service is down: try again on the next load */
      }
    })();
    return () => { cancelled = true; };
  }, [applyTargets]);
}
