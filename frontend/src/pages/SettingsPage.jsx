import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useMessages } from '../context/MessagesContext';
import { supabase, errText } from '../lib/supabase';
import { setPref, usePref } from '../lib/prefs';
import { LANGS, locale, useT } from '../i18n';
import useTheme from '../hooks/useTheme';
import { setFeedSound } from '../utils/feedSound';
import { toast } from '../utils/toast';
import { withBusy } from '../utils/busy';
import { validatePassword } from '../utils/validators';
import Icon from '../components/common/Icon';
import DeleteAccountModal from '../components/common/DeleteAccountModal';
import NotificationSettings from './NotificationSettingsPage';
import { LEGAL } from '../config/legal';
import { APP_VERSION, APP_RELEASE } from '../config/version';

const TABS = [
  { id: 'gorunum', icon: 'palette' },
  { id: 'dil', icon: 'languages' },
  { id: 'bildirimler', icon: 'bell' },
  { id: 'ses', icon: 'music' },
  { id: 'gizlilik', icon: 'lock' },
  { id: 'hesap', icon: 'key' },
  { id: 'hakkinda', icon: 'info' },
];

const ACCENTS = [
  { id: 'bordo', color: '#a3162f' },
  { id: 'lacivert', color: '#1d4ed8' },
  { id: 'zumrut', color: '#047857' },
  { id: 'mor', color: '#6d28d9' },
  { id: 'gunbatimi', color: '#c2410c' },
];

/** Tek satırlık ayar: ikon + başlık/açıklama + sağda denetim. */
function Row({ icon, title, text, children, htmlFor }) {
  const Tag = htmlFor ? 'label' : 'div';
  return (
    <Tag className="set-row" htmlFor={htmlFor}>
      <span className="set-row__ic"><Icon name={icon} size={19} /></span>
      <span className="set-row__txt"><strong>{title}</strong>{text && <small>{text}</small>}</span>
      <span className="set-row__ctl">{children}</span>
    </Tag>
  );
}

function Switch({ id, checked, onChange, disabled, label }) {
  return <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} aria-label={label} />;
}

function Appearance() {
  const { t } = useT();
  const { pref, choose } = useTheme();
  const accent = usePref('vurgu');
  const motion = usePref('hareket');
  const quiz = usePref('genelKultur');
  const hello = usePref('selam');
  const pickTheme = (v) => choose(v);
  return (
    <>
      <section className="set-card card">
        <h2>{t('set.theme')}</h2>
        <div className="set-themes" role="radiogroup" aria-label={t('set.theme')}>
          {['light', 'dark'].map((v) => (
            <button key={v} type="button" role="radio" aria-checked={pref === v} className={`set-theme set-theme--${v} ${pref === v ? 'is-on' : ''}`} onClick={() => pickTheme(v)}>
              <span className="set-theme__pv" aria-hidden="true" />
              <span className="set-theme__lb"><Icon name={v === 'light' ? 'sun' : 'moon'} size={16} /> {t(`set.theme.${v}`)}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="set-card card">
        <h2>{t('set.accent')}</h2>
        <p className="muted">{t('set.accentText')}</p>
        <div className="set-accents" role="radiogroup" aria-label={t('set.accent')}>
          {ACCENTS.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={accent === a.id} className={`set-accent ${accent === a.id ? 'is-on' : ''}`} onClick={() => setPref('vurgu', a.id)} style={{ '--c': a.color }}>
              <span className="set-accent__dot">{accent === a.id && <Icon name="check" size={16} strokeWidth={3} />}</span>
              <span>{t(`set.accent.${a.id}`)}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="set-card card">
        <h2>{t('set.feedAndMotion')}</h2>
        <Row icon="brain" title={t('set.quiz')} text={t('set.quizText')} htmlFor="s-quiz">
          <Switch id="s-quiz" checked={quiz !== 'kapali'} onChange={(on) => setPref('genelKultur', on ? 'acik' : 'kapali')} />
        </Row>
        <Row icon="bot" title={t('set.hello')} text={t('set.helloText')} htmlFor="s-hello">
          <Switch id="s-hello" checked={hello !== 'kapali'} onChange={(on) => setPref('selam', on ? 'acik' : 'kapali')} />
        </Row>
        <Row icon="activity" title={t('set.motion')} text={t('set.motionText')} htmlFor="s-motion">
          <Switch id="s-motion" checked={motion === 'az'} onChange={(on) => setPref('hareket', on ? 'az' : 'tam')} />
        </Row>
      </section>
    </>
  );
}

function Language() {
  const { t, lang, setLang } = useT();
  return (
    <section className="set-card card">
      <h2>{t('set.language')}</h2>
      <p className="muted">{t('set.languageText')}</p>
      <div className="set-langs" role="radiogroup" aria-label={t('set.language')}>
        {LANGS.map((l) => (
          <button key={l.id} type="button" role="radio" aria-checked={lang === l.id} lang={l.id} dir={l.dir} className={`set-lang ${lang === l.id ? 'is-on' : ''}`} onClick={() => setLang(l.id)}>
            <b>{l.short}</b>
            <span>{l.label}</span>
            {lang === l.id && <Icon name="circleCheck" size={18} />}
          </button>
        ))}
      </div>
      <p className="notice set-note"><Icon name="info" size={16} /> <span>{t('set.languageNote')}</span></p>
    </section>
  );
}

function Sound() {
  const { t } = useT();
  const on = usePref('ses') !== 'kapali';
  return (
    <section className="set-card card">
      <h2>{t('set.sound')}</h2>
      <Row icon="music" title={t('set.autoplay')} text={t('set.autoplayText')} htmlFor="s-sound">
        <Switch id="s-sound" checked={on} onChange={(v) => { setFeedSound(v); setPref('ses', v ? 'acik' : 'kapali'); }} />
      </Row>
      <p className="muted set-foot"><Icon name="info" size={13} /> {t('set.soundNote')}</p>
    </section>
  );
}

function Privacy() {
  const { t } = useT();
  const { user, patchSelf } = useAuth();
  const { extras, showStatus, setShowStatus } = useMessages();
  const ready = Boolean(user.fsm?.hazir);
  const save = async (patch, local) => {
    const { error } = await supabase.rpc('fsm_gizlilik_kaydet', { p_aramada_gizle: patch.aramadaGizle ?? null, p_iletisim_acik: patch.iletisimAcik ?? null });
    if (error) { toast(errText(error, t('common.error')), { type: 'error' }); return; }
    patchSelf({ fsm: local });
    toast(t('common.saved'));
  };
  return (
    <section className="set-card card">
      <h2>{t('set.privacy')}</h2>
      <Row icon="eye" title={t('set.lastSeen')} text={extras ? t('set.lastSeenText') : t('set.needsSql', { file: 'ek-14' })} htmlFor="s-seen">
        <Switch id="s-seen" checked={showStatus} disabled={!extras} onChange={async (v) => { try { await setShowStatus(v); toast(t('common.saved')); } catch (e) { toast(e.message, { type: 'error' }); } }} />
      </Row>
      <Row icon="search" title={t('set.searchable')} text={ready ? t('set.searchableText') : t('set.needsSql', { file: 'ek-21' })} htmlFor="s-search">
        <Switch id="s-search" checked={!user.fsm?.aramadaGizle} disabled={!ready} onChange={(v) => save({ aramadaGizle: !v }, { aramadaGizle: !v })} />
      </Row>
      <Row icon="mail" title={t('set.contact')} text={ready ? t('set.contactText') : t('set.needsSql', { file: 'ek-21' })} htmlFor="s-contact">
        <Switch id="s-contact" checked={Boolean(user.fsm?.iletisimAcik)} disabled={!ready} onChange={(v) => save({ iletisimAcik: v }, { iletisimAcik: v })} />
      </Row>
      <p className="muted set-foot"><Icon name="shield" size={13} /> {t('set.privacyNote')} <Link to="/kvkk">{t('set.kvkk')}</Link></p>
    </section>
  );
}

function Account() {
  const { t } = useT();
  const { user } = useAuth();
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [err, setErr] = useState('');
  const [del, setDel] = useState(false);
  const changePassword = async (e) => {
    e.preventDefault();
    setErr('');
    const check = validatePassword(f.next);
    if (!check.valid) { setErr(check.message); return; }
    if (f.next !== f.again) { setErr(t('set.pwMismatch')); return; }
    if (f.next === f.current) { setErr(t('set.pwSame')); return; }
    try {
      await withBusy(async () => {
        // Mevcut parolayı doğrula, sonra değiştir (Supabase Auth hız sınırları geçerlidir)
        const { error: e1 } = await supabase.auth.signInWithPassword({ email: user.email, password: f.current });
        if (e1) throw new Error(t('set.pwWrong'));
        const { error: e2 } = await supabase.auth.updateUser({ password: f.next });
        if (e2) throw new Error(errText(e2, t('common.error')));
      }, { label: t('busy.saving') });
      setF({ current: '', next: '', again: '' });
      toast(t('set.pwChanged'));
    } catch (e2) { setErr(e2.message); }
  };
  const signOutOthers = async () => {
    try {
      await withBusy(() => supabase.auth.signOut({ scope: 'others' }), { label: t('busy.saving') });
      toast(t('set.othersOut'));
    } catch { toast(t('common.error'), { type: 'error' }); }
  };
  return (
    <>
      <section className="set-card card">
        <h2>{t('set.account')}</h2>
        <Row icon="mail" title={t('set.email')} text={user.email} />
        <Row icon="shield" title={t('set.sessions')} text={t('set.sessionsText')}>
          <button type="button" className="btn btn--outline btn--sm" onClick={signOutOthers}>{t('set.signOutOthers')}</button>
        </Row>
      </section>
      <section className="set-card card">
        <h2>{t('set.password')}</h2>
        <form className="set-form" onSubmit={changePassword}>
          <label className="ds-label" htmlFor="pw-c">{t('set.pwCurrent')}</label>
          <input id="pw-c" className="ds-input" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required />
          <label className="ds-label" htmlFor="pw-n">{t('set.pwNew')}</label>
          <input id="pw-n" className="ds-input" type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required minLength={8} />
          <label className="ds-label" htmlFor="pw-a">{t('set.pwAgain')}</label>
          <input id="pw-a" className="ds-input" type="password" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} required />
          {err && <p className="field__error" role="alert">{err}</p>}
          <button type="submit" className="btn btn--primary">{t('set.pwSubmit')}</button>
        </form>
      </section>
      <section className="set-card card set-card--danger">
        <h2>{t('set.danger')}</h2>
        <Row icon="trash" title={t('set.deleteAccount')} text={t('set.deleteText')}>
          <button type="button" className="btn btn--danger btn--sm" onClick={() => setDel(true)}>{t('set.deleteAccount')}</button>
        </Row>
      </section>
      <DeleteAccountModal open={del} onClose={() => setDel(false)} />
    </>
  );
}

function About() {
  const { t, lang } = useT();
  return (
    <>
      <section className="set-card card">
        <h2>{t('set.about')}</h2>
        <Row icon="sparkles" title={t('set.tour')} text={t('set.tourText')}>
          <button type="button" className="btn btn--outline btn--sm" onClick={() => window.dispatchEvent(new CustomEvent('tur:baslat'))}>{t('set.tourStart')}</button>
        </Row>
        <Row icon="info" title={t('set.version')} text={`FSMVÜ Sosyal Ağ · ${APP_VERSION} · ${new Date(`${APP_RELEASE}-01T12:00:00Z`).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}`} />
      </section>
      <section className="set-card card">
        <h2>{t('set.legal')}</h2>
        {lang !== 'tr' && <p className="notice notice--warn set-note"><Icon name="alert" size={16} /> <span>{t('set.legalDraft')}</span></p>}
        <ul className="set-legal">
          <li><strong>{t('legal.s1.t')}</strong><p>{t('legal.s1.p')}</p></li>
          <li><strong>{t('legal.s2.t')}</strong><p>{t('legal.s2.p')}</p></li>
          <li><strong>{t('legal.s3.t')}</strong><p>{t('legal.s3.p')}</p></li>
          <li><strong>{t('legal.s4.t')}</strong><p>{t('legal.s4.p')}</p></li>
        </ul>
        <div className="set-links">
          <Link to="/kvkk" className="btn btn--outline btn--sm"><Icon name="shield" size={15} /> {t('set.kvkk')}</Link>
          <Link to="/kullanim-sartlari" className="btn btn--outline btn--sm"><Icon name="scroll" size={15} /> {t('set.terms')}</Link>
        </div>
      </section>
      <section className="set-card card">
        <h2>{t('set.credits')}</h2>
        <p className="muted">{t('set.creditsText')}</p>
      </section>
    </>
  );
}

/** Ayarlar: tek sayfa, solda (telefonda üstte) sekmeler. Her ayar gerçekten çalışır ve kalıcıdır. */
export default function SettingsPage() {
  const { sekme } = useParams();
  const { t } = useT();
  const active = TABS.find((x) => x.id === sekme)?.id;
  useEffect(() => { document.title = `${t('nav.settings')} · FSMVÜ Sosyal Ağ`; }, [t]);
  if (!sekme) return <Navigate to="/ayarlar/gorunum" replace />;
  if (!active) return <Navigate to="/ayarlar/gorunum" replace />;
  const Body = { gorunum: Appearance, dil: Language, bildirimler: NotificationSettings, ses: Sound, gizlilik: Privacy, hesap: Account, hakkinda: About }[active];
  return (
    <div className="page set">
      <header className="set__head">
        <h1><Icon name="settings" size={24} /> {t('nav.settings')}</h1>
        <p className="muted">{t('set.subtitle')}</p>
      </header>
      <div className="set__grid">
        <nav className="set__tabs" aria-label={t('nav.settings')}>
          {TABS.map((x) => (
            <NavLink key={x.id} to={`/ayarlar/${x.id}`} className={({ isActive }) => `set__tab ${isActive ? 'is-active' : ''}`}>
              <Icon name={x.icon} size={18} /> <span>{t(`set.tab.${x.id}`)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="set__body" key={active}>
          <Body />
        </div>
      </div>
    </div>
  );
}

