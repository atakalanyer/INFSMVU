import { Link } from 'react-router-dom';
import { LEGAL } from '../config/legal';
import FsmvuLogo from '../components/common/FsmvuLogo';
import { locale, useT } from '../i18n';
import { tn } from '../i18n/names';
import { KVKK, TERMS } from './legalText';

/** Tarih (ISO) → seçili dilde "13 Kasım 2026 / 13 November 2026". */
const updatedOn = () => new Date(`${LEGAL.guncelleme}T12:00:00Z`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });

function Shell({ title, children }) {
  const { t } = useT();
  return (
    <div className="legal">
      <div className="legal__bar">
        <Link to="/giris" aria-label={t('top.home')}><FsmvuLogo size={44} showText /></Link>
        <Link to="/" className="link-btn">← {t('lg.backToSite')}</Link>
      </div>
      <article className="legal__doc card">
        <h1>{title}</h1>
        <p className="muted">{t('legal.updated', { x: updatedOn() })}</p>
        {children}
        {LEGAL.iletisim && <p>{t('lg.questions')}: <a href={`mailto:${LEGAL.iletisim}`}>{LEGAL.iletisim}</a></p>}
        <p className="legal__links"><Link to="/kvkk">{t('legal.kvkkShort')}</Link> · <Link to="/kullanim-sartlari">{t('legal.terms')}</Link></p>
      </article>
    </div>
  );
}

/** Aydınlatma metninin gövdesi (hem sayfada hem kayıt onay penceresinde kullanılır). Dil: TR asıl, EN/AR çeviri. */
export function KvkkBody() {
  const { lang } = useT();
  const Body = KVKK[lang] || KVKK.tr;
  return <Body platform={LEGAL.platform} kurum={tn(LEGAL.kurum)} />;
}

export function KvkkPage() {
  const { t } = useT();
  return (
    <Shell title={t('legal.kvkkFull')}>
      <KvkkBody />
    </Shell>
  );
}

/** Kullanım şartlarının gövdesi (hem sayfada hem kayıt onay penceresinde kullanılır). */
export function TermsBody({ plain = false }) {
  const { lang } = useT();
  const Body = TERMS[lang] || TERMS.tr;
  return <Body platform={LEGAL.platform} kurum={tn(LEGAL.kurum)} plain={plain} />;
}

export function TermsPage() {
  const { t } = useT();
  return (
    <Shell title={t('legal.terms')}>
      <TermsBody />
    </Shell>
  );
}
