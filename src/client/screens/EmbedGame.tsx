import { useEffect, useRef, useState } from 'react';
import { api, errMsg } from '../api.ts';
import { Riko } from '../art/Characters.tsx';
import { LevelPlayer } from '../game/LevelPlayer.tsx';
import { WORLDS } from '../../shared/config.ts';
import type { PublicQuestion } from '../../shared/types.ts';
import { demoAdapter } from './adapters.ts';

/**
 * /embed/game – mod demo untuk iframe. Tiada akaun, tiada data disimpan.
 * Saiz dihantar kepada induk melalui postMessage HANYA kepada origin dalam senarai benar.
 */
export function EmbedGame() {
  const params = new URLSearchParams(location.search);
  const [grade, setGrade] = useState(() => clamp(Number(params.get('tahun') ?? 1), 1, 4));
  const [world, setWorld] = useState(() => clamp(Number(params.get('dunia') ?? 1), 1, 8));
  const [level, setLevel] = useState(1);
  const [qs, setQs] = useState<PublicQuestion[] | null>(null);
  const [runId, setRunId] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let origins: string[] = [];
    let parentOrigin: string | null = null;
    try {
      parentOrigin = document.referrer ? new URL(document.referrer).origin : null;
    } catch {
      parentOrigin = null;
    }
    api<{ embedOrigins: string[] }>('/api/config', { track: false }).then((c) => (origins = c.embedOrigins)).catch(() => undefined);
    const send = () => {
      if (window.parent === window || !parentOrigin || !origins.includes(parentOrigin)) return;
      window.parent.postMessage({ type: 'mfm:resize', height: document.documentElement.scrollHeight }, parentOrigin);
    };
    const ro = new ResizeObserver(send);
    if (root.current) ro.observe(root.current);
    return () => ro.disconnect();
  }, []);

  async function start() {
    setErr(null);
    try {
      const d = await api<{ questions: PublicQuestion[] }>(`/api/demo/level?grade=${grade}&world=${world}&level=${level}`, { track: false });
      setQs(d.questions);
      setRunId((n) => n + 1);
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  return (
    <div ref={root} className="embed">
      <div className="embed-bar">
        <strong>Misi Faham Matematik · Demo</strong>
        <a className="btn small" href="/" target="_blank" rel="noopener">Buka Game Penuh</a>
      </div>
      <p className="notice" role="note">Mod demo: kemajuan <strong>tidak disimpan</strong>. Log masuk dalam game penuh untuk menyimpan bintang dan laporan.</p>
      {!qs ? (
        <div className="card stack" style={{ alignItems: 'center' }}>
          <Riko size={90} mood="happy" />
          <div className="row" style={{ justifyContent: 'center' }}>
            <label className="field">Tahun<select value={grade} onChange={(e) => setGrade(Number(e.target.value))}>{[1, 2, 3, 4].map((g) => <option key={g} value={g}>Tahun {g}</option>)}</select></label>
            <label className="field">Dunia<select value={world} onChange={(e) => setWorld(Number(e.target.value))}>{WORLDS.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
            <label className="field">Level<select value={level} onChange={(e) => setLevel(Number(e.target.value))}>{[1, 2, 3].map((l) => <option key={l} value={l}>Level {l}</option>)}</select></label>
          </div>
          <button className="btn big" onClick={start}>Mula Demo</button>
          {err && <p className="error">{err}</p>}
        </div>
      ) : (
        <LevelPlayer
          key={runId}
          questions={qs}
          adapter={demoAdapter(qs)}
          kind="demo"
          title={`${WORLDS[world - 1].name} · Level ${level}`}
          onExit={() => setQs(null)}
          onDone={() => setQs(null)}
        />
      )}
    </div>
  );
}

function clamp(n: number, a: number, b: number) {
  return Number.isFinite(n) ? Math.min(b, Math.max(a, Math.round(n))) : a;
}
