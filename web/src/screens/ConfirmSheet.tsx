import { useEffect, useRef } from 'react';
import { qtyWord } from '../diary/replies';
import { useConversation } from '../engine/conversation';
import { round1 } from '../ui/kit';

const MEAL_HI: Record<string, string> = { breakfast: 'nashte', lunch: 'lunch', dinner: 'dinner', snacks: 'snacks' };

// A meal waits here until the user says "haan" (or taps), says "nahi", or corrects it.
export default function ConfirmSheet() {
  const { pending, confirmPending, cancelPending } = useConversation();
  const yes = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!pending) return;
    yes.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cancelPending(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pending, cancelPending]);

  if (!pending) return null;
  const total = Math.round(pending.items.reduce((s, i) => s + (i.kcal ?? 0), 0));
  return (
    <div className="sheet-wrap">
      <section className="sheet" role="dialog" aria-modal="false" aria-labelledby="sheet-title">
        <div className="sheet-grip" aria-hidden="true" />
        <h2 id="sheet-title">{MEAL_HI[pending.meal] ?? pending.meal} mein jod doon?</h2>
        <ul className="sheet-items">
          {pending.items.map((i, n) => (
            <li key={n}>
              <div>
                <b>{i.name}</b>
                <span>{qtyWord(i.qty ?? 1)} {i.unit} · {Math.round(i.grams ?? 0)} g · <b className="m-p">P</b> {round1(i.protein ?? 0)} <b className="m-c">C</b> {round1(i.carbs ?? 0)} <b className="m-f">F</b> {round1(i.fat ?? 0)}</span>
              </div>
              <span className="num">{Math.round(i.kcal ?? 0)} kcal</span>
            </li>
          ))}
        </ul>
        <div className="sheet-total"><span>Kul</span><b className="num">{total} kcal</b></div>
        <div className="sheet-actions">
          <button ref={yes} className="btn btn-primary btn-lg" onClick={() => void confirmPending()}>Haan, jodo</button>
          <button className="btn btn-ghost btn-lg" onClick={cancelPending}>Nahi</button>
        </div>
        <p className="sheet-hint">Ya bas boliye “haan” ya “nahi, ek katori dal”.</p>
      </section>
    </div>
  );
}
