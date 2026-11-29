import { useEffect, useState } from 'react';
import { coachApi } from '../coach/api';
import { useConversation } from '../engine/conversation';
import { FIELDS, setProfile, useProfile, type Field } from '../shared/profile';
import { Icon, nf } from '../ui/kit';
import VoicePicker from './VoicePicker';

const LABEL: Record<Field, { label: string; unit: string; min: number; max: number; step: number }> = {
  age: { label: 'Age', unit: 'years', min: 10, max: 100, step: 1 },
  height_cm: { label: 'Height', unit: 'cm', min: 100, max: 230, step: 1 },
  weight_kg: { label: 'Current weight', unit: 'kg', min: 25, max: 250, step: 0.1 },
  goal_weight_kg: { label: 'Goal weight', unit: 'kg', min: 25, max: 250, step: 0.1 },
};
const NOTE_TEXT: Record<string, string> = {
  goal_below_healthy_bmi: 'Your goal weight was below a healthy BMI, so the goal is set to the healthy minimum.',
  no_deficit_safety: 'No calorie deficit is set, for safety (age, pregnancy or BMI). Please check with a doctor.',
  raised_to_floor: 'Your target is raised to the safe minimum.',
};

interface Status { coach?: { llm: boolean; model: string | null }; diary?: { sarvam: boolean; llm: boolean }; workout?: { llm: boolean; sarvam: boolean } }

export default function Profile() {
  const p = useProfile();
  const c = useConversation();
  const [form, setForm] = useState<Record<Field, string>>(() => Object.fromEntries(FIELDS.map((f) => [f, p[f] != null ? String(p[f]) : ''])) as Record<Field, string>);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [status, setStatus] = useState<Status>({});
  const t = p.targets;

  useEffect(() => { setForm(Object.fromEntries(FIELDS.map((f) => [f, p[f] != null ? String(p[f]) : ''])) as Record<Field, string>); }, [p.age, p.height_cm, p.weight_kg, p.goal_weight_kg]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const get = (u: string) => fetch(u).then((r) => r.json()).catch(() => undefined);
    void Promise.all([get('/api/coach/health'), get('/api/diary/status'), get('/api/workout/health')])
      .then(([coach, diary, workout]) => setStatus({ coach, diary, workout }));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const vals = Object.fromEntries(FIELDS.map((f) => [f, Number(form[f])])) as Record<Field, number>;
    const bad = FIELDS.find((f) => !(vals[f] >= LABEL[f].min && vals[f] <= LABEL[f].max));
    if (bad) { setMsg(`Enter a ${LABEL[bad].label.toLowerCase()} between ${LABEL[bad].min} and ${LABEL[bad].max} ${LABEL[bad].unit}.`); return; }
    setSaving(true); setMsg('');
    try {
      const r = await coachApi.targets(vals);
      setProfile(vals);
      if (r.complete) { await c.applyTargets(r, vals.weight_kg); setMsg('Target updated, in your diary too.'); }
    } catch { setMsg("Can't reach the server. Try again in a moment."); }
    setSaving(false);
  }

  const goalLine = t && ({
    lose: `${p.weight_kg} to ${t.goal_weight_kg} kg in about ${t.weeks_to_goal} weeks`,
    gain: `${p.weight_kg} to ${t.goal_weight_kg} kg in about ${t.weeks_to_goal} weeks`,
    maintain: 'Maintain your current weight',
  }[t.mode]);

  return (
    <div className="page profile">
      <header className="page-head">
        <span className="eyebrow">Your details and settings</span>
        <h1 className="display">Profile</h1>
      </header>

      <div className="profile-grid">
        <section className="hero targets" aria-label="Daily target">
          {t ? (
            <>
              <p className="hero-kicker">Daily target</p>
              <div className="targets-num"><span className="num">{nf.format(t.target_kcal)}</span><small>kcal</small></div>
              <div className="pills">
                <span><i style={{ background: 'var(--mehendi)' }} />{t.target_protein} g protein</span>
                <span><i style={{ background: 'var(--violet)' }} />{goalLine}</span>
              </div>
              {t.notes.map((n) => NOTE_TEXT[n] && <p key={n} className="targets-note">{NOTE_TEXT[n]}</p>)}
              <p className="targets-meta">BMR {nf.format(t.bmr)} · Maintenance {nf.format(t.tdee)} kcal · BMI {t.bmi}<br />Mifflin-St Jeor formula, a deficit of at most 500 kcal a day, never below a safe minimum.</p>
            </>
          ) : (
            <>
              <p className="hero-kicker">No target set yet</p>
              <h2 className="hero-title">Answer 4 quick questions</h2>
              <p className="hero-text">Fill them in below, or set up by voice.</p>
            </>
          )}
          <button className="btn btn-dark" onClick={c.startOnboarding}><span className="btn-mic">🎤</span> {t ? 'Redo setup by voice' : 'Set up by voice'}</button>
        </section>

        <section className="card">
          <h2 className="card-title">Your details</h2>
          <form className="fields" onSubmit={save}>
            {FIELDS.map((f) => (
              <label key={f} className="field">
                <span>{LABEL[f].label}</span>
                <div className="field-input">
                  <input type="number" inputMode="decimal" min={LABEL[f].min} max={LABEL[f].max} step={LABEL[f].step} value={form[f]}
                    onChange={(e) => setForm({ ...form, [f]: e.target.value })} required />
                  <em>{LABEL[f].unit}</em>
                </div>
              </label>
            ))}
            <div className="fields-foot">
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Calculating…' : 'Calculate target'}</button>
              {msg && <p className="muted" role="status">{msg}</p>}
            </div>
          </form>
        </section>

        <section className="card">
          <h2 className="card-title">Coach language</h2>
          <div className="seg" role="group" aria-label="Coach language">
            <button className={p.lang === 'en' ? 'on' : ''} onClick={() => setProfile({ lang: 'en', langChosen: true })}>English</button>
            <button className={p.lang === 'hi' ? 'on' : ''} onClick={() => setProfile({ lang: 'hi', langChosen: true })}>Hinglish</button>
          </div>
          <p className="muted small">
            {p.lang === 'en'
              ? 'You talk to the coach and log food in English. The coach listens and replies in English, with an English voice.'
              : 'You talk to the coach and log food in Hinglish. The coach listens and replies in Hinglish, with a Hinglish voice.'}
          </p>
        </section>

        <section className="card">
          <h2 className="card-title">Coach voice</h2>
          {c.caps?.sarvam ? <VoicePicker /> : <p className="muted">No Sarvam key is set, so the browser's own voice is used.</p>}
        </section>

        <section className="card">
          <h2 className="card-title">What the coach remembers</h2>
          {c.notes.length === 0 && <p className="muted">Say “I'm vegetarian and don't eat eggs” and the coach will remember it. Suggestions will follow it.</p>}
          <div className="notes">
            {c.notes.map((n, i) => (
              <span className="note" key={`${n}-${i}`}>{n}<button onClick={() => void c.removeNote(i)} aria-label={`Forget: ${n}`}>{Icon.close}</button></span>
            ))}
          </div>
        </section>

        <section className="card">
          <h2 className="card-title">Services</h2>
          <ul className="status">
            <li><span className={`dot ${status.coach?.llm ? 'on' : ''}`} />AI coach {status.coach?.llm ? `(${status.coach.model})` : '— rules mode'}</li>
            <li><span className={`dot ${status.diary?.llm ? 'on' : ''}`} />Diary brain {status.diary?.llm ? 'AI' : '— phrase rules'}</li>
            <li><span className={`dot ${status.diary?.sarvam ? 'on' : ''}`} />Sarvam voice {status.diary?.sarvam ? 'on' : '— browser voice'}</li>
            <li><span className={`dot ${status.workout?.llm ? 'on' : ''}`} />Workout planner {status.workout?.llm ? 'AI' : '— offline planner'}</li>
          </ul>
          <p className="muted small">Diet and fitness guidance only, not medical advice. If you have allergies, always read the label.</p>
        </section>
      </div>
    </div>
  );
}
