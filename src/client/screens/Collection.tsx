import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { Sticker } from '../art/Characters.tsx';
import { useSession } from '../session.tsx';

interface Reward { id: string; kind: string; name: string; criteria: string; art: string; owned: boolean }

export function Collection() {
  const { profileId } = useSession();
  const [data, setData] = useState<{ rewards: Reward[]; certificates: { kind: string; scope: string }[] } | null>(null);
  const [sel, setSel] = useState<Reward | null>(null);
  useEffect(() => {
    if (profileId) api(`/api/profiles/${profileId}/collection`).then(setData).catch(() => undefined);
  }, [profileId]);
  if (!data) return <div className="page">Memuatkan…</div>;
  const groups: [string, string][] = [['sticker', 'Sticker'], ['trophy', 'Trofi'], ['accessory', 'Aksesori Riko']];
  const owned = data.rewards.filter((r) => r.owned).length;
  return (
    <div className="page stack">
      <h1>Koleksi saya</h1>
      <p className="muted" style={{ margin: 0 }}>{owned}/{data.rewards.length} dikumpul. Setiap hadiah ada syarat yang jelas – tiada pembelian, tiada cabutan bertuah.</p>
      {data.certificates.length > 0 && <p className="notice">🏅 Kamu ada {data.certificates.length} sijil! Minta ibu bapa memuat turun di Ruang Ibu Bapa.</p>}
      {groups.map(([k, label]) => (
        <section key={k} className="card stack">
          <h2>{label}</h2>
          <div className="sticker-grid">
            {data.rewards.filter((r) => r.kind === k).map((r) => (
              <button key={r.id} type="button" className={`sticker-cell ${r.owned ? '' : 'locked'}`} style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setSel(r)} aria-label={`${r.name}${r.owned ? '' : ', belum diperoleh'}`}>
                <Sticker art={r.art} size={70} label={r.name} />
                <span style={{ fontSize: '0.8rem', fontWeight: 800 }}>{r.name}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {sel && (
        <div className="modal-back" role="dialog" aria-modal="true" onClick={() => setSel(null)}>
          <div className="modal stack center" style={{ alignItems: 'center' }}>
            <Sticker art={sel.art} size={110} label={sel.name} />
            <h2>{sel.name}</h2>
            <p>{sel.owned ? '✓ Sudah diperoleh' : 'Belum diperoleh'}</p>
            <p className="muted">Cara dapat: {sel.criteria}</p>
            <button className="btn" onClick={() => setSel(null)}>Tutup</button>
          </div>
        </div>
      )}
    </div>
  );
}
