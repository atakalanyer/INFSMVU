import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { isAdminEmail } from '../../utils/validators';
import { Suspense, useEffect } from 'react';
import RouteProgress, { PageSkeleton } from './RouteProgress';
import useAutoReveal from '../../hooks/useAutoReveal';
import CommandCenter from './CommandPalette';
import Tour from './Tour';
import ToastHost from './ToastHost';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import BottomNav from './BottomNav';
import SplashScreen from '../common/SplashScreen';
import Assistant from '../assistant/Assistant';
import AssistantGreeting from '../assistant/AssistantGreeting';
import Ambient from './Ambient';
import { useAuth } from '../../context/AuthContext';
import { adoptAccountPrefs } from '../../lib/prefs';
import { getLang, setLang } from '../../i18n';

export default function AppLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const accountPrefs = user?.fsm?.tercihler;
  // Başka cihazda seçilen tema/dil/vurgu bu cihaza da gelsin (ek-21)
  useEffect(() => {
    if (!accountPrefs) return;
    adoptAccountPrefs(accountPrefs);
    if (accountPrefs.dil && accountPrefs.dil !== getLang()) setLang(accountPrefs.dil, { persist: false });
  }, [accountPrefs]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  useAutoReveal('#main', pathname);
  // Ortak yönetici hesabı: yalnızca yönetim paneli (akış, paylaşım, mesaj vb. yok)
  const adminOnly = isAdminEmail(user?.email);
  if (adminOnly && !pathname.startsWith('/yonetim')) return <Navigate to="/yonetim" replace />;

  return (
    <div className={`app-shell ${adminOnly ? 'app-shell--admin' : ''}`}>
      <Ambient />
      <RouteProgress />
      <SplashScreen />
      <Sidebar />
      <div className="app-shell__content">
        <Topbar />
        <main className="app-main" id="main">
          {/* Bölüm değişince yumuşak geçiş (aynı bölüm içinde yeniden yüklemez) */}
          <div key={pathname.split('/')[1] || 'akis'} className="page-anim">
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
      {!adminOnly && <BottomNav />}
      {!adminOnly && <Assistant />}
      {!adminOnly && <AssistantGreeting />}
      {!adminOnly && <CommandCenter />}
      {!adminOnly && <Tour />}
      <ToastHost />
    </div>
  );
}
