// Minimal line icons (our own SVG), sized by CSS (1em).
type P = { className?: string };
const base = {
  width: '1em',
  height: '1em',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export const PlayIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />
  </svg>
);
export const PauseIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M8 5v14M16 5v14" strokeWidth={3} />
  </svg>
);
export const NextIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 5l9 7-9 7z" fill="currentColor" stroke="none" />
    <path d="M18 5v14" strokeWidth={2.5} />
  </svg>
);
export const FeatherIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M20 4C11 4 6 10 6 18" />
    <path d="M6 18l-2 2M10 14h6" />
  </svg>
);
export const CheckIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M5 12.5l4.5 4.5L19 7.5" strokeWidth={2.5} />
  </svg>
);
export const FlipIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 7h12l-3-3M20 17H8l3 3" />
  </svg>
);
export const ArrowIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const BackIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);
export const ShieldIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
  </svg>
);
export const MicIcon = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
);
