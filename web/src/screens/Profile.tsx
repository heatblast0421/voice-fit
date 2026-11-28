import { useEffect, useState } from 'react';
import { coachApi } from '../coach/api';
import { useConversation } from '../engine/conversation';
import { FIELDS, setProfile, useProfile, type Field } from '../shared/profile';
import { Icon, nf } from '../ui/kit';
import VoicePicker from './VoicePicker';

const LABEL: Record<Field, { label: string; unit: string; min: number; max: number; step: number }> = {
  age: { label: 'Umar', unit: 'saal', min: 10, max: 100, step: 1 },
  height_cm: { label: 'Height', unit: 'cm', min: 100, max: 230, step: 1 },
  weight_kg: { label: 'Weight abhi', unit: 'kg', min: 25, max: 250, step: 0.1 },
  goal_weight_kg: { label: 'Target weight', unit: 'kg', min: 25, max: 250, step: 0.1 },
};
const NOTE_TEXT: Record<string, string> = {
  goal_below_healthy_bmi: 'Target weight healthy BMI se kam tha, isliye healthy minimum rakha hai.',
  no_deficit_safety: 'Safety ke liye calorie deficit nahi rakha (umar, pregnancy ya BMI). Doctor se salah lein.',
  raised_to_floor: 'Target ko safe minimum tak rakha gaya hai.',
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
    if (bad) { setMsg(`${LABEL[bad].label} ${LABEL[bad].min} se ${LABEL[bad].max} ${LABEL[bad].unit} ke beech daaliye.`); return; }
    setSaving(true); setMsg('');
    try {
      const r = await coachApi.targets(vals);
      setProfile(vals);
      if (r.complete) { await c.applyTargets(r, vals.weight_kg); setMsg('Target update ho gaya, diary mein bhi.'); }
    } catch { setMsg('Server tak nahi pahunch paye. Thodi der mein dobara koshish karein.'); }
    setSaving(false);
  }

  const goalLine = t && ({
    lose: `${p.weight_kg} se ${t.goal_weight_kg} kg, lagbhag ${t.weeks_to_goal} hafte`,
    gain: `${p.weight_kg} se ${t.goal_weight_kg} kg, lagbhag ${t.weeks_to_goal} hafte`,
    maintain: 'Abhi ka weight maintain karna',
  }[t.mode]);

  return (
    <div className="page profile">
      <header className="page-head">
        <span className="eyebrow">Aapki details aur settings</span>
        <h1 className="display">Profile</h1>
      </header>

      <div className="profile-grid">
        <section className="hero targets" aria-label="Roz ka target">
          {t ? (
            <>
              <p className="hero-kicker">Roz ka target</p>
              <div className="targets-num"><span className="num">{nf.format(t.target_kcal)}</span><small>kcal</small></div>
              <div className="pills">
                <span><i style={{ background: 'var(--mehendi)' }} />{t.target_protein} g protein</span>
                <span><i style={{ background: '#2a1800' }} />{goalLine}</span>
              </div>
              {t.notes.map((n) => NOTE_TEXT[n] && <p key={n} className="targets-note">{NOTE_TEXT[n]}</p>)}
              <p className="targets-meta">BMR {nf.format(t.bmr)} · Maintenance {nf.format(t.tdee)} kcal · BMI {t.bmi}<br />Mifflin-St Jeor formula, deficit max 500 kcal/din, safe minimum ke saath.</p>
            </>
          ) : (
            <>
              <p className="hero-kicker">Target abhi set nahi hai</p>
              <h2 className="hero-title">4 sawaal ka jawab dijiye</h2>
              <p className="hero-text">Neeche bhariye, ya bolkar setup karein.</p>
            </>
          )}
          <button className="btn btn-dark" onClick={c.startOnboarding}><span className="btn-mic">🎤</span> Voice se {t ? 'dobara ' : ''}setup</button>
        </section>

        <section className="card">
          <h2 className="card-title">Aapki details</h2>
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
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Calculate ho raha hai…' : 'Target calculate karein'}</button>
              {msg && <p className="muted" role="status">{msg}</p>}
            </div>
          </form>
        </section>

        <section className="card">
          <h2 className="card-title">Coach ki bhasha</h2>
          <div className="seg" role="group" aria-label="Bhasha">
            <button className={p.lang === 'hi' ? 'on' : ''} onClick={() => setProfile({ lang: 'hi' })}>हिंदी / Hinglish</button>
            <button className={p.lang === 'en' ? 'on' : ''} onClick={() => setProfile({ lang: 'en' })}>English</button>
          </div>
          <p className="muted small">Aap jis bhasha mein bolenge, coach usi mein jawab degi. Ye setup ke sawaalon ki bhasha hai.</p>
        </section>

        <section className="card">
          <h2 className="card-title">Awaaz</h2>
          {c.caps?.sarvam ? <VoicePicker /> : <p className="muted">Sarvam key set nahi hai, isliye browser ki awaaz chal rahi hai.</p>}
        </section>

        <section className="card">
          <h2 className="card-title">Coach ko yaad hai</h2>
          {c.notes.length === 0 && <p className="muted">Boliye “main vegetarian hoon, anda nahi khata” aur coach yaad rakhegi. Sujhaav isi hisaab se aayenge.</p>}
          <div className="notes">
            {c.notes.map((n, i) => (
              <span className="note" key={`${n}-${i}`}>{n}<button onClick={() => void c.removeNote(i)} aria-label={`Bhool jao: ${n}`}>{Icon.close}</button></span>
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
          <p className="muted small">Sirf diet aur fitness salah, medical salah nahi. Allergy ke liye label zaroor padhiye.</p>
        </section>
      </div>
    </div>
  );
}
