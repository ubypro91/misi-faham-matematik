import { useId } from 'react';
import type { IconKey } from '../../shared/types.ts';

// Ikon objek asli (SVG, gaya 3D lembut: gradien + kilauan + bayang). viewBox 48x48.
const COLORS: Record<IconKey, [string, string]> = {
  apple: ['#ff8a7a', '#e0412f'], orange: ['#ffc46b', '#f08a1c'], marble: ['#8fd8ff', '#2f8fd6'], ball: ['#ffd66b', '#e05a47'],
  cake: ['#ffe2b0', '#e8a04f'], book: ['#a996ff', '#6a4ad6'], pencil: ['#ffe07a', '#e3a91f'], eraser: ['#ffb3c8', '#e26990'],
  fish: ['#8ee6ff', '#2f9fd6'], bird: ['#9ee89a', '#3a9e48'], flower: ['#ffb0d0', '#e0518c'], balloon: ['#ff9aa8', '#d9364d'],
  stamp: ['#c7f0dc', '#3fae7c'], card: ['#ffd0a8', '#e67b39'], candy: ['#ffb0f0', '#c94fc0'], car: ['#9fd0ff', '#3471d6'],
  cup: ['#ffffff', '#b9c4dd'], egg: ['#fff6e3', '#e5cfa5'], coin: ['#ffe48a', '#d5a218'], note: ['#b6f0b0', '#4aa955'],
  chair: ['#e3b98a', '#9a6534'], clip: ['#e3e8f2', '#8b96b0'], star: ['#ffe58a', '#f0a81c'],
};

function shape(k: IconKey, g: string) {
  const f = `url(#${g})`;
  switch (k) {
    case 'apple':
    case 'orange':
      return (
        <>
          <path d="M24 13c-4-4-14-3-15 7-1 9 6 20 15 19 9 1 16-10 15-19-1-10-11-11-15-7z" fill={f} />
          {k === 'apple' ? <path d="M24 13c0-4 2-7 5-8" stroke="#7a4b23" strokeWidth="3" strokeLinecap="round" fill="none" /> : <circle cx="24" cy="12" r="2" fill="#4a8f2f" />}
          <path d="M26 10c4-3 9-2 10 0-3 3-7 3-10 0z" fill="#5cbf4f" />
        </>
      );
    case 'marble':
      return <circle cx="24" cy="24" r="15" fill={f} />;
    case 'ball':
      return (
        <>
          <circle cx="24" cy="24" r="16" fill={f} />
          <path d="M9 22c8 4 22 4 30 0M24 8c-5 8-5 24 0 32" stroke="#fff" strokeWidth="2.5" fill="none" opacity=".7" />
        </>
      );
    case 'cake':
      return (
        <>
          <path d="M8 30l16-14 16 14v8H8z" fill={f} />
          <path d="M8 30h32" stroke="#fff" strokeWidth="3" />
          <circle cx="24" cy="16" r="3" fill="#e0412f" />
        </>
      );
    case 'book':
      return (
        <>
          <rect x="10" y="8" width="28" height="32" rx="4" fill={f} />
          <rect x="14" y="8" width="4" height="32" fill="#fff" opacity=".35" />
          <rect x="22" y="15" width="12" height="4" rx="2" fill="#fff" opacity=".8" />
        </>
      );
    case 'pencil':
      return (
        <>
          <path d="M10 34L32 12l5 5-22 22-7 2z" fill={f} />
          <path d="M8 41l2-7 5 5z" fill="#4a3b2a" />
          <path d="M32 12l3-3 5 5-3 3z" fill="#ff9aa8" />
        </>
      );
    case 'eraser':
      return (
        <>
          <rect x="8" y="16" width="32" height="18" rx="5" fill={f} />
          <rect x="8" y="16" width="12" height="18" rx="5" fill="#fff" opacity=".5" />
        </>
      );
    case 'fish':
      return (
        <>
          <path d="M6 24c6-10 22-12 30 0-8 12-24 10-30 0z" fill={f} />
          <path d="M34 24l9-7v14z" fill={f} />
          <circle cx="14" cy="22" r="2.5" fill="#21304f" />
        </>
      );
    case 'bird':
      return (
        <>
          <ellipse cx="24" cy="27" rx="14" ry="11" fill={f} />
          <circle cx="31" cy="18" r="7" fill={f} />
          <path d="M37 18l6 2-6 2z" fill="#f0a81c" />
          <circle cx="32" cy="17" r="1.8" fill="#21304f" />
          <path d="M14 26c4 4 10 4 12 0" stroke="#fff" strokeWidth="2.5" fill="none" opacity=".7" />
        </>
      );
    case 'flower':
      return (
        <>
          {[0, 72, 144, 216, 288].map((r) => (
            <ellipse key={r} cx="24" cy="14" rx="6" ry="9" fill={f} transform={`rotate(${r} 24 24)`} />
          ))}
          <circle cx="24" cy="24" r="5" fill="#ffd66b" />
        </>
      );
    case 'balloon':
      return (
        <>
          <ellipse cx="24" cy="20" rx="12" ry="14" fill={f} />
          <path d="M24 34l-2 3h4zM24 37c-3 4 3 6 0 10" stroke="#8b96b0" strokeWidth="1.5" fill="none" />
        </>
      );
    case 'stamp':
    case 'card':
      return (
        <>
          <rect x="10" y="10" width="28" height="28" rx={k === 'card' ? 6 : 2} fill={f} />
          <rect x="15" y="15" width="18" height="12" rx="3" fill="#fff" opacity=".7" />
          {k === 'stamp' && <path d="M10 10h28v28H10z" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="3 3" />}
        </>
      );
    case 'candy':
      return (
        <>
          <path d="M6 16l8 8-8 8zM42 16l-8 8 8 8z" fill={f} />
          <circle cx="24" cy="24" r="11" fill={f} />
          <path d="M17 20c4 6 10 6 14 0" stroke="#fff" strokeWidth="3" fill="none" opacity=".7" />
        </>
      );
    case 'car':
      return (
        <>
          <path d="M6 30v-6l6-8h20l8 8h2v6z" fill={f} />
          <rect x="15" y="18" width="7" height="6" rx="1" fill="#e8f6ff" />
          <rect x="24" y="18" width="7" height="6" rx="1" fill="#e8f6ff" />
          <circle cx="14" cy="32" r="5" fill="#2b2450" />
          <circle cx="34" cy="32" r="5" fill="#2b2450" />
        </>
      );
    case 'cup':
      return (
        <>
          <path d="M10 14h24l-3 24H13z" fill={f} />
          <path d="M34 18c6 0 6 10 0 10" stroke="#b9c4dd" strokeWidth="3" fill="none" />
          <path d="M12 18h20" stroke="#7454e8" strokeWidth="3" />
        </>
      );
    case 'egg':
      return <ellipse cx="24" cy="25" rx="12" ry="15" fill={f} />;
    case 'coin':
      return (
        <>
          <circle cx="24" cy="24" r="15" fill={f} />
          <circle cx="24" cy="24" r="10" fill="none" stroke="#fff" strokeWidth="2" opacity=".7" />
        </>
      );
    case 'note':
      return <rect x="5" y="14" width="38" height="20" rx="3" fill={f} />;
    case 'chair':
      return (
        <>
          <rect x="14" y="6" width="20" height="18" rx="3" fill={f} />
          <rect x="12" y="24" width="24" height="5" rx="2" fill={f} />
          <path d="M15 29v13M33 29v13" stroke="#9a6534" strokeWidth="3.5" strokeLinecap="round" />
        </>
      );
    case 'clip':
      return <path d="M18 38V14a6 6 0 0112 0v20a4 4 0 01-8 0V16" stroke={f} strokeWidth="4" fill="none" strokeLinecap="round" />;
    case 'star':
    default:
      return <path d="M24 6l5.5 11.5 12.5 1.6-9.2 8.6 2.4 12.4L24 34l-11.2 6.1 2.4-12.4L6 19.1l12.5-1.6z" fill={f} />;
  }
}

export function ObjectIcon({ icon, size = 40, title }: { icon: IconKey; size?: number; title?: string }) {
  const id = useId().replace(/:/g, '');
  const [a, b] = COLORS[icon] ?? COLORS.star;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="44" rx="13" ry="2.5" fill="#2b2450" opacity=".12" />
      {shape(icon, `g${id}`)}
      <ellipse cx="18" cy="16" rx="4" ry="2.5" fill="#fff" opacity=".55" transform="rotate(-30 18 16)" />
    </svg>
  );
}
