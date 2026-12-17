import { useEffect, useState } from 'react';
import { api, errMsg } from '../api.ts';
import { QuestionBody } from '../game/QuestionView.tsx';
import { WORLDS } from '../../shared/config.ts';
import { useSession } from '../session.tsx';
import { ParentGate } from './ParentGate.tsx';

const TYPE_LABEL: Record<string, string> = { dnd: 'Seret & lepas', sequence: 'Susunan', match: 'Padanan', mcq: 'Objektif' };

export function Admin() {
  const { me } = useSession();
  if (me && me.role !== 'admin') return <div className="page"><div className="card">Akses admin sahaja.</div></div>;
  return (
    <div className="parent">
      <ParentGate title="Admin Kandungan">
        <AdminInner />
      </ParentGate>
    </div>
  );
}

function AdminInner() {
  const [grade, setGrade] = useState(1);
  const [world, setWorld] = useState(1);
  const [level, setLevel] = useState(1);
  const [data, setData] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api(`/api/admin/questions?grade=${grade}&world=${world}&level=${level}`).then(setData).catch((e) => setErr(errMsg(e)));
  useEffect(() => {
    void load();
  }, [grade, world, level]);
  useEffect(() => {
    api('/api/admin/stats').then(setStats).catch(() => undefined);
  }, []);
  async function patch(id: string, body: object) {
    await api(`/api/admin/questions/${encodeURIComponent(id)}`, { method: 'PATCH', body });
    await load();
  }
  return (
    <div className="page stack" style={{ maxWidth: 1100 }}>
      <div className="row spread">
        <h1 style={{ margin: 0 }}>Admin Kandungan</h1>
        <div className="row">
          <a className="btn secondary small" href="/api/admin/export">Eksport JSON</a>
          <a className="btn ghost small" href="/parent">Ruang ibu bapa</a>
        </div>
      </div>
      <p className="notice">Kandungan dijana secara deterministik daripada templat. Status kurikulum: <strong>belum disahkan</strong> terhadap dokumen BPK/KPM. Setiap soalan perlu disemak manusia sebelum ditanda “published”.</p>
      {stats && (
        <div className="card stack">
          <h3>Statistik (agregat, tiada data anak individu)</h3>
          <div className="row">
            {stats.questionStatus.map((s: any) => <span className="pill" key={`${s.review_status}${s.disabled}`}>{s.review_status}{s.disabled ? ' (nyahaktif)' : ''}: {s.n}</span>)}
          </div>
          {!!stats.errorTags.length && <div className="row">{stats.errorTags.map((t: any) => <span className="pill" key={t.error_tag}>{t.error_tag}: {t.n}</span>)}</div>}
        </div>
      )}
      <div className="card row">
        <label className="field">Tahun<select value={grade} onChange={(e) => setGrade(Number(e.target.value))}>{[1, 2, 3, 4].map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
        <label className="field">Dunia<select value={world} onChange={(e) => setWorld(Number(e.target.value))}>{WORLDS.map((w) => <option key={w.id} value={w.id}>{w.id}. {w.name}</option>)}</select></label>
        <label className="field">Level<select value={level} onChange={(e) => setLevel(Number(e.target.value))}>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
      </div>
      {err && <p className="error">{err}</p>}
      {data?.questions.map((r: any) => (
        <div className="card stack" key={r.id} style={{ opacity: r.disabled ? 0.55 : 1 }}>
          <div className="row spread">
            <div className="row">
              <strong>S{r.idx}</strong>
              <span className="pill">{TYPE_LABEL[r.type]}</span>
              <span className="pill">{r.kind}</span>
              <span className="pill">v{r.variant}</span>
              <span className={`status-chip st-${r.review_status === 'published' ? 'dikuasai_sementara' : r.review_status === 'draft' ? 'perlu_latihan' : 'sedang_belajar'}`}>{r.review_status}</span>
              {!!r.disabled && <span className="pill">nyahaktif</span>}
            </div>
            <code style={{ fontSize: '0.75rem' }}>{r.id}</code>
          </div>
          {r.preview && (
            <>
              <div className="admin-preview">
                <QuestionBody q={r.preview.pub} disabled wrongIds={[]} rightAll solution={r.preview.solution} onChange={() => undefined} />
              </div>
              <div><strong>Jawapan:</strong> {r.preview.answerText}</div>
              <details>
                <summary>Petunjuk & penyelesaian</summary>
                <ol>{r.preview.hints.map((h: string, i: number) => <li key={i}>{h}</li>)}</ol>
                <p>{r.preview.explain}</p>
              </details>
            </>
          )}
          <div className="row">
            <button className="btn mint small" disabled={r.review_status === 'published'} onClick={() => patch(r.id, { reviewStatus: 'published' })}>Lulus semakan</button>
            <button className="btn secondary small" onClick={() => patch(r.id, { reviewStatus: 'review' })}>Tanda untuk semakan</button>
            {!r.disabled && <button className="btn coral small" onClick={() => patch(r.id, { disabled: true })}>Nyahaktif & jana varian</button>}
          </div>
        </div>
      ))}
    </div>
  );
}
