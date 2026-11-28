import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ExerciseId, SetSummary } from './events';
import { EXERCISES, nextExercise } from './exercises';
import { Home } from './components/Home';
import { Workout, type SetEndReason } from './components/Workout';
import { PlanView } from './components/PlanView';
import { Rest } from './components/Rest';
import { SessionDone } from './components/SessionDone';
import { MicIcon, PauseIcon, PlayIcon, NextIcon, CheckIcon, BackIcon } from './components/Icons';
import { Listener, listeningSupported, type ListenerStatus } from './voice/listener';
import { SarvamListener } from './voice/sarvamListener';
import { parseAlternatives, parseLanguageSwitch, parseSymptom, parseWeight, type Command } from './voice/commands';
import { say, sayLong, setCoachLang, setSarvamVoice, stopSpeaking, type CoachLang } from './voice/speaker';
import { isPlanRequest, planIntro, type Plan } from './coach/planner';
import { aiSetReview, getHealth, makePlan, type Health } from './coach/coachApi';
import { lastSet, loadProfile, saveProfile } from './storage';
import { DEFAULT_WEIGHT_KG } from './coach/calories';
import { LINES, line } from './coach/lines';
import { toSetDoneEvent, validWeight, type SetDoneEvent } from './setDone';
import './workout.css';

export type { SetDoneEvent } from './setDone';

export interface WorkoutAppProps {
  /** From the shared user profile. When given, calorie estimates use it instead of the workout's own stored weight. */
  weightKg?: number;
  /** Initial coach language, used only if the user has not picked one inside the workout. */
  lang?: 'hi' | 'en';
  /** Called once per finished set (with at least one rep / second counted), so the host can log it as exercise. */
  onSetDone?: (s: SetDoneEvent) => void;
}

type Screen =
  | { name: 'welcome' }
  | { name: 'home' }
  | { name: 'planning' }
  | { name: 'plan' }
  | { name: 'workout'; exercise: ExerciseId }
  | { name: 'rest' }
  | { name: 'done' }
  | { name: 'safety' };

interface Session {
  plan: Plan;
  source: 'ai' | 'offline';
  index: number; // current (or next, while resting) item
  results: SetSummary[];
}

const LANG_KEY = 'bolofit.lang';
/** The language the user picked in the workout before, if any. */
function storedLang(): CoachLang | null {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === 'hi' || v === 'en' ? v : null;
  } catch {
    return null;
  }
}
function persistLang(l: CoachLang): void {
  try {
    localStorage.setItem(LANG_KEY, l);
  } catch {
    /* storage unavailable */
  }
}

const MIC_TEXT: Record<ListenerStatus, string> = {
  off: 'Starting mic…',
  listening: 'Listening',
  blocked: 'Mic blocked: allow it in the address bar',
  unsupported: 'Voice needs Chrome or Edge',
  error: 'Reconnecting mic…',
};

export function WorkoutApp({
  weightKg: profileWeightKg,
  lang: initialLang,
  onSetDone: onSetDoneProp,
}: WorkoutAppProps = {}) {
  const [screen, setScreen] = useState<Screen>({ name: 'welcome' });
  const [session, setSession] = useState<Session | null>(null);
  const [restPaused, setRestPaused] = useState(false);
  const [coachNote, setCoachNote] = useState<string | null>(null);
  const [easier, setEasier] = useState(false);
  const [profile, setProfile] = useState(loadProfile);
  const [lang, setLang] = useState<CoachLang>(() => storedLang() ?? initialLang ?? 'en');
  const [micStatus, setMicStatus] = useState<ListenerStatus>(listeningSupported ? 'off' : 'unsupported');
  const [heard, setHeard] = useState('');
  const [health, setHealth] = useState<Health>({ llm: false, sarvam: false });

  // False once the host unmounts us: late network replies must not speak or restart the mic.
  const mountedRef = useRef(false);
  const listenerRef = useRef<Listener | SarvamListener | null>(null);

  useEffect(() => {
    setCoachLang(lang);
    if (listenerRef.current instanceof Listener) listenerRef.current.setLang(lang === 'hi' ? 'hi-IN' : 'en-IN');
  }, [lang]);

  useEffect(() => {
    let live = true;
    getHealth().then((h) => {
      if (!live) return;
      setHealth(h);
      setSarvamVoice(h.sarvam);
      if (h.sarvam) setMicStatus((s) => (s === 'unsupported' ? 'off' : s));
    });
    return () => {
      live = false;
    };
  }, []);

  const updateProfile = useCallback((patch: Partial<typeof profile>) => {
    setProfile((p) => {
      const next = { ...p, ...patch };
      saveProfile(next);
      return next;
    });
  }, []);

  // The shared profile's weight wins; the workout's own stored weight is the fallback.
  const sharedWeight = validWeight(profileWeightKg);
  const effectiveWeight = sharedWeight ?? profile.weightKg;
  const calories = profile.showCalories
    ? { weightKg: effectiveWeight ?? DEFAULT_WEIGHT_KG, defaulted: effectiveWeight === null }
    : null;

  // Refs so the long-lived voice callback always sees current state.
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const easierRef = useRef(easier);
  easierRef.current = easier;
  const langRef = useRef(lang);
  langRef.current = lang;
  const weightRef = useRef(effectiveWeight);
  weightRef.current = effectiveWeight;
  const hostOnSetDoneRef = useRef(onSetDoneProp);
  hostOnSetDoneRef.current = onSetDoneProp;

  // --- host reporting --------------------------------------------------------

  // Each SetSummary object is built exactly once per finished set; remembering the objects already
  // reported makes the host callback fire once per set, even if a code path runs twice (StrictMode).
  const reportedRef = useRef(new WeakSet<SetSummary>());
  const reportSet = useCallback((s: SetSummary) => {
    if (reportedRef.current.has(s)) return;
    reportedRef.current.add(s);
    const cb = hostOnSetDoneRef.current;
    if (!cb) return;
    const ev = toSetDoneEvent(s, weightRef.current);
    if (!ev) return;
    try {
      cb(ev);
    } catch (err) {
      console.error('WorkoutApp onSetDone handler failed', err);
    }
  }, []);

  const workoutHandler = useRef<((c: Command) => void) | null>(null);
  const registerCommandHandler = useCallback((h: ((c: Command) => void) | null) => {
    workoutHandler.current = h;
  }, []);

  // --- navigation ----------------------------------------------------------

  const goHome = useCallback(() => {
    setSession(null);
    setScreen({ name: 'home' });
  }, []);

  /** Switch the coach's language now and confirm it out loud in that language. */
  const changeLang = useCallback((next: CoachLang) => {
    setCoachLang(next);
    setLang(next);
    persistLang(next);
    say([LINES.langSwitched], { interrupt: true });
  }, []);

  const startSingle = useCallback((id: ExerciseId) => {
    setSession(null);
    setScreen({ name: 'workout', exercise: id });
  }, []);

  const requestPlan = useCallback(async (text: string) => {
    setScreen({ name: 'planning' });
    const { plan, source, say: aiLine } = await makePlan(text, easierRef.current, langRef.current);
    if (!mountedRef.current) return;
    setSession({ plan, source, index: 0, results: [] });
    setScreen({ name: 'plan' });
    sayLong([aiLine ?? planIntro(plan), LINES.preCheck, LINES.planReady], { interrupt: true });
  }, []);

  const startItem = useCallback((index: number) => {
    const s = sessionRef.current;
    if (!s) return;
    setSession({ ...s, index });
    setRestPaused(false);
    setCoachNote(null);
    setScreen({ name: 'workout', exercise: s.plan.items[index].exercise });
  }, []);

  const onPlannedSetDone = useCallback((summary: SetSummary, reason: SetEndReason) => {
    const s = sessionRef.current;
    if (!s) return;
    const results = [...s.results, summary];
    const isLast = s.index >= s.plan.items.length - 1;
    if (reason === 'done' || isLast) {
      setSession({ ...s, results });
      setScreen({ name: 'done' });
      return;
    }
    setSession({ ...s, results, index: s.index + 1 });
    setRestPaused(false);
    setCoachNote(null);
    setScreen({ name: 'rest' });
    // Optional AI review of the set, spoken after the offline summary if it arrives in time.
    aiSetReview(summary, lastSet(summary.exercise), langRef.current).then((reply) => {
      if (reply && mountedRef.current && screenRef.current.name === 'rest') {
        setCoachNote(reply);
        sayLong([reply]);
      }
    });
  }, []);

  // --- voice ---------------------------------------------------------------

  const onAlternatives = useCallback(
    (alts: string[], raw: string) => {
      if (!mountedRef.current) return;
      const p = parseAlternatives(alts);
      setHeard(raw || p.heard);
      const switchTo = parseLanguageSwitch(alts[0] ?? '');
      if (switchTo) {
        changeLang(switchTo);
        return;
      }
      const scr = screenRef.current;
      // "My weight is 72": set the weight for calorie estimates (home and plan screens only).
      const kg = scr.name === 'home' || scr.name === 'plan' ? parseWeight(alts[0] ?? '') : null;
      if (kg !== null) {
        updateProfile({ weightKg: kg });
        say([line(`Got it, ${kg} kilos.`, `Theek hai, ${kg} kilo.`, `ठीक है, ${kg} किलो।`)], { interrupt: true });
        return;
      }
      // Safety first: symptoms override every other command (docs/coaching-rules.md, S1-S2).
      // (Ignored on the safety screen itself, where the coach's own warning could echo back.)
      const symptom = scr.name === 'safety' || scr.name === 'welcome' ? null : parseSymptom(alts[0] ?? '');
      if (symptom === 'red_flag') {
        stopSpeaking();
        setScreen({ name: 'safety' });
        say([LINES.redFlag], { interrupt: true });
        return;
      }
      // While planning (home screen) a pain mention goes to the planner instead, which keeps the plan light.
      if (symptom === 'pain' && (scr.name === 'workout' || scr.name === 'rest')) {
        if (scr.name === 'workout') workoutHandler.current?.('PAUSE');
        if (scr.name === 'rest') setRestPaused(true);
        say([LINES.pain], { interrupt: true });
        return;
      }
      const s = sessionRef.current;
      const text = alts[0] ?? '';

      switch (scr.name) {
        case 'welcome':
        case 'planning':
          return;
        case 'home':
          if (isPlanRequest(text)) requestPlan(text);
          else if (p.exercise) startSingle(p.exercise);
          else if (p.command === 'START') requestPlan('10 minute full body workout');
          return;
        case 'plan':
          if (p.command === 'START') startItem(0);
          else if (p.command === 'DONE' || p.command === 'MENU') goHome();
          else if (isPlanRequest(text)) requestPlan(text);
          return;
        case 'rest':
          if (!s) return;
          if (p.command === 'PAUSE') {
            setRestPaused(true);
            say([LINES.paused], { interrupt: true });
          } else if (p.command === 'START' && restPaused) {
            setRestPaused(false);
            say([LINES.resumed], { interrupt: true });
          } else if (p.command === 'NEXT' || p.command === 'START') startItem(s.index);
          else if (p.command === 'MENU') goHome();
          else if (p.command === 'DONE') setScreen({ name: 'done' });
          else if (p.command === 'EASIER') {
            setEasier(true);
            say([LINES.easier], { interrupt: true });
          }
          return;
        case 'done':
          if (p.command) goHome();
          return;
        case 'safety':
          if (p.command === 'DONE' || p.command === 'MENU') goHome();
          return;
        case 'workout':
          if (!s && p.exercise && p.exercise !== scr.exercise) {
            startSingle(p.exercise);
            return;
          }
          if (p.command) workoutHandler.current?.(p.command);
          return;
      }
    },
    [changeLang, goHome, requestPlan, restPaused, startItem, startSingle, updateProfile],
  );

  const onAltRef = useRef(onAlternatives);
  onAltRef.current = onAlternatives;

  // The host switched tabs: stop the mic and any speech. (The camera and pose loop belong to
  // <Workout>, which stops them in its own cleanup when it unmounts with us.)
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      listenerRef.current?.stop();
      listenerRef.current = null;
      workoutHandler.current = null;
      stopSpeaking();
    };
  }, []);

  /** Sarvam keeps failing (bad key, no network): use the browser's own speech recognition instead. */
  const fallbackToBrowserSpeech = useCallback(() => {
    if (!mountedRef.current) return;
    listenerRef.current?.stop();
    setSarvamVoice(false);
    setHealth((h) => ({ ...h, sarvam: false }));
    listenerRef.current = new Listener(
      (alts, raw) => onAltRef.current(alts, raw),
      (st) => mountedRef.current && setMicStatus(st),
      langRef.current === 'hi' ? 'hi-IN' : 'en-IN',
    );
    void listenerRef.current.start();
  }, []);

  /** One tap is required by browsers before sound and the mic can start. After that the mic stays on. */
  const begin = () => {
    const onAlts = (alts: string[], raw: string) => onAltRef.current(alts, raw);
    const onStatus = (st: ListenerStatus) => {
      if (mountedRef.current) setMicStatus(st);
    };
    if (!listenerRef.current) {
      listenerRef.current = health.sarvam
        ? new SarvamListener(onAlts, onStatus, fallbackToBrowserSpeech)
        : new Listener(onAlts, onStatus, lang === 'hi' ? 'hi-IN' : 'en-IN');
    }
    void listenerRef.current.start();
    say([LINES.welcome], { interrupt: true });
    setScreen({ name: 'home' });
  };

  // --- render --------------------------------------------------------------

  const item = session ? session.plan.items[session.index] : null;
  const setLabel = session ? `Set ${session.index + 1} of ${session.plan.items.length}` : undefined;

  if (screen.name === 'welcome') {
    return (
      <div className="wk">
        <div className="wk-page wk-welcome">
          <section className="hero-card welcome-card">
            <div className="hero-copy">
              <div className="hero-eyebrow">Camera workout coach</div>
              <h2 className="hero-title">
                Your personal trainer, <em>controlled by your voice.</em>
              </h2>
              <p className="hero-lead">
                It plans your workout, watches your form through the camera and coaches you out loud, in English or
                Hinglish.
              </p>
              <ul className="hero-pills" aria-label="What it does">
                <li>Counts every rep</li>
                <li>Fixes your form</li>
                <li>Hands-free</li>
              </ul>
            </div>
            <button className="hero-cta" onClick={begin}>
              <span className="hero-cta-orb" aria-hidden="true">
                <MicIcon />
              </span>
              Tap to begin
            </button>
          </section>
          <p className="fine center">
            You’ll be asked for camera and microphone access. The mic stays on so you can talk any time; video never
            leaves your device.
          </p>
        </div>
      </div>
    );
  }

  let body: ReactNode;
  switch (screen.name) {
    case 'home':
      body = (
        <Home
          easier={easier}
          onEasierChange={setEasier}
          onStart={startSingle}
          onPlan={(text) => requestPlan(text)}
          weightKg={profile.weightKg}
          profileWeightKg={sharedWeight}
          onWeightChange={(kg) => updateProfile({ weightKg: kg })}
          showCalories={profile.showCalories}
          onShowCaloriesChange={(on) => updateProfile({ showCalories: on })}
        />
      );
      break;
    case 'planning':
      body = (
        <div className="panel center" role="status">
          <div className="spinner" aria-hidden="true" />
          <div className="panel-title sm">Building your workout…</div>
          <div className="muted">Your coach is picking exercises and rest times.</div>
        </div>
      );
      break;
    case 'plan':
      body = session ? (
        <PlanView plan={session.plan} source={session.source} onStart={() => startItem(0)} onCancel={goHome} />
      ) : null;
      break;
    case 'rest':
      body =
        session && item ? (
          <div className="rest-wrap">
            <Rest
              key={session.index}
              seconds={session.plan.items[session.index - 1]?.restSec ?? 30}
              paused={restPaused}
              next={item}
              last={session.results[session.results.length - 1] ?? null}
              setLabel={`Set ${session.index} of ${session.plan.items.length} done`}
              onDone={() => startItem(session.index)}
            />
            {coachNote && (
              <div className="coach-note">
                <div className="eyebrow">Coach says</div>
                {coachNote}
              </div>
            )}
            <div className="controls">
              <button className="ctl" onClick={() => setRestPaused((p) => !p)}>
                {restPaused ? <PlayIcon /> : <PauseIcon />} {restPaused ? 'Resume' : 'Pause'}
              </button>
              <button className="ctl primary" onClick={() => startItem(session.index)}>
                <NextIcon /> Skip rest
              </button>
              <button className="ctl" onClick={() => setScreen({ name: 'done' })}>
                <CheckIcon /> Finish workout
              </button>
              <button className="ctl" onClick={goHome}>
                <BackIcon /> Menu
              </button>
            </div>
          </div>
        ) : null;
      break;
    case 'done':
      body = session ? (
        <SessionDone plan={session.plan} results={session.results} onHome={goHome} calories={calories} />
      ) : null;
      break;
    case 'safety':
      body = (
        <div className="panel safety" role="alert">
          <div className="eyebrow warn">Workout stopped for your safety</div>
          <h2 className="panel-title">Stop and rest now</h2>
          <p>Sit or lie down somewhere safe. Sip some water and breathe slowly.</p>
          <p className="safety-call">
            <b>Call 112 right away</b> if chest pain, pressure or dizziness doesn’t settle within a few minutes, or
            comes with sweating, nausea or breathlessness.
          </p>
          <p className="muted">
            Please don’t exercise again today, and check with a doctor before your next workout. Bolo Fit is a coach,
            not a medical device.
          </p>
          <div className="row-actions">
            <button className="btn" onClick={goHome}>
              I’m okay, go home
            </button>
          </div>
        </div>
      );
      break;
    case 'workout':
      body = (
        <Workout
          key={session ? `s${session.index}` : screen.exercise}
          exercise={screen.exercise}
          easier={easier}
          onEasierChange={setEasier}
          onNext={() => startSingle(nextExercise(screen.exercise))}
          onExit={goHome}
          registerCommandHandler={registerCommandHandler}
          target={item?.target}
          setLabel={setLabel}
          onSetDone={session ? onPlannedSetDone : undefined}
          onSetRecorded={reportSet}
          calories={calories}
        />
      );
      break;
  }

  const isWorkout = screen.name === 'workout';
  return (
    <div className="wk">
      <div className={`wk-page${isWorkout ? ' wide' : ''}`}>
        <header className="topbar">
          <div className="wk-title">
            <span className="eyebrow">Voice + camera coach</span>
            <h1>Workout</h1>
          </div>
          <div className="topbar-right">
            <div className="segmented lang" role="radiogroup" aria-label="Coach language">
              <button
                role="radio"
                aria-checked={lang === 'en'}
                className={lang === 'en' ? 'on' : ''}
                onClick={() => changeLang('en')}
              >
                English
              </button>
              <button
                role="radio"
                aria-checked={lang === 'hi'}
                className={lang === 'hi' ? 'on' : ''}
                onClick={() => changeLang('hi')}
              >
                Hinglish
              </button>
            </div>
            <div className={`listening ${micStatus}`} role="status" title={MIC_TEXT[micStatus]}>
              <span className="dot" aria-hidden="true" />
              <span className="listening-text">{MIC_TEXT[micStatus]}</span>
            </div>
          </div>
        </header>
        <div className="heard-row">
          {heard ? (
            <span className="heard">
              <MicIcon /> Heard: <i>“{heard}”</i>
            </span>
          ) : (
            <span className="heard muted">
              <MicIcon /> Say something like “10 minute full body workout”
            </span>
          )}
          {isWorkout && item && session && (
            <span className="muted small">
              {session.plan.title} · {EXERCISES[item.exercise].name}
            </span>
          )}
        </div>
        {body}
        <footer className="foot">
          <span className={health.llm ? 'on' : ''}>
            <i aria-hidden="true" /> AI coach {health.llm ? 'on' : 'off · key not set'}
          </span>
          <span className={health.sarvam ? 'on' : ''}>
            <i aria-hidden="true" /> Sarvam voice{' '}
            {health.sarvam ? 'on' : health.sarvamRejected ? 'off · key rejected by Sarvam' : 'off · key not set'}
          </span>
        </footer>
      </div>
    </div>
  );
}

export default WorkoutApp;
