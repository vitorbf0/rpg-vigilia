import { useId } from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Símbolo da Vigília: uma chama suspensa no arco de uma torre de vigia.
 * Desenhado especificamente para o projeto; os ícones PWA usam a mesma forma.
 */
export function BrandMark({ size = 40, className }: BrandMarkProps) {
  const uid = useId().replace(/:/g, '');
  const brassId = `vm-brass-${uid}`;
  const flameId = `vm-flame-${uid}`;
  const glowId = `vm-glow-${uid}`;
  const bgId = `vm-bg-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Símbolo da Vigília"
      className={className}
    >
      <defs>
        <radialGradient id={bgId} cx="50%" cy="34%" r="78%">
          <stop offset="0" stopColor="#16263d" />
          <stop offset="0.6" stopColor="#0a111e" />
          <stop offset="1" stopColor="#05080e" />
        </radialGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#e6b86a" stopOpacity="0.32" />
          <stop offset="1" stopColor="#e6b86a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={brassId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2dba4" />
          <stop offset="0.55" stopColor="#d2ad68" />
          <stop offset="1" stopColor="#98713a" />
        </linearGradient>
        <linearGradient id={flameId} x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0" stopColor="#fbe7b4" />
          <stop offset="0.48" stopColor="#e9b765" />
          <stop offset="1" stopColor="#bf5d3c" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${bgId})`} />
      <circle cx="32" cy="32" r="27" fill={`url(#${glowId})`} />
      <circle cx="32" cy="32" r="24" fill="none" stroke={`url(#${brassId})`} strokeOpacity="0.5" strokeWidth="0.6" />
      <path
        d="M24.5 45.8V31c0-4.8 3.2-8.5 7.5-8.5s7.5 3.7 7.5 8.5v14.8"
        fill="none"
        stroke={`url(#${brassId})`}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="M21.8 45.8h20.4" stroke={`url(#${brassId})`} strokeWidth="1.9" strokeLinecap="round" />
      <path d="M26.8 45.8v-3.5h10.4v3.5" fill="none" stroke="#d2ad68" strokeOpacity="0.34" strokeWidth="0.7" />
      <path
        d="M32 23.8c-.7 4.4-5 6.6-4.5 11.5.4 3.7 2.6 6 4.5 6.5 1.9-.5 4.1-2.8 4.5-6.5.5-4.9-3.8-7.1-4.5-11.5Z"
        fill={`url(#${flameId})`}
      />
      <path
        d="M32 33.8c.3 1.8 1.3 2.8 1 4.6-.2 1.3-.8 1.9-1 2.1-.2-.2-.8-.8-1-2.1-.3-1.8.7-2.8 1-4.6Z"
        fill="#fff3d2"
        fillOpacity="0.72"
      />
      <circle cx="32" cy="19.2" r="0.9" fill="#f2dba4" />
      <path d="M32 16.4v1.2M32 20.8v1.2M29.2 19.2h1.2M33.6 19.2h1.2" stroke="#e6c98a" strokeWidth="0.6" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}

interface WayfarerSealProps {
  size?: number;
  className?: string;
}

/** Retrato vetorial provisório para a ficha de exemplo (sem arte externa). */
export function WayfarerSeal({ size = 64, className }: WayfarerSealProps) {
  const uid = useId().replace(/:/g, '');
  const clipId = `ws-clip-${uid}`;
  const bgId = `ws-bg-${uid}`;
  const hoodId = `ws-hood-${uid}`;
  const rimId = `ws-rim-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Retrato ilustrativo do Viajante"
      className={className}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="29" />
        </clipPath>
        <radialGradient id={bgId} cx="34%" cy="30%" r="80%">
          <stop offset="0" stopColor="#1d3852" />
          <stop offset="0.55" stopColor="#0f1d30" />
          <stop offset="1" stopColor="#080f1a" />
        </radialGradient>
        <linearGradient id={hoodId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a4260" />
          <stop offset="0.55" stopColor="#17283d" />
          <stop offset="1" stopColor="#0d1726" />
        </linearGradient>
        <linearGradient id={rimId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2dba4" />
          <stop offset="1" stopColor="#98713a" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill={`url(#${bgId})`} />
      <g clipPath={`url(#${clipId})`}>
        <circle cx="22" cy="24" r="19" fill="#e0a65e" fillOpacity="0.11" />
        <path d="M16 64c1-10 7-15 12-17h8c5 2 11 7 12 17Z" fill="#132235" />
        <path d="M22 64c1-7 4-11 7-13l3 2 3-2c3 2 6 6 7 13Z" fill="#1d324b" opacity="0.85" />
        <path
          d="M19.5 43c-2.6-10.6-1.3-23 6.2-28.8 2.4-1.8 4.4-2.7 6.3-2.7 2 0 4 .9 6.4 2.7 7.4 5.8 8.8 18.2 6.1 28.8-2.4-3.7-6.2-6-12.5-6s-10.1 2.3-12.5 6Z"
          fill={`url(#${hoodId})`}
        />
        <path
          d="M24.8 39.8c-1.5-6.8-.8-14.4 3.7-18.4 1.5-1.3 2.8-2 4-2 1.3 0 2.6.7 4.1 2 4.4 4 5.1 11.6 3.6 18.4-1.1-2.4-3.5-4.2-7.7-4.2s-6.6 1.8-7.7 4.2Z"
          fill="#08111d"
        />
        <path d="M30.2 32.3c1.2.8 2.6.8 3.8 0" fill="none" stroke="#8fa9c4" strokeOpacity="0.5" strokeWidth="0.9" strokeLinecap="round" />
        <path
          d="M22.6 47.8c-3.9-13.2-3.1-25.7 4.7-32.2"
          fill="none"
          stroke="#8cb4d8"
          strokeOpacity="0.42"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <path d="M42.4 25.8c1.2 6.5.5 14.2-2 22" fill="none" stroke="#060c15" strokeOpacity="0.5" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="48" cy="15.5" r="1.2" fill="#f2dba4" />
        <circle cx="53" cy="20" r="0.7" fill="#f2dba4" opacity="0.6" />
        <circle cx="49" cy="24" r="0.5" fill="#f2dba4" opacity="0.45" />
      </g>
      <circle cx="32" cy="32" r="29.2" fill="none" stroke={`url(#${rimId})`} strokeOpacity="0.72" strokeWidth="1.4" />
    </svg>
  );
}
