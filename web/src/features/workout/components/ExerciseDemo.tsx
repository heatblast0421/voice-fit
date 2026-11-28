import { useEffect, useRef } from 'react';
import type { ExerciseId } from '../events';
import { DEMO_PERIOD_S, frameFor, SEG_SLOTS, VIEW, VIEWBOX } from './demoFrames';

interface Props {
  exercise: ExerciseId;
  easier: boolean;
  /** Pixel width; the height follows the picture's proportions. */
  size?: number;
}

/**
 * Looping stick-figure demonstration of an exercise. The figure's joints are
 * updated straight on the SVG elements every animation frame (no React
 * re-render), and it stands still if the user prefers reduced motion.
 */
export function ExerciseDemo({ exercise, easier, size = 280 }: Props) {
  const segRefs = useRef<(SVGLineElement | null)[]>([]);
  const headRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    const draw = (s: number) => {
      const f = frameFor(exercise, s, easier);
      for (let i = 0; i < SEG_SLOTS; i++) {
        const el = segRefs.current[i];
        if (!el) continue;
        const g = f.segs[i];
        if (!g) {
          el.setAttribute('visibility', 'hidden');
          continue;
        }
        el.setAttribute('visibility', 'visible');
        el.setAttribute('x1', g.a[0].toFixed(2));
        el.setAttribute('y1', g.a[1].toFixed(2));
        el.setAttribute('x2', g.b[0].toFixed(2));
        el.setAttribute('y2', g.b[1].toFixed(2));
        el.setAttribute('class', `demo-${g.kind}`);
      }
      headRef.current?.setAttribute('cx', f.head[0].toFixed(2));
      headRef.current?.setAttribute('cy', f.head[1].toFixed(2));
    };

    let reduced = false;
    try {
      reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      /* no matchMedia: animate */
    }
    if (reduced) {
      draw(1);
      return;
    }
    draw(0); // show the starting pose straight away, without waiting for the first frame

    const period = DEMO_PERIOD_S[exercise] * 1000;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      // Smooth 0 -> 1 -> 0 with a short rest at each end, like a real rep.
      const p = ((now - start) % period) / period;
      const s = 0.5 - 0.5 * Math.cos(2 * Math.PI * p);
      draw(s);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [exercise, easier]);

  const [vx, vy, vw, vh] = VIEWBOX[exercise];
  return (
    <svg
      className="demo"
      viewBox={`${vx} ${vy} ${vw} ${vh}`}
      width={size}
      height={(size * vh) / vw}
      role="img"
      aria-label={`Animated demonstration of ${exercise.replace('_', ' ')}`}
    >
      <line className="demo-ground" x1={vx + 6} y1={VIEW.ground + 3} x2={vx + vw - 6} y2={VIEW.ground + 3} />
      {Array.from({ length: SEG_SLOTS }, (_, i) => (
        <line
          key={i}
          ref={(el) => {
            segRefs.current[i] = el;
          }}
          visibility="hidden"
        />
      ))}
      <circle ref={headRef} className="demo-head" cx={-50} cy={-50} r="9" />
    </svg>
  );
}
