/** Feed redesign, project-form skill parity, academic calendar, content filter, admin/feedback/chat wiring and accent palettes. */
declare const require: any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
import { SKILL_TREE, DEPT_SKILLS } from '../src/lib/skillTree';
import { ALL_SKILLS, PROJECT_RULES, canonicalSkill, locateDepartment, pathsOfSkill, roleSkillGroups } from '../src/lib/skills';
import { greetingKey, specialDay, termNotice, todayTR, firstName, fmtRange } from '../src/lib/academicCalendar';
import { SPECIAL_DAYS, TERM_EVENTS } from '../src/lib/calendarData';
import { inappropriateMsg, isInappropriate } from '../src/lib/contentFilter';
import { ACCENTS, applyScheme, colors } from '../src/theme';

const root = path.resolve(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const web = (f: string) => fs.readFileSync(path.resolve(root, '..', 'frontend', 'src', f), 'utf8');
const webExists = fs.existsSync(path.resolve(root, '..', 'frontend', 'src', 'services', 'skillTree.js'));
const maybe = webExists ? it : it.skip;

describe('skill tree (project form) matches the web data', () => {
  it('has the same 10 categories and 600+ skills, no empty department lists leaking', () => {
    expect(SKILL_TREE.length).toBe(10);
    expect(SKILL_TREE[SKILL_TREE.length - 1].id).toBe('genel');
    expect(ALL_SKILLS.length).toBeGreaterThan(600);
    expect(Object.keys(DEPT_SKILLS).length).toBeGreaterThan(30);
  });
  it('locates the user department and prefers it for role skills', () => {
    const loc = locateDepartment('Bilgisayar Mühendisliği');
    expect(loc).toEqual({ categoryId: 'muh', groupId: 'muh:Bilgisayar Mühendisliği' });
    expect(roleSkillGroups('Bilgisayar Mühendisliği')[0].label).toContain('Bilgisayar Mühendisliği');
    expect(locateDepartment('Yok')).toBeNull();
  });
  it('canonicalises skill spelling and reports where a skill lives', () => {
    expect(canonicalSkill('python')).toBe('Python');
    expect(canonicalSkill('olmayan yetenek')).toBeNull();
    expect(pathsOfSkill('Python')[0]).toContain('›');
  });
  it('uses the web limits (ek-13 rules)', () => {
    expect(PROJECT_RULES).toMatchObject({ titleMax: 110, summaryMax: 220, descriptionMin: 40, descriptionMax: 1200, goalMin: 10, goalMax: 200, roleMax: 50, techMax: 10 });
  });
  maybe('web source still defines the same limits and caps', () => {
    const w = web('pages/NewProjectPage.jsx');
    expect(w).toContain('titleMax: 110, summaryMax: 220, descriptionMin: 40, descriptionMax: 1200');
    expect(w).toContain('MAX_TAGS = 5'); expect(w).toContain('MAX_ROLES = 5');
  });
  it('project form saves tags/skills/roles in the web payload shape and gates edits to the owner', () => {
    const f = read('app/project/new.tsx');
    expect(f).toContain('SkillPicker'); expect(f).toContain('RoleSkillSelect');
    expect(f).toContain('technologies: technologies.length ? technologies : tags');
    expect(f).toContain('skills: [r.skill]');
    expect(f).toContain("p.ownerId !== user.id");
    expect(f).toMatch(/PROJECT_MAX_TAGS/);
    // hooks must all sit above the early returns
    const lines = f.split('\n'); let seenReturn = false; const bad: number[] = [];
    lines.forEach((l: string, i: number) => { if (/^ {2}if \(state/.test(l)) seenReturn = true; else if (seenReturn && /^ {2}(const \[.*\] = use|use(Effect|Memo|Callback)\()/.test(l)) bad.push(i + 1); });
    expect(bad).toEqual([]);
  });
});

describe('academic calendar (real data, same rules as web)', () => {
  it('Istanbul date + greeting buckets', () => {
    expect(todayTR(new Date('2026-12-13T09:00:00Z'))).toBe('2026-12-13');
    expect(greetingKey(new Date('2026-12-13T02:00:00Z'))).toBe('Günaydın, {ad}'); // 05:00 Istanbul
    expect(greetingKey(new Date('2026-12-13T10:00:00Z'))).toBe('İyi günler, {ad}');
    expect(greetingKey(new Date('2026-12-13T17:00:00Z'))).toBe('İyi akşamlar, {ad}');
    expect(greetingKey(new Date('2026-12-13T23:30:00Z'))).toBe('İyi geceler, {ad}'); // 02:30 Istanbul
    expect(firstName('Dr. Ata Yılmaz')).toBe('Ata');
  });
  it('shows the running final-exam period (matches the reference screenshot)', () => {
    const n = termNotice(new Date('2026-12-13T09:00:00Z'))!;
    expect(n.id).toBe('guz-final'); expect(n.state).toBe('now'); expect(n.title).toBe('Güz dönemi final sınavları');
    expect(n.text).toBe('14 gün sürecek');
    expect(fmtRange(n.start, n.end)).toContain('–');
  });
  it('countdown within 21 days, nothing beyond, special days win', () => {
    expect(termNotice(new Date('2026-09-10T09:00:00Z'))?.state).toBe('soon');
    expect(termNotice(new Date('2026-07-01T09:00:00Z'))).toBeNull();
    expect(specialDay(new Date('2026-10-29T09:00:00Z'))?.id).toBe('cumhuriyet');
    expect(specialDay(new Date('2026-12-13T09:00:00Z'))).toBeNull();
  });
  maybe('calendar data equals the web file (ids and dates)', () => {
    const w = web('config/academicCalendar.js');
    for (const e of [...TERM_EVENTS, ...SPECIAL_DAYS]) expect(w).toContain(`id: '${e.id}', start: '${e.start}', end: '${e.end}'`);
    expect((w.match(/start: '/g) || []).length).toBe(TERM_EVENTS.length + SPECIAL_DAYS.length);
  });
});

describe('content filter port', () => {
  it('flags profanity/+18, passes normal text', () => {
    expect(isInappropriate('bu bir porno')).toBe(true);
    expect(isInappropriate('+18 içerik')).toBe(true);
    expect(isInappropriate('Merhaba, proje için takım arıyorum')).toBe(false);
    expect(isInappropriate('')).toBe(false);
    expect(inappropriateMsg()).toContain('uygunsuz');
  });
});

describe('feed redesign wiring', () => {
  const feed = read('app/(tabs)/index.tsx');
  const hdr = read('src/components/FeedHeader.tsx');
  it('order is hero → composer → existing content', () => {
    const a = feed.indexOf('<FeedHero />'), b = feed.indexOf('<FeedComposer />'), c = feed.indexOf('<StoriesBar />');
    expect(a).toBeGreaterThan(-1); expect(a).toBeLessThan(b); expect(b).toBeLessThan(c);
  });
  it('composer buttons open the existing flows; shortcuts open existing screens', () => {
    for (const r of ["/post/new?tur=foto", "/post/new?tur=video", "/post/new?tur=proje", "/post/new?tur=anket", "/project/new"]) expect(hdr).toContain(r);
    for (const r of ["'/vitrin'", "'/campus'", "'/(tabs)/events'", "'/(tabs)/events?mode=clubs'"]) expect(hdr).toContain(r);
    for (const f of ['app/vitrin.tsx', 'app/campus.tsx', 'app/(tabs)/events.tsx']) expect(fs.existsSync(path.join(root, f))).toBe(true);
    expect(read('app/_layout.tsx')).toContain('name="vitrin"'); expect(read('app/_layout.tsx')).toContain('name="campus"');
    expect(read('app/(tabs)/events.tsx')).toContain("params.mode === 'clubs'");
    expect(read('app/post/new.tsx')).toContain("tur === 'anket'");
  });
  it('announcement card uses the calendar (no hard-coded dates) and can be hidden for today', () => {
    expect(hdr).toContain('termNotice(now)'); expect(hdr).not.toMatch(/Güz dönemi final|12 Aralık/);
    expect(hdr).toContain('AsyncStorage.setItem(key');
  });
  it('feed keeps posts and adds projects + the web tabs, saved and following lazily loaded', () => {
    for (const id of ["'all'", "'following'", "'posts'", "'projects'", "'clubs'", "'saved'"]) expect(feed).toContain(id);
    expect(feed).toContain('P.fetchProjects'); expect(feed).toContain('myFollowingIds'); expect(feed).toContain('fetchSaved');
  });
});

describe('admin / feedback / chat / team chat parity wiring', () => {
  it('admin has the 7 web tabs and uses admin-only endpoints', () => {
    const a = read('app/admin.tsx');
    for (const id of ["'ozet'", "'sikayet'", "'kulup'", "'geri'", "'proje'", "'kisi'", "'giris'"]) expect(a).toContain(id);
    const lib = read('src/lib/adminTools.ts');
    for (const s of ['fsm_gb_yanitla', 'fsm_engelli', 'giris_kayitlari', '/auth/kisi-engelle', 'fsm_admin_kisiler']) expect(lib).toContain(s);
    expect(a).toContain('isAdmin');
  });
  it('feedback: required rating, min length, content filter, 3 images, server route with RPC fallback, anonymous images blocked', () => {
    const f = read('app/feedback.tsx'); const m = read('src/lib/feedback.ts');
    expect(f).toContain('Lütfen yıldızla bir puan ver.'); expect(f).toContain('isInappropriate(text)'); expect(f).toContain('useState(true)');
    expect(m).toContain('FEEDBACK_MAX_IMAGES = 3'); expect(m).toContain('/api/eposta-bildirim'); expect(m).toContain("rpc('fsm_gb_gonder'");
    expect(m).toContain('Anonim gönderide görseller');
  });
  it('chat: reactions + reply + unsend + block/report; team chat only for owner/members', () => {
    const c = read('app/chat/[id].tsx'); const m = read('src/lib/messages.ts');
    for (const s of ['setReaction', 'subscribeReactions', 'replyTo', 'reportUser', 'unblockUser', 'QUICK_REACTIONS']) expect(c).toContain(s);
    expect(m).toContain("from('message_reactions')");
    expect(read('app/project/[id].tsx')).toContain('project.team.some((m) => m.userId === user.id)');
    expect(read('src/components/TeamChat.tsx')).toContain("from('project_chat_messages')");
  });
});

describe('accent palettes (web vurgu)', () => {
  it('has the five web accents and restores the default brand colour', () => {
    expect(ACCENTS.map((a) => a.id)).toEqual(['bordo', 'lacivert', 'zumrut', 'mor', 'gunbatimi']);
    applyScheme('light'); const base = colors.primary;
    applyScheme('light', 'lacivert'); expect(colors.primary).toBe('#1d4ed8');
    applyScheme('dark', 'mor'); expect(colors.primary).toBe('#a678f2'); expect(colors.bg).toBe('#0a1020');
    applyScheme('light'); expect(colors.primary).toBe(base);
  });
});
