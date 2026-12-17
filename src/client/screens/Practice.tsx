import { useEffect, useState } from 'react';
import { api, errMsg, newClientId } from '../api.ts';
import { Riko } from '../art/Characters.tsx';
import { LevelPlayer } from '../game/LevelPlayer.tsx';
import { WORLDS } from '../../shared/config.ts';
import type { PublicQuestion } from '../../shared/types.ts';
import { useSession } from '../session.tsx';
import { useMap } from './ChildLayout.tsx';
import { serverAdapter } from './adapters.ts';

const TAG_LABEL: Record<string, string> = {
  wrong_operation: 'Memilih operasi', irrelevant_data: 'Memilih maklumat penting', quantity_role: 'Memahami kuantiti', model_mismatch: 'Membina model',
  arithmetic_error: 'Mengira', unit_error: 'Unit', sequence_error: 'Menyusun langkah', unknown: 'Pelbagai',
};

export function Practice() {
  const { profileId } = useSession();
  const { data: map, reload } = useMap();
  const [review, setReview] = useState<{ error_tag: string; due: boolean; misses: number }[]>([]);
  const [run, setRun] = useState<{ attemptId: string; questions: PublicQuestion[]; title: string } | null>(null);
  const [world, setWorld] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (profileId) api(`/api/profiles/${profileId}/review`).then((r) => setReview(r.items)).catch(() => undefined);
  }, [profileId, run]);

  async function start(mode: 'mistakes' | 'skill' | 'mixed') {
    setErr(null);
    try {
      const r = await api(`/api/profiles/${profileId}/practice`, { body: { mode, world: mode === 'skill' ? world : undefined, clientAttemptId: newClientId() } });
      const title = mode === 'mistakes' ? `Latih Kesalahan · ${TAG_LABEL[r.practice.errorTag] ?? ''}` : mode === 'skill' ? `Ulang Kemahiran · ${WORLDS[world - 1].short}` : 'Cabaran Campuran';
      setRun({ attemptId: r.attemptId, questions: r.questions, title });
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  if (run) {
    return <LevelPlayer questions={run.questions} adapter={serverAdapter(run.attemptId)} title={run.title} kind="practice" onExit={() => setRun(null)} onDone={() => { setRun(null); void reload(); }} />;
  }
  const due = review.filter((r) => r.due);
  return (
    <div className="page stack">
      <div className="row"><Riko size={70} mood="think" /><div><h1 style={{ margin: 0 }}>Latihan</h1><p className="muted" style={{ margin: 0 }}>5 soalan setiap set. Tiada nyawa, tiada hukuman.</p></div></div>
      {err && <p className="notice" role="alert">{err}</p>}
      <div className="grid-2">
        <div className="card stack">
          <h2>🎯 Latih Kesalahan</h2>
          <p className="muted" style={{ margin: 0 }}>Bermula mudah dan bertambah sukar, berdasarkan jenis kesilapan kamu.</p>
          {review.length ? (
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {review.map((r) => <li key={r.error_tag}>{TAG_LABEL[r.error_tag] ?? r.error_tag} {r.due ? <span className="pill">sedia</span> : <span className="muted">(ulang kaji kemudian)</span>}</li>)}
            </ul>
          ) : <p style={{ margin: 0 }}>Tiada kesalahan untuk dilatih. Hebat! 🌟</p>}
          <button className="btn" disabled={!review.length} onClick={() => start('mistakes')}>Mula{due.length ? ` (${due.length} sedia)` : ''}</button>
        </div>
        <div className="card stack">
          <h2>🔁 Ulang Kemahiran</h2>
          <label className="field">Pilih dunia
            <select value={world} onChange={(e) => setWorld(Number(e.target.value))}>
              {(map?.worlds ?? WORLDS).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <button className="btn" onClick={() => start('skill')}>Mula</button>
        </div>
        <div className="card stack">
          <h2>🎲 Cabaran Campuran</h2>
          <p className="muted" style={{ margin: 0 }}>Soalan daripada pelbagai dunia – termasuk situasi baharu.</p>
          <button className="btn" onClick={() => start('mixed')}>Mula</button>
        </div>
      </div>
    </div>
  );
}
