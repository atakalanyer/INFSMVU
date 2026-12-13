import { isClubRep } from '../../utils/roles';
import { isAdminEmail } from '../../utils/validators';
import { OGRENCI_ALANI_ACIK } from '../../config/features';

/**
 * Menü bilgi mimarisi (bkz. docs/TASARIM-KARARI.md §4). Etiketler i18n anahtarıdır.
 * Aynı liste: sol menü (masaüstü/tablet), telefon çekmecesi ve hızlı arama.
 * - "Benim alanım / Öğrenci Alanım" yalnız OGRENCI_ALANI_ACIK = true iken görünür (config/features.js).
 * - "Kulübüm" bölümü YALNIZ kulüp temsilcisine görünür (rota da ClubRepRoute ile korunur, yetki veritabanında da var).
 */
export function getNavGroups(user, isAdmin = false, { clubId = null } = {}) {
  if (isAdminEmail(user?.email)) return [{ id: 'yonetim', items: [{ to: '/yonetim', label: 'nav.admin', icon: 'shield' }] }];
  const rep = isClubRep(user);
  return [
    {
      id: 'ana',
      items: [
        { to: '/', label: 'nav.feed', icon: 'home', end: true },
        { to: '/kesfet', label: 'nav.explore', icon: 'compass' },
        { to: '/mesajlar', label: 'nav.messages', icon: 'comment', badge: 'messages' },
      ],
    },
    ...(OGRENCI_ALANI_ACIK ? [{
      id: 'alan',
      label: 'nav.group.mine',
      items: [
        { to: '/alan', label: 'nav.studentArea', icon: 'notebook', tour: 'alan' },
      ],
    }] : []),
    ...(rep ? [{
      id: 'kulup',
      label: 'nav.group.club',
      rep: true,
      items: [
        ...(clubId ? [{ to: `/kulup/${clubId}`, label: 'nav.club.page', icon: 'eye', rep: true }] : []),
        { to: '/kulup-paneli?sekme=tanitim', label: 'nav.club.edit', icon: 'building', rep: true, tour: 'kulubum' },
        { to: '/kulup-paneli?sekme=duyurular', label: 'nav.club.announce', icon: 'megaphone', rep: true },
        { to: '/kulup-paneli?sekme=etkinlikler', label: 'nav.club.events', icon: 'calendar', rep: true },
        { to: '/kulup-paneli?sekme=uyeler', label: 'nav.club.members', icon: 'users', rep: true },
      ],
    }] : []),
    {
      id: 'kampus',
      label: 'nav.group.campus',
      items: [
        { to: '/etkinlikler', label: 'nav.events', icon: 'calendar' },
        { to: '/kulupler', label: 'nav.clubs', icon: 'users', tour: 'kulupler' },
        { to: '/kampus', label: 'nav.campus', icon: 'landmark' },
        { to: '/vitrin', label: 'nav.showcase', icon: 'sparkles' },
      ],
    },
    {
      id: 'hesap',
      label: 'nav.group.account',
      items: [
        { to: '/profil', label: 'nav.profile', icon: 'user' },
        { to: '/ayarlar', label: 'nav.settings', icon: 'settings', tour: 'ayarlar' },
        { to: '/geri-bildirim', label: 'nav.feedback', icon: 'feedback' },
        ...(isAdmin ? [{ to: '/yonetim', label: 'nav.admin', icon: 'shield' }] : []),
      ],
    },
  ];
}

/** Düz liste (hızlı arama vb. için). */
export function getNavItems(user, isAdmin = false, opts) {
  return getNavGroups(user, isAdmin, opts).flatMap((g) => g.items);
}

/**
 * NavLink yalnız yolu karşılaştırır; "?sekme=…" içeren öğelerde sekme de eşleşmeli.
 * Sekme yoksa (ör. /kulup-paneli) ilk sekme (tanitim) etkin sayılır.
 */
export function navItemActive(item, isActive, search) {
  if (!isActive) return false;
  const q = item.to.split('?')[1];
  if (!q) return true;
  const want = new URLSearchParams(q).get('sekme');
  const cur = new URLSearchParams(search || '').get('sekme') || 'tanitim';
  return want === cur;
}
