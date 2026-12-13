import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { stopClip } from '../../utils/audioBus';
import BrandLoader from './BrandLoader';
import ConfirmDialog from './ConfirmDialog';

import { useT } from '../../i18n';
/**
 * Onaylı çıkış: "Çıkış yapılsın mı?" → yumuşak geçiş perdesi → giriş sayfasına ("Güvenle çıkış yaptın").
 * Oturumu kapatma işi değişmedi (AuthContext.signOut); yalnızca akış ve görünüm.
 */
export default function SignOutDialog({ open, onClose }) {
  const { signOut, user } = useAuth();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const { t } = useT();

  const go = async () => {
    setLeaving(true);
    stopClip();
    // Önce oturumu kapat, sonra giriş sayfasına "güvenle çıkış yaptın" notuyla geç
    try { sessionStorage.setItem('cikis-yapildi', '1'); } catch { /* yoksay */ }
    await signOut();
    navigate('/giris', { replace: true, state: { loggedOut: true } });
  };

  return (
    <>
      <ConfirmDialog
        open={open && !leaving}
        title={t('signout.title')}
        message={user?.name ? t('signout.text', { ad: user.name.split(' ')[0] }) : t('signout.textNoName')}
        confirmLabel={t('signout.confirm')}
        cancelLabel={t('common.cancel')}
        danger
        onConfirm={go}
        onCancel={onClose}
      />
      {leaving && createPortal(
        <div className="leave-veil" role="status" aria-live="polite">
          <BrandLoader size={84} />
          <p>{t('signout.leaving')}</p>
        </div>,
        document.body
      )}
    </>
  );
}
