import { publicUrl } from './supabase';
import { Music, fromRow } from './music';

/** Public profile columns. E-mail/phone are intentionally absent (column-level grants, ek-21). Never select('*') on profiles. */
export const PROFILE_COLUMNS =
  'id,name,role,faculty,department,year,headline,bio,avatar_url,cover_url,skills,interests,github,linkedin,created_at';

export type User = {
  id: string; email: string; name: string; role: string; faculty: string; department: string; year: string;
  headline: string; bio: string; avatar: string; cover: string; skills: string[]; interests: string[];
  github: string; linkedin: string; phone: string; createdAt?: string; isAdmin?: boolean; placeholder?: boolean;
  prefs?: { aramadaGizle: boolean; iletisimAcik: boolean; tercihler: Record<string, any>; welcomeDone?: string | null; ready?: boolean };
};

export function toUser(r: any): User | null {
  if (!r) return null;
  return {
    id: r.id, email: r.email || '', name: r.name || 'Kullanıcı', role: r.role || 'student', faculty: r.faculty || '',
    department: r.department || '', year: r.year || '', headline: r.headline || '', bio: r.bio || '',
    avatar: r.avatar_url || '', cover: r.cover_url || '', skills: r.skills || [], interests: r.interests || [],
    github: r.github || '', linkedin: r.linkedin || '', phone: r.phone || '', createdAt: r.created_at,
  };
}
export const placeholderUser = (id: string): User => ({
  id, email: '', name: 'Kullanıcı', role: 'student', faculty: '', department: '', year: '', headline: '', bio: '',
  avatar: '', cover: '', skills: [], interests: [], github: '', linkedin: '', phone: '', placeholder: true,
});

export const PROJECT_SELECT = '*, team:project_team(user_id,role)';
export type Project = {
  id: string; title: string; summary: string; description: string; goal: string; type: string; status: string; ownerId: string;
  department: string; image: string; accent: string[]; tags: string[]; technologies: string[]; lookingFor: any[];
  team: { userId: string; role: string }[]; deliverables: string[]; createdAt: string; likes: number; commentCount: number;
};
export const toProject = (r: any): Project => ({
  id: r.id, title: r.title, summary: r.summary, description: r.description, goal: r.goal || '', type: r.type, status: r.status,
  ownerId: r.owner_id, department: r.department || '', image: r.image_url || '',
  accent: r.accent?.length ? r.accent : ['#1a2a44', '#9b1c31'], tags: r.tags || [], technologies: r.technologies || [],
  lookingFor: Array.isArray(r.looking_for) ? r.looking_for : [],
  team: (r.team || []).map((t: any) => ({ userId: t.user_id, role: t.role || '' })),
  deliverables: r.deliverables || [], createdAt: r.created_at, likes: r.like_count || 0, commentCount: r.comment_count || 0,
});

export type Club = {
  id: string; ownerId: string; name: string; tagline: string; description: string; category: string; logo: string; cover: string;
  instagram: string; website: string; contactEmail: string; verified: boolean;
};
export const toClub = (r: any): Club => ({
  id: r.id, ownerId: r.owner_id, name: r.name, tagline: r.tagline || '', description: r.description || '', category: r.category || '',
  logo: r.logo_url || '', cover: r.cover_url || '', instagram: r.instagram || '', website: r.website || '',
  contactEmail: r.contact_email || '', verified: Boolean(r.verified),
});

export type EventItem = {
  id: string; clubId: string; ownerId: string; title: string; category: string; campus: string; location: string; dateISO: string;
  timeStart: string; timeEnd: string; spots: number; registered: number; description: string; image: string;
};
export const toEvent = (r: any): EventItem => ({
  id: r.id, clubId: r.club_id, ownerId: r.owner_id, title: r.title, category: r.category || '', campus: r.campus || '',
  location: r.location || '', dateISO: String(r.event_date).slice(0, 10), timeStart: r.time_start || '', timeEnd: r.time_end || '',
  spots: r.spots || 0, registered: r.registered_count || 0, description: r.description || '', image: r.image_url || '',
});

export type Post = {
  id: string; ownerId: string; body: string; images: string[]; video: string; poster: string; projectId: string | null;
  poll: { q: string; options: string[] } | null; location: string; tagged: string[]; pinned: boolean; commentsOff: boolean;
  hideLikes: boolean; edited: boolean; music: Music | null; media: { path: string; src: string; w: number; h: number; alt: string }[]; likes: number; commentCount: number; createdAt: string; mediaPaths: string[];
};
export const postMediaUrl = (p?: string | null) => (p ? publicUrl('posts', p) : '');
export const toPost = (r: any): Post => {
  const paths: string[] = r.image_paths || [];
  const meta: any[] = Array.isArray(r.media_meta) ? r.media_meta : [];
  return {
    id: r.id, ownerId: r.author_id, body: r.body || '', images: paths.map(postMediaUrl), video: postMediaUrl(r.video_path),
    poster: postMediaUrl(r.poster_path), projectId: r.project_id || null,
    poll: r.poll && Array.isArray(r.poll.options) ? { q: String(r.poll.q || ''), options: r.poll.options.map(String) } : null,
    location: r.location || '', tagged: Array.isArray(r.tagged) ? r.tagged : [], pinned: Boolean(r.pinned_at),
    commentsOff: Boolean(r.comments_off), hideLikes: Boolean(r.hide_likes), edited: Boolean(r.edited_at),
    likes: r.like_count || 0, commentCount: r.comment_count || 0, createdAt: r.created_at,
    music: fromRow(r.music),
    media: paths.map((p, i) => ({ path: p, src: postMediaUrl(p), w: Number(meta[i]?.w) || 0, h: Number(meta[i]?.h) || 0, alt: typeof meta[i]?.alt === 'string' ? meta[i].alt : '' })),
    mediaPaths: [...paths, r.video_path, r.poster_path].filter(Boolean),
  };
};

export function formatDate(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
export function timeAgo(iso?: string): string {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'şimdi';
  if (s < 3600) return `${Math.floor(s / 60)} dk`;
  if (s < 86400) return `${Math.floor(s / 3600)} sa`;
  if (s < 604800) return `${Math.floor(s / 86400)} g`;
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
export const unique = <T,>(a: (T | null | undefined)[]): T[] => [...new Set(a.filter(Boolean) as T[])];
