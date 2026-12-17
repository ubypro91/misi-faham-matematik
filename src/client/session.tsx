import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api.ts';

export interface Me {
  authenticated: boolean;
  kind?: 'parent' | 'device';
  role?: 'parent' | 'admin' | 'child';
  elevated?: boolean;
  hasPin?: boolean;
  emailMasked?: string;
  deviceName?: string | null;
}

interface Ctx {
  me: Me | null;
  refresh: () => Promise<Me>;
  profileId: string | null;
  setProfileId: (id: string | null) => void;
}

const SessionCtx = createContext<Ctx>(null as unknown as Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [profileId, setPid] = useState<string | null>(() => localStorage.getItem('mfm_profile'));
  const refresh = useCallback(async () => {
    try {
      const m = await api<Me>('/api/auth/me');
      setMe(m);
      return m;
    } catch {
      const m = { authenticated: false };
      setMe(m);
      return m;
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const setProfileId = (id: string | null) => {
    setPid(id);
    if (id) localStorage.setItem('mfm_profile', id);
    else localStorage.removeItem('mfm_profile');
  };
  return <SessionCtx.Provider value={{ me, refresh, profileId, setProfileId }}>{children}</SessionCtx.Provider>;
}

export const useSession = () => useContext(SessionCtx);
