import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SessionProvider, useSession } from './session.tsx';
import { Landing } from './screens/Landing.tsx';
import { Login } from './screens/Login.tsx';
import { Pair } from './screens/Pair.tsx';
import { Profiles } from './screens/Profiles.tsx';
import { Onboarding } from './screens/Onboarding.tsx';
import { ChildLayout } from './screens/ChildLayout.tsx';
import { MapScreen } from './screens/MapScreen.tsx';
import { PlayLevel } from './screens/PlayLevel.tsx';
import { Practice } from './screens/Practice.tsx';
import { Collection } from './screens/Collection.tsx';
import { ChildProfile } from './screens/ChildProfile.tsx';
import { EmbedGame } from './screens/EmbedGame.tsx';

// Ruang ibu bapa & admin dimuat secara malas supaya bundle anak kekal kecil.
const ParentDashboard = lazy(() => import('./screens/ParentDashboard.tsx').then((m) => ({ default: m.ParentDashboard })));
const Admin = lazy(() => import('./screens/Admin.tsx').then((m) => ({ default: m.Admin })));

function Loading() {
  return <div className="page" aria-busy="true">Memuatkan…</div>;
}

/** Halaman yang memerlukan sesi (ibu bapa atau peranti). */
function RequireAuth({ children, parentOnly = false }: { children: ReactNode; parentOnly?: boolean }) {
  const { me } = useSession();
  if (!me) return <Loading />;
  if (!me.authenticated) return <Navigate to="/login" replace />;
  if (parentOnly && me.kind !== 'parent') return <Navigate to="/profiles" replace />;
  return <>{children}</>;
}

function RequireProfile({ children }: { children: ReactNode }) {
  const { profileId } = useSession();
  if (!profileId) return <Navigate to="/profiles" replace />;
  return <>{children}</>;
}

function Home() {
  const { me } = useSession();
  if (!me) return <Loading />;
  if (me.authenticated) return <Navigate to="/profiles" replace />;
  return <Landing />;
}

export function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login key="login" />} />
            <Route path="/mula" element={<Login key="mula" />} />
            <Route path="/pair" element={<Pair />} />
            <Route path="/embed/game" element={<EmbedGame />} />
            <Route path="/profiles" element={<RequireAuth><Profiles /></RequireAuth>} />
            <Route path="/onboarding/:pid" element={<RequireAuth><Onboarding /></RequireAuth>} />
            <Route path="/play" element={<RequireAuth><RequireProfile><ChildLayout /></RequireProfile></RequireAuth>}>
              <Route index element={<MapScreen />} />
              <Route path="level/:key" element={<PlayLevel />} />
              <Route path="practice" element={<Practice />} />
              <Route path="collection" element={<Collection />} />
              <Route path="profile" element={<ChildProfile />} />
            </Route>
            <Route path="/parent" element={<RequireAuth parentOnly><ParentDashboard /></RequireAuth>} />
            <Route path="/admin" element={<RequireAuth parentOnly><Admin /></RequireAuth>} />
            <Route path="*" element={<div className="page"><div className="card stack"><h1>Halaman tidak dijumpai</h1><a className="btn" href="/">Ke laman utama</a></div></div>} />
          </Routes>
        </Suspense>
      </SessionProvider>
    </BrowserRouter>
  );
}
