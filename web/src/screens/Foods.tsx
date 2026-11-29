import { useEffect, useMemo, useState } from 'react';
import { api, FOOD_UNITS, type Food } from '../diary/api';
import { Icon, nf } from '../ui/kit';

const BLANK = { name: '', aliases: '', unit: 'piece', grams: '', kcal: '', protein: '', carbs: '', fat: '' };
type Form = typeof BLANK;

const servingOf = (f: Food) => {
  const unit = Object.keys(f.servings)[0];
  const grams = f.servings[unit];
  const k = grams / 100;
  return { unit, grams, kcal: Math.round(f.per100.kcal * k), protein: Math.round(f.per100.protein * k * 10) / 10, carbs: Math.round(f.per100.carbs * k * 10) / 10, fat: Math.round(f.per100.fat * k * 10) / 10 };
};

// The food list the diary understands: browse it, search it, and add your own foods by hand
// or let the AI suggest the numbers first. Values for a new food are for ONE serving.
export default function Foods() {
  const [foods, setFoods] = useState<Food[]>([]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState<Form>(BLANK);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  const [llm, setLlm] = useState(false);

  const load = () => api.foods().then(setFoods).catch(() => setMsg("Can't reach the food list. Try again in a moment."));
  useEffect(() => { void load(); void api.status().then((s) => setLlm(s.llm)).catch(() => setLlm(false)); }, []);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const hits = t ? foods.filter((f) => f.name.toLowerCase().includes(t) || f.aliases.some((a) => a.toLowerCase().includes(t))) : foods;
    return [...hits].sort((a, b) => Number(b.custom) - Number(a.custom) || a.name.localeCompare(b.name));
  }, [foods, q]);
  const mine = foods.filter((f) => f.custom).length;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  async function suggest() {
    if (form.name.trim().length < 2) { setMsg('Type the food name first.'); return; }
    setBusy(true); setMsg(''); setNote('');
    try {
      const e = await api.estimateFood(form.name.trim());
      setForm({ name: e.name, aliases: (e.aliases ?? []).join(', '), unit: e.unit, grams: String(e.grams), kcal: String(e.kcal), protein: String(e.protein), carbs: String(e.carbs), fat: String(e.fat) });
      setNote(`AI estimate${e.note ? `: ${e.note}` : ''}. Check the numbers, then add.`);
    } catch (err) { setMsg((err as Error).message); }
    setBusy(false);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      const f = await api.addFood({ name: form.name, aliases: form.aliases, unit: form.unit, grams: Number(form.grams), kcal: Number(form.kcal), protein: Number(form.protein || 0), carbs: Number(form.carbs || 0), fat: Number(form.fat || 0) });
      setForm(BLANK); setNote('');
      setMsg(`Added ${f.name}. You can say it in the diary now.`);
      await load();
    } catch (err) { setMsg((err as Error).message); }
    setBusy(false);
  }

  async function remove(f: Food) {
    try { await api.removeFood(f.id); await load(); } catch (err) { setMsg((err as Error).message); }
  }

  return (
    <div className="page foods">
      <header className="page-head">
        <span className="eyebrow">What the diary understands</span>
        <h1 className="display">Foods</h1>
      </header>

      <section className="card">
        <h2 className="card-title">Add a food</h2>
        <form className="fields" onSubmit={add}>
          <label className="field field-select">
            <span>Name</span>
            <div className="field-input">
              <input value={form.name} onChange={set('name')} placeholder="e.g. Moong dal chilla" maxLength={60} required />
              {llm && <button type="button" className="btn btn-soft sm" disabled={busy} onClick={suggest}>Suggest with AI</button>}
            </div>
          </label>
          <label className="field">
            <span>One serving is</span>
            <select value={form.unit} onChange={set('unit')}>{FOOD_UNITS.map((u) => <option key={u} value={u}>1 {u}</option>)}</select>
          </label>
          <label className="field">
            <span>Weight of one serving</span>
            <div className="field-input"><input type="number" inputMode="decimal" min={1} max={2000} step="any" value={form.grams} onChange={set('grams')} required /><em>g</em></div>
          </label>
          {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => (
            <label key={k} className="field">
              <span>{k === 'kcal' ? 'Calories' : k[0].toUpperCase() + k.slice(1)} per serving</span>
              <div className="field-input"><input type="number" inputMode="decimal" min={0} step="any" value={form[k]} onChange={set(k)} required={k === 'kcal'} /><em>{k === 'kcal' ? 'kcal' : 'g'}</em></div>
            </label>
          ))}
          <label className="field field-select">
            <span>Other names you say (optional, comma separated)</span>
            <div className="field-input"><input value={form.aliases} onChange={set('aliases')} placeholder="chilla, cheela" /></div>
          </label>
          <div className="fields-foot">
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Working…' : 'Add food'}</button>
            {note && <p className="muted small">{note}</p>}
            {msg && <p className="muted" role="status">{msg}</p>}
            <p className="muted small">Values are for one serving. {llm ? 'You can also just say an unknown food in the chat and the coach will offer to add it.' : 'No AI key is set, so numbers are typed by hand.'}</p>
          </div>
        </form>
      </section>

      <section className="card">
        <h2 className="card-title">{foods.length} foods{mine ? `, ${mine} added by you` : ''}</h2>
        <div className="field-input food-search">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search foods or other names" aria-label="Search foods" />
        </div>
        <ul className="food-list">
          {shown.map((f) => {
            const s = servingOf(f);
            return (
              <li key={f.id} className="food-row">
                <div className="food-main">
                  <b>{f.name}{f.custom && <span className="badge">yours</span>}</b>
                  <span className="muted small">1 {s.unit} ({s.grams} g) · P {s.protein} · C {s.carbs} · F {s.fat} · per 100 g {nf.format(f.per100.kcal)} kcal</span>
                </div>
                <span className="num food-kcal">{nf.format(s.kcal)}<small>kcal</small></span>
                {f.custom && <button className="icon-btn" onClick={() => void remove(f)} aria-label={`Remove ${f.name}`}>{Icon.close}</button>}
              </li>
            );
          })}
          {!shown.length && <li className="muted">No food matches. Add it above.</li>}
        </ul>
      </section>
    </div>
  );
}
