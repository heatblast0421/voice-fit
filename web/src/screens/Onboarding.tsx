import { useEffect, useRef, useState } from 'react';
import { useConversation } from '../engine/conversation';
import { Icon, micLabel, Orb } from '../ui/kit';

const STEPS = ['age', 'height_cm', 'weight_kg', 'goal_weight_kg', 'confirm'];
const STEP_LABEL: Record<string, string> = { age: 'Umar', height_cm: 'Height', weight_kg: 'Weight', goal_weight_kg: 'Target weight', confirm: 'Pakka karein', fix: 'Sudhaar' };
const EXAMPLE: Record<string, string> = {
  age: '“28 saal”', height_cm: '“5 foot 6 inch” ya “168 cm”', weight_kg: '“72 kilo”', goal_weight_kg: '“65 kilo”', confirm: '“haan” ya “weight galat hai”', fix: '“weight galat hai”',
};

// Voice onboarding: 4 questions, the mic opens by itself after each one. Typing works too.
export default function Onboarding() {
  const c = useConversation();
  const [typed, setTyped] = useState('');
  const dialog = useRef<HTMLDivElement>(null);
  const step = c.onboard.step ?? 'age';
  const idx = Math.max(0, STEPS.indexOf(step === 'fix' ? 'confirm' : step));
  const question = [...c.log].reverse().find((m) => m.who === 'coach' && m.tag === 'setup')?.text;
  const lastAnswer = [...c.log].reverse().find((m) => m.who === 'you')?.text;
  const status = micLabel(c.vstate, c.handsFree, c.thinking, c.notice);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') c.cancelOnboarding(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (e: React.FormEvent) => { e.preventDefault(); c.send(typed); setTyped(''); };

  return (
    <div className="onb-wrap">
      <div className="onb" role="dialog" aria-modal="true" aria-labelledby="onb-q" tabIndex={-1} ref={dialog}>
        <header className="onb-head">
          <ol className="steps" aria-label={`Sawaal ${Math.min(idx + 1, 4)} / 4`}>
            {STEPS.map((s, i) => <li key={s} className={i < idx ? 'done' : i === idx ? 'now' : ''}><span>{STEP_LABEL[s]}</span></li>)}
          </ol>
          <button className="icon-btn" onClick={c.cancelOnboarding} aria-label="Setup band karein">{Icon.close}</button>
        </header>
        <div className="onb-body">
          <p className="eyebrow">{STEP_LABEL[step] ?? 'Setup'}</p>
          <h2 id="onb-q" className="onb-q" aria-live="polite">{question ?? 'Ek second…'}</h2>
          <p className="onb-example">Aise boliye: {EXAMPLE[step] ?? '“haan”'}</p>
          {lastAnswer && <p className="onb-heard">Aapne kaha: “{lastAnswer}”</p>}
        </div>
        <div className="onb-mic">
          <Orb state={c.vstate} active={c.handsFree} onClick={c.toggleMic} size="xl" disabled={c.caps ? !c.caps.recognition : false} label={status} />
          <p className="onb-status" aria-live="polite">{status}</p>
        </div>
        {c.error && <p className="alert" role="alert">{c.error}</p>}
        <form className="typebar" onSubmit={submit}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Ya yahan likhiye…" aria-label="Jawab likhiye" maxLength={200} />
          <button className="btn btn-primary" disabled={!typed.trim()}>Bhejo</button>
        </form>
      </div>
    </div>
  );
}
