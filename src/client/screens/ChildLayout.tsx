import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api, errMsg, onSync, type SyncState } from '../api.ts';
import { Avatar, Riko, StarIcon, type Accessory } from '../art/Characters.tsx';
import { isMuted, setMuted } from '../audio.ts';
import { useSession } from '../session.tsx';
import type { WorldInfo } from '../../shared/types.ts';

export interface MapLevel { key: string; level: number; status: 'locked' | 'unlocked' | 'current' | 'completed' | 'mastered'; stars: number; bestScore: number | null; isCheckpoint: boolean; skillName: string; track: string }
export interface MapData {
  profile: { id: string; nickname: string; grade: number; avatar: string; settings: Record<string, boolean>; accessories: Accessory[] };
  worlds: (WorldInfo & { levels: MapLevel[]; passed: number })[];
  totals: { stars: number; xp: number; stickers: number; reviewDue: number; todayActiveMin: number };
  family: { dailyLimitMin: number; breakReminderMin: number; leaderboardEnabled: boolean; familyRanking: boolean };
  placement: { recommendedWorld?: number } | null;
}

const MapCtx = createContext<{ data: MapData | null; reload: () => Promise<void> }>({ data: null, reload: async () => undefined });
export const useMap = () => useContext(MapCtx);

export function SyncBadge() {
  const [s, setS] = useState<SyncState>('saved');
  useEffect(() => {
    const off = onSync(setS);
    return () => {
      off();
    };
  }, []);
  const label = s === 'saved' ? '✓ Disimpan' : s === 'pending' ? 'Menyimpan…' : 'Luar talian – akan cuba semula';
  return <span className={`sync ${s}`} role="status" aria-live="polite">{label}</span>;
}

export function ChildLayout() {
  const { profileId, me } = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  const [data, setData] = useState<MapData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mute, setMute] = useState(isMuted());
  const [breakDue, setBreakDue] = useState(false);
  const visibleMs = useRef(0);

  const reload = useCallback(async () => {
    if (!profileId) return;
    try {
      setData(await api<MapData>(`/api/profiles/${profileId}/map`));
    } catch (e) {
      setErr(errMsg(e));
    }
  }, [profileId]);

  useEffect(() => {
    if (me && !me.authenticated) nav('/');
    else if (!profileId) nav('/profiles');
    else void reload();
  }, [me, profileId, nav, reload]);

  // Peringatan rehat: kira masa skrin kelihatan sahaja
  useEffect(() => {
    const mins = data?.family.breakReminderMin ?? 0;
    if (!mins) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') visibleMs.current += 10_000;
      if (visibleMs.current >= mins * 60_000) {
        setBreakDue(true);
        visibleMs.current = 0;
      }
    }, 10_000);
    return () => clearInterval(t);
  }, [data?.family.breakReminderMin]);

  const inLevel = loc.pathname.startsWith('/play/level') || loc.pathname.startsWith('/play/practice/run');
  const limitHit = !!data && data.family.dailyLimitMin > 0 && data.totals.todayActiveMin >= data.family.dailyLimitMin;

  return (
    <MapCtx.Provider value={{ data, reload }}>
      {!inLevel && (
        <header className="topbar">
          <div className="topbar-in">
            <button type="button" onClick={() => nav('/profiles')} aria-label="Tukar profil" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
              {data && <Avatar kind={data.profile.avatar} size={44} />}
              <span style={{ fontWeight: 900 }}>{data?.profile.nickname}</span>
            </button>
            <span style={{ flex: 1 }} />
            <span className="stat" aria-label={`${data?.totals.stars ?? 0} bintang`}><StarIcon size={22} />{data?.totals.stars ?? 0}</span>
            <span className="stat" aria-label={`${data?.totals.xp ?? 0} XP`}>⚡{data?.totals.xp ?? 0}</span>
            <SyncBadge />
            <button type="button" className="btn secondary icon-btn" aria-label={mute ? 'Hidupkan bunyi' : 'Matikan bunyi'} aria-pressed={mute} onClick={() => { setMuted(!mute); setMute(!mute); }}>
              {mute ? '🔇' : '🔊'}
            </button>
          </div>
        </header>
      )}
      {err && <p className="error page">{err}</p>}
      {limitHit && !inLevel ? (
        <div className="page center stack" style={{ alignItems: 'center' }}>
          <Riko size={120} mood="happy" />
          <h1>Masa bermain hari ini sudah cukup!</h1>
          <p>Hebat, kamu sudah berlatih {data!.totals.todayActiveMin} minit hari ini. Jom rehat dan sambung esok.</p>
          <p className="muted">Ibu bapa boleh menukar had masa dalam Ruang Ibu Bapa.</p>
        </div>
      ) : (
        <Outlet />
      )}
      {!inLevel && (
        <nav className="bottomnav" aria-label="Navigasi utama">
          <ul>
            <li><NavLink to="/play" end><span aria-hidden style={{ fontSize: 22 }}>🗺️</span>Peta</NavLink></li>
            <li><NavLink to="/play/practice"><span aria-hidden style={{ fontSize: 22 }}>🎯</span>Latihan{data?.totals.reviewDue ? ` (${data.totals.reviewDue})` : ''}</NavLink></li>
            <li><NavLink to="/play/collection"><span aria-hidden style={{ fontSize: 22 }}>🏅</span>Koleksi</NavLink></li>
            <li><NavLink to="/play/profile"><span aria-hidden style={{ fontSize: 22 }}>🙂</span>Profil</NavLink></li>
          </ul>
        </nav>
      )}
      {breakDue && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Masa rehat">
          <div className="modal stack center" style={{ alignItems: 'center' }}>
            <Riko size={100} mood="happy" />
            <h2>Masa rehat sekejap!</h2>
            <p>Bangun, regangkan badan dan minum air. Mata pun perlu rehat 😊</p>
            <button className="btn" onClick={() => setBreakDue(false)}>Saya sudah rehat</button>
          </div>
        </div>
      )}
    </MapCtx.Provider>
  );
}
