import { useState, type ReactNode } from 'react';
import { api, errMsg } from '../api.ts';
import { useSession } from '../session.tsx';

export function PinForm({ onDone }: { onDone: () => void }) {
  const { refresh, me } = useSession();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api('/api/auth/pin', { body: { pin } });
      await refresh();
      onDone();
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <label className="field">{me?.hasPin ? 'PIN penjaga' : 'Cipta PIN penjaga baharu'}
        <input type="password" inputMode="numeric" pattern="\d{4,6}" minLength={4} maxLength={6} required autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
      </label>
      <button className="btn block" disabled={busy}>Sahkan PIN</button>
      {err && <p className="error" role="alert">{err}</p>}
    </form>
  );
}

/** Parent gate: anak tidak boleh masuk tanpa PIN; sesi peranti anak langsung tidak dibenarkan. */
export function ParentGate({ children, title = 'Ruang Ibu Bapa' }: { children: ReactNode; title?: string }) {
  const { me } = useSession();
  const [ok, setOk] = useState(false);
  if (!me) return <div className="page">Memuatkan…</div>;
  if (!me.authenticated) return <div className="page"><div className="card">Sila <a href="/login">log masuk</a> sebagai ibu bapa.</div></div>;
  if (me.kind === 'device') return <div className="page"><div className="card stack"><h2>{title}</h2><p>Peranti ini disambungkan untuk anak sahaja. Minta ibu bapa membuka ruang ini pada peranti mereka.</p><a className="btn secondary" href="/profiles">Kembali</a></div></div>;
  if (!me.elevated && !ok) {
    return (
      <div className="page" style={{ maxWidth: 420 }}>
        <div className="card stack">
          <h2>{title}</h2>
          <p className="muted">Masukkan PIN penjaga untuk teruskan.</p>
          <PinForm onDone={() => setOk(true)} />
          <a className="btn ghost" href="/profiles">Batal</a>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
