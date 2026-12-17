import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errMsg } from '../api.ts';
import { Riko } from '../art/Characters.tsx';
import { useSession } from '../session.tsx';
import { PinForm } from './ParentGate.tsx';

export function Login() {
  const nav = useNavigate();
  const { refresh } = useSession();
  const [step, setStep] = useState<'email' | 'code' | 'pin'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function request(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ devCode?: string }>('/api/auth/request', { body: { email } });
      setDevCode(r.devCode ?? null);
      setStep('code');
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api('/api/auth/verify', { body: { email, code: code.trim(), consent } });
      const me = await refresh();
      if (!me.hasPin || !me.elevated) setStep('pin');
      else nav('/profiles');
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page" style={{ maxWidth: 460 }}>
      <div className="stack center" style={{ alignItems: 'center' }}>
        <Riko size={90} />
        <h1>Log masuk penjaga</h1>
      </div>
      <div className="card stack">
        {step === 'email' && (
          <form className="stack" onSubmit={request}>
            <label className="field">E-mel ibu bapa / penjaga
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>Kami akan menghantar kod 6 digit. Anak tidak perlu e-mel.</p>
            <button className="btn block" disabled={busy}>Hantar kod</button>
          </form>
        )}
        {step === 'code' && (
          <form className="stack" onSubmit={verify}>
            <label className="field">Kod 6 digit
              <input inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            {devCode && <p className="notice" data-testid="dev-code">Mod pembangunan setempat: kod anda ialah <strong>{devCode}</strong> (tidak dipaparkan dalam production).</p>}
            <label className="toggle" style={{ justifyContent: 'flex-start' }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span style={{ fontSize: '0.9rem' }}>Saya ibu bapa/penjaga dan bersetuju data latihan anak (nama panggilan, tahun, jawapan) disimpan untuk kemajuan pembelajaran. Saya boleh eksport atau padam data bila-bila masa. (Diperlukan untuk akaun baharu.)</span>
            </label>
            <button className="btn block" disabled={busy}>Sahkan</button>
            <button type="button" className="btn ghost" onClick={() => setStep('email')}>Tukar e-mel</button>
          </form>
        )}
        {step === 'pin' && (
          <div className="stack">
            <p>Tetapkan / masukkan <strong>PIN penjaga</strong> (4–6 digit). PIN ini melindungi ruang ibu bapa daripada dibuka oleh anak.</p>
            <PinForm onDone={() => nav('/profiles')} />
          </div>
        )}
        {err && <p className="error" role="alert">{err}</p>}
      </div>
    </div>
  );
}
