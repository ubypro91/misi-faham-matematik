import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errMsg } from '../api.ts';
import { AVATAR_NAMES, Avatar, Riko, StarIcon } from '../art/Characters.tsx';
import { useSession } from '../session.tsx';
import { PinForm } from './ParentGate.tsx';

export interface ProfileLite { id: string; nickname: string; grade: number; avatar: string; stars: number; placementDone: boolean }

export function ProfileForm({ initial, onSaved, onCancel }: { initial?: Partial<ProfileLite>; onSaved: () => void; onCancel: () => void }) {
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [grade, setGrade] = useState(initial?.grade ?? 1);
  const [avatar, setAvatar] = useState(initial?.avatar ?? 'arnab');
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (initial?.id) await api(`/api/profiles/${initial.id}`, { method: 'PATCH', body: { nickname, grade, avatar } });
      else await api('/api/profiles', { body: { nickname, grade, avatar } });
      onSaved();
    } catch (e2) {
      setErr(errMsg(e2));
    }
  }
  return (
    <form className="stack" onSubmit={save}>
      <label className="field">Nama panggilan (bukan nama penuh)
        <input required maxLength={20} value={nickname} onChange={(e) => setNickname(e.target.value)} />
      </label>
      <label className="field">Tahun sekolah
        <select value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
          {[1, 2, 3, 4].map((g) => <option key={g} value={g}>Tahun {g}</option>)}
        </select>
      </label>
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 800, marginBottom: 6 }}>Avatar</legend>
        <div className="row">
          {Object.keys(AVATAR_NAMES).map((a) => (
            <button type="button" key={a} onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={AVATAR_NAMES[a]} style={{ border: avatar === a ? '3px solid var(--purple)' : '3px solid transparent', borderRadius: 16, background: 'none', padding: 2, cursor: 'pointer' }}>
              <Avatar kind={a} size={52} />
            </button>
          ))}
        </div>
      </fieldset>
      <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>Tiada gambar sebenar, sekolah, alamat atau tarikh lahir diperlukan.</p>
      <div className="row">
        <button className="btn">Simpan</button>
        <button type="button" className="btn secondary" onClick={onCancel}>Batal</button>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
    </form>
  );
}

export function Profiles() {
  const nav = useNavigate();
  const { me, setProfileId } = useSession();
  const [data, setData] = useState<{ profiles: ProfileLite[]; maxProfiles: number; canManage: boolean } | null>(null);
  const [adding, setAdding] = useState<'gate' | 'form' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('/api/profiles').then(setData).catch((e) => setErr(errMsg(e)));
  useEffect(() => {
    if (me && !me.authenticated) nav('/');
    else if (me) void load();
     
  }, [me]);

  function choose(p: ProfileLite) {
    setProfileId(p.id);
    nav(p.placementDone ? '/play' : `/onboarding/${p.id}`);
  }

  return (
    <div className="page">
      <div className="row spread">
        <div className="brand"><Riko size={40} /> Misi Faham Matematik</div>
        {me?.kind === 'parent' && <a className="btn secondary small" href="/parent">Ruang Ibu Bapa</a>}
      </div>
      <h1 className="center" style={{ marginTop: 18 }}>Siapa yang nak belajar hari ini?</h1>
      {err && <p className="error">{err}</p>}
      <div className="profile-grid" style={{ marginTop: 16 }}>
        {data?.profiles.map((p) => (
          <button key={p.id} type="button" className="card profile-card" onClick={() => choose(p)} aria-label={`${p.nickname}, Tahun ${p.grade}, ${p.stars} bintang`}>
            <Avatar kind={p.avatar} size={96} />
            <span className="name">{p.nickname}</span>
            <span className="pill">Tahun {p.grade}</span>
            <span className="row" style={{ gap: 4 }}><StarIcon size={22} /> <strong>{p.stars}</strong></span>
          </button>
        ))}
        {data?.canManage && data.profiles.length < data.maxProfiles && (
          <button type="button" className="card profile-card" onClick={() => setAdding(me?.elevated ? 'form' : 'gate')} style={{ borderStyle: 'dashed', borderColor: 'var(--line)' }}>
            <span style={{ fontSize: 56, color: 'var(--purple)' }} aria-hidden>＋</span>
            <span className="name">Tambah Profil</span>
            <span className="muted" style={{ fontSize: '0.85rem' }}>Perlu PIN penjaga</span>
          </button>
        )}
      </div>
      {data && data.profiles.length === 0 && !data.canManage && <p className="card">Tiada profil dibenarkan untuk peranti ini.</p>}
      {adding && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Tambah profil">
          <div className="modal stack">
            <h2>Tambah profil anak</h2>
            {adding === 'gate' ? <PinForm onDone={() => setAdding('form')} /> : <ProfileForm onSaved={() => { setAdding(null); void load(); }} onCancel={() => setAdding(null)} />}
            {adding === 'gate' && <button className="btn ghost" onClick={() => setAdding(null)}>Batal</button>}
          </div>
        </div>
      )}
    </div>
  );
}
