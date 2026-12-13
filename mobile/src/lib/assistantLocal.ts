import { Lang, getLang, guessLang, tIn } from '../i18n';
import { AST_FAQ, AST_MENU, AST_TEXT } from './assistantGuide';
import { respond } from './assistantEngine';
import { supabase } from './supabase';
import { PROFILE_COLUMNS, Project, User, toUser } from './mappers';

export type LocalLink = { to: string; label: string };
export type AstMsg = {
  role: 'user' | 'model'; text: string; local?: boolean; error?: boolean; links?: LocalLink[]; chips?: string[];
  people?: { user: User }[]; projects?: { project: Project }[]; events?: any[];
};

/** Site paths the guide texts mention (web routes) → this app's routes. Only these become tappable, like the web's SITE_PATHS. */
const ROUTES: Record<string, string> = {
  '/ayarlar': '/settings', '/ayarlar/gorunum': '/settings', '/ayarlar/dil': '/settings', '/ayarlar/bildirimler': '/settings',
  '/ayarlar/gizlilik': '/settings', '/ayarlar/hesap': '/settings', '/mesajlar': '/(tabs)/messages', '/kesfet': '/(tabs)/explore',
  '/etkinlikler': '/(tabs)/events', '/kulupler': '/(tabs)/events?mode=clubs', '/kampus': '/campus', '/vitrin': '/vitrin',
  '/profil': '/(tabs)/profile', '/gonderi-ekle': '/post/new', '/yeni-proje': '/project/new', '/kisiler': '/(tabs)/explore',
  '/geri-bildirim': '/feedback', '/kulup-paneli': '/club-panel', '/profil?duzenle=1': '/edit-profile', '/': '/(tabs)',
};
export const SITE_PATHS = Object.keys(ROUTES).filter((p) => !p.includes('?') && p !== '/');
export const appRoute = (webPath: string): string | null => ROUTES[webPath] || ROUTES[webPath.split('?')[0]] || null;

const fold = (s: string) => String(s || '').toLocaleLowerCase('tr-TR').replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' } as any)[c]);

let poolCache: { at: number; list: User[] } | null = null;
async function listPeople(): Promise<User[]> {
  if (poolCache && Date.now() - poolCache.at < 5 * 60_000) return poolCache.list;
  const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).order('created_at', { ascending: false }).limit(400);
  if (error) return poolCache?.list || [];
  const list = (data || []).map(toUser).filter((u): u is User => !!u);
  poolCache = { at: Date.now(), list };
  return list;
}

/** Offline site guide (web Assistant.local): FAQ first, then the people/project/event search engine, else a short menu. */
export async function localAnswer(q: string, ctx: { me: User; projects: Project[]; events: any[] }): Promise<AstMsg> {
  const fq = fold(q).trim();
  const ml: Lang = guessLang(q) || getLang();
  const tl = (k: string) => tIn(ml, AST_TEXT[k] || k);
  const menu = AST_MENU.map(tl);
  const f = AST_FAQ.find((x) => x.re.test(fq) && (!x.short || fq.split(/\s+/).length <= 5));
  if (f) return { role: 'model', local: true, text: tl(f.k), links: f.to && appRoute(f.to) ? [{ to: f.to, label: tl('ast.go') }] : undefined, chips: f.menu ? menu : undefined };
  const pool = await listPeople().catch(() => []);
  try {
    const r: any = respond(q, { pool, projects: ctx.projects, events: ctx.events, selfId: ctx.me.id, isClubRep: ctx.me.role === 'club_rep' });
    if (r.people?.length || r.projects?.length || r.events?.length) {
      return { role: 'model', local: true, text: ml === 'tr' ? r.text : tl('ast.localResults'), people: r.people, projects: r.projects, events: r.events, links: r.links };
    }
  } catch { /* fall back to the menu */ }
  return { role: 'model', local: true, text: tl('ast.faq.menu'), chips: menu };
}
