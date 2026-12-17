import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chest, Riko, StarIcon } from '../art/Characters.tsx';
import { sfx } from '../audio.ts';
import { useMap, type MapLevel } from './ChildLayout.tsx';

const W = 400;
const GAP = 112;

function nodePos(i: number, H: number) {
  return { x: W / 2 + 115 * Math.sin(i * 0.95 + 0.4), y: H - 90 - i * GAP };
}

function pathThrough(pts: { x: number; y: number }[]) {
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const my = (p0.y + p1.y) / 2;
    d += ` C${p0.x},${my} ${p1.x},${my} ${p1.x},${p1.y}`;
  }
  return d;
}

/** Hiasan latar asli setiap dunia (SVG ringkas). */
function Decor({ world, H }: { world: number; H: number }) {
  const items = [];
  for (let i = 0; i < 9; i++) {
    const y = H - 140 - i * GAP;
    const left = i % 2 === 0;
    const x = left ? 40 : W - 40;
    const k = `${world}-${i}`;
    switch (world) {
      case 1: // kampung: rumah kayu
        items.push(<g key={k} transform={`translate(${x - 22},${y - 20})`} opacity=".85"><rect y="18" width="44" height="26" fill="#c98a52" rx="3" /><path d="M-4 20 L22 0 L48 20z" fill="#a0522d" /><rect x="17" y="28" width="10" height="16" fill="#7a4b23" /></g>);
        break;
      case 2: // hutan: pokok
        items.push(<g key={k} transform={`translate(${x},${y})`}><rect x="-4" y="6" width="8" height="18" fill="#7a4b23" /><circle r="20" fill="#2fa97a" /><circle cx="-10" cy="6" r="12" fill="#3dbb88" /></g>);
        break;
      case 3: // kota: bangunan
        items.push(<g key={k} transform={`translate(${x - 18},${y - 30})`}><rect width="36" height="56" rx="3" fill="#ffb8a8" />{[8, 22, 36].map((yy) => <g key={yy}><rect x="6" y={yy} width="8" height="8" fill="#fff" /><rect x="22" y={yy} width="8" height="8" fill="#fff" /></g>)}</g>);
        break;
      case 4: // pulau: pokok kelapa
        items.push(<g key={k} transform={`translate(${x},${y})`}><ellipse cy="22" rx="28" ry="8" fill="#ffe7a8" /><path d="M0 22 Q4 0 0 -16" stroke="#8a5a2b" strokeWidth="5" fill="none" /><path d="M0 -16 q-20 -4 -26 8 M0 -16 q20 -4 26 8 M0 -16 q-6 -14 -18 -14 M0 -16 q6 -14 18 -14" stroke="#2fa97a" strokeWidth="5" fill="none" strokeLinecap="round" /></g>);
        break;
      case 5: // lembah: bukit
        items.push(<g key={k} transform={`translate(${x},${y})`}><path d="M-34 20 Q0 -24 34 20z" fill="#ffe08a" /><circle cx="-8" cy="4" r="4" fill="#ff8c78" /><circle cx="8" cy="10" r="4" fill="#fff" /></g>);
        break;
      case 6: // gunung
        items.push(<g key={k} transform={`translate(${x},${y})`}><path d="M-34 24 L0 -26 L34 24z" fill="#b9a8ff" /><path d="M-10 -10 L0 -26 L10 -10 L4 -6 L0 -12 L-4 -6z" fill="#fff" /></g>);
        break;
      case 7: // bandar: kedai
        items.push(<g key={k} transform={`translate(${x - 22},${y - 18})`}><rect y="10" width="44" height="32" fill="#7fdcdc" rx="3" />{[0, 11, 22, 33].map((xx, j) => <rect key={xx} x={xx} y="0" width="11" height="12" fill={j % 2 ? '#fff' : '#ff8c78'} />)}<rect x="15" y="22" width="14" height="20" fill="#1e8c8c" /></g>);
        break;
      default: // istana
        items.push(<g key={k} transform={`translate(${x - 20},${y - 26})`}><rect y="14" width="40" height="38" fill="#ffb8d6" /><path d="M0 14 v-10 h8 v6 h8 v-6 h8 v6 h8 v-6 h8 v10z" fill="#c2477a" /><path d="M14 52 v-14 a6 6 0 0112 0 v14z" fill="#8a2f55" /></g>);
    }
  }
  return <g aria-hidden>{items}</g>;
}

export function MapScreen() {
  const { data } = useMap();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const recommended = data?.placement?.recommendedWorld ?? 1;
  const worldId = Number(params.get('w') ?? sessionStorage.getItem('mfm_world') ?? recommended) || 1;
  const [msg, setMsg] = useState<string | null>(null);
  const world = data?.worlds.find((w) => w.id === worldId) ?? data?.worlds[0];
  const H = 10 * GAP + 120;
  const pts = useMemo(() => Array.from({ length: 10 }, (_, i) => nodePos(i, H)), [H]);
  const currentIdx = world ? Math.max(0, world.levels.findIndex((l) => l.status === 'current')) : 0;
  const allDone = world?.levels.every((l) => l.status === 'completed' || l.status === 'mastered');
  const walkerIdx = allDone ? 9 : currentIdx;
  const storeKey = data ? `mfm_node_${data.profile.id}_${worldId}` : '';
  const [shownIdx, setShownIdx] = useState<number>(() => Number(sessionStorage.getItem(storeKey) ?? walkerIdx));
  const nodeRefs = useRef<(SVGGElement | null)[]>([]);

  useEffect(() => {
    sessionStorage.setItem('mfm_world', String(worldId));
  }, [worldId]);

  // Animasi maskot berjalan ke nod baharu apabila level baharu dibuka
  useEffect(() => {
    if (!data) return;
    const prev = Number(sessionStorage.getItem(storeKey) ?? walkerIdx);
    setShownIdx(prev);
    const t = setTimeout(() => {
      setShownIdx(walkerIdx);
      sessionStorage.setItem(storeKey, String(walkerIdx));
    }, 350);
    return () => clearTimeout(t);
  }, [data, storeKey, walkerIdx]);

  useLayoutEffect(() => {
    const el = nodeRefs.current[walkerIdx];
    el?.scrollIntoView?.({ block: 'center', behavior: 'auto' });
  }, [walkerIdx, worldId, data]);

  if (!data || !world) return <div className="page">Memuatkan peta…</div>;

  function open(l: MapLevel) {
    if (l.status === 'locked') {
      sfx.tryAgain();
      setMsg('Level ini berkunci. Lulus level sebelumnya (sekurang-kurangnya 3/5) untuk membukanya.');
      return;
    }
    sfx.tap();
    nav(`/play/level/${l.key}`);
  }

  const wp = pts[shownIdx] ?? pts[0];
  return (
    <div className="page" style={{ paddingTop: 10 }}>
      <div className="world-tabs" role="toolbar" aria-label="Pilih dunia">
        {data.worlds.map((w) => (
          <button key={w.id} type="button" className="world-tab" aria-pressed={w.id === worldId} style={w.id === worldId ? { background: w.color } : undefined} onClick={() => { setParams({ w: String(w.id) }); setMsg(null); }}>
            <span aria-hidden>{w.id}</span> {w.short}
            {w.passed === 10 && <span aria-label="selesai">✓</span>}
            {w.id === recommended && w.passed === 0 && <span className="pill" style={{ padding: '0 6px', fontSize: '0.7rem' }}>disyorkan</span>}
          </button>
        ))}
      </div>
      <div className="card row spread" style={{ marginBottom: 12, padding: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.25rem', margin: 0, color: world.color }}>{world.name}</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>{world.focus}</div>
        </div>
        <div style={{ minWidth: 140 }}>
          <div className="progress" aria-label={`${world.passed} daripada 10 level selesai`}><div style={{ width: `${world.passed * 10}%` }} /></div>
          <div className="muted" style={{ fontSize: '0.8rem', textAlign: 'right' }}>{world.passed}/10 level · {world.levels.reduce((n, l) => n + l.stars, 0)}/30 ★</div>
        </div>
      </div>
      {msg && <p className="notice" role="alert">{msg}</p>}
      {data.totals.reviewDue > 0 && (
        <button type="button" className="btn yellow block" style={{ marginBottom: 12 }} onClick={() => nav('/play/practice')}>🎯 {data.totals.reviewDue} ulang kaji menunggu di Latihan</button>
      )}
      <div className="map-wrap" style={{ background: `linear-gradient(180deg, ${world.accent}55, #ffffff 60%, ${world.accent}66)` }}>
        <svg className="map-svg" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Peta ${world.name}`}>
          <Decor world={world.id} H={H} />
          <path d={pathThrough(pts)} stroke="#fff" strokeWidth="26" fill="none" strokeLinecap="round" opacity=".9" />
          <path d={pathThrough(pts)} stroke={world.accent} strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray="2 18" />
          {/* peti hadiah kosmetik di level 5 & 10 */}
          {[4, 9].map((i) => {
            const l = world.levels[i];
            const open = l.status === 'completed' || l.status === 'mastered';
            return <g key={`c${i}`} transform={`translate(${pts[i].x + (pts[i].x > W / 2 ? -100 : 40)},${pts[i].y - 30})`} aria-hidden><Chest open={open} size={56} /></g>;
          })}
          {world.levels.map((l, i) => {
            const p = pts[i];
            const done = l.status === 'completed' || l.status === 'mastered';
            const locked = l.status === 'locked';
            const fill = locked ? '#d9d4ea' : done ? world.color : l.status === 'current' ? '#ffd66b' : '#fff';
            const r = l.isCheckpoint ? 34 : 28;
            return (
              <g
                key={l.key}
                ref={(el) => {
                  nodeRefs.current[i] = el;
                }}
                className="node-btn"
                role="button"
                tabIndex={0}
                aria-label={`Level ${l.level}${l.isCheckpoint ? ' checkpoint' : ''}: ${locked ? 'berkunci' : done ? `selesai, ${l.stars} bintang` : 'dibuka'}`}
                onClick={() => open(l)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(l); } }}
                data-level={l.level}
                data-status={l.status}
              >
                <ellipse cx={p.x} cy={p.y + r - 2} rx={r} ry="8" fill="#2b2450" opacity=".14" />
                <g className={l.status === 'current' ? 'pulse' : undefined}>
                  <circle className="node-ring" cx={p.x} cy={p.y} r={r} fill={fill} stroke={locked ? '#bdb5d9' : '#fff'} strokeWidth="6" />
                  <circle cx={p.x - r * 0.3} cy={p.y - r * 0.35} r={r * 0.28} fill="#fff" opacity=".35" />
                  {locked ? (
                    <path d={`M${p.x - 8},${p.y - 2} h16 v14 h-16z M${p.x - 5},${p.y - 2} v-5 a5 5 0 0110 0 v5`} fill="#9a92b8" stroke="#9a92b8" strokeWidth="2.5" />
                  ) : (
                    l.isCheckpoint ? (
                      <g>
                        <path d={`M${p.x - 9},${p.y + 14} V${p.y - 14}`} stroke={done ? '#fff' : '#2b2450'} strokeWidth="3.5" strokeLinecap="round" />
                        <path d={`M${p.x - 8},${p.y - 14} h18 l-5 6 5 6 h-18z`} fill={done ? '#fff' : '#ff8c78'} />
                        <text x={p.x + 6} y={p.y + 15} textAnchor="middle" fontSize="11" fontWeight="900" fill={done ? '#fff' : '#2b2450'}>10</text>
                      </g>
                    ) : (
                      <text x={p.x} y={p.y + 8} textAnchor="middle" fontSize="22" fontWeight="900" fill={done ? '#fff' : '#2b2450'}>{l.level}</text>
                    )
                  )}
                </g>
                {!locked && (
                  <g transform={`translate(${p.x - 36},${p.y + r + 2})`}>
                    {[0, 1, 2].map((s) => (
                      <g key={s} transform={`translate(${s * 24},${s === 1 ? 4 : 0})`}><StarIcon size={24} filled={s < l.stars} /></g>
                    ))}
                  </g>
                )}
              </g>
            );
          })}
          <g className="mascot-walker" style={{ transform: `translate(${wp.x + (wp.x > W / 2 ? -90 : 34)}px, ${wp.y - 70}px)` }} aria-hidden>
            <g className="bob"><Riko size={56} accessories={data.profile.accessories} /></g>
          </g>
        </svg>
      </div>
      <p className="muted center" style={{ fontSize: '0.85rem' }}>Pilih level untuk bermain. Kamu boleh ulang level yang sudah selesai bila-bila masa.</p>
    </div>
  );
}
