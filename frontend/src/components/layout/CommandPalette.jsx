import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import useIsAdmin from '../../hooks/useIsAdmin';
import useTheme from '../../hooks/useTheme';
import { searchPeople } from '../../services/people';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import useOverlay from '../common/useOverlay';
import { getNavItems } from './navItems';
import { t as tr } from '../../i18n';
import { OGRENCI_ALANI_ACIK } from '../../config/features';

import { tn } from '../../i18n/names';
const RECENT_KEY = 'arama:son';
const norm = (t) => String(t || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').slice(0, 6); } catch { return []; } };
const saveRecent = (item) => {
  try {
    const list = readRecent().filter((r) => r.to !== item.to);
    localStorage.setItem(RECENT_KEY, JSON.stringify([{ to: item.to, label: item.label, icon: item.icon || 'clock' }, ...list].slice(0, 6)));
  } catch { /* yoksay */ }
};

/** Üst çubuktaki arama kutusundan açılır (Ctrl+K / ⌘K de çalışır; klavye kısayolu listesi/yardım penceresi kaldırıldı). */
export function openPalette(q = '') { window.dispatchEvent(new CustomEvent('palet:ac', { detail: { q } })); }

const EXTRA_PAGES = [
  { to: '/kisiler', get label() { return tr('fx.people'); }, icon: 'users', words: 'arkadas ogrenci akademisyen bul takip' },
  { to: '/videolar', get label() { return tr('fx.shortVideos'); }, icon: 'video', words: 'reels video' },
  { to: '/gonderi-ekle', get label() { return tr('prof.addPost'); }, icon: 'imagePlus', words: 'paylas foto video yeni gonderi' },
  { to: '/yeni-proje', get label() { return tr('cp.newListing'); }, icon: 'briefcase', words: 'yeni proje ilan takim' },
  { to: '/ayarlar/bildirimler', get label() { return tr('prof.notifSettings'); }, icon: 'bell', words: 'ayar bildirim e-posta push' },
  { to: '/ayarlar/gorunum', get label() { return tr('cp.appearance'); }, icon: 'palette', words: 'tema koyu acik gece gunduz renk' },
  { to: '/ayarlar/dil', label: 'Dil / Language / اللغة', icon: 'languages', words: 'dil language ingilizce arapca english arabic' },
  { to: '/ayarlar/hesap', get label() { return tr('cp.account'); }, icon: 'key', words: 'parola sifre hesap sil oturum' },
  ...(OGRENCI_ALANI_ACIK ? [{ to: '/alan/dosyalar', get label() { return tr('cp.myFiles'); }, icon: 'folder', words: 'dosya pdf word yukle' }] : []),
  { to: '/profil?duzenle=1', get label() { return tr('prof.edit'); }, icon: 'edit', words: 'profil foto kapak biyografi' },
  { to: '/kvkk', get label() { return tr('legal.kvkkShort'); }, icon: 'shield', words: 'gizlilik kisisel veri' },
];

function Palette({ open, initial, onClose }) {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin(user?.id);
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [q, setQ] = useState(initial || '');
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState({ people: [], projects: [], clubs: [] });
  const [busy, setBusy] = useState(false);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  useOverlay(open, onClose, panelRef);

  useEffect(() => { if (open) { setQ(initial || ''); setActive(0); setTimeout(() => inputRef.current?.focus(), 20); } }, [open, initial]);

  // Uzak arama: kişiler, projeler, kulüpler (yazmayı bırakınca)
  useEffect(() => {
    const term = q.trim().replace(/^#/, '');
    if (!open || term.length < 2 || q.trim().startsWith('#')) { setRemote({ people: [], projects: [], clubs: [] }); setBusy(false); return undefined; }
    setBusy(true);
    let alive = true;
    const t = setTimeout(async () => {
      const safe = term.replace(/[%,()*\\_]/g, ' ').slice(0, 60);
      const [people, projects, clubs] = await Promise.all([
        searchPeople(term, { limit: 5 }).catch(() => []),
        supabase.from('projects').select('id,title,type').ilike('title', `%${safe}%`).limit(4).then((r) => r.data || [], () => []),
        supabase.from('clubs').select('id,name,category').ilike('name', `%${safe}%`).limit(3).then((r) => r.data || [], () => []),
      ]);
      if (alive) { setRemote({ people: people.filter((p) => p.id !== user?.id), projects, clubs }); setBusy(false); }
    }, 220);
    return () => { alive = false; clearTimeout(t); };
  }, [q, open, user?.id]);

  const groups = useMemo(() => {
    const term = norm(q.trim());
    const pages = [...getNavItems(user, isAdmin).map((n) => ({ to: n.to, label: tr(n.label), icon: n.icon })), ...EXTRA_PAGES];
    const out = [];
    if (!term) {
      const recent = readRecent();
      if (recent.length) out.push({ title: tr('cp.recent'), items: recent.map((r) => ({ ...r, kind: 'go' })) });
      out.push({ title: 'Sayfalar', items: pages.slice(0, 9).map((p) => ({ ...p, kind: 'go' })) });
      out.push({
        title: 'Eylemler',
        items: [
          { kind: 'act', id: 'theme', label: theme === 'dark' ? tr('cp.toLight') : tr('cp.toDark'), icon: theme === 'dark' ? 'sun' : 'moon', run: toggle },
          { kind: 'act', id: 'tour', label: tr('cp.tour'), icon: 'sparkles', run: () => { navigate('/'); setTimeout(() => window.dispatchEvent(new CustomEvent('tur:baslat')), 400); } },
        ],
      });
      return out;
    }
    const raw = q.trim();
    if (raw.startsWith('#')) {
      const tag = raw.slice(1).replace(/[^\p{L}\p{N}_]/gu, '');
      if (tag) out.push({ title: tr('cp.tag'), items: [{ kind: 'go', to: `/etiket/${encodeURIComponent(tag.toLocaleLowerCase('tr-TR'))}`, label: tr('cp.tagPosts', { x: tag }), icon: 'hash' }] });
      return out;
    }
    const pageHits = pages.filter((p) => norm(`${p.label} ${p.words || ''}`).includes(term)).slice(0, 5);
    if (pageHits.length) out.push({ title: 'Sayfalar', items: pageHits.map((p) => ({ ...p, kind: 'go' })) });
    if (remote.people.length) out.push({ title: tr('fx.people'), items: remote.people.map((p) => ({ kind: 'go', to: `/profil/${p.id}`, label: p.name, sub: [tn(p.department), tn(p.year)].filter(Boolean).join(' · ') || 'FSMVÜ', person: p })) });
    if (remote.projects.length) out.push({ title: tr('cp.listings'), items: remote.projects.map((p) => ({ kind: 'go', to: `/proje/${p.id}`, label: p.title, sub: tn(p.type), icon: 'briefcase' })) });
    if (remote.clubs.length) out.push({ title: tr('nav.clubs'), items: remote.clubs.map((c) => ({ kind: 'go', to: `/kulup/${c.id}`, label: c.name, sub: c.category, icon: 'users' })) });
    out.push({
      title: tr('common.search'),
      items: [
        { kind: 'go', to: `/kesfet?q=${encodeURIComponent(raw)}`, label: `Projelerde “${raw}” ara`, icon: 'compass' },
        { kind: 'go', to: `/kisiler?q=${encodeURIComponent(raw)}`, label: tr('cp.searchPeople', { x: raw }), icon: 'users' },
        { kind: 'go', to: `/etiket/${encodeURIComponent(raw.toLocaleLowerCase('tr-TR'))}`, label: `#${raw.replace(/\s+/g, '')} etiketine bak`, icon: 'hash', hide: !/^[\p{L}\p{N}_]+$/u.test(raw) },
      ].filter((x) => !x.hide),
    });
    return out;
  }, [q, remote, user, isAdmin, theme, toggle, navigate]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  useEffect(() => { setActive(0); }, [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const run = useCallback((item) => {
    if (!item) return;
    onClose();
    if (item.kind === 'act') { item.run(); return; }
    saveRecent({ to: item.to, label: item.label, icon: item.person ? 'user' : item.icon });
    navigate(item.to);
  }, [navigate, onClose]);

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(flat[active]); }
  };

  if (!open) return null;
  let idx = -1;
  return createPortal(
    <div className="cmdk-layer" data-overlay-layer onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label={tr('cp.title')} ref={panelRef}>
        <div className="cmdk__search">
          <Icon name="search" size={20} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder={tr('cp.placeholder')}
            aria-label={tr('cp.title')}
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={flat.length ? `cmdk-${active}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          {busy && <span className="spinner spinner--sm cmdk__spin" aria-hidden="true" />}
          <kbd className="cmdk__esc">Esc</kbd>
        </div>
        <div className="cmdk__list" id="cmdk-list" role="listbox" ref={listRef}>
          {groups.map((g) => (
            <div key={g.title} className="cmdk__group" role="group" aria-label={g.title}>
              <p className="cmdk__title">{g.title}</p>
              {g.items.map((it) => {
                idx += 1;
                const i = idx;
                return (
                  <button
                    key={`${g.title}-${it.to || it.id}`}
                    id={`cmdk-${i}`}
                    data-i={i}
                    type="button"
                    role="option"
                    aria-selected={active === i}
                    className={`cmdk__item ${active === i ? 'is-active' : ''}`}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(it)}
                  >
                    {it.person
                      ? <Avatar user={{ name: it.person.name, avatar: it.person.avatar }} size={30} />
                      : <span className="cmdk__ico"><Icon name={it.icon || 'arrowRight'} size={17} /></span>}
                    <span className="cmdk__txt"><strong>{it.label}</strong>{it.sub && <small>{it.sub}</small>}</span>
                    <Icon name="arrowRight" size={15} className="cmdk__go" />
                  </button>
                );
              })}
            </div>
          ))}
          {q.trim().length >= 2 && !busy && flat.length <= 3 && !q.trim().startsWith('#') && (
            <p className="cmdk__empty">{tr('cp.empty')}</p>
          )}
        </div>
        <div className="cmdk__foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> gezin</span>
          <span><kbd>Enter</kbd> {tr('cp.open')}</span>
          <span><kbd>#</kbd> etiket ara</span>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Hızlı arama paleti (AppLayout'ta bir kez). Yalnız Ctrl+K / ⌘K ile açılıp kapanır; tek tuşlu kısayollar kaldırıldı. */
export default function CommandCenter() {
  const [open, setOpen] = useState(false);
  const [initial, setInitial] = useState('');

  useEffect(() => {
    const onOpen = (e) => { setInitial(e.detail?.q || ''); setOpen(true); };
    window.addEventListener('palet:ac', onOpen);
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setInitial(''); setOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('palet:ac', onOpen);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return <Palette open={open} initial={initial} onClose={() => setOpen(false)} />;
}
