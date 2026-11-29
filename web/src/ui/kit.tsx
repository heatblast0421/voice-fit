// Small shared UI pieces: progress ring, bar, icons, the mic orb.
import { useId, type ReactNode } from 'react';
import type { VoiceState } from '../voice';

export function Ring({ value, max, size = 180, stroke = 14, color = 'var(--haldi)', track = 'var(--paper-2)', children, label }: {
  value: number; max: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode; label?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  // color="grad" draws the arc in the accent gradient (cyan to violet).
  const gid = `ring-${useId().replace(/:/g, '')}`;
  const stroke2 = color === 'grad' ? `url(#${gid})` : color;
  return (
    <div className="ring" style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {color === 'grad' && (
          <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5ee7ff" /><stop offset="1" stopColor="#7b61ff" /></linearGradient></defs>
        )}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {pct > 0 && <circle className="ring-arc" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={stroke2} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

export function Bar({ value, max, color, label, right }: { value: number; max: number; color: string; label: string; right: string }) {
  const over = value > max;
  return (
    <div className="bar">
      <div className="bar-row"><span>{label}</span><span className={`num ${over ? 'over' : ''}`}>{right}</span></div>
      <div className="bar-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
        <div className="bar-fill" style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%`, background: over ? 'var(--chili)' : color }} />
      </div>
    </div>
  );
}

const path = (d: string) => <path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d={d} />;
const svg = (children: ReactNode, size = 22) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;

export const Icon = {
  home: svg(path('M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z')),
  coach: svg(path('M4 5h16v11H9l-5 4z')),
  workout: svg(path('M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11')),
  food: svg(path('M6 3v7a3 3 0 0 0 6 0V3M9 3v18M17 3c-2.2 2-2.8 5-2.8 8.5H17V21')),
  me: svg(<><circle cx="12" cy="8.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" />{path('M5 20c1.2-3.6 4-5 7-5s5.8 1.4 7 5')}</>),
  water: svg(<path fill="currentColor" d="M12 3s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11Z" />, 16),
  flame: svg(<path fill="currentColor" d="M12 2c1 3.5 5 5.6 5 11a5 5 0 0 1-10 0c0-2.6 1.3-4.3 2.6-5.6.2 1.7 1 2.8 2.2 3.3C11.4 8 11.2 4.7 12 2Z" />, 16),
  leaf: svg(<path fill="currentColor" d="M20 4c-9 0-15 4-15 11 0 1.5.4 2.9 1 4l1.4-1.4C9 13 12 10.5 16 9c-3.5 2-6.2 4.8-7.6 8.6.9.3 1.9.4 2.9.4C17 18 20 12 20 4Z" />, 16),
  close: svg(path('M6 6l12 12M18 6 6 18'), 18),
  chevL: svg(path('M15 5l-7 7 7 7'), 20),
  chevR: svg(path('M9 5l7 7-7 7'), 20),
  send: svg(path('M4 12 20 4l-6 16-3-7z'), 20),
  camera: svg(<>{path('M4 8h3l1.5-2h7L17 8h3v11H4z')}<circle cx="12" cy="13" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" /></>),
  history: svg(path('M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2')),
  trash: svg(path('M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13'), 18),
  arrow: svg(path('M5 12h14M13 6l6 6-6 6'), 18),
  spark: svg(<path fill="currentColor" d="M12 2l1.8 5.6L19 9.4l-5.2 1.8L12 17l-1.8-5.8L5 9.4l5.2-1.8z" />, 16),
  shield: svg(path('M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z'), 16),
  chart: svg(path('M4 20V10M10 20V4M16 20v-7M22 20H2')),
};

export function MicIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
    </svg>
  );
}

export function StopIcon({ size = 26 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" /></svg>;
}

/** The haldi mic orb. Pulses while listening, ripples while the coach speaks. */
export function Orb({ state, active, onClick, size = 'lg', disabled, label }: {
  state: VoiceState; active: boolean; onClick: () => void; size?: 'md' | 'lg' | 'xl'; disabled?: boolean; label: string;
}) {
  const live = active ? state : 'idle';
  return (
    <button type="button" className={`orb orb-${size} is-${live}`} onClick={onClick} disabled={disabled} aria-pressed={active} aria-label={label}>
      <span className="orb-ring" aria-hidden="true" />
      {live === 'listening' ? <StopIcon size={size === 'md' ? 22 : 28} /> : <MicIcon size={size === 'md' ? 24 : size === 'xl' ? 38 : 32} />}
    </button>
  );
}

export function micLabel(state: VoiceState, active: boolean, thinking: boolean, notice: string) {
  if (thinking) return 'Thinking…';
  if (!active) return notice || 'Tap and speak';
  if (state === 'speaking') return 'Speaking… tap to interrupt';
  return 'Listening… tap to stop';
}

export const nf = new Intl.NumberFormat('en-IN');
export const round1 = (n: number) => Math.round(n * 10) / 10;
