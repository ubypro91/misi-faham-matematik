import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import type { PublicQuestion, PublicTarget, PublicToken } from '../../shared/types.ts';
import { ObjectIcon } from '../art/ObjectIcon.tsx';
import { sfx } from '../audio.ts';

export type Placements = Record<string, string[]>;

export function TokenFace({ t, size = 40 }: { t: PublicToken; size?: number }) {
  if (t.kind === 'object' && t.icon) return <ObjectIcon icon={t.icon} size={size} title={t.label} />;
  return <span>{t.label}</span>;
}

function DraggableToken({ t, selected, disabled, onTap, mark }: { t: PublicToken; selected: boolean; disabled: boolean; onTap: () => void; mark?: 'wrong' | 'right' }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: t.id, disabled });
  return (
    <button
      ref={setNodeRef}
      type="button"
      className={`token ${t.kind ?? ''} ${selected ? 'selected' : ''} ${isDragging ? 'dragging' : ''} ${disabled ? 'locked' : ''}`}
      {...listeners}
      {...attributes}
      aria-pressed={selected}
      aria-label={`${t.label}${selected ? ', dipilih' : ''}${mark === 'wrong' ? ', perlu disemak' : ''}`}
      data-token-id={t.id}
      onClick={() => !disabled && onTap()}
    >
      <TokenFace t={t} />
    </button>
  );
}

function Drop({ id, className, children, onTap, label, armed, mark }: { id: string; className: string; children: ReactNode; onTap: () => void; label: string; armed: boolean; mark?: 'wrong' | 'right' }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`${className} ${isOver ? 'over' : ''} ${armed ? 'armed' : ''} ${mark ?? ''}`}
      data-target-id={id}
      role="button"
      tabIndex={armed ? 0 : -1}
      aria-label={`${label}${armed ? ': ketik untuk letak di sini' : ''}${mark === 'wrong' ? ' – semak semula' : mark === 'right' ? ' – betul' : ''}`}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('[data-token-id]')) return;
        onTap();
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && armed) {
          e.preventDefault();
          onTap();
        }
      }}
    >
      {children}
      {mark === 'wrong' && <span className="sr-only">Semak semula</span>}
    </div>
  );
}

export interface BoardProps {
  q: PublicQuestion;
  tokens: PublicToken[];
  targets: PublicTarget[];
  layout: 'cards' | 'frame' | 'bars' | 'seq';
  disabled: boolean;
  wrongIds: string[];
  rightAll: boolean;
  forced?: Placements | null;
  onChange: (p: Placements, complete: boolean) => void;
}

export function DndBoard({ q, tokens, targets, layout, disabled, wrongIds, rightAll, forced, onChange }: BoardProps) {
  const empty = useMemo(() => Object.fromEntries(targets.map((t) => [t.id, [] as string[]])), [targets]);
  const [placements, setPlacements] = useState<Placements>(empty);
  const [history, setHistory] = useState<Placements[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const live = useRef<HTMLDivElement>(null);
  const shown = forced ?? placements;
  const byId = useMemo(() => new Map(tokens.map((t) => [t.id, t])), [tokens]);
  const placedSet = new Set(Object.values(shown).flat());
  const pool = tokens.filter((t) => !placedSet.has(t.id));

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }));

  useEffect(() => {
    // anggap lengkap apabila setiap sasaran berkapasiti 1 diisi, dan sekurang-kurangnya satu objek diletakkan pada bekas
    const slots = targets.filter((t) => t.display !== 'bin');
    const bins = targets.filter((t) => t.display === 'bin');
    const complete = slots.every((t) => placements[t.id]?.length) && (bins.length === 0 || bins.some((t) => placements[t.id]?.length));
    onChange(placements, complete);
     
  }, [placements]);

  const announce = (msg: string) => {
    if (live.current) live.current.textContent = msg;
  };

  function place(tokenId: string, targetId: string | 'pool') {
    if (disabled) return;
    setHistory((h) => [...h.slice(-30), placements]);
    setPlacements((prev) => {
      const next: Placements = Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, v.filter((x) => x !== tokenId)]));
      if (targetId !== 'pool') {
        const t = targets.find((x) => x.id === targetId)!;
        if (next[targetId].length >= t.capacity) {
          // penuh: tukar – token lama kembali ke kawasan sumber
          next[targetId] = next[targetId].slice(1);
        }
        next[targetId] = [...next[targetId], tokenId];
      }
      return next;
    });
    sfx.drop();
    const tk = byId.get(tokenId);
    const tg = targets.find((x) => x.id === targetId);
    announce(targetId === 'pool' ? `${tk?.label} dikembalikan.` : `${tk?.label} diletakkan di ${tg?.label}.`);
    setSelected(null);
  }

  function onDragStart(e: DragStartEvent) {
    setActive(String(e.active.id));
    setSelected(null);
  }
  function onDragEnd(e: DragEndEvent) {
    setActive(null);
    if (!e.over) return;
    const over = String(e.over.id);
    place(String(e.active.id), over === 'pool' ? 'pool' : over);
  }

  const tapToken = (id: string) => {
    if (placedSet.has(id)) {
      // Jika ada kad dipilih, ketik kad dalam kotak = letak kad dipilih ke kotak itu (bukan keluarkan).
      const holder = Object.keys(placements).find((k) => placements[k].includes(id));
      if (selected && selected !== id && holder) {
        place(selected, holder);
        return;
      }
      place(id, 'pool');
      return;
    }
    sfx.tap();
    setSelected((s) => (s === id ? null : id));
    announce(`${byId.get(id)?.label} dipilih. Ketik kotak untuk meletakkannya.`);
  };
  const tapTarget = (id: string) => {
    if (selected) place(selected, id);
  };

  const mark = (id: string): 'wrong' | 'right' | undefined => (wrongIds.includes(id) ? 'wrong' : rightAll ? 'right' : undefined);

  const renderPlaced = (tid: string) =>
    (shown[tid] ?? []).map((id) => {
      const t = byId.get(id);
      return t ? <DraggableToken key={id} t={t} selected={selected === id} disabled={disabled} onTap={() => tapToken(id)} /> : null;
    });

  const targetEl = (t: PublicTarget, extraClass = '', style?: React.CSSProperties) => {
    const cls = layout === 'frame' || layout === 'seq' ? 'slot' : t.display === 'bar' ? `bar row${t.barRow ?? 0}` : `target ${t.display === 'bin' ? 'bin' : ''}`;
    const filled = (shown[t.id] ?? []).length;
    return (
      <div key={t.id} style={style} className={extraClass}>
        <Drop id={t.id} className={cls} onTap={() => tapTarget(t.id)} label={t.label} armed={!!selected && !disabled} mark={seqMark(t.id) ?? mark(t.id)}>
          {cls.startsWith('target') && <div className="target-label">{t.label}{t.display === 'bin' && filled ? ` (${filled + (t.preset?.count ?? 0)})` : ''}</div>}
          {cls.startsWith('bar') && <div className="bar-label">{t.label}</div>}
          <div className={cls.startsWith('target') ? 'target-body' : ''} style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center', alignItems: 'center' }}>
            {t.preset && Array.from({ length: t.preset.count }, (_, i) => <ObjectIcon key={`p${i}`} icon={t.preset!.icon} size={30} />)}
            {renderPlaced(t.id)}
            {!filled && !t.preset && (layout === 'frame' || layout === 'seq') && <span className="slot-hint">{layout === 'seq' ? 'letak di sini' : '?'}</span>}
          </div>
        </Drop>
      </div>
    );
  };

  // Untuk susunan, wrongIds ialah ID token; tandakan slot yang mengandungi token tersebut
  function seqMark(tid: string): 'wrong' | undefined {
    if (layout !== 'seq') return undefined;
    return (shown[tid] ?? []).some((id) => wrongIds.includes(id)) ? 'wrong' : undefined;
  }

  let body: ReactNode;
  if (layout === 'frame') {
    body = (
      <div className="frame" aria-label="Ayat matematik">
        {(q.frame ?? []).map((f, i) =>
          typeof f === 'string' ? (
            <span key={i} className={f.length > 2 ? 'frame-word' : 'frame-text'}>{f}</span>
          ) : (
            targetEl(targets.find((t) => t.id === f.target)!)
          ),
        )}
      </div>
    );
  } else if (layout === 'bars') {
    const rows = new Map<number, PublicTarget[]>();
    const others: PublicTarget[] = [];
    for (const t of targets) {
      if (t.display === 'bar') rows.set(t.barRow ?? 0, [...(rows.get(t.barRow ?? 0) ?? []), t]);
      else others.push(t);
    }
    body = (
      <div className="stack">
        <div className="bars" aria-label="Bar model">
          {[...rows.entries()].sort((a, b) => a[0] - b[0]).map(([r, list]) => (
            <div className="bar-row" key={r}>
              {list.map((t) => targetEl(t, '', { flex: `${t.barWidth ?? 1} 1 0`, minWidth: 70 }))}
            </div>
          ))}
        </div>
        {others.length > 0 && <div className="targets">{others.map((t) => targetEl(t))}</div>}
      </div>
    );
  } else if (layout === 'seq') {
    body = (
      <div className={tokens.every((t) => t.label.length <= 6) ? 'seq-inline' : 'seq-slots'} aria-label="Susunan">
        {targets.map((t, i) => (
          <div className="seq-slot" key={t.id}>
            <span className="seq-num" aria-hidden>{i + 1}</span>
            {targetEl(t)}
          </div>
        ))}
      </div>
    );
  } else {
    const ans = targets.filter((t) => t.id === 'ans' || t.id === 'unit');
    const main = targets.filter((t) => t.id !== 'ans' && t.id !== 'unit');
    body = (
      <div className="stack">
        {main.length > 0 && <div className="targets">{main.map((t) => targetEl(t))}</div>}
        {ans.length > 0 && (
          <div className="frame">
            <span className="frame-word">Jawapan:</span>
            {ans.map((t) => (
              <Drop key={t.id} id={t.id} className="slot" onTap={() => tapTarget(t.id)} label={t.label} armed={!!selected && !disabled} mark={mark(t.id)}>
                {renderPlaced(t.id)}
                {!(shown[t.id] ?? []).length && <span className="slot-hint">{t.id === 'unit' ? 'unit' : '?'}</span>}
              </Drop>
            ))}
          </div>
        )}
      </div>
    );
  }

  const activeTok = active ? byId.get(active) : null;
  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)} accessibility={{ screenReaderInstructions: { draggable: 'Tekan ruang untuk angkat kad, guna anak panah untuk gerak, tekan ruang lagi untuk letak. Atau tekan Enter untuk pilih dan Enter pada kotak.' } }}>
      <div className="stack">
        {body}
        <div>
          {q.poolLabel && <div className="pool-label">{q.poolLabel}</div>}
          <Drop id="pool" className="pool" onTap={() => undefined} label="Kawasan kad" armed={false}>
            {pool.map((t) => (
              <DraggableToken key={t.id} t={t} selected={selected === t.id} disabled={disabled} onTap={() => tapToken(t.id)} />
            ))}
            {!pool.length && <span className="muted">Semua kad sudah digunakan.</span>}
          </Drop>
        </div>
        {!disabled && (
          <div className="row">
            <button type="button" className="btn secondary small" disabled={!history.length} onClick={() => { setPlacements(history[history.length - 1]); setHistory((h) => h.slice(0, -1)); }}>
              ↶ Undur
            </button>
            <button type="button" className="btn secondary small" onClick={() => { setHistory((h) => [...h, placements]); setPlacements(empty); setSelected(null); }}>
              ⟲ Mula semula
            </button>
            <span className="muted" style={{ fontSize: '0.85rem' }}>Seret kad, atau ketik kad kemudian ketik kotak.</span>
          </div>
        )}
        <div ref={live} className="sr-only" aria-live="polite" />
      </div>
      <DragOverlay dropAnimation={{ duration: 160, easing: 'ease-out' }}>{activeTok ? <div className={`token overlay ${activeTok.kind ?? ''}`}><TokenFace t={activeTok} /></div> : null}</DragOverlay>
    </DndContext>
  );
}
