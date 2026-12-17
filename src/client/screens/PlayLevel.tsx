import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, errMsg, newClientId } from '../api.ts';
import { Riko } from '../art/Characters.tsx';
import { speak } from '../audio.ts';
import { LevelPlayer } from '../game/LevelPlayer.tsx';
import type { LevelSummary, PublicQuestion } from '../../shared/types.ts';
import { WORLDS } from '../../shared/config.ts';
import { useSession } from '../session.tsx';
import { useMap } from './ChildLayout.tsx';
import { serverAdapter } from './adapters.ts';

export function PlayLevel() {
  const { key = '' } = useParams();
  const nav = useNavigate();
  const { profileId } = useSession();
  const { reload } = useMap();
  const [stage, setStage] = useState<'intro' | 'play'>('intro');
  const [data, setData] = useState<{ attemptId: string; questions: PublicQuestion[]; level: LevelSummary } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!profileId) return;
    // clientAttemptId disimpan supaya muat semula halaman menyambung percubaan yang sama
    const ck = `mfm_att_${profileId}_${key}`;
    const cid = sessionStorage.getItem(ck) ?? newClientId();
    sessionStorage.setItem(ck, cid);
    api(`/api/profiles/${profileId}/attempts`, { body: { levelKey: key, clientAttemptId: cid }, retry: true })
      .then((d) => {
        if (d.finished) {
          sessionStorage.removeItem(ck);
          return api(`/api/profiles/${profileId}/attempts`, { body: { levelKey: key, clientAttemptId: newClientId() } });
        }
        return d;
      })
      .then(setData)
      .catch((e) => setErr(errMsg(e)));
  }, [profileId, key]);

  if (err) return <div className="page"><div className="card stack"><p className="error">{err}</p><button className="btn" onClick={() => nav('/play')}>Kembali ke Peta</button></div></div>;
  if (!data) return <div className="page">Menyediakan misi…</div>;
  const world = WORLDS[data.level.world - 1];
  const done = () => {
    sessionStorage.removeItem(`mfm_att_${profileId}_${key}`);
    void reload().then(() => nav(`/play?w=${data.level.world}`));
  };

  if (stage === 'intro') {
    const intro = `${world.name}, level ${data.level.level}. ${data.level.skillName}. Ada 5 cabaran. Ingat: Faham, Rancang, Selesaikan, Semak.`;
    return (
      <div className="page" style={{ maxWidth: 560 }}>
        <div className="card stack center" style={{ alignItems: 'center', borderTop: `8px solid ${world.color}` }}>
          <div className="bob"><Riko size={110} mood="happy" /></div>
          <span className="pill">{world.name}</span>
          <h1>Level {data.level.level}{data.level.isCheckpoint ? ' · Checkpoint' : ''}</h1>
          <p style={{ margin: 0 }}>Kemahiran: <strong>{data.level.skillName}</strong></p>
          {data.level.track !== 'kurikulum' && <p className="notice">Level ini ialah {data.level.track} (pilihan), bukan kandungan wajib tahap ini.</p>}
          <ol className="row" style={{ listStyle: 'none', padding: 0, justifyContent: 'center' }}>
            {['Faham', 'Rancang', 'Selesaikan', 'Semak'].map((s, i) => <li key={s} className="pill">{i + 1}. {s}</li>)}
          </ol>
          <p className="muted">5 cabaran · tiada had masa · boleh guna petunjuk</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn secondary" onClick={() => speak(intro)}>🔊 Dengar</button>
            <button className="btn mint" autoFocus onClick={() => setStage('play')}>Mula Misi!</button>
          </div>
          <button className="btn ghost" onClick={() => nav('/play')}>Kembali ke Peta</button>
        </div>
      </div>
    );
  }
  return (
    <LevelPlayer
      questions={data.questions}
      adapter={serverAdapter(data.attemptId)}
      title={`${world.short} · Level ${data.level.level}`}
      kind="level"
      onExit={() => nav('/play')}
      onDone={done}
      onPractice={() => nav('/play/practice')}
    />
  );
}
