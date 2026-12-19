import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg } from '../api.ts';
import { Riko } from '../art/Characters.tsx';
import { useSession } from '../session.tsx';

/**
 * Akses ibu bapa tanpa e-mel dihantar:
 * - Daftar (kali pertama): kod akses dari pembelian + e-mel (nama pengguna) + PIN penjaga.
 * - Log masuk (seterusnya, mana-mana peranti): e-mel + PIN.
 * Pautan produk Sellhiz membawa pembeli ke /mula?kod=XXXX supaya kod terisi sendiri.
 */
export function Login() {
  const nav = useNavigate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const { refresh } = useSession();
  const initialCode = params.get('kod') ?? '';
  const [mode, setMode] = useState<'register' | 'login'>(initialCode || loc.pathname === '/mula' ? 'register' : 'login');
  const [accessCode, setAccessCode] = useState(initialCode);
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (mode === 'register' && pin !== pin2) {
      setErr('PIN tidak sama. Taip semula.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'register') await api('/api/auth/register', { body: { accessCode, email, pin, consent } });
      else await api('/api/auth/login', { body: { email, pin } });
      await refresh();
      nav('/profiles');
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(false);
    }
  }

  function switchTo(m: 'register' | 'login') {
    setMode(m);
    setErr(null);
  }

  return (
    <div className="page" style={{ maxWidth: 460 }}>
      <div className="stack center" style={{ alignItems: 'center' }}>
        <Riko size={90} />
        <h1>{mode === 'register' ? 'Daftar akaun keluarga' : 'Log masuk ibu bapa'}</h1>
      </div>
      <div className="card stack">
        <form className="stack" onSubmit={submit}>
          {mode === 'register' && (
            <label className="field">Kod akses
              <input required autoComplete="off" autoCapitalize="characters" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} />
            </label>
          )}
          <label className="field">E-mel ibu bapa / penjaga
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">{mode === 'register' ? 'Cipta PIN penjaga (4–6 digit)' : 'PIN penjaga'}
            <input type="password" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
          {mode === 'register' && (
            <>
              <label className="field">Taip semula PIN
                <input type="password" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required autoComplete="new-password" value={pin2} onChange={(e) => setPin2(e.target.value)} />
              </label>
              <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                E-mel hanya digunakan sebagai nama log masuk, tiada e-mel dihantar. Ingat PIN ini: ia diperlukan untuk log masuk di peranti lain dan untuk membuka ruang ibu bapa. Anak tidak perlu e-mel.
              </p>
              <label className="toggle" style={{ justifyContent: 'flex-start' }}>
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span style={{ fontSize: '0.9rem' }}>Saya ibu bapa/penjaga dan bersetuju data latihan anak (nama panggilan, tahun, jawapan) disimpan untuk kemajuan pembelajaran. Saya boleh eksport atau padam data bila-bila masa.</span>
              </label>
            </>
          )}
          <button className="btn block" disabled={busy}>{mode === 'register' ? 'Daftar & mula' : 'Log masuk'}</button>
        </form>
        {mode === 'register'
          ? <button type="button" className="btn ghost" onClick={() => switchTo('login')}>Saya sudah ada akaun</button>
          : <button type="button" className="btn ghost" onClick={() => switchTo('register')}>Baru beli? Daftar dengan kod akses</button>}
        {mode === 'login' && <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>Terlupa PIN? Hubungi kami melalui e-mel sokongan yang tertera pada resit pembelian anda.</p>}
        {err && <p className="error" role="alert">{err}</p>}
      </div>
    </div>
  );
}
