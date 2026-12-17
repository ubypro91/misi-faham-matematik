import { useMemo, useState } from 'react';
import type { PublicQuestion, PublicTarget, QuestionResponse, VisualSpec } from '../../shared/types.ts';
import { ObjectIcon } from '../art/ObjectIcon.tsx';
import { DndBoard, type Placements } from './DndBoard.tsx';
import { MatchBoard } from './MatchBoard.tsx';

export function Visual({ v }: { v: VisualSpec }) {
  if (v.kind === 'objects') {
    return (
      <div className="visual" aria-label="Gambar objek">
        {v.groups.map((g, i) => (
          <div className="visual-group" key={i}>
            <div className="visual-items">
              {Array.from({ length: g.count }, (_, j) => (
                <span key={j} className={g.crossed && j >= g.count - g.crossed ? 'crossed' : ''} aria-hidden>
                  <ObjectIcon icon={g.icon} size={g.count > 12 ? 24 : 30} />
                </span>
              ))}
            </div>
            <span className="muted" style={{ fontSize: '0.85rem' }}>{g.label}{g.crossed ? ` (${g.crossed} diberi)` : ''}</span>
          </div>
        ))}
      </div>
    );
  }
  if (v.kind === 'clock') {
    const h = (v.hour % 12) + v.minute / 60;
    const ha = (h / 12) * 360;
    const ma = (v.minute / 60) * 360;
    return (
      <div className="visual">
        <svg width="130" height="130" viewBox="0 0 100 100" role="img" aria-label={`Jam menunjukkan pukul ${((v.hour - 1) % 12) + 1}:${String(v.minute).padStart(2, '0')}`}>
          <circle cx="50" cy="50" r="46" fill="#fff" stroke="#7454e8" strokeWidth="5" />
          {Array.from({ length: 12 }, (_, i) => (
            <text key={i} x={50 + 36 * Math.sin(((i + 1) * Math.PI) / 6)} y={54 - 36 * Math.cos(((i + 1) * Math.PI) / 6)} textAnchor="middle" fontSize="10" fontWeight="800" fill="#2b2450">{i + 1}</text>
          ))}
          <line x1="50" y1="50" x2={50 + 22 * Math.sin((ha * Math.PI) / 180)} y2={50 - 22 * Math.cos((ha * Math.PI) / 180)} stroke="#2b2450" strokeWidth="5" strokeLinecap="round" />
          <line x1="50" y1="50" x2={50 + 32 * Math.sin((ma * Math.PI) / 180)} y2={50 - 32 * Math.cos((ma * Math.PI) / 180)} stroke="#ff8c78" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="50" cy="50" r="3.5" fill="#2b2450" />
        </svg>
      </div>
    );
  }
  return null;
}

export interface QViewProps {
  q: PublicQuestion;
  disabled: boolean;
  wrongIds: string[];
  rightAll: boolean;
  solution?: QuestionResponse | null;
  onChange: (r: QuestionResponse | null) => void;
}

export function QuestionBody({ q, disabled, wrongIds, rightAll, solution, onChange }: QViewProps) {
  // Susunan dipaparkan sebagai slot bernombor yang diisi dengan seret/ketik.
  const seqTargets = useMemo<PublicTarget[]>(() => (q.items ?? []).map((_, i) => ({ id: `p${i}`, label: `Langkah ${i + 1}`, capacity: 1, display: 'slot' })), [q.items]);

  if (q.type === 'dnd') {
    const layout = q.kind === 'sentence_dnd' ? 'frame' : q.kind === 'bar' ? 'bars' : 'cards';
    const forced = solution?.type === 'dnd' ? solution.placements : null;
    return (
      <DndBoard key={q.id} q={q} tokens={q.tokens ?? []} targets={q.targets ?? []} layout={layout} disabled={disabled} wrongIds={wrongIds} rightAll={rightAll} forced={forced}
        onChange={(p: Placements, complete) => onChange(complete ? { type: 'dnd', placements: p } : null)} />
    );
  }
  if (q.type === 'sequence') {
    const forced = solution?.type === 'sequence' ? Object.fromEntries(solution.order.map((id, i) => [`p${i}`, [id]])) : null;
    return (
      <DndBoard key={q.id} q={q} tokens={q.items ?? []} targets={seqTargets} layout="seq" disabled={disabled} wrongIds={wrongIds} rightAll={rightAll} forced={forced}
        onChange={(p, complete) => onChange(complete ? { type: 'sequence', order: seqTargets.map((t) => p[t.id][0]) } : null)} />
    );
  }
  if (q.type === 'match') {
    const forced = solution?.type === 'match' ? solution.pairs : null;
    return <MatchBoard key={q.id} left={q.left ?? []} right={q.right ?? []} disabled={disabled} wrongIds={wrongIds} forced={forced} onChange={(pairs, complete) => onChange(complete ? { type: 'match', pairs } : null)} />;
  }
  return <Mcq key={q.id} q={q} disabled={disabled} wrongIds={wrongIds} solution={solution} onChange={onChange} />;
}

function Mcq({ q, disabled, wrongIds, solution, onChange }: Omit<QViewProps, 'rightAll'>) {
  const [choice, setChoice] = useState<string | null>(null);
  const shown = solution?.type === 'mcq' ? solution.choice : choice;
  return (
    <div className="mcq" role="radiogroup" aria-label="Pilihan jawapan">
      {(q.options ?? []).map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          data-option-id={o.id}
          aria-checked={shown === o.id}
          aria-pressed={shown === o.id}
          className={`btn secondary block ${wrongIds.includes(o.id) ? 'wrong' : ''}`}
          style={wrongIds.includes(o.id) ? { borderColor: '#b8432d', background: '#fff1ee' } : solution?.type === 'mcq' && solution.choice === o.id ? { borderColor: '#1f8a5b', background: '#ebfbf3' } : undefined}
          disabled={disabled}
          onClick={() => {
            setChoice(o.id);
            onChange({ type: 'mcq', choice: o.id });
          }}
        >
          {wrongIds.includes(o.id) ? '✗ ' : solution?.type === 'mcq' && solution.choice === o.id ? '✓ ' : ''}
          {o.label}
        </button>
      ))}
    </div>
  );
}
