import { useState } from 'react';
import { api as diaryApi, MEALS, type Meal } from '../diary/api';
import { qtyWord } from '../diary/replies';
import { iso, today, useConversation } from '../engine/conversation';
import { go } from '../shell/App';
import { isComplete, useProfile } from '../shared/profile';
import { Bar, Icon, micLabel, nf, Orb, Ring, round1 } from '../ui/kit';

const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Nashta', lunch: 'Lunch', snacks: 'Snacks', dinner: 'Dinner' };
const ORDER: Meal[] = ['breakfast', 'lunch', 'snacks', 'dinner'];
const CHIPS = ['Kitna bacha hai?', 'Khane ke baad kya exercise karun?', 'Dinner mein kya khaun?', '2 roti aur ek katori dal', '500 ml paani'];

const shift = (date: string, days: number) => iso(new Date(new Date(`${date}T12:00:00`).getTime() + days * 86400000));
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Suprabhat' : h < 17 ? 'Namaste' : 'Shubh sandhya'; };

export default function Aaj() {
  const c = useConversation();
  const profile = useProfile();
  const [typed, setTyped] = useState('');
  const d = c.diary;
  const isToday = c.date === today();
  const dateLabel = new Date(`${c.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
  const ready = isComplete(profile);

  const goal = d ? d.goals.kcal : profile.targets?.target_kcal ?? 0;
  const eaten = d ? Math.round(d.totals.kcal) : 0;
  const burned = d?.burned ?? 0;
  const left = d ? Math.round(d.remaining.kcal) : goal;
  const lastCoach = [...c.log].reverse().find((m) => m.who === 'coach');
  const lastYou = [...c.log].reverse().find((m) => m.who === 'you');
  const status = micLabel(c.vstate, c.handsFree, c.thinking, c.notice);

  const submit = (e: React.FormEvent) => { e.preventDefault(); c.send(typed); setTyped(''); };

  return (
    <div className="page aaj">
      <div className="watermark" aria-hidden="true">बोलो</div>
      <header className="page-head">
        <div>
          <div className="datebar">
            <button className="icon-btn sm" onClick={() => c.setDate(shift(c.date, -1))} aria-label="Pichhla din">{Icon.chevL}</button>
            <span className="eyebrow">{isToday ? `Aaj · ${dateLabel}` : dateLabel}</span>
            <button className="icon-btn sm" onClick={() => c.setDate(shift(c.date, 1))} aria-label="Agla din" disabled={isToday}>{Icon.chevR}</button>
            {!isToday && <button className="link" onClick={() => c.setDate(today())}>Aaj par jaayein</button>}
          </div>
          <h1 className="display">{greeting()}!</h1>
        </div>
      </header>

      {!ready ? (
        <section className="hero welcome">
          <div className="hero-copy">
            <p className="hero-kicker">Namaste! Main aapki Bolo Fit coach hoon</p>
            <h2 className="hero-title">Bas 4 sawaal, phir aapka roz ka target ready.</h2>
            <p className="hero-text">Umar, height, weight aur target weight. Bolkar jawab dijiye, calories aur protein main khud nikaal dungi.</p>
            <div className="hero-actions">
              <button className="btn btn-dark btn-lg" onClick={c.startOnboarding}><span className="btn-mic">🎤</span> Bolkar shuru karein</button>
              <button className="btn btn-glass btn-lg" onClick={() => go('profile')}>Type karke bharein</button>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true"><span>4</span><small>sawaal</small></div>
        </section>
      ) : (
        <section className="hero" aria-label="Aaj ka hisaab">
          <div className="hero-ring">
            <Ring value={eaten} max={goal + burned} size={196} stroke={16} color="#2a1800" track="rgba(255,255,255,0.45)"
              label={`${nf.format(Math.abs(left))} kcal ${left < 0 ? 'zyada' : 'bache'}`}>
              <div>
                <div className="ring-num num">{nf.format(Math.abs(left))}</div>
                <div className="ring-sub">kcal {left < 0 ? 'zyada' : 'bache'}</div>
              </div>
            </Ring>
          </div>
          <div className="hero-copy">
            <p className="hero-kicker">{left >= 0 ? 'Aaj abhi bhi bacha hai' : 'Aaj target se upar'}</p>
            <div className="hero-stats">
              <div><span>Khaya</span><b className="num">{nf.format(eaten)}</b></div>
              <div><span>Burn</span><b className="num">{nf.format(burned)}</b></div>
              <div><span>Target</span><b className="num">{nf.format(goal)}</b></div>
            </div>
            <div className="pills">
              <span><i style={{ background: 'var(--mehendi)' }} />{Math.round(d?.totals.protein ?? 0)} / {d?.goals.protein ?? profile.targets?.target_protein ?? 0} g protein</span>
              <span><i style={{ background: 'var(--neel)' }} />{round1((d?.water_ml ?? 0) / 1000)} / {round1((d?.goals.water ?? 2500) / 1000)} L paani</span>
            </div>
          </div>
          <div className="hero-mic">
            <Orb state={c.vstate} active={c.handsFree} onClick={c.toggleMic} size="xl" disabled={c.caps ? !c.caps.recognition : false} label={status} />
            <p className="hero-mic-label" aria-live="polite">{c.thinking ? 'Soch rahi hoon…' : c.handsFree ? status : 'Bolo'}</p>
          </div>
        </section>
      )}

      {c.error && <p className="alert" role="alert">{c.error}</p>}

      {ready && (
        <form className="quick-ask" onSubmit={submit}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder='Ya likhiye: "1 katori rajma chawal" ya "dinner mein kya khaun?"' aria-label="Coach se poochiye ya khana likhiye" maxLength={500} />
          <button className="btn btn-primary" disabled={!typed.trim()} aria-label="Bhejo">{Icon.send}</button>
        </form>
      )}

      {ready && (lastCoach || lastYou) && (
        <section className="card convo-card" aria-live="polite">
          <div className="card-head"><span className="tag">{Icon.spark} Coach</span><button className="link" onClick={() => go('coach')}>Poori baat {Icon.arrow}</button></div>
          {lastYou && <p className="convo-you">“{lastYou.text}”</p>}
          {lastCoach && <p className="convo-coach">{lastCoach.text}</p>}
        </section>
      )}

      {ready && (
        <div className="chips" role="list">
          {CHIPS.map((x) => <button role="listitem" key={x} className="chip" onClick={() => c.send(x)}>{x}</button>)}
        </div>
      )}

      {d && (
        <div className="aaj-grid">
          <section className="card macros" aria-label="Poshan">
            <h2 className="card-title">Poshan</h2>
            <Bar label="Protein" value={d.totals.protein} max={d.goals.protein} color="var(--mehendi)" right={`${Math.round(d.totals.protein)} / ${d.goals.protein} g`} />
            <Bar label="Carbs" value={d.totals.carbs} max={d.goals.carbs} color="var(--kesar)" right={`${Math.round(d.totals.carbs)} / ${d.goals.carbs} g`} />
            <Bar label="Fat" value={d.totals.fat} max={d.goals.fat} color="var(--gulabi)" right={`${Math.round(d.totals.fat)} / ${d.goals.fat} g`} />
            <Bar label="Paani" value={d.water_ml} max={d.goals.water} color="var(--neel)" right={`${nf.format(d.water_ml)} / ${nf.format(d.goals.water)} ml`} />
            <div className="water-add">
              {[250, 500].map((ml) => (
                <button key={ml} className="btn btn-soft sm" onClick={() => void diaryApi.addWater(c.date, ml).then(c.setDiary)}>{Icon.water} +{ml} ml</button>
              ))}
              {d.water.length > 0 && (
                <button className="btn btn-ghost sm" onClick={() => void diaryApi.remove(d.water[d.water.length - 1].id).then(c.setDiary)}>Last hatao</button>
              )}
            </div>
          </section>

          <section className="card thalis-card" aria-label="Aaj ka khana">
            <h2 className="card-title">Aaj ka khana</h2>
            <div className="thalis">
              {ORDER.map((m) => {
                const kcal = Math.round(d.meals[m].reduce((s, e) => s + e.kcal, 0));
                return (
                  <a key={m} href={`#meal-${m}`} className={`thali ${kcal ? '' : 'empty'}`}>
                    <span className="plate num">{kcal || '+'}</span>
                    <b>{MEAL_LABEL[m]}</b>
                  </a>
                );
              })}
            </div>
          </section>

          <section className="meals" aria-label="Meals detail">
            {ORDER.filter((m) => MEALS.includes(m)).map((m) => {
              const items = d.meals[m];
              const kcal = Math.round(items.reduce((s, e) => s + e.kcal, 0));
              return (
                <article key={m} id={`meal-${m}`} className="card meal">
                  <header className="meal-head">
                    <h3>{MEAL_LABEL[m]}</h3>
                    <span className="num muted">{kcal ? `${kcal} kcal` : ''}</span>
                  </header>
                  {items.length === 0 && <p className="empty-line">Abhi kuch nahi. Boliye: “{m === 'dinner' ? 'dinner mein khichdi' : m === 'snacks' ? 'ek samosa aur chai' : '2 roti aur sabzi'}”</p>}
                  {items.map((e) => (
                    <div className="line" key={e.id}>
                      <div>
                        <p className="line-name">{e.name}</p>
                        <p className="line-sub">{qtyWord(e.qty)} {e.unit} · {Math.round(e.grams)} g · <b className="m-p">P</b> {round1(e.protein)} <b className="m-c">C</b> {round1(e.carbs)} <b className="m-f">F</b> {round1(e.fat)}</p>
                      </div>
                      <div className="line-end">
                        <span className="num">{Math.round(e.kcal)}</span>
                        <button className="icon-btn sm" aria-label={`${e.name} hatao`} onClick={() => void diaryApi.remove(e.id).then(c.setDiary)}>{Icon.close}</button>
                      </div>
                    </div>
                  ))}
                </article>
              );
            })}
            <article className="card meal">
              <header className="meal-head"><h3>Exercise</h3><span className="num muted">{burned ? `−${burned} kcal` : ''}</span></header>
              {d.exercise.length === 0 && <p className="empty-line">Boliye “30 minute walk kiya”, ya Workout tab mein camera ke saath kariye.</p>}
              {d.exercise.map((x) => (
                <div className="line" key={x.id}>
                  <div>
                    <p className="line-name cap">{x.name}</p>
                    <p className="line-sub">{x.kind === 'cardio' ? `${x.minutes} min` : `${x.sets} × ${x.reps}${x.weight ? ` · ${x.weight} kg` : ''}`}</p>
                  </div>
                  <div className="line-end">
                    {x.kcal ? <span className="num ok">−{x.kcal}</span> : null}
                    <button className="icon-btn sm" aria-label={`${x.name} hatao`} onClick={() => void diaryApi.remove(x.id).then(c.setDiary)}>{Icon.close}</button>
                  </div>
                </div>
              ))}
            </article>
          </section>

          <section className="card workout-card">
            <span className="tag light">{Icon.camera} Camera workout</span>
            <h3>Ghar pe 10 minute, coach saath mein</h3>
            <p>Squats, push-ups, lunges, plank. Camera reps ginega aur form theek karega. Calories diary mein apne aap judengi.</p>
            <button className="btn btn-light" onClick={() => go('workout')}>Workout shuru karein {Icon.arrow}</button>
          </section>
        </div>
      )}
      <p className="disclaimer">Sirf diet aur fitness salah, medical salah nahi. Calorie values andaaze hain.</p>
    </div>
  );
}
