import { useCallback } from 'react';
import { api as diaryApi } from '../diary/api';
import { today, useConversation } from '../engine/conversation';
import { WorkoutApp } from '../features/workout/WorkoutApp';
import { useProfile } from '../shared/profile';

// The camera workout coach. Each finished set is written to today's diary as exercise,
// so its calories count on the Aaj screen and in the coach's answers.
export default function WorkoutScreen() {
  const profile = useProfile();
  const { setDiary } = useConversation();

  const onSetDone = useCallback((s: { name: string; reps: number; sets: number; durationSec: number; activeSec?: number; kcalLow: number; kcalHigh: number; exercise: string }) => {
    const kcal = Math.max(1, Math.round((s.kcalLow + s.kcalHigh) / 2));
    const plank = s.exercise === 'plank';
    void diaryApi
      .commit(today(), plank
        ? { intent: 'log_exercise', kind: 'cardio', name: `${s.name} (camera)`, minutes: Math.max(1, Math.round((s.activeSec ?? s.reps) / 60)), kcal }
        : { intent: 'log_exercise', kind: 'strength', name: `${s.name} (camera)`, sets: s.sets || 1, reps: s.reps, kcal })
      .then(setDiary)
      .catch(() => { /* diary offline: the workout keeps going */ });
  }, [setDiary]);

  return <WorkoutApp weightKg={profile.weight_kg} lang={profile.lang} onSetDone={onSetDone} />;
}
