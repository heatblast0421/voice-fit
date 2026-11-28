import type { ExerciseId } from '../events';
import { EXERCISES, ORDER } from '../exercises';
import { useEffect, useState } from 'react';
import { lastSet, parseWeightInput } from '../storage';
import { ArrowIcon, MicIcon, ShieldIcon } from './Icons';

interface Props {
  easier: boolean;
  onEasierChange: (on: boolean) => void;
  onStart: (id: ExerciseId) => void;
  onPlan: (text: string) => void;
  weightKg: number | null;
  /** Weight from the shared Bolo Fit profile; when set it is used for calories and shown read-only. */
  profileWeightKg?: number | null;
  onWeightChange: (kg: number | null) => void;
  showCalories: boolean;
  onShowCaloriesChange: (on: boolean) => void;
}

const PRESETS = [
  {
    title: 'Full body',
    minutes: 10,
    text: '10 minute full body workout',
    note: 'Squats, push-ups, jacks, lunges, plank',
  },
  { title: 'Legs', minutes: 10, text: '10 minute legs workout', note: 'Squats and lunges' },
  { title: 'Cardio', minutes: 5, text: '5 minute cardio workout', note: 'Jumping jacks first' },
  { title: 'Core', minutes: 8, text: '8 minute core workout', note: 'Planks and push-ups' },
];

const SAY = [
  '“10 minute full body workout”',
  '“Start push-ups”',
  '“Pause”',
  '“Next”',
  '“Make it easier”',
  '“Speak Hinglish”',
  '“Finish”',
];

export function Home({
  easier,
  onEasierChange,
  onStart,
  onPlan,
  weightKg,
  profileWeightKg = null,
  onWeightChange,
  showCalories,
  onShowCaloriesChange,
}: Props) {
  // What is typed in the weight box is kept separate from the saved weight, so a half-typed
  // number ("7" on the way to "72") is never wiped.
  const [draft, setDraft] = useState(weightKg === null ? '' : String(weightKg));
  useEffect(() => {
    // The weight can also change by voice ("my weight is 70").
    setDraft(weightKg === null ? '' : String(weightKg));
  }, [weightKg]);

  return (
    <div className="home">
      <section className="hero-card home-hero">
        <div className="hero-copy">
          <div className="hero-eyebrow">Your voice-first home trainer</div>
          <h2 className="hero-title">
            Just say it. <em>Your coach does the rest.</em>
          </h2>
          <p className="hero-lead">
            Tell your coach what you want to train. It watches through the camera, counts every rep out loud and
            corrects your form while you move.
          </p>
          <ul className="hero-pills" aria-label="Things you can say">
            {SAY.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
        <button className="hero-cta" onClick={() => onPlan(PRESETS[0].text)}>
          <span className="hero-cta-orb" aria-hidden="true">
            <MicIcon />
          </span>
          10 min full body
        </button>
      </section>

      <section>
        <div className="section-head">
          <h3>Guided workouts</h3>
          <span className="muted">or just say how long and what to train</span>
        </div>
        <div className="grid presets">
          {PRESETS.map((p) => (
            <button key={p.title} className="card preset" onClick={() => onPlan(p.text)}>
              <div className="preset-min">
                {p.minutes}
                <small>min</small>
              </div>
              <div className="card-title">{p.title}</div>
              <div className="muted small">{p.note}</div>
              <ArrowIcon className="card-arrow" />
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="section-head">
          <h3>Single exercise</h3>
          <span className="muted">free practice with rep counting</span>
        </div>
        <div className="grid exercises">
          {ORDER.map((id) => {
            const info = EXERCISES[id];
            const last = lastSet(id);
            return (
              <button key={id} className="card exercise" onClick={() => onStart(id)}>
                <div className="card-top">
                  <span className="pill">{info.view === 'side' ? 'Side view' : 'Front view'}</span>
                  <span className="muted small">{info.blurb}</span>
                </div>
                <div className="card-title">{info.name}</div>
                <div className="muted small">{info.setupText}</div>
                {last && (
                  <div className="card-last">
                    Last time · {last.reps} {info.kind === 'hold' ? 'sec' : 'reps'}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="settings" aria-label="Settings">
        {profileWeightKg !== null ? (
          <div className="setting">
            <div>
              <div className="setting-title">Your weight</div>
              <div className="muted small">From your Bolo Fit profile. Used for calorie estimates only.</div>
            </div>
            <div className="weight-fixed">
              {profileWeightKg}
              <small>kg</small>
            </div>
          </div>
        ) : (
          <div className="setting">
            <div>
              <div className="setting-title">Your weight</div>
              <div className="muted small">
                Used for calorie estimates only, kept on this device. Or say “my weight is 70”.
              </div>
            </div>
            <label className="weight-input">
              <input
                type="number"
                inputMode="decimal"
                min={30}
                max={200}
                step={0.5}
                placeholder="60"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  const r = parseWeightInput(e.target.value);
                  if (r.kind === 'valid') onWeightChange(r.kg);
                  else if (r.kind === 'empty') onWeightChange(null);
                }}
                onBlur={() => setDraft(weightKg === null ? '' : String(weightKg))}
                aria-label="Your weight in kilograms"
              />
              <span>kg</span>
            </label>
          </div>
        )}
        <div className="setting">
          <div>
            <div className="setting-title">Show calorie estimates</div>
            <div className="muted small">Optional. Shown as a rounded range, never as a target.</div>
          </div>
          <label className="switch">
            <input type="checkbox" checked={showCalories} onChange={(e) => onShowCaloriesChange(e.target.checked)} />
            <span />
          </label>
        </div>
        <div className="setting">
          <div>
            <div className="setting-title">Beginner mode</div>
            <div className="muted small">Easier targets, longer rest, gentler depth checks.</div>
          </div>
          <label className="switch">
            <input type="checkbox" checked={easier} onChange={(e) => onEasierChange(e.target.checked)} />
            <span />
          </label>
        </div>
      </section>

      <p className="fine">
        <ShieldIcon /> Video never leaves your device: body tracking runs right here in your browser. Bolo Fit is a
        coach, not a medical device. Stop if you feel pain, dizziness or shortness of breath, and talk to a doctor.
      </p>
    </div>
  );
}
