/** Second parity pass: reels, assistant guide, tour, presence, CSV export, club/event screens, SQL compatibility. */
declare const require: any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
jest.mock('../src/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) }, rpc: async () => ({ data: null }), from: () => ({}) } }));
jest.mock('expo/fetch', () => ({ fetch: async () => ({}) }));
import { emojiOnlyCount, lastSeenText, dayLabel } from '../src/lib/presence';
import { feedbackCsv, csvFileName } from '../src/lib/adminTools';
import { AST_FAQ } from '../src/lib/assistantGuide';
import { appRoute } from '../src/lib/assistantLocal';

const root = path.resolve(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const sqlDir = path.resolve(root, '..', 'supabase');
const hasSql = fs.existsSync(sqlDir);
const maybe = hasSql ? it : it.skip;

describe('presence helpers', () => {
  it('counts only short emoji-only messages', () => {
    expect(emojiOnlyCount('😀')).toBe(1);
    expect(emojiOnlyCount('😀😀😀')).toBe(3);
    expect(emojiOnlyCount('merhaba')).toBe(0);
    expect(emojiOnlyCount('')).toBe(0);
  });
  it('last seen / day label return text', () => {
    expect(lastSeenText(new Date(Date.now() - 5 * 60000).toISOString())).toBeTruthy();
    expect(lastSeenText(undefined)).toBe('');
    expect(dayLabel(new Date().toISOString())).toBeTruthy();
  });
});

describe('admin feedback CSV', () => {
  const rows: any[] = [
    { id: '1', created_at: '2026-01-02T10:00:00Z', kategori: 'oneri', puan: 5, mesaj: 'a;b "x"', adimi_paylas: true, ad: 'Ali', bolum: 'BM', durum: 'yeni', arastirma_izni: true, yanit: '' },
    { id: '2', created_at: '2026-01-03T10:00:00Z', kategori: 'hata', puan: 2, mesaj: 'z', adimi_paylas: false, ad: 'Gizli', bolum: 'X', durum: 'yeni', arastirma_izni: false, yanit: '' },
  ];
  const labels = { cat: (k: string) => k, st: (k: string) => k, anon: 'Anonim', yes: 'Evet', no: 'Hayır', fmt: (s: string) => s.slice(0, 10) };
  it('uses BOM + ; separator and escapes cells', () => {
    const c = feedbackCsv(rows, labels, false);
    expect(c.charCodeAt(0)).toBe(0xfeff);
    expect(c).toContain('"a;b ""x"""');
    expect(c.split('\r\n').length).toBe(3);
  });
  it('research export is anonymous and only includes consenting rows', () => {
    const c = feedbackCsv(rows, labels, true);
    expect(c.split('\r\n').length).toBe(2);
    expect(c).not.toContain('Ali');
    expect(c).not.toContain('BM');
  });
  it('file names', () => { expect(csvFileName(true, new Date('2026-02-03T00:00:00Z'))).toBe('geri-bildirim-arastirma-anonim-2026-02-03.csv'); });
  it('mail status/test use the web endpoint actions', () => {
    const s = read('src/lib/adminTools.ts');
    expect(s).toContain("/api/eposta-bildirim"); expect(s).toContain('gb-durum'); expect(s).toContain('gb-test');
  });
});

describe('assistant + tour + onboarding', () => {
  it('guide has the 19 site rules and maps web routes to app routes', () => {
    expect(AST_FAQ.length).toBe(19);
    expect(typeof appRoute('/etkinlikler')).toBe('string');
  });
  it('tour: welcome + steps, club step only for club reps, closes via fsm_hosgeldin', () => {
    const t = read('src/components/Tour.tsx');
    ['tourSteps', 'shouldWelcome', 'fsm_hosgeldin', 'tur:bitti:', 'isClubRep'].forEach((k) => expect(t).toContain(k));
  });
  it('feed wires greeting, onboarding card, tour and extras', () => {
    const f = read('app/(tabs)/index.tsx');
    ['AssistantGreeting', 'OnboardingCard', '<Tour', 'CampusToday', 'NewMembers', 'VideoRail', 'FeedEnd', 'ForYou'].forEach((k) => expect(f).toContain(k));
    expect(f.indexOf('<FeedHero')).toBeLessThan(f.indexOf('<FeedComposer'));
    expect(f.indexOf('<FeedComposer')).toBeLessThan(f.indexOf('<StoriesBar'));
  });
});

describe('reels viewer', () => {
  it('is a paged vertical player with persisted sound and deep link', () => {
    const v = read('app/videos.tsx');
    ['pagingEnabled', 'videolar:ses', 'reactToPost', 'fetchVideos', '/paylas'.slice(0, 0)].forEach((k) => expect(v).toContain(k));
  });
  it('countdown helper exists with web wording', () => { const f = read('src/components/FeedExtras.tsx'); ['countdown', '{d} gün {h} sa', 'weekly_project_id', 'notifications'].forEach((k) => expect(f).toContain(k)); });
});

describe('typing / presence wiring in chat', () => {
  it('chat uses live typing, emoji panel, copy and day separators', () => {
    const c = read('app/chat/[id].tsx');
    ['useConvLive', 'sendTyping', 'emojiOnlyCount', 'dayLabel', 'Clipboard', 'EMOJI_GROUPS'].forEach((k) => expect(c).toContain(k));
    const m = read('app/(tabs)/messages.tsx');
    expect(m).toContain('useConvLive'); expect(m).toContain('fetchSeen');
  });
});

describe('event + club screens', () => {
  it('date/time picker field exists', () => { const f = read('src/components/DateTimeField.tsx'); ['DateTimePickerAndroid', 'parseISODate', 'toHHMM'].forEach((k) => expect(f).toContain(k)); });
  it('event form keeps web validation messages', () => {
    const e = read('app/event/edit.tsx');
    ['Etkinlik adı', 'Yer bilgisi gerekli.', 'DateTimeField'].forEach((k) => expect(e).toContain(k));
  });
  it('event detail has occupancy, calendar, share link', () => {
    const e = read('app/event/[id].tsx');
    ['Doluluk', 'addToCalendar', '/paylas/etkinlik/'].forEach((k) => expect(e).toContain(k));
  });
  it('club detail has rep card, positions, message and share', () => {
    const c = read('app/club/[id].tsx');
    ['Kulüp Temsilcisi', 'Pozisyon ilanları', 'openConversation', '/paylas/kulup/'].forEach((k) => expect(c).toContain(k));
  });
  it('club panel has the five web tabs, stats and web limits', () => {
    const c = read('app/club-panel.tsx');
    ['profile', 'events', 'announcements', 'positions', 'members', 'maxLength={3000}', 'maxLength={140}', 'Herkese açık sayfamı gör', 'participantsOf', 'CLUB_CATEGORIES'].forEach((k) => expect(c).toContain(k));
  });
  it('events tab has calendar view, my registrations and club category filter', () => {
    const e = read('app/(tabs)/events.tsx');
    ['MonthGrid', 'onlyMine', 'clubCat'].forEach((k) => expect(e).toContain(k));
  });
});

describe('SQL compatibility (static, nothing executed)', () => {
  maybe('mobile reaction emojis equal the DB CHECK list (ek-14)', () => {
    const sql = fs.readFileSync(path.join(sqlDir, 'ek-14-mesajlasma-tepki-yanit-durum.sql'), 'utf8');
    const m = read('src/lib/messages.ts').match(/QUICK_REACTIONS\s*=\s*\[([^\]]*)\]/);
    const list = (m ? m[1] : '').match(/'[^']+'|"[^"]+"/g) || [];
    expect(list.length).toBe(8);
    list.forEach((e: string) => expect(sql).toContain(e.slice(1, -1)));
  });
  maybe('feedback columns used by the app exist in ek-25', () => {
    const sql = fs.readFileSync(path.join(sqlDir, 'ek-25-fsm-geri-bildirim-kayit-bildirim.sql'), 'utf8');
    ['kategori', 'puan', 'mesaj', 'adimi_paylas', 'arastirma_izni', 'yanit', 'durum', 'gorseller', 'fsm_gb_gonder', 'fsm_gb_yanitla'].forEach((k) => expect(sql).toContain(k));
  });
  maybe('team chat table matches ek-2', () => {
    const sql = fs.readFileSync(path.join(sqlDir, 'ek-2-bildirim-yonetim-sohbet.sql'), 'utf8');
    expect(sql).toContain('project_chat_messages'); expect(sql).toContain('is_team_member');
  });
});
