import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.ts';
import { AVATAR_NAMES, Avatar, Riko } from '../art/Characters.tsx';
import { hasMalayVoice, isMuted, isVoiceOn, setMuted, setVoiceOn } from '../audio.ts';
import { effectsPref, setEffects } from '../fx.ts';
import { useSession } from '../session.tsx';
import { useMap } from './ChildLayout.tsx';

export function ChildProfile() {
  const { profileId, setProfileId } = useSession();
  const { data, reload } = useMap();
  const nav = useNavigate();
  const [sound, setSound] = useState(!isMuted());
  const [voice, setVoice] = useState(isVoiceOn());
  const [fx, setFx] = useState(effectsPref());
  const [lb, setLb] = useState<any>(null);
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  useEffect(() => {
    if (profileId) api(`/api/profiles/${profileId}/leaderboard?period=${period}`).then(setLb).catch(() => undefined);
  }, [profileId, period]);
  const save = (body: Record<string, unknown>) => api(`/api/profiles/${profileId}/child-settings`, { method: 'PATCH', body }).then(reload);
  if (!data) return <div className="page">Memuatkan…</div>;
  return (
    <div className="page stack">
      <div className="card row">
        <Avatar kind={data.profile.avatar} size={80} />
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0 }}>{data.profile.nickname}</h1>
          <span className="pill">Tahun {data.profile.grade}</span>
        </div>
        <Riko size={70} accessories={data.profile.accessories} />
      </div>
      <div className="card stack">
        <h2>Tukar avatar</h2>
        <div className="row">
          {Object.keys(AVATAR_NAMES).map((a) => (
            <button key={a} type="button" aria-label={AVATAR_NAMES[a]} aria-pressed={data.profile.avatar === a} onClick={() => save({ avatar: a })} style={{ border: data.profile.avatar === a ? '3px solid var(--purple)' : '3px solid transparent', borderRadius: 16, background: 'none', cursor: 'pointer', padding: 2 }}>
              <Avatar kind={a} size={52} />
            </button>
          ))}
        </div>
      </div>
      <div className="card stack">
        <h2>Tetapan</h2>
        <label className="toggle"><span>Bunyi</span><input type="checkbox" checked={sound} onChange={(e) => { setMuted(!e.target.checked); setSound(e.target.checked); void save({ sound: e.target.checked }); }} /></label>
        <label className="toggle"><span>Suara membaca soalan</span><input type="checkbox" checked={voice} onChange={(e) => { setVoiceOn(e.target.checked); setVoice(e.target.checked); void save({ voice: e.target.checked }); }} /></label>
        {!hasMalayVoice() && <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>Suara bergantung pada peranti. Peranti ini mungkin tiada suara Bahasa Melayu; teks sentiasa dipaparkan.</p>}
        <label className="toggle"><span>Animasi & confetti</span><input type="checkbox" checked={fx} onChange={(e) => { setEffects(e.target.checked); setFx(e.target.checked); void save({ effects: e.target.checked }); }} /></label>
      </div>
      <div className="card stack">
        <div className="row spread">
          <h2 style={{ margin: 0 }}>Papan Bintang</h2>
          <div className="row">
            <button className="btn small secondary" aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>Minggu ini</button>
            <button className="btn small secondary" aria-pressed={period === 'month'} onClick={() => setPeriod('month')}>Bulan ini</button>
          </div>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>Dikira daripada bintang unik baharu (bukan kelajuan atau masa bermain). Waktu Malaysia.</p>
        {lb?.family?.length > 0 && (
          <>
            <h3>Keluarga</h3>
            <ol style={{ margin: 0, paddingLeft: 20 }}>
              {lb.family.map((r: any, i: number) => <li key={i} style={{ fontWeight: r.me ? 900 : 600 }}>{r.nickname} – {r.score} ★</li>)}
            </ol>
          </>
        )}
        {lb?.communityEnabled ? (
          <>
            <h3>Tahun {data.profile.grade} (nama samaran)</h3>
            <ol style={{ margin: 0, paddingLeft: 20 }}>
              {lb.community.slice(0, 10).map((r: any, i: number) => <li key={i} style={{ fontWeight: r.me ? 900 : 600 }}>#{r.rank} {r.name} – {r.score} ★ {r.rank <= 3 ? '🏆' : ''}</li>)}
            </ol>
          </>
        ) : <p className="muted" style={{ margin: 0 }}>Papan komuniti ditutup. (Ibu bapa boleh membukanya.) Kamu tetap boleh bermain sepenuhnya.</p>}
      </div>
      <button className="btn secondary" onClick={() => { setProfileId(null); nav('/profiles'); }}>Tukar profil</button>
    </div>
  );
}
