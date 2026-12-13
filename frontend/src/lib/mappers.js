import { locale, t } from '../i18n';
/** Veritabanı satırlarını arayüzün beklediği şekle çevirir. */

/**
 * Herkese açık profil kolonları. E-posta ve telefon BURADA YOK: başkalarına gösterilmez (ek-21 kolon yetkisi).
 * Kişi kendi e-posta/telefonunu fsm_benim() ile alır (AuthContext). `select('*')` KULLANMA: ek-21 sonrası reddedilir.
 */
export const PROFILE_COLUMNS =
  'id,name,role,faculty,department,year,headline,bio,avatar_url,cover_url,skills,interests,github,linkedin,created_at';

export function toUser(r) {
  if (!r) return null;
  return {
    id: r.id,
    email: r.email || '',
    name: r.name || t('user.fallbackName'),
    role: r.role || 'student',
    faculty: r.faculty || '',
    department: r.department || '',
    year: r.year || '',
    headline: r.headline || '',
    bio: r.bio || '',
    avatar: r.avatar_url || '',
    cover: r.cover_url || '',
    skills: r.skills || [],
    interests: r.interests || [],
    links: { github: r.github || '', linkedin: r.linkedin || '' },
    phone: r.phone || '',
    createdAt: r.created_at,
  };
}

export const PLACEHOLDER_USER = (id) => ({
  id, email: '', name: t('user.fallbackName'), role: 'student', faculty: '', department: '', year: '', headline: '',
  bio: '', avatar: '', cover: '', skills: [], interests: [], links: { github: '', linkedin: '' }, phone: '', placeholder: true,
});

/** Kullanıcı yamasını (arayüz alanları) sütun adlarına çevirir. */
export function userPatchToRow(patch) {
  const m = {};
  const map = {
    name: 'name', faculty: 'faculty', department: 'department', year: 'year', headline: 'headline', bio: 'bio',
    avatar: 'avatar_url', cover: 'cover_url', skills: 'skills', interests: 'interests', phone: 'phone',
  };
  Object.entries(map).forEach(([k, col]) => {
    if (k in patch) m[col] = patch[k] === '' && ['avatar_url', 'cover_url'].includes(col) ? null : patch[k];
  });
  if (patch.links) {
    if ('github' in patch.links) m.github = patch.links.github || null;
    if ('linkedin' in patch.links) m.linkedin = patch.links.linkedin || null;
  }
  return m;
}

export const PROJECT_SELECT = '*, team:project_team(user_id,role)';

export function toProject(r) {
  return {
    id: r.id,
    title: r.title,
    summary: r.summary,
    description: r.description,
    goal: r.goal || '',
    type: r.type,
    status: r.status,
    ownerId: r.owner_id,
    advisorId: null,
    department: r.department || '',
    image: r.image_url || '',
    accent: r.accent?.length ? r.accent : ['#1a2a44', '#9b1c31'],
    tags: r.tags || [],
    technologies: r.technologies || [],
    lookingFor: Array.isArray(r.looking_for) ? r.looking_for : [],
    team: (r.team || []).map((t) => ({ userId: t.user_id, role: t.role || '' /* boşsa arayüz "Takım üyesi" yazar */ })),
    deliverables: r.deliverables || [],
    createdAt: r.created_at,
    likes: r.like_count || 0,
    commentCount: r.comment_count || 0,
    comments: [],
  };
}

export function toComment(r) {
  return { id: r.id, projectId: r.project_id, userId: r.user_id, text: r.body, createdAt: r.created_at };
}

export function toClub(r) {
  if (!r) return null;
  return {
    id: r.id, ownerId: r.owner_id, name: r.name, tagline: r.tagline || '', description: r.description || '',
    category: r.category || '', logo: r.logo_url || '', cover: r.cover_url || '', instagram: r.instagram || '',
    website: r.website || '', contactEmail: r.contact_email || '', verified: Boolean(r.verified), createdAt: r.created_at,
    memberCount: r.member_count ?? undefined,
  };
}

export function formatEventDate(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function toEvent(r, club) {
  const c = club || r.club || null;
  return {
    id: r.id,
    clubId: r.club_id,
    ownerId: r.owner_id,
    club: c?.name || '',
    title: r.title,
    category: r.category || '',
    campus: r.campus || '',
    location: r.location || '',
    dateISO: String(r.event_date).slice(0, 10),
    date: formatEventDate(r.event_date),
    timeStart: r.time_start || '',
    timeEnd: r.time_end || '',
    time: r.time_start ? (r.time_end ? `${r.time_start} - ${r.time_end}` : r.time_start) : '',
    spots: r.spots || 0,
    registered: r.registered_count || 0,
    description: r.description || '',
    image: r.image_url || '',
    badge: '',
    createdAt: r.created_at,
  };
}

export function toAnnouncement(r) {
  return {
    id: r.id, clubId: r.club_id, authorId: r.author_id, title: r.title, body: r.body, createdAt: r.created_at,
  };
}
