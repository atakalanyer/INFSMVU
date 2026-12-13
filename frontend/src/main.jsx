import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { PostsProvider } from './context/PostsContext';
import { SocialProvider } from './context/SocialContext';
import { StoriesProvider } from './context/StoriesContext';
import { ClubProvider } from './context/ClubContext';
import { MessagesProvider } from './context/MessagesContext';
import { isConfigured } from './lib/supabase';
import { initI18n } from './i18n';
import { applyDocumentPrefs } from './lib/prefs';
import '@fontsource-variable/inter';
import './styles/global.css';
import './styles/pages.css';
import './styles/v2.css';
import './styles/social.css';
import './styles/dark.css';
import './styles/ig.css';
import './styles/composer.css';
import './styles/profile.css';
import './styles/people.css';
import './styles/feed.css';
import './styles/account.css';
import './styles/touch.css';
import './styles/delight.css';
import './styles/ambient.css';
import './styles/robot.css';
import './styles/nav.css';
import './styles/messages.css';
import './styles/crop.css';
import './styles/motion.css';
import './styles/ux.css';
import './styles/ds.css';
import './styles/experience.css';
import './styles/settings.css';
import './styles/feed2.css';
import './styles/oa.css';
import './styles/assistant.css';
import './styles/polish.css';
import './styles/finish.css';

// Görünür alan yüksekliği (telefonda klavye açılınca küçülür): açılır pencereler buna göre sığar (--vvh)
if (typeof window !== 'undefined' && window.visualViewport) {
  const setVvh = () => document.documentElement.style.setProperty('--vvh', `${Math.round(window.visualViewport.height)}px`);
  setVvh();
  window.visualViewport.addEventListener('resize', setVvh);
}

// Eski sürümden kalan yerel (demo) verileri bir kez temizle
try {
  Object.keys(localStorage)
    .filter((k) => k.startsWith('fsmvu_') && !['fsmvu_auth', 'fsmvu_theme'].includes(k))
    .forEach((k) => localStorage.removeItem(k));
  localStorage.removeItem('token');
} catch {
  /* yoksay */
}

// Sonradan yüklenen görseller yumuşakça belirsin
try {
  document.addEventListener('load', (e) => { if (e.target?.tagName === 'IMG') e.target.classList.add('img-in'); }, true);
} catch {
  /* yoksay */
}

// PWA: servis çalışanı (anlık bildirim + ana ekrana ekleme)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// i18n-yok: yalnız kurulum eksikken (geliştirici/yönetici) görünen ekran
function SetupMissing() {
  return (
    <div style={{ maxWidth: 560, margin: '12vh auto', padding: 24, fontFamily: 'Inter, sans-serif' }}>
      <h1 style={{ fontSize: 22 }}>Kurulum tamamlanmadı</h1>{/* i18n-yok */}
      <p style={{ color: '#475569', lineHeight: 1.6 }}>
        {/* i18n-yok */}Site henüz veritabanına bağlanmamış. Netlify &gt; Site configuration &gt; Environment variables bölümüne{' '}
        {/* i18n-yok */}<code>VITE_SUPABASE_URL</code> ve <code>VITE_SUPABASE_ANON_KEY</code> değişkenlerini ekleyip siteyi yeniden
        yayınlayın.
      </p>
    </div>
  );
}

applyDocumentPrefs();
const root = createRoot(document.getElementById('root'));
// Seçili dil sözlüğü yüklendikten sonra çiz (Türkçe anında hazır; EN/AR küçük bir dosya)
initI18n().finally(() => root.render(
  <StrictMode>
    {isConfigured ? (
      <BrowserRouter>
        <AuthProvider>
          <PostsProvider>
            <SocialProvider>
            <ClubProvider>
              <MessagesProvider>
                <StoriesProvider>
                  <App />
                </StoriesProvider>
              </MessagesProvider>
            </ClubProvider>
            </SocialProvider>
          </PostsProvider>
        </AuthProvider>
      </BrowserRouter>
    ) : (
      <SetupMissing />
    )}
  </StrictMode>
));
