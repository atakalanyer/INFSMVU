import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../common/Icon';
import Avatar from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { usePosts } from '../../context/PostsContext';
import { useClub } from '../../context/ClubContext';
import { supabase } from '../../lib/supabase';
import { respond } from '../../utils/assistantEngine';
import { listPeople } from '../../services/people';
import { isClubRep } from '../../utils/roles';
import { getLang, guessLang, tIn, useT } from '../../i18n';
import { serverText } from '../../i18n/serverText';
import { OGRENCI_ALANI_ACIK } from '../../config/features';

import { tn } from '../../i18n/names';
const SITE_PATHS = [...(OGRENCI_ALANI_ACIK ? ['/alan', '/alan/defterler', '/alan/belgeler', '/alan/dosyalar'] : []), '/ayarlar', '/ayarlar/gorunum', '/ayarlar/dil', '/ayarlar/bildirimler', '/ayarlar/gizlilik', '/ayarlar/hesap', '/mesajlar', '/kesfet', '/etkinlikler', '/kulupler', '/kampus', '/vitrin', '/profil', '/gonderi-ekle', '/yeni-proje', '/kisiler', '/geri-bildirim'];
const HIDE_ON = [/^\/alan\/defter\//];
const STORE = 'asistan:sohbet';

/** Güvenli, küçük Markdown: **kalın**, madde işaretleri, satır sonları ve site içi yollar (bağlantı). HTML işlenmez. */
function Rich({ text }) {
  const inline = (s, k) => s.split(/(\*\*[^*]+\*\*|\s\/[a-z][a-z/?=-]*)/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={`${k}-${i}`}>{part.slice(2, -2)}</strong>;
    const path = part.trim();
    if (part.startsWith(' ') && SITE_PATHS.includes(path.split('?')[0])) return <Fragment key={`${k}-${i}`}> <Link to={path} className="ast-path">{path}</Link></Fragment>;
    return <Fragment key={`${k}-${i}`}>{part}</Fragment>;
  });
  const lines = String(text).split('\n');
  const out = []; let list = [];
  const flush = () => { if (list.length) { out.push(<ul key={`u${out.length}`}>{list}</ul>); list = []; } };
  lines.forEach((ln, i) => {
    const m = ln.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (m) list.push(<li key={i}>{inline(m[1], i)}</li>);
    else { flush(); if (ln.trim()) out.push(<p key={i}>{inline(ln, i)}</p>); }
  });
  flush();
  return <>{out}</>;
}

/** Sade, profesyonel robot simgesi (kendi çizimimiz) */
export function BotMark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="ast-bot">
      <defs><linearGradient id="astg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity=".75" /></linearGradient></defs>
      <path d="M20 4v4" stroke="url(#astg)" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="20" cy="4" r="2.2" fill="#ffd27a" />
      <rect x="7" y="10" width="26" height="22" rx="9" fill="url(#astg)" />
      <rect x="11" y="15" width="18" height="10" rx="5" fill="currentColor" opacity=".9" />
      <circle className="ast-bot__eye" cx="16" cy="20" r="2" fill="#7ee0ff" />
      <circle className="ast-bot__eye" cx="24" cy="20" r="2" fill="#7ee0ff" />
      <path d="M4 20v4M36 20v4" stroke="url(#astg)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Yapay zekâya ulaşılamayınca devreye giren SİTE REHBERİ (TR/EN/AR anahtar sözcükleri, aksansız karşılaştırma).
 * Sıra önemlidir: ilk eşleşen kural cevap verir. Kaldırılan bölümlere (Öğrenci Alanı, Kütüphane, Ders programı)
 * yönlendirme YAPILMAZ; sorulursa "şu an kullanımda değil" denir.
 */
const fold = (s) => String(s || '').toLocaleLowerCase('tr-TR').replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }[c]));
const MENU = ['ast.q.about', 'ast.q.howto', 'ast.q.share', 'ast.q.project', 'ast.q.clubs', 'ast.q.events'];
const FAQ = [
  ...(OGRENCI_ALANI_ACIK ? [
    { re: /(belge|word|document)/, k: 'ast.faq.docs', to: '/alan/belgeler' },
    { re: /(defter|not al|notebook)/, k: 'ast.faq.notebook', to: '/alan/defterler' },
    { re: /(dosyalarim|dosya yukle|upload|my files)/, k: 'ast.faq.files', to: '/alan/dosyalar' },
  ] : [
    { re: /(ogrenci alan|defter|belgeler|dosyalarim|kutuphane|kitap oku|dergi|karikatur|ders program|notebook|library|timetable|student space|مكتبة|دفتر|جدول)/, k: 'ast.faq.removed' },
  ]),
  { re: /^(tesekkur|sagol|eyvallah|thanks|thank you|thx|شكرا)/, k: 'ast.faq.thanks', menu: false },
  { re: /^(selam|slm|merhaba|mrb|hey|hi|hello|gunaydin|iyi aksamlar|iyi gunler|sa|مرحبا|السلام)(?![a-z0-9])/, k: 'ast.faq.hello', menu: true, short: true },
  { re: /(sitenin (adi|amaci)|site(nin)? ne|bu site|bu platform|burasi ne|ne ise yar|amaci ne|kimsin|nesin|ne yapabilirsin|what is this|what.*(site|app) for|purpose|who are you|ما (هذا|الغرض)|ما هو الموقع)/, k: 'ast.faq.about', menu: true },
  { re: /(nasil kullan|kullanim|nereden basla|nasil calisir|how (do i|to) use|getting started|كيف (أستخدم|استخدم))/, k: 'ast.faq.howto' },
  { re: /(hikaye|story|stories|قصة|قصص)/, k: 'ast.faq.story' },
  { re: /(proje|ilan|project|مشروع).*(nasil|ac|olustur|paylas|yayinla|how|open|create|share|كيف)|(nasil|how|كيف).*(proje|ilan|project|مشروع)/, k: 'ast.faq.project', to: '/yeni-proje' },
  { re: /(paylas|gonderi|foto(graf)? (at|yukle|ekle)|video (at|yukle|ekle)|post|share|نشر|منشور|مشاركة)/, k: 'ast.faq.share', to: '/gonderi-ekle' },
  { re: /(kulu[bp]|topluluk|club|نادي|أندية|ناد)/, k: 'ast.faq.clubs', to: '/kulupler' },
  { re: /(etkinlik|seminer|konferans|hackathon|event|فعالي)/, k: 'ast.faq.events', to: '/etkinlikler' },
  { re: /(mesaj|dm\b|yazis|sohbet|message|chat|رسال)/, k: 'ast.faq.messages', to: '/mesajlar' },
  { re: /(bildirim|notification|إشعار)/, k: 'ast.faq.notif', to: '/ayarlar/bildirimler' },
  { re: /(sikayet|engelle|uygunsuz|kufur|report|block|إبلاغ)/, k: 'ast.faq.report' },
  { re: /(geri bildirim|oneri|hata bildir|feedback|suggestion|bug|ملاحظات)/, k: 'ast.faq.feedback', to: '/geri-bildirim' },
  { re: /(tema|koyu|gece|dark|theme|vurgu rengi|سمة|داكن)/, k: 'ast.faq.theme', to: '/ayarlar/gorunum' },
  { re: /(dil |dili|language|ingilizce|arapca|english|arabic|لغة)/, k: 'ast.faq.lang', to: '/ayarlar/dil' },
  { re: /(parola|sifre|password|hesabi sil|delete account|كلمة المرور)/, k: 'ast.faq.account', to: '/ayarlar/hesap' },
  { re: /(profil|biyografi|avatar|kapak foto|profile|bio|الملف الشخصي)/, k: 'ast.faq.profile', to: '/profil' },
  { re: /(sinav|vize|final|calisma plan|ders calis|study|exam|امتحان|دراسة)/, k: 'ast.faq.study' },
];

const readChat = () => { try { return JSON.parse(sessionStorage.getItem(STORE) || '[]'); } catch { return []; } };

/**
 * FSMVÜ Asistanı: Gemini ile akışlı cevap (sunucu üzerinden), olmazsa yerel asistan beyni.
 * Gemini'ye yalnızca kullanıcının yazdığı soru ve kısa geçmiş gider (sunucu ayrıca e-posta/telefon maskeler).
 */
export default function Assistant() {
  const { user } = useAuth();
  const { t } = useT();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { posts } = usePosts();
  const { allEvents } = useClub();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState(readChat); // {role:'user'|'model', text, local?, error?, people?, projects?}
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const endRef = useRef(null);
  const inRef = useRef(null);
  const abortRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => { try { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30))); } catch { /* yoksay */ } }, [msgs]);
  useEffect(() => { if (open) endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs, open, busy]);
  useEffect(() => { if (open) setTimeout(() => inRef.current?.focus(), 60); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('asistan:ac', on);
    return () => window.removeEventListener('asistan:ac', on);
  }, []);

  const local = useCallback(async (q) => {
    const fq = fold(q).trim();
    // Yanıt dili: kullanıcının yazdığı mesajın dili; belirsizse arayüz dili
    const ml = guessLang(q) || getLang();
    const tl = (k) => tIn(ml, k);
    const menu = await Promise.all(MENU.map(tl));
    const f = FAQ.find((x) => x.re.test(fq) && (!x.short || fq.split(/\s+/).length <= 5));
    if (f) return { role: 'model', local: true, text: await tl(f.k), links: f.to ? [{ to: f.to, label: await tl('ast.go') }] : undefined, chips: f.menu ? menu : undefined };
    // Kişi/proje arama ("React bilen biri", "takım arayan projeler") yerel motorla; anlaşılmazsa kısa menü
    const pool = await listPeople().catch(() => []);
    try {
      const r = respond(q, { pool, projects: posts, events: allEvents, selfId: user.id, isClubRep: isClubRep(user) });
      if (r.people?.length || r.projects?.length || r.events?.length) {
        // Yerel arama motorunun açıklaması Türkçedir; başka dilde kısa çevrilmiş başlık kullanılır
        return { role: 'model', local: true, text: ml === 'tr' ? r.text : await tl('ast.localResults'), people: r.people, projects: r.projects, events: r.events, links: r.links };
      }
    } catch { /* menüye düş */ }
    return { role: 'model', local: true, text: await tl('ast.faq.menu'), chips: menu };
  }, [posts, allEvents, user]);

  const ask = async (raw) => {
    const q = raw.trim().slice(0, 1500);
    if (!q || busy) return;
    setText(''); setNote('');
    const history = msgs.filter((m) => !m.local && !m.error && m.text).slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const timeout = setTimeout(() => ctrl.abort(), 35000);
      const res = await fetch('/api/asistan', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` },
        body: JSON.stringify({ message: q, history, lang: getLang() }),
      });
      if (!res.ok || !res.body || !(res.headers.get('content-type') || '').includes('event-stream')) {
        clearTimeout(timeout);
        let info = {};
        try { info = await res.json(); } catch { /* yoksay */ }
        if (res.status === 429) { setMsgs((m) => [...m, { role: 'model', error: true, text: (info.mesaj ? serverText(info.mesaj) : '') || t('ast.slow') }]); return; }
        const fb = await local(q);
        setMsgs((m) => [...m, fb]);
        setNote(t('ast.offlineNote'));
        return;
      }
      setMsgs((m) => [...m, { role: 'model', text: '' }]);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 2);
          if (!line.startsWith('data:')) continue;
          let ev = {};
          try { ev = JSON.parse(line.slice(5)); } catch { continue; }
          if (ev.t) setMsgs((m) => { const c = [...m]; const last = c[c.length - 1]; c[c.length - 1] = { ...last, text: last.text + ev.t }; return c; });
          if (ev.engel) setMsgs((m) => { const c = [...m]; c[c.length - 1] = { ...c[c.length - 1], text: (c[c.length - 1].text || '') + (c[c.length - 1].text ? '\n\n' : '') + t('ast.blocked') }; return c; });
          if (ev.hata) setMsgs((m) => { const c = [...m]; c[c.length - 1] = { ...c[c.length - 1], error: !c[c.length - 1].text, text: c[c.length - 1].text || t('ast.error') }; return c; });
        }
      }
      clearTimeout(timeout);
    } catch (e) {
      if (e.name !== 'AbortError') { const fb = await local(q); setMsgs((m) => [...m, fb]); setNote(t('ast.offlineNote')); }
      else setMsgs((m) => (m[m.length - 1]?.role === 'model' && m[m.length - 1].text ? m : [...m, { role: 'model', error: true, text: t('ast.timeout') }]));
    } finally {
      setBusy(false); abortRef.current = null;
    }
  };

  const stop = () => abortRef.current?.abort();
  const reset = () => { stop(); setMsgs([]); setNote(''); };
  const copy = (s) => { navigator.clipboard?.writeText(s).then(() => setNote(t('common.copied'))); setTimeout(() => setNote(''), 1500); };

  if (!user || HIDE_ON.some((r) => r.test(pathname))) return null;
  const first = (user.name || '').split(' ')[0];
  const SUGG = ['ast.s1', 'ast.s2', 'ast.s3', 'ast.s4'];

  return (
    <>
      {!open && (
        <button type="button" className="ast-fab" onClick={() => setOpen(true)} aria-label={t('ast.open')} title={t('ast.open')} data-tour="asistan">
          <BotMark size={30} />
          <span className="ast-fab__ring" aria-hidden="true" />
        </button>
      )}
      {open && (
        <section className="ast" role="dialog" aria-modal="false" aria-label={t('ast.title')} ref={panelRef}>
          <header className="ast__head">
            <span className="ast__logo"><BotMark size={26} /></span>
            <span className="ast__title"><strong>{t('ast.title')}</strong><small><i className="ast__dot" /> {t('ast.subtitle')}</small></span>
            <button type="button" className="icon-btn" onClick={reset} aria-label={t('ast.new')} title={t('ast.new')}><Icon name="rotateCcw" size={18} /></button>
            <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label={t('common.close')}><Icon name="x" size={19} /></button>
          </header>
          <div className="ast__body" aria-live="polite">
            {msgs.length === 0 && (
              <div className="ast__hello">
                <span className="ast__hello-bot"><BotMark size={44} /></span>
                <h3>{t('ast.hello', { ad: first })}</h3>
                <p>{t('ast.helloText')}</p>
                <div className="ast__sugg">
                  {SUGG.map((k) => <button key={k} type="button" onClick={() => ask(t(k))}>{t(k)}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`ast-msg ast-msg--${m.role} ${m.error ? 'is-error' : ''}`}>
                {m.role === 'user' ? <Avatar user={user} size={28} /> : <span className="ast-msg__bot"><BotMark size={18} /></span>}
                <div className="ast-msg__b">
                  {m.role === 'model' && !m.text && busy && i === msgs.length - 1 ? <span className="ast-typing" aria-label={t('ast.typing')}><i /><i /><i /></span> : <Rich text={m.text} />}
                  {m.people?.length > 0 && (
                    <ul className="ast-cards">{m.people.slice(0, 5).map(({ user: p }) => <li key={p.id}><Link to={`/profil/${p.id}`} onClick={() => setOpen(false)}><Avatar user={p} size={26} /> <span>{p.name}<small>{tn(p.department)}</small></span></Link></li>)}</ul>
                  )}
                  {m.projects?.length > 0 && (
                    <ul className="ast-cards">{m.projects.slice(0, 4).map(({ project: p }) => <li key={p.id}><Link to={`/proje/${p.id}`} onClick={() => setOpen(false)}><Icon name="briefcase" size={16} /> <span>{p.title}</span></Link></li>)}</ul>
                  )}
                  {m.chips?.length > 0 && (
                    <div className="ast__sugg ast__sugg--inline">{m.chips.map((c) => <button key={c} type="button" onClick={() => ask(c)} disabled={busy}>{c}</button>)}</div>
                  )}
                  {m.links?.length > 0 && (
                    <div className="ast-links">{m.links.map((l) => <button key={l.to} type="button" className="btn btn--outline btn--sm" onClick={() => { navigate(l.to); setOpen(false); }}>{l.label}</button>)}</div>
                  )}
                  {m.role === 'model' && m.text && !(busy && i === msgs.length - 1) && (
                    <div className="ast-msg__tools">
                      {m.local && <span className="ast-msg__tag">{t('ast.localTag')}</span>}
                      <button type="button" onClick={() => copy(m.text)} aria-label={t('common.copy')} title={t('common.copy')}><Icon name="copy" size={13} /></button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          {note && <p className="ast__note" role="status">{note}</p>}
          <form className="ast__form" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <textarea
              ref={inRef}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 1500))}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text); } }}
              placeholder={t('ast.placeholder')}
              rows={1}
              aria-label={t('ast.placeholder')}
            />
            {busy
              ? <button type="button" className="ast__send is-stop" onClick={stop} aria-label={t('ast.stop')}><Icon name="stop" size={18} /></button>
              : <button type="submit" className="ast__send" disabled={!text.trim()} aria-label={t('ast.send')}><Icon name="send" size={18} /></button>}
          </form>
          <p className="ast__disc"><Icon name="info" size={12} /> {t('ast.disclaimer')}</p>
        </section>
      )}
    </>
  );
}
