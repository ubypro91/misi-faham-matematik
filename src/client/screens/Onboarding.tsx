import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, errMsg, newClientId } from '../api.ts';
import { Riko } from '../art/Characters.tsx';
import { LevelPlayer } from '../game/LevelPlayer.tsx';
import type { PublicQuestion } from '../../shared/types.ts';
import { serverAdapter } from './adapters.ts';

export function Onboarding() {
  const { pid = '' } = useParams();
  const nav = useNavigate();
  const [run, setRun] = useState<{ attemptId: string; questions: PublicQuestion[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function start() {
    try {
      setRun(await api(`/api/profiles/${pid}/placement`, { body: { clientAttemptId: newClientId() } }));
    } catch (e) {
      setErr(errMsg(e));
    }
  }
  async function skip() {
    await api(`/api/profiles/${pid}/placement/skip`, { body: {} }).catch(() => undefined);
    nav('/play');
  }
  if (run) return <LevelPlayer questions={run.questions} adapter={serverAdapter(run.attemptId)} title="Ujian ringkas permulaan" kind="placement" onExit={skip} onDone={() => nav('/play')} />;
  return (
    <div className="page" style={{ maxWidth: 540 }}>
      <div className="card stack center" style={{ alignItems: 'center' }}>
        <div className="bob"><Riko size={120} mood="happy" /></div>
        <h1>Selamat datang, detektif!</h1>
        <p>Jom cuba <strong>10 soalan ringkas</strong> supaya Riko boleh mencadangkan dunia permulaan yang sesuai.</p>
        <p className="muted" style={{ fontSize: '0.9rem' }}>Ini bukan peperiksaan atau diagnosis. Semua laluan tetap boleh dipilih, dan ibu bapa boleh memilih latihan lain.</p>
        <button className="btn mint block" onClick={start}>Mula (10 soalan)</button>
        <button className="btn ghost block" onClick={skip}>Langkau – terus ke peta</button>
        {err && <p className="error">{err}</p>}
      </div>
    </div>
  );
}
