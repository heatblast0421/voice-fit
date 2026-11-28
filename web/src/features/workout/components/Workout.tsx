import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExerciseId, FaultId, FramingHint, SetSummary } from '../events';
import { createAnalyzer, EXERCISES } from '../exercises';
import type { Analyzer } from '../exercises/types';
import { PlankAnalyzer } from '../exercises/plank';
import { checkFrame, frameConfidence, FramingGate } from '../engine/framing';
import { LandmarkSmoother } from '../pose/oneEuro';
import { toPose } from '../pose/geometry';
import { loadPoseModel, POSE_CONNECTIONS, PoseRunner, type PoseFrame } from '../pose/poseRunner';
import { CueThrottle } from '../coach/cueThrottle';
import { FRAMING_LINES, LINES } from '../coach/lines';
import { CoachPolicy, type Decision } from '../coach/policy';
import { faultCopy, PRESET_CUES } from '../coach/faults';
import { SetRecorder, summaryLines, topFault } from '../coach/summary';
import { say, sayLong, stopSpeaking, resetSpeechMemory, getCoachLang } from '../voice/speaker';
import { StallWatcher } from '../coach/stall';
import { aiCueDetail } from '../coach/coachApi';
import type { Command } from '../voice/commands';
import { lastSet, saveSet } from '../storage';
import { SummaryCard } from './SummaryCard';
import { BackIcon, CheckIcon, FeatherIcon, FlipIcon, NextIcon, PauseIcon, PlayIcon } from './Icons';
import { ExerciseDemo } from './ExerciseDemo';

type Status = 'starting' | 'loading_model' | 'running' | 'camera_error';

export type SetEndReason = 'target' | 'next' | 'done';

interface Props {
  exercise: ExerciseId;
  easier: boolean;
  onEasierChange: (on: boolean) => void;
  onNext: () => void;
  onExit: () => void;
  /** App hands voice commands to this screen through this setter. */
  registerCommandHandler: (h: ((c: Command) => void) | null) => void;
  /** Reps (or seconds for a hold) that end the set automatically. */
  target?: number;
  /** e.g. "Set 2 of 8"; shown when running inside a planned workout. */
  setLabel?: string;
  /** In a planned workout the App takes over after each set (rest, next set). */
  onSetDone?: (s: SetSummary, reason: SetEndReason) => void;
  /** Calorie display settings; null hides calories. */
  calories?: { weightKg: number; defaulted: boolean } | null;
  /** Called exactly once with each finished set's summary (single exercise and planned workouts alike). */
  onSetRecorded?: (s: SetSummary) => void;
}

const HINT_TEXT: Record<FramingHint, string> = {
  no_person: 'Step in front of the camera',
  step_back: 'Step back so your whole body is in view',
  turn_side: 'Turn sideways to the camera',
  face_camera: 'Face the camera',
};

// Skeleton colours: the design tokens (mehendi = good form, chili = fault), read from CSS when available.
const FALLBACK_COLORS = { idle: 'rgba(255, 248, 236, 0.7)', good: '#2f7a46', bad: '#c2410c' };
function skeletonColors(el: Element | null): typeof FALLBACK_COLORS {
  try {
    if (!el) return FALLBACK_COLORS;
    const css = getComputedStyle(el);
    const v = (name: string, fb: string) => css.getPropertyValue(name).trim() || fb;
    return {
      idle: FALLBACK_COLORS.idle,
      good: v('--mehendi', FALLBACK_COLORS.good),
      bad: v('--chili', FALLBACK_COLORS.bad),
    };
  } catch {
    return FALLBACK_COLORS;
  }
}

export function Workout({
  exercise,
  easier,
  onEasierChange,
  onNext,
  onExit,
  registerCommandHandler,
  target,
  setLabel,
  onSetDone,
  calories = null,
  onSetRecorded,
}: Props) {
  const info = EXERCISES[exercise];
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [analyzer] = useState<Analyzer>(() => createAnalyzer(exercise));
  const analyzerRef = useRef(analyzer);
  const gateRef = useRef(new FramingGate());
  const smootherRef = useRef(new LandmarkSmoother());
  const policyRef = useRef(new CoachPolicy(exercise, easier));
  const framingCueRef = useRef(new CueThrottle());
  const confRef = useRef({ sum: 0, n: 0 }); // tracking confidence since the last rep
  const lastRepAtRef = useRef<number | null>(null); // for rep duration (fatigue)
  const presetSaidRef = useRef(false);
  const stallRef = useRef(new StallWatcher(exercise));
  const prevLmsRef = useRef<{ pts: { x: number; y: number }[]; t: number } | null>(null);
  useEffect(() => resetSpeechMemory(), []);
  const liveSinceRef = useRef<number | null>(null);
  const lastRepFaultyRef = useRef(false); // skeleton stays red until a clean rep
  const lastBottomRef = useRef<number | null>(null);
  const detailRef = useRef<Map<string, string>>(new Map()); // AI explanations, fetched while the short cue plays
  const activeMsRef = useRef(0); // time in position, for the calorie estimate
  const lastFrameAtRef = useRef<number | null>(null);
  const recorderRef = useRef(new SetRecorder(exercise, easier));
  const pausedRef = useRef(false);
  const finishedRef = useRef(false);
  const lastUiRef = useRef(0);

  const [status, setStatus] = useState<Status>('starting');
  const [errorText, setErrorText] = useState('');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState<FramingHint | null>('no_person');
  const [count, setCount] = useState(0);
  const [cueText, setCueText] = useState(info.setupText);
  const [cueTone, setCueTone] = useState<'info' | 'good' | 'fix' | 'warn'>('info');
  const [cueSub, setCueSub] = useState('');
  const [fps, setFps] = useState(0);
  const [metric, setMetric] = useState<string>('');
  const [paused, setPaused] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const confirmRef = useRef(false); // mirrors confirmLeave for the voice handler
  const [summary, setSummary] = useState<SetSummary | null>(null);
  const [previous, setPrevious] = useState<SetSummary | null>(null);

  const showCue = (text: string, tone: 'info' | 'good' | 'fix' | 'warn' = 'info', sub = '') => {
    setCueText(text);
    setCueTone(tone);
    setCueSub(sub);
  };

  // --- set lifecycle -------------------------------------------------------

  const onSetDoneRef = useRef(onSetDone);
  onSetDoneRef.current = onSetDone;
  const onSetRecordedRef = useRef(onSetRecorded);
  onSetRecordedRef.current = onSetRecorded;
  const colorsRef = useRef(FALLBACK_COLORS);

  const finishSet = useCallback(
    (reason: SetEndReason = 'done') => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const rec = recorderRef.current;
      const a = analyzerRef.current;
      if (a instanceof PlankAnalyzer) {
        rec.holdSeconds = a.heldSeconds;
        rec.goodHoldSeconds = a.goodSeconds;
      }
      rec.activeSec = activeMsRef.current / 1000;
      const s = rec.build();
      const prev = lastSet(exercise);
      if (s.reps > 0) saveSet(s);
      sayLong(summaryLines(s, prev), { interrupt: true });
      onSetRecordedRef.current?.(s);
      if (onSetDoneRef.current) {
        onSetDoneRef.current(s, reason);
        return;
      }
      setPrevious(prev);
      setSummary(s);
    },
    [exercise],
  );

  const restartSet = useCallback(() => {
    analyzerRef.current.reset();
    analyzerRef.current.setEasier(easier);
    recorderRef.current = new SetRecorder(exercise, easier);
    policyRef.current = new CoachPolicy(exercise, easier);
    stallRef.current = new StallWatcher(exercise);
    resetSpeechMemory();
    lastRepFaultyRef.current = false;
    lastRepAtRef.current = null;
    activeMsRef.current = 0;
    confRef.current = { sum: 0, n: 0 };
    finishedRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    setSummary(null);
    setCount(0);
    showCue('Back to it', 'info');
    say([LINES.resumed], { interrupt: true });
  }, [easier, exercise]);

  useEffect(() => {
    analyzerRef.current.setEasier(easier);
    policyRef.current.setEasier(easier);
  }, [easier]);

  // --- voice / button commands ---------------------------------------------

  /** Back to the menu. A planned workout asks first, so one stray word cannot throw away a session. */
  const requestLeave = useCallback(() => {
    if (onSetDoneRef.current && !confirmRef.current) {
      confirmRef.current = true;
      setConfirmLeave(true);
      pausedRef.current = true;
      setPaused(true);
      say([LINES.leaveAsk], { interrupt: true });
    } else {
      stopSpeaking();
      onExit();
    }
  }, [onExit]);

  const keepGoing = useCallback(() => {
    confirmRef.current = false;
    setConfirmLeave(false);
    pausedRef.current = false;
    setPaused(false);
    showCue('Back to it', 'info');
    say([LINES.resumed], { interrupt: true });
  }, []);

  const handleCommand = useCallback(
    (c: Command) => {
      if (confirmRef.current) {
        if (c === 'START') keepGoing();
        else if (c === 'DONE' || c === 'MENU') {
          stopSpeaking();
          onExit();
        }
        return;
      }
      switch (c) {
        case 'MENU':
          requestLeave();
          break;
        case 'PAUSE':
          if (finishedRef.current) return;
          pausedRef.current = true;
          setPaused(true);
          showCue('Paused. Say “resume” to continue.', 'info');
          say([LINES.paused], { interrupt: true });
          break;
        case 'START':
          if (finishedRef.current) restartSet();
          else if (pausedRef.current) {
            pausedRef.current = false;
            setPaused(false);
            showCue('Back to it', 'info');
            say([LINES.resumed], { interrupt: true });
          }
          break;
        case 'EASIER':
          onEasierChange(true);
          showCue(`Easier version: ${info.easierName}`, 'info');
          say([LINES.easier, info.easierName], { interrupt: true });
          break;
        case 'NEXT':
          if (onSetDoneRef.current) finishSet('next');
          else {
            if (!finishedRef.current) finishSet('next');
            onNext();
          }
          break;
        case 'DONE':
          if (!finishedRef.current) finishSet('done');
          else onExit();
          break;
      }
    },
    [finishSet, info.easierName, keepGoing, onEasierChange, onExit, onNext, requestLeave, restartSet],
  );

  useEffect(() => {
    registerCommandHandler(handleCommand);
    return () => registerCommandHandler(null);
  }, [handleCommand, registerCommandHandler]);

  // --- per-frame pipeline --------------------------------------------------

  const draw = useCallback((lms: { x: number; y: number; visibility?: number }[] | null, color: string) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (!lms) return;
    ctx.lineWidth = Math.max(3, w / 150);
    ctx.lineCap = 'round';
    // A light halo under the bones keeps the deep token colours readable on dark video.
    ctx.strokeStyle = 'rgba(255, 248, 236, 0.75)';
    const bone = ctx.lineWidth;
    ctx.lineWidth = bone + 3;
    for (const { start, end } of POSE_CONNECTIONS) {
      if (start < 11 || end < 11) continue;
      const a = lms[start];
      const b = lms[end];
      if ((a.visibility ?? 0) < 0.4 || (b.visibility ?? 0) < 0.4) continue;
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    }
    ctx.lineWidth = bone;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    for (const { start, end } of POSE_CONNECTIONS) {
      if (start < 11 || end < 11) continue; // skip face lines
      const a = lms[start];
      const b = lms[end];
      if ((a.visibility ?? 0) < 0.4 || (b.visibility ?? 0) < 0.4) continue;
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (let i = 11; i < lms.length; i++) {
      if ((lms[i].visibility ?? 0) < 0.4) continue;
      ctx.beginPath();
      ctx.arc(lms[i].x * w, lms[i].y * h, ctx.lineWidth * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);

  /** Carry out a coaching decision: speak, update the cue, act. */
  const applyRef = useRef<(d: Decision) => void>(() => {});
  applyRef.current = (d: Decision) => {
    let parts = d.say;
    if (d.fault && d.level === 1) {
      // Fetch a tailored explanation now, so it is ready when the explanation step comes.
      const f = d.fault;
      void aiCueDetail(exercise, f, lastBottomRef.current, getCoachLang()).then((txt) => {
        if (txt) detailRef.current.set(f, txt);
      });
    } else if (d.fault && d.level === 2) {
      const txt = detailRef.current.get(d.fault);
      if (txt) parts = [...d.say.slice(0, -1), txt];
    }
    const isFix = d.screen?.tone === 'fix' || d.screen?.tone === 'warn';
    if (isFix && d.fault) lastRepFaultyRef.current = true;
    if (parts.length) say(parts, { interrupt: d.interrupt, loud: isFix });
    if (d.screen) showCue(d.screen.text, d.screen.tone, d.screen.sub ?? '');
    if (d.action === 'offer_easier') {
      onEasierChange(true);
      say([info.easierName]);
    } else if (d.action === 'end_set') {
      finishSet('target');
    }
  };
  const apply = (d: Decision) => applyRef.current(d);

  const onFrame = useCallback(
    (f: PoseFrame) => {
      const video = videoRef.current;
      if (!video) return;
      const t = f.tMs;
      const lms = f.landmarks ? smootherRef.current.smooth(f.landmarks, t / 1000) : null;
      const pose = lms ? toPose(lms, video.videoWidth, video.videoHeight) : null;

      let liveFaults: FaultId[] = [];
      let metricText = '';
      const active = !pausedRef.current && !finishedRef.current;

      const frameHint = checkFrame(pose, info.required, info.view);
      const gate = gateRef.current.update(frameHint, t);

      if (active) {
        if (gate.changed && gate.ready) {
          showCue("You're in frame. Go!", 'good');
          const preset = !presetSaidRef.current ? PRESET_CUES[info.id] : undefined;
          presetSaidRef.current = true;
          say(preset ? [LINES.ready, preset] : [LINES.ready], { interrupt: true });
          if (lastRepAtRef.current === null) lastRepAtRef.current = t;
          stallRef.current.reset();
        }
        if (gate.ready && pose) {
          confRef.current.sum += frameConfidence(pose, info.required, info.view);
          confRef.current.n += 1;
          if (lastFrameAtRef.current !== null) activeMsRef.current += Math.min(250, t - lastFrameAtRef.current);
        }
        if (!gate.ready && gate.hint && framingCueRef.current.allow(gate.hint, t)) {
          say([FRAMING_LINES[gate.hint]], { limit: 2 });
        }
        if (gate.ready && pose) {
          const out = analyzerRef.current.update(pose, t);
          liveFaults = out.liveFaults;
          // A fault visible mid-rep for ~0.5 s: say the short cue now, not after the rep.
          if (liveFaults.length) {
            if (liveSinceRef.current === null) liveSinceRef.current = t;
            else if (t - liveSinceRef.current >= 250) apply(policyRef.current.onLive(liveFaults, t));
          } else liveSinceRef.current = null;
          // Movement without counted reps (e.g. only one leg shuffling): coach how to do it.
          if (lms) {
            const KEY = [11, 12, 15, 16, 23, 24, 25, 26, 27, 28];
            const prev = prevLmsRef.current;
            let speed = 0;
            if (prev && t > prev.t) {
              const dtSec = (t - prev.t) / 1000;
              const bodyH = Math.max(0.2, Math.abs((lms[27].y + lms[28].y) / 2 - (lms[11].y + lms[12].y) / 2) + 0.1);
              for (let i = 0; i < KEY.length; i++) {
                const a = lms[KEY[i]];
                const b = prev.pts[i];
                speed = Math.max(speed, Math.hypot(a.x - b.x, a.y - b.y) / bodyH / dtSec);
              }
            }
            prevLmsRef.current = { pts: KEY.map((k) => ({ x: lms[k].x, y: lms[k].y })), t };
            const nudge = stallRef.current.tick(t, speed);
            if (nudge) {
              showCue(nudge.screen, 'fix');
              say([nudge.say], { interrupt: true, loud: true });
            }
          }
          if (out.metricValue !== null) metricText = `${out.metricLabel} ${Math.round(out.metricValue)}°`;
          for (const e of out.events) {
            if (e.type === 'rep') {
              recorderRef.current.addRep(e);
              lastBottomRef.current = e.bottomDeg ?? null;
              lastRepFaultyRef.current = e.faults.length > 0;
              liveSinceRef.current = null;
              stallRef.current.onProgress(t);
              setCount(e.count);
              const conf = confRef.current.n ? confRef.current.sum / confRef.current.n : 0;
              confRef.current = { sum: 0, n: 0 };
              const durationSec = lastRepAtRef.current === null ? 2 : (t - lastRepAtRef.current) / 1000;
              lastRepAtRef.current = t;
              apply(
                policyRef.current.onRep(
                  { count: e.count, faults: e.faults, confidence: conf, durationSec, depthDeg: e.bottomDeg ?? null },
                  t,
                ),
              );
              if (target && e.count >= target) finishSet('target');
            } else if (e.type === 'partial') {
              stallRef.current.onProgress(t);
              apply(policyRef.current.onPartial(t));
            } else {
              // plank hold: one event per second
              stallRef.current.onProgress(t);
              setCount(e.seconds);
              const plank = analyzerRef.current as PlankAnalyzer;
              const d = policyRef.current.onHoldSecond(e.seconds, e.faults, t);
              apply(d);
              if (d.action !== 'end_set' && e.seconds >= (target ?? plank.targetSec)) {
                showCue('Plank complete', 'good');
                finishSet('target');
              }
            }
          }
        }
      }

      lastFrameAtRef.current = t;
      const COLORS = colorsRef.current;
      const color =
        !gate.ready || !active ? COLORS.idle : liveFaults.length || lastRepFaultyRef.current ? COLORS.bad : COLORS.good;
      draw(lms, color);

      if (t - lastUiRef.current > 120) {
        lastUiRef.current = t;
        setFps(f.fps);
        setReady(gate.ready);
        setHint(gate.hint);
        setMetric(metricText);
      }
    },
    [draw, finishSet, info.required, info.view, target],
  );

  // --- camera + model setup ------------------------------------------------

  useEffect(() => {
    let cancelled = false;
    let runner: PoseRunner | null = null;
    let stream: MediaStream | null = null;

    colorsRef.current = skeletonColors(canvasRef.current);
    const stopStream = (s: MediaStream | null) => s?.getTracks().forEach((tr) => tr.stop());

    (async () => {
      try {
        setStatus('starting');
        const got = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        // Unmounted (or camera flipped) while the permission prompt was open: release it right away.
        if (cancelled) {
          stopStream(got);
          return;
        }
        stream = got;
        const video = videoRef.current;
        if (!video) {
          stopStream(got);
          return;
        }
        video.srcObject = stream;
        await video.play();
        setStatus('loading_model');
        const { lm } = await loadPoseModel();
        if (cancelled) return;
        runner = new PoseRunner(video, lm, onFrame);
        runner.start();
        setStatus('running');
      } catch (err) {
        if (cancelled) return;
        const name = (err as { name?: string })?.name;
        setErrorText(
          name === 'NotAllowedError'
            ? 'Camera access is blocked. Allow the camera in your browser’s address bar, then reload.'
            : `The camera or the pose model could not start: ${String((err as Error)?.message ?? err)}`,
        );
        setStatus('camera_error');
      }
    })();

    return () => {
      cancelled = true;
      runner?.stop();
      runner = null;
      stopStream(stream);
      stream = null;
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.srcObject = null;
      }
    };
  }, [facing, onFrame]);

  // Say where to put the phone when the exercise opens.
  useEffect(() => {
    say([info.setupHint], { interrupt: true });
    return () => stopSpeaking();
  }, [info.setupHint]);

  const isHold = info.kind === 'hold';
  const shownTarget = target ?? (isHold ? (analyzerRef.current as PlankAnalyzer).targetSec : null);
  const mirror = facing === 'user';
  const progress = shownTarget ? Math.min(1, count / shownTarget) : 0;

  // Exactly one overlay at a time, most important first.
  let overlay: { text: string; tone: 'neutral' | 'warn' } | null = null;
  if (confirmLeave) overlay = null;
  else if (status === 'camera_error') overlay = { text: errorText, tone: 'warn' };
  else if (status === 'starting') overlay = { text: 'Starting camera…', tone: 'neutral' };
  else if (status === 'loading_model') overlay = { text: 'Loading the pose model…', tone: 'neutral' };
  else if (!summary && paused) overlay = { text: 'Paused · say “resume”', tone: 'neutral' };
  else if (!summary && !ready && hint) overlay = { text: HINT_TEXT[hint], tone: 'warn' };

  return (
    <div className="workout">
      <div className="workout-bar">
        <button className="btn ghost back" onClick={requestLeave} aria-label="Back to the menu">
          <BackIcon /> Menu
        </button>
        {setLabel && <div className="pill soft">{setLabel}</div>}
      </div>

      <div className="workout-grid">
        <div className="workout-main">
          <div className={`stage-wrap${summary || confirmLeave ? ' has-card' : ''}`}>
            <div className="stage">
              <video ref={videoRef} className={mirror ? 'mirror' : ''} playsInline muted />
              <canvas ref={canvasRef} className={mirror ? 'mirror' : ''} />
              <div className="stage-shade" />

              <div className="hud-top">
                <div className="chip strong">
                  {info.name}
                  {easier ? <span className="chip-sub"> · {info.easierName}</span> : null}
                </div>
                <div className="hud-right">
                  {setLabel && <div className="chip hide-narrow">{setLabel}</div>}
                  <div className="chip faint">{fps} fps</div>
                </div>
              </div>

              <div className="hud-count" aria-live="off">
                <div className="count">{count}</div>
                <div className="count-label">
                  {shownTarget ? `of ${shownTarget} ${isHold ? 'sec' : 'reps'}` : isHold ? 'sec' : 'reps'}
                </div>
                {shownTarget ? (
                  <div className="count-bar">
                    <span style={{ width: `${progress * 100}%` }} />
                  </div>
                ) : null}
              </div>

              {overlay && <div className={`overlay-msg ${overlay.tone}`}>{overlay.text}</div>}
            </div>

            {confirmLeave && (
              <div className="stage-card leave" role="dialog" aria-label="Leave this workout?">
                <div className="panel-title sm">Leave this workout?</div>
                <div className="muted">Your progress so far won’t be saved to this plan.</div>
                <div className="row-actions">
                  <button className="btn primary" onClick={keepGoing}>
                    <PlayIcon /> Keep going
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      stopSpeaking();
                      onExit();
                    }}
                  >
                    Leave workout
                  </button>
                </div>
                <div className="say-hint">Say “resume” to keep going, or “finish” to leave</div>
              </div>
            )}
            {summary && (
              <SummaryCard
                summary={summary}
                previous={previous}
                fixText={topFault(summary) ? faultCopy(exercise, topFault(summary)!).screen : null}
                calories={calories}
                onAgain={restartSet}
                onNext={onNext}
                onHome={onExit}
              />
            )}
          </div>

          <div className={`cue ${cueTone}`} aria-live="polite">
            <div className="cue-text">{cueText}</div>
            {cueSub && <div className="cue-why">{cueSub}</div>}
            {metric && <div className="metric">{metric}</div>}
          </div>

          <div className="controls">
            {paused ? (
              <button className="ctl primary" onClick={() => handleCommand('START')}>
                <PlayIcon /> Resume
              </button>
            ) : (
              <button className="ctl" onClick={() => handleCommand('PAUSE')}>
                <PauseIcon /> Pause
              </button>
            )}
            <button className="ctl" onClick={() => handleCommand('EASIER')} disabled={easier}>
              <FeatherIcon /> Easier
            </button>
            <button className="ctl" onClick={() => handleCommand('NEXT')}>
              <NextIcon /> Next
            </button>
            <button className="ctl" onClick={() => handleCommand('DONE')}>
              <CheckIcon /> Finish
            </button>
            <button
              className="ctl icon-only"
              onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
              title="Switch camera"
              aria-label="Switch camera"
            >
              <FlipIcon />
            </button>
          </div>
        </div>

        <aside className="workout-aside" aria-label="Exercise guide">
          <div className="aside-card">
            <div className="eyebrow">Now doing</div>
            <h2 className="aside-name">{info.name}</h2>
            {easier && <div className="aside-variant">{info.easierName}</div>}
            <div className="muted small">{info.blurb}</div>
            <div className="demo-wrap">
              <ExerciseDemo exercise={exercise} easier={easier} />
            </div>
            <div className="aside-cam">
              <span className="pill">{info.view === 'side' ? 'Side view' : 'Front view'}</span>
              <span className="muted small">{info.setupText}</span>
            </div>
            <ul className="aside-points">
              {info.points.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
