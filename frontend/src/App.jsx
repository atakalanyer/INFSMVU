import { Suspense, lazy as lazyReact } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PageSkeleton } from './components/layout/RouteProgress';
import ProtectedRoute from './components/common/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import AuthPage from './pages/AuthPage';
import FeedPage from './pages/FeedPage';
import ClubRepRoute from './components/common/RoleRoute';
import BusyHost from './components/layout/BusyHost';
import { OGRENCI_ALANI_ACIK } from './config/features';

import { useT } from './i18n';
// Sayfalar ihtiyaç olunca yüklenir (ilk açılış hızlı); Akış ve Giriş hemen hazır.
// Yeni sürüm yayınlanınca eski parça dosyası bulunamazsa sayfa bir kez kendini yeniler.
const lazy = (factory) => lazyReact(() => factory().catch((err) => {
  try {
    if (!sessionStorage.getItem('surum-yenilendi')) {
      sessionStorage.setItem('surum-yenilendi', '1');
      window.location.reload();
      return new Promise(() => {});
    }
  } catch { /* yoksay */ }
  throw err;
}));
const ExplorePage = lazy(() => import('./pages/ExplorePage'));
const EventsPage = lazy(() => import('./pages/EventsPage'));
const ProjectDetailPage = lazy(() => import('./pages/ProjectDetailPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const NewProjectPage = lazy(() => import('./pages/NewProjectPage'));
const NewPostPage = lazy(() => import('./pages/NewPostPage'));
const PostPage = lazy(() => import('./pages/PostPage'));
const HashtagPage = lazy(() => import('./pages/HashtagPage'));
const ClubPanelPage = lazy(() => import('./pages/ClubPanelPage'));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'));
const CampusPage = lazy(() => import('./pages/CampusPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const ClubsPage = lazy(() => import('./pages/ClubsPage'));
const ClubDetailPage = lazy(() => import('./pages/ClubDetailPage'));
const ShowcasePage = lazy(() => import('./pages/ShowcasePage'));
const CheckinPage = lazy(() => import('./pages/CheckinPage'));
const CertificatePage = lazy(() => import('./pages/CertificatePage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const KvkkPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.KvkkPage })));
const TermsPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.TermsPage })));
const PeoplePage = lazy(() => import('./pages/PeoplePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const StudentAreaPage = lazy(() => import('./pages/StudentAreaPage'));
const NotebookPage = lazy(() => import('./pages/NotebookPage'));
const DocumentPage = lazy(() => import('./pages/DocumentPage'));
const ReelsPage = lazy(() => import('./pages/ReelsPage'));

export default function App() {
  useT(); // dil değişince tüm ağaç yeniden çizilir (çeviriler anında yenilenir)
  return (
    <Suspense fallback={<PageSkeleton />}>
    <BusyHost />
    <Routes>
      <Route path="/giris" element={<AuthPage />} />
      <Route path="/kvkk" element={<KvkkPage />} />
      <Route path="/kullanim-sartlari" element={<TermsPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<FeedPage />} />
        <Route path="kesfet" element={<ExplorePage />} />
        <Route path="etkinlikler" element={<EventsPage />} />
        <Route path="geri-bildirim" element={<FeedbackPage />} />
        <Route path="kampus" element={<CampusPage />} />
        <Route path="vitrin" element={<ShowcasePage />} />
        <Route path="yoklama/:eventId" element={<CheckinPage />} />
        <Route path="belge/:eventId" element={<CertificatePage />} />
        <Route path="yonetim" element={<AdminPage />} />
        <Route path="kulupler" element={<ClubsPage />} />
        <Route path="kulup/:clubId" element={<ClubDetailPage />} />
        <Route path="mesajlar" element={<MessagesPage />} />
        <Route path="mesajlar/:personId" element={<MessagesPage />} />
        <Route path="proje/:projectId" element={<ProjectDetailPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="profil/:userId" element={<ProfilePage />} />
        <Route path="yeni-proje" element={<NewProjectPage />} />
        <Route path="proje/:projectId/duzenle" element={<NewProjectPage />} />
        <Route path="gonderi-ekle" element={<NewPostPage />} />
        <Route path="gonderi/:postId" element={<PostPage />} />
        <Route path="gonderi/:postId/duzenle" element={<NewPostPage />} />
        <Route path="etiket/:tag" element={<HashtagPage />} />
        <Route path="kisiler" element={<PeoplePage />} />
        <Route path="videolar" element={<ReelsPage />} />
        {/* Öğrenci Alanım bayrakla kapalı (config/features.js): eski adresler akışa döner. Kod/tablolar duruyor. */}
        {OGRENCI_ALANI_ACIK ? (
          <>
            <Route path="alan" element={<StudentAreaPage />} />
            <Route path="alan/defter/:id" element={<NotebookPage />} />
            <Route path="alan/belge/:id" element={<DocumentPage />} />
            <Route path="alan/:sekme" element={<StudentAreaPage />} />
          </>
        ) : (
          <Route path="alan/*" element={<Navigate to="/" replace />} />
        )}
        {/* Kütüphane kaldırıldı: eski adresler ana sayfaya döner */}
        <Route path="kutuphane/*" element={<Navigate to="/" replace />} />
        <Route path="ayarlar" element={<SettingsPage />} />
        <Route path="ayarlar/:sekme" element={<SettingsPage />} />
        <Route
          path="kulup-paneli"
          element={
            <ClubRepRoute>
              <ClubPanelPage />
            </ClubRepRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}
