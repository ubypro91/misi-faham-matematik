import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PublicToken } from '../../shared/types.ts';
import { sfx } from '../audio.ts';

interface Props {
  left: PublicToken[];
  right: PublicToken[];
  disabled: boolean;
  wrongIds: string[];
  forced?: Record<string, string> | null;
  onChange: (pairs: Record<string, string>, complete: boolean) => void;
}

type Line = { x1: number; y1: number; x2: number; y2: number; key: string; wrong: boolean };

/** Padanan: tarik garis (pointer) atau ketik dua kad. Garis SVG beranimasi. */
export function MatchBoard({ left, right, disabled, wrongIds, forced, onChange }: Props) {
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<{ side: 'L' | 'R'; id: string } | null>(null);
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const area = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const shown = forced ?? pairs;

  useEffect(() => {
    onChange(pairs, left.every((l) => pairs[l.id]));
     
  }, [pairs]);

  const anchor = useCallback((id: string, side: 'L' | 'R') => {
    const el = area.current?.querySelector<HTMLElement>(`[data-m="${side}-${id}"]`);
    const box = area.current?.getBoundingClientRect();
    if (!el || !box) return null;
    const r = el.getBoundingClientRect();
    return { x: side === 'L' ? r.right - box.left : r.left - box.left, y: r.top - box.top + r.height / 2 };
  }, []);

  const recompute = useCallback(() => {
    const out: Line[] = [];
    for (const [l, r] of Object.entries(shown)) {
      const a = anchor(l, 'L');
      const b = anchor(r, 'R');
      if (a && b) out.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, key: `${l}-${r}`, wrong: wrongIds.includes(l) });
    }
    setLines(out);
  }, [shown, anchor, wrongIds]);

  useLayoutEffect(() => {
    recompute();
    const ro = new ResizeObserver(recompute);
    if (area.current) ro.observe(area.current);
    return () => ro.disconnect();
  }, [recompute]);

  function connect(l: string, r: string) {
    if (disabled) return;
    setPairs((p) => {
      const next = Object.fromEntries(Object.entries(p).filter(([k, v]) => k !== l && v !== r));
      next[l] = r;
      return next;
    });
    sfx.drop();
    setSel(null);
  }

  function tap(side: 'L' | 'R', id: string) {
    if (disabled) return;
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (side === 'L' && shown[id] && !sel) {
      // ketik kad yang sudah berpasangan: putuskan
      setPairs((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== id)));
      return;
    }
    if (!sel || sel.side === side) {
      sfx.tap();
      setSel({ side, id });
      return;
    }
    if (side === 'R') connect(sel.id, id);
    else connect(id, sel.id);
  }

  function onPointerDown(e: React.PointerEvent, id: string) {
    if (disabled || e.pointerType === 'mouse' && e.button !== 0) return;
    const box = area.current!.getBoundingClientRect();
    setDrag({ from: id, x: e.clientX - box.left, y: e.clientY - box.top });
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!drag) return;
    const box = area.current!.getBoundingClientRect();
    setDrag({ ...drag, x: e.clientX - box.left, y: e.clientY - box.top });
  }
  function onPointerUp(e: React.PointerEvent) {
    if (!drag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-right-id]');
    const from = drag.from;
    setDrag(null);
    if (el) {
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 400);
      connect(from, el.dataset.rightId!);
    }
  }

  const start = drag ? anchor(drag.from, 'L') : null;
  const pairedR = new Set(Object.values(shown));
  return (
    <div className="match-area" ref={area} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => setDrag(null)}>
      <svg className="match-svg" aria-hidden>
        {lines.map((l) => (
          <path key={l.key} className="match-line" d={`M${l.x1},${l.y1} C${(l.x1 + l.x2) / 2},${l.y1} ${(l.x1 + l.x2) / 2},${l.y2} ${l.x2},${l.y2}`} style={l.wrong ? { stroke: '#b8432d', strokeDasharray: '8 8', strokeDashoffset: 0, animation: 'none' } : undefined} />
        ))}
        {drag && start && <path d={`M${start.x},${start.y} L${drag.x},${drag.y}`} stroke="#7454e8" strokeWidth="5" strokeLinecap="round" strokeDasharray="6 8" fill="none" />}
      </svg>
      <div className="match-col" role="group" aria-label="Lajur kiri">
        {left.map((t) => (
          <button
            key={t.id}
            type="button"
            data-m={`L-${t.id}`}
            className={`match-card ${sel?.id === t.id ? 'sel' : ''} ${shown[t.id] ? 'paired' : ''} ${wrongIds.includes(t.id) ? 'wrong' : ''}`}
            aria-pressed={sel?.id === t.id}
            aria-label={`${t.label}${shown[t.id] ? `, dipadankan dengan ${right.find((r) => r.id === shown[t.id])?.label}` : ''}`}
            onClick={() => tap('L', t.id)}
            onPointerDown={(e) => onPointerDown(e, t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="match-col" role="group" aria-label="Lajur kanan">
        {right.map((t) => (
          <button
            key={t.id}
            type="button"
            data-m={`R-${t.id}`}
            data-right-id={t.id}
            className={`match-card ${sel?.id === t.id ? 'sel' : ''} ${pairedR.has(t.id) ? 'paired' : ''}`}
            aria-pressed={sel?.id === t.id}
            onClick={() => tap('R', t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}
