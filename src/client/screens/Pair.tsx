import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errMsg } from '../api.ts';
import { Riko } from '../art/Characters.tsx';
import { useSession } from '../session.tsx';

export function Pair() {
  const nav = useNavigate();
  const { refresh } = useSession();
  // token pautan dalam #fragment: tidak dihantar ke server dalam URL/referrer
  const [linkToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('t') ?? '');
  const [code, setCode] = useState('');
  const [name, setName] = useState('Tablet');
  const [claim, setClaim] = useState<string | null>(() => sessionStorage.getItem('mfm_claim'));
  const [status, setStatus] = useState<string>(claim ? 'pending' : 'form');
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<number>(0);

  useEffect(() => {
    if (window.location.hash) history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!claim || status !== 'pending') return;
    const poll = async () => {
      try {
        const r = await api<{ status: string }>('/api/pair/complete', { body: { claimToken: claim }, track: false });
        if (r.status === 'connected') {
          sessionStorage.removeItem('mfm_claim');
          setStatus('connected');
          await refresh();
          setTimeout(() => nav('/profiles'), 1200);
          return;
        }
      } catch (e) {
        sessionStorage.removeItem('mfm_claim');
        setClaim(null);
        setStatus('form');
        setErr(errMsg(e));
        return;
      }
      timer.current = window.setTimeout(poll, 2500);
    };
    void poll();
    return () => clearTimeout(timer.current);
  }, [claim, status, nav, refresh]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      const r = await api<{ claimToken: string }>('/api/pair/claim', { body: { linkToken, code: code.trim().toUpperCase(), deviceName: name } });
      sessionStorage.setItem('mfm_claim', r.claimToken);
      setClaim(r.claimToken);
      setStatus('pending');
    } catch (e2) {
      setErr(errMsg(e2));
    }
  }

  return (
    <div className="page" style={{ maxWidth: 460 }}>
      <div className="stack center" style={{ alignItems: 'center' }}><Riko size={90} /><h1>Sambung Peranti</h1></div>
      <div className="card stack">
        {status === 'form' && !linkToken && (
          <p>Buka <strong>pautan sambungan</strong> yang dijana oleh ibu bapa (Ruang Ibu Bapa → Peranti → Sambung Peranti) pada peranti ini, kemudian masukkan kod 8 aksara.</p>
        )}
        {status === 'form' && linkToken && (
          <form className="stack" onSubmit={submit}>
            <label className="field">Kod 8 aksara
              <input required maxLength={8} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} style={{ letterSpacing: 4, textTransform: 'uppercase' }} />
            </label>
            <label className="field">Nama peranti
              <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button className="btn block">Sambung</button>
          </form>
        )}
        {status === 'pending' && (
          <div className="stack center" role="status">
            <div className="bob" style={{ fontSize: 40 }} aria-hidden>⏳</div>
            <p><strong>Menunggu pengesahan ibu bapa</strong> pada peranti asal…</p>
            <p className="muted">Ibu bapa perlu menekan “Benarkan” dalam Ruang Ibu Bapa → Peranti.</p>
          </div>
        )}
        {status === 'connected' && <p role="status"><strong>Berjaya disambungkan!</strong> Membuka profil…</p>}
        {err && <p className="error" role="alert">{err}</p>}
      </div>
    </div>
  );
}
