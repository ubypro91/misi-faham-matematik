import { useId } from 'react';

// Riko si arnab detektif matematik – maskot asli Misi Faham Matematik.
export type Accessory = 'hat' | 'glasses' | 'cape' | 'crown';

export function Riko({ size = 120, mood = 'idle', accessories = [], className }: { size?: number; mood?: 'idle' | 'happy' | 'think' | 'cheer'; accessories?: Accessory[]; className?: string }) {
  const id = useId().replace(/:/g, '');
  const happy = mood === 'happy' || mood === 'cheer';
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 120 138" className={className} role="img" aria-label="Riko si arnab detektif">
      <defs>
        <linearGradient id={`fur${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e4ddff" />
        </linearGradient>
        <linearGradient id={`coat${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8f74ff" />
          <stop offset="1" stopColor="#5a3dc9" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="133" rx="34" ry="5" fill="#2b2450" opacity=".14" />
      {accessories.includes('cape') && <path d="M30 78 Q60 70 90 78 L100 128 Q60 136 20 128z" fill="#ff8c78" />}
      {/* telinga */}
      <g>
        <ellipse cx="42" cy="24" rx="10" ry="24" fill={`url(#fur${id})`} stroke="#c9bdf5" strokeWidth="2" transform="rotate(-10 42 24)" />
        <ellipse cx="42" cy="26" rx="4.5" ry="16" fill="#ffc4d6" transform="rotate(-10 42 26)" />
        <ellipse cx="78" cy="24" rx="10" ry="24" fill={`url(#fur${id})`} stroke="#c9bdf5" strokeWidth="2" transform={`rotate(${mood === 'think' ? 28 : 12} 78 40)`} />
        <ellipse cx="78" cy="26" rx="4.5" ry="16" fill="#ffc4d6" transform={`rotate(${mood === 'think' ? 28 : 12} 78 40)`} />
      </g>
      {/* badan berkot */}
      <path d="M32 86 Q60 70 88 86 L92 124 Q60 134 28 124z" fill={`url(#coat${id})`} />
      <path d="M60 82 L60 128" stroke="#4a30ad" strokeWidth="2" />
      <circle cx="54" cy="96" r="2.4" fill="#ffd66b" />
      <circle cx="54" cy="110" r="2.4" fill="#ffd66b" />
      {/* kepala */}
      <ellipse cx="60" cy="62" rx="30" ry="27" fill={`url(#fur${id})`} stroke="#c9bdf5" strokeWidth="2" />
      <ellipse cx="44" cy="70" rx="6" ry="4" fill="#ffc4d6" opacity=".8" />
      <ellipse cx="76" cy="70" rx="6" ry="4" fill="#ffc4d6" opacity=".8" />
      {happy ? (
        <>
          <path d="M45 58 q5 -6 10 0" stroke="#2b2450" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M65 58 q5 -6 10 0" stroke="#2b2450" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="50" cy="58" r="5" fill="#2b2450" />
          <circle cx="70" cy="58" r="5" fill="#2b2450" />
          <circle cx="52" cy="56" r="1.8" fill="#fff" />
          <circle cx="72" cy="56" r="1.8" fill="#fff" />
        </>
      )}
      <path d="M57 66 h6 l-3 3z" fill="#ff8c9e" />
      <path d={happy ? 'M52 72 q8 9 16 0' : 'M54 73 q6 4 12 0'} stroke="#2b2450" strokeWidth="2.6" fill={happy ? '#ff8c9e' : 'none'} strokeLinecap="round" />
      {accessories.includes('glasses') && (
        <g fill="none" stroke="#2b2450" strokeWidth="2.5">
          <circle cx="50" cy="58" r="9" />
          <circle cx="70" cy="58" r="9" />
          <path d="M59 58h2" />
        </g>
      )}
      {/* topi detektif */}
      {(accessories.includes('hat') || accessories.length === 0) && !accessories.includes('crown') && (
        <g>
          <path d="M30 42 Q60 22 90 42 Q60 36 30 42z" fill="#6a4ad6" />
          <path d="M38 40 Q60 14 82 40z" fill={`url(#coat${id})`} />
          <rect x="38" y="35" width="44" height="5" rx="2" fill="#ffd66b" />
        </g>
      )}
      {accessories.includes('crown') && <path d="M40 40 l4 -16 8 10 8 -14 8 14 8 -10 4 16z" fill="#ffd66b" stroke="#e9b83b" strokeWidth="2" />}
      {/* kanta pembesar */}
      <g transform={mood === 'cheer' ? 'rotate(-35 96 96)' : undefined}>
        <path d="M88 104 L100 118" stroke="#8a5a2b" strokeWidth="6" strokeLinecap="round" />
        <circle cx="84" cy="98" r="11" fill="#d9f4ff" stroke="#ffd66b" strokeWidth="4" />
        <path d="M79 94 q3 -3 7 -2" stroke="#fff" strokeWidth="2.5" fill="none" />
      </g>
    </svg>
  );
}

const AVATAR_STYLE: Record<string, { body: string; ear: 'long' | 'round' | 'point' | 'none' | 'fin' | 'trunk' | 'antler'; detail: string }> = {
  arnab: { body: '#f3efff', ear: 'long', detail: '#ffc4d6' },
  kucing: { body: '#ffd49a', ear: 'point', detail: '#f0a050' },
  penyu: { body: '#9fe3bd', ear: 'none', detail: '#3fae7c' },
  burung: { body: '#9fd6ff', ear: 'none', detail: '#ffd66b' },
  gajah: { body: '#c9cfe6', ear: 'round', detail: '#9aa3c4' },
  harimau: { body: '#ffb35c', ear: 'round', detail: '#2b2450' },
  rusa: { body: '#d8a774', ear: 'antler', detail: '#8a5a2b' },
  ikan: { body: '#8ee6ff', ear: 'fin', detail: '#2f9fd6' },
};

export const AVATAR_NAMES: Record<string, string> = { arnab: 'Arnab', kucing: 'Kucing', penyu: 'Penyu', burung: 'Burung', gajah: 'Gajah', harimau: 'Harimau', rusa: 'Rusa', ikan: 'Ikan' };

export function Avatar({ kind, size = 72 }: { kind: string; size?: number }) {
  const s = AVATAR_STYLE[kind] ?? AVATAR_STYLE.arnab;
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" role="img" aria-label={`Avatar ${AVATAR_NAMES[kind] ?? kind}`}>
      <circle cx="40" cy="40" r="38" fill="#ece6ff" />
      {s.ear === 'long' && (
        <>
          <ellipse cx="30" cy="16" rx="6" ry="15" fill={s.body} stroke="#d4caf5" strokeWidth="1.5" />
          <ellipse cx="50" cy="16" rx="6" ry="15" fill={s.body} stroke="#d4caf5" strokeWidth="1.5" />
        </>
      )}
      {s.ear === 'point' && <path d="M20 30 L24 10 L36 24z M60 30 L56 10 L44 24z" fill={s.body} />}
      {s.ear === 'round' && (
        <>
          <circle cx={kind === 'gajah' ? 16 : 22} cy={kind === 'gajah' ? 40 : 22} r={kind === 'gajah' ? 14 : 8} fill={s.detail} />
          <circle cx={kind === 'gajah' ? 64 : 58} cy={kind === 'gajah' ? 40 : 22} r={kind === 'gajah' ? 14 : 8} fill={s.detail} />
        </>
      )}
      {s.ear === 'antler' && <path d="M26 22 l-6 -12 M26 22 l-10 -4 M54 22 l6 -12 M54 22 l10 -4" stroke={s.detail} strokeWidth="4" strokeLinecap="round" />}
      {s.ear === 'fin' && <path d="M40 10 l10 14 h-20z" fill={s.detail} />}
      <ellipse cx="40" cy="44" rx="24" ry="22" fill={s.body} />
      {kind === 'harimau' && <path d="M30 26 l4 8 M40 23 v9 M50 26 l-4 8" stroke="#2b2450" strokeWidth="3" strokeLinecap="round" />}
      {kind === 'penyu' && <path d="M22 50 q18 14 36 0" fill="none" stroke={s.detail} strokeWidth="3" />}
      <circle cx="31" cy="42" r="3.6" fill="#2b2450" />
      <circle cx="49" cy="42" r="3.6" fill="#2b2450" />
      <circle cx="32" cy="41" r="1.2" fill="#fff" />
      <circle cx="50" cy="41" r="1.2" fill="#fff" />
      {kind === 'burung' ? <path d="M35 50 h10 l-5 7z" fill={s.detail} /> : kind === 'gajah' ? <path d="M40 48 q0 16 8 18" stroke={s.detail} strokeWidth="6" fill="none" strokeLinecap="round" /> : <path d="M34 52 q6 5 12 0" stroke="#2b2450" strokeWidth="2.4" fill="none" strokeLinecap="round" />}
      <ellipse cx="27" cy="50" rx="4" ry="2.5" fill="#ff9fb8" opacity=".6" />
      <ellipse cx="53" cy="50" rx="4" ry="2.5" fill="#ff9fb8" opacity=".6" />
    </svg>
  );
}

const STICKER_COLORS = ['#7454E8', '#58C7F3', '#FFD66B', '#6ED6A7', '#FF8C78', '#C2477A', '#2FA97A', '#E0644F', '#8A5CD6', '#1E8C8C', '#C99A12', '#2B9ED6'];

function glyph(art: string) {
  switch (art) {
    case 'sticker1': return <path d="M40 16l7 14 15 2-11 10 3 15-14-8-14 8 3-15-11-10 15-2z" fill="#fff" />;
    case 'sticker2': return <path d="M22 52 q6 -24 18 -26 q12 2 18 26 M30 50 q10 -6 20 0" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />;
    case 'sticker3': return <g fill="none" strokeWidth="5" strokeLinecap="round"><path d="M18 52a22 22 0 0144 0" stroke="#ff8c78" /><path d="M24 52a16 16 0 0132 0" stroke="#ffd66b" /><path d="M30 52a10 10 0 0120 0" stroke="#6ed6a7" /></g>;
    case 'sticker4': return <g><path d="M40 14 q12 10 8 30 h-16 q-4 -20 8 -30z" fill="#fff" /><circle cx="40" cy="30" r="4" fill="#58c7f3" /><path d="M34 46 l-6 10 M46 46 l6 10" stroke="#ffd66b" strokeWidth="4" strokeLinecap="round" /></g>;
    case 'sticker5': return <g fill="#fff">{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="40" cy="26" rx="7" ry="11" transform={`rotate(${r} 40 40)`} />)}<circle cx="40" cy="40" r="6" fill="#ffd66b" /></g>;
    case 'sticker6': return <g><ellipse cx="40" cy="42" rx="18" ry="13" fill="#fff" /><circle cx="60" cy="40" r="6" fill="#fff" /><path d="M30 38 h20 M34 46 h12" stroke="#6ed6a7" strokeWidth="3" /></g>;
    case 'sticker7': return <g><path d="M40 14 l16 18 -16 30 -16 -30z" fill="#fff" /><path d="M24 32 h32" stroke="#ff8c78" strokeWidth="4" /></g>;
    case 'sticker8': return <g><rect x="24" y="24" width="32" height="32" rx="4" transform="rotate(45 40 40)" fill="#fff" /><path d="M30 40 h20 M40 30 v20" stroke="#6ed6a7" strokeWidth="4" /></g>;
    case 'sticker9': return <g><path d="M20 42 q20 -26 40 0 q-20 12 -40 0z" fill="#fff" /><path d="M56 40 l10 -4 -4 10z" fill="#ffd66b" /></g>;
    case 'sticker10': return <g><circle cx="40" cy="40" r="16" fill="#fff" /><path d="M40 52 q-2 10 6 12" stroke="#fff" strokeWidth="7" fill="none" strokeLinecap="round" /><circle cx="34" cy="38" r="3" fill="#2b2450" /><circle cx="46" cy="38" r="3" fill="#2b2450" /></g>;
    case 'sticker11': return <path d="M48 18 a20 20 0 1 0 6 32 a16 16 0 1 1 -6 -32z" fill="#fff" />;
    case 'sticker12': return <g><path d="M18 46 h44 l-6 10 h-32z" fill="#fff" /><path d="M40 18 v28 M40 18 l14 22 h-14" fill="#fff" stroke="#fff" strokeWidth="2" /></g>;
    case 'perfect': return <g><path d="M40 14l7 14 15 2-11 10 3 15-14-8-14 8 3-15-11-10 15-2z" fill="#ffd66b" stroke="#fff" strokeWidth="2" /><text x="40" y="70" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff">5/5</text></g>;
    case 'trophy': return <g><path d="M28 18 h24 v10 q0 16 -12 18 q-12 -2 -12 -18z" fill="#ffd66b" /><path d="M36 46 h8 v8 h6 v6 h-20 v-6 h6z" fill="#fff" /></g>;
    case 'effort': return <g><path d="M24 50 q16 -30 32 0" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" /><circle cx="40" cy="30" r="8" fill="#ffd66b" /></g>;
    case 'calendar': return <g><rect x="22" y="22" width="36" height="34" rx="5" fill="#fff" /><path d="M22 32 h36" stroke="#ff8c78" strokeWidth="5" /><path d="M30 44 l5 5 10 -10" stroke="#2fa97a" strokeWidth="4" fill="none" strokeLinecap="round" /></g>;
    case 'hat': return <g><path d="M18 46 Q40 30 62 46 Q40 40 18 46z" fill="#fff" /><path d="M26 44 Q40 16 54 44z" fill="#fff" /></g>;
    case 'glasses': return <g fill="none" stroke="#fff" strokeWidth="4"><circle cx="30" cy="40" r="9" /><circle cx="50" cy="40" r="9" /><path d="M39 40 h2" /></g>;
    case 'cape': return <path d="M26 22 h28 l8 36 q-22 8 -44 0z" fill="#fff" />;
    case 'crown': return <path d="M20 52 l4 -24 10 12 6 -16 6 16 10 -12 4 24z" fill="#ffd66b" stroke="#fff" strokeWidth="2" />;
    default: return <circle cx="40" cy="40" r="12" fill="#fff" />;
  }
}

export function Sticker({ art, size = 80, label }: { art: string; size?: number; label?: string }) {
  const n = Number(/\d+/.exec(art)?.[0] ?? art.length);
  const color = art === 'perfect' ? '#7454E8' : art === 'trophy' ? '#C99A12' : STICKER_COLORS[n % STICKER_COLORS.length];
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" role="img" aria-label={label ?? 'Sticker'}>
      <circle cx="40" cy="42" r="34" fill="#2b2450" opacity=".12" />
      <circle cx="40" cy="39" r="35" fill="#fff" />
      <circle cx="40" cy="39" r="30" fill={color} />
      <ellipse cx="30" cy="24" rx="10" ry="5" fill="#fff" opacity=".25" transform="rotate(-25 30 24)" />
      {glyph(art)}
    </svg>
  );
}

export function StarIcon({ filled = true, size = 28, className }: { filled?: boolean; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M24 4l6 12.5 13.6 1.8-10 9.4 2.6 13.5L24 34.6 11.8 41.2l2.6-13.5-10-9.4L18 16.5z" fill={filled ? '#ffd66b' : '#ddd6f5'} stroke={filled ? '#e9b83b' : '#c9bdf5'} strokeWidth="2.5" strokeLinejoin="round" />
      {filled && <ellipse cx="19" cy="17" rx="4" ry="2" fill="#fff" opacity=".7" transform="rotate(-30 19 17)" />}
    </svg>
  );
}

export function Chest({ open = false, size = 64 }: { open?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <ellipse cx="32" cy="58" rx="22" ry="4" fill="#2b2450" opacity=".15" />
      <rect x="10" y="30" width="44" height="26" rx="5" fill="#c9874a" />
      <rect x="10" y="30" width="44" height="6" fill="#a9682e" />
      {open ? <path d="M10 30 L14 12 h36 l4 18z" fill="#e0a466" /> : <path d="M10 30 q22 -22 44 0z" fill="#e0a466" />}
      {open && <circle cx="32" cy="26" r="8" fill="#ffd66b" opacity=".9" />}
      <rect x="28" y="34" width="8" height="10" rx="2" fill="#ffd66b" />
    </svg>
  );
}
