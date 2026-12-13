declare const require: any;
declare const __dirname: string;
const mockState: { result: any } = { result: { data: null, error: { message: 'boom' } } };
const mockChain = (): any => {
  const b: any = new Proxy(() => {}, {
    get: (_t, p) => {
      if (p === 'then') return (res: any, rej: any) => Promise.resolve(mockState.result).then(res, rej);
      return () => b;
    },
  });
  return b;
};
jest.mock('../src/lib/supabase', () => ({ supabase: { from: () => mockChain(), rpc: () => mockChain() }, publicUrl: (b: string, p: string) => `https://x/${b}/${p}` }));
jest.mock('../src/lib/upload', () => ({ putFile: jest.fn(), removePostFiles: jest.fn(), resizeJpeg: jest.fn(), uploadPostImage: jest.fn(), uploadPostVideo: jest.fn() }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-video', () => ({ createVideoPlayer: jest.fn() }));

import { SECTIONS, computeBadges, entryRow, fetchEntries, fetchSocial, fetchTagged, hostOf, isLongBio, safeUrl, shortBio, validateEntry } from '../src/lib/profileExtras';
import { highlightDiff } from '../src/lib/stories';
import { toUser } from '../src/lib/mappers';

const fs = require('fs');
const path = require('path');
const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const sec = (k: string) => SECTIONS.find((s) => s.kind === k)!;

describe('highlight editing', () => {
  it('adds new stories, removes dropped ones, and never duplicates', () => {
    expect(highlightDiff(['a', 'b'], ['b', 'c'], null)).toEqual({ add: ['c'], remove: ['a'], coverStoryId: 'b' });
    expect(highlightDiff(['a'], ['a'], 'a')).toEqual({ add: [], remove: [], coverStoryId: 'a' });
  });
  it('keeps a chosen cover only while that story is still in the highlight', () => {
    expect(highlightDiff(['a', 'b'], ['a', 'b'], 'b').coverStoryId).toBe('b');
    expect(highlightDiff(['a', 'b'], ['a'], 'b').coverStoryId).toBe('a'); // cover removed -> first story, like the web
    expect(highlightDiff([], [], null).coverStoryId).toBeNull();
  });
  it('edit screen saves via updateHighlight on the existing id (no duplicate create) and offers delete + cover + remove + add', () => {
    const src = read('app/highlight/edit.tsx');
    expect(src).toMatch(/if \(hl\) await updateHighlight\(hl\.id/);
    expect(src).toMatch(/else await createHighlight/);
    expect(src).toMatch(/deleteHighlight\(hl!\.id\)/);
    expect(src).toMatch(/Kapak yap/); expect(src).toMatch(/Hikâyeyi çıkar/); expect(src).toMatch(/Hikâyeyi ekle/);
  });
});

describe('story audio lifecycle', () => {
  it('the viewer stops audio and pauses on blur (not only on unmount) and resumes on focus', () => {
    const src = read('app/story/[id].tsx');
    expect(src).toMatch(/useFocusEffect\(useCallback\(\(\) => \{[\s\S]*?playPreview\([\s\S]*?return \(\) => \{ stopPreview\(\); setPaused\(true\); \};/);
    expect(src).toMatch(/useEffect\(\(\) => \(\) => stopPreview\(\), \[\]\)/);
  });
  it('shares ONE player: toggling/playing never creates a second instance and stop pauses it', () => {
    jest.resetModules();
    const players: any[] = [];
    jest.doMock('expo-video', () => ({ createVideoPlayer: () => { const p = { play: jest.fn(), pause: jest.fn(), replace: jest.fn(), loop: false }; players.push(p); return p; } }));
    const mp = require('../src/lib/musicPlayer');
    const seen: (string | null)[] = [];
    const un = mp.subscribePlaying(() => seen.push(mp.playingKey()));
    mp.playPreview('s1', 'https://a/1.m4a');
    mp.playPreview('s1', 'https://a/1.m4a'); // idempotent: no restart
    expect(players).toHaveLength(1); expect(players[0].play).toHaveBeenCalledTimes(1);
    mp.playPreview('s2', 'https://a/2.m4a'); // switching reuses the same player
    expect(players).toHaveLength(1); expect(players[0].replace).toHaveBeenCalledWith('https://a/2.m4a');
    mp.stopPreview();
    expect(players[0].pause).toHaveBeenCalled(); expect(mp.playingKey()).toBeNull();
    mp.playPreview('s1', 'https://a/1.m4a'); // resumes after returning
    expect(mp.playingKey()).toBe('s1'); expect(players).toHaveLength(1);
    un();
    expect(seen).toEqual(['s1', 's2', null, 's1']);
  });
});

describe('profile data helpers', () => {
  it('validates entries like the web form', () => {
    const ok = { title: 'Stajyer', start: '2024-06', end: '2024-09', current: false, url: '' };
    expect(validateEntry(sec('experience'), ok)).toBe('');
    expect(validateEntry(sec('experience'), { ...ok, title: ' ' })).toMatch(/gerekli/);
    expect(validateEntry(sec('experience'), { ...ok, start: '2024-13' })).toMatch(/YYYY-AA/);
    expect(validateEntry(sec('experience'), { ...ok, end: '2024-01' })).toMatch(/Bitiş/);
    expect(validateEntry(sec('experience'), { ...ok, end: '2024-01', current: true })).toBe('');
    expect(validateEntry(sec('certificate'), { ...ok, url: 'javascript:alert(1)' })).toMatch(/https/);
  });
  it('builds the profile_entries row with the same columns/rules as the web', () => {
    const f = { title: ' Dev ', org: ' ACME ', location: 'İst', start: '2024-06', end: '2025-01', current: true, description: ' x ', url: 'https://u.com' };
    expect(entryRow('u1', sec('experience'), f)).toEqual({ user_id: 'u1', kind: 'experience', title: 'Dev', org: 'ACME', location: 'İst', start_date: '2024-06-01', end_date: null, is_current: true, description: 'x', url: null });
    expect(entryRow('u1', sec('language'), { ...f, org: 'İleri' })).toMatchObject({ kind: 'language', location: null, description: null, start_date: '2024-06-01', is_current: false });
  });
  it('derives badges from data only', () => {
    expect(computeBadges({ owned: 0, joined: 0, likes: 0, checkins: 0 })).toEqual([]);
    expect(computeBadges({ founder: 'Kurucu Üye', owned: 3, joined: 1, likes: 10, checkins: 5 }).map((b) => b.id)).toEqual(['founder', 'owner', 'builder', 'team', 'popular', 'attendee', 'regular']);
  });
  it('bio / link helpers', () => {
    expect(isLongBio('x'.repeat(221))).toBe(true); expect(isLongBio('a\nb\nc\nd\ne')).toBe(true); expect(isLongBio('kısa')).toBe(false);
    expect(shortBio('x'.repeat(300)).length).toBe(221);
    expect(hostOf('https://www.example.com/a')).toBe('example.com'); expect(safeUrl('example.com')).toBe('https://example.com'); expect(safeUrl('http://a.b')).toBe('http://a.b');
  });
  it('a profile row with missing/null fields maps without throwing', () => {
    const u = toUser({ id: 'u', name: null, role: null, skills: null, interests: null, avatar_url: null, cover_url: null, bio: null });
    expect(u).toBeTruthy(); expect(u!.skills).toEqual([]); expect(u!.avatar).toBe(''); expect(u!.cover).toBe('');
  });
});

describe('profile loading degrades gracefully (missing tables/columns/RLS must never crash the screen)', () => {
  it('every optional query failing yields empty data, not an exception', async () => {
    mockState.result = { data: null, error: { message: 'relation does not exist' } };
    expect(await fetchEntries('u')).toEqual([]);
    const r = await fetchSocial('p', 'me', false);
    expect(r.social).toMatchObject({ followsMe: false, location: '', website: '', founder: null, club: null, storyAuthor: false });
    expect(r.social.mutual).toEqual({ ids: [], total: 0 }); expect(r.social.checkins).toEqual([]);
    expect(await fetchTagged('me', 'p')).toEqual({ posts: [], profiles: [] });
  });
  it('maps real rows (location/website, founder title, checkins, story ring)', async () => {
    mockState.result = { data: [{ id: 's1', event_id: 'e', title: 'T', location: 'İstanbul', website: 'https://w.com', events: { title: 'Etkinlik', event_date: '2026-01-01' }, follower_id: 'x' }], error: null };
    const r = await fetchSocial('p', 'me', true);
    expect(r.social.checkins).toEqual([{ eventId: 'e', title: 'Etkinlik', date: '2026-01-01' }]);
    expect(r.social.storyAuthor).toBe(true);
  });
  it('no hook sits after an early return in the profile files (the earlier crash)', () => {
    for (const f of ['src/components/ProfileView.tsx', 'src/components/ProfileAbout.tsx']) {
      const lines: string[] = read(f).split('\n'); let first = -1; const bad: number[] = [];
      lines.forEach((l, i) => {
        if (/^(export )?(default )?function /.test(l)) first = -1;
        if (first < 0 && /^ {2}if \(.*\) return\b/.test(l)) first = i;
        else if (first >= 0 && /^ {2}(const \[.*\] = use(State|Ref)|use(Effect|Callback|Memo|FocusEffect)\()/.test(l)) bad.push(i + 1);
      });
      expect(bad).toEqual([]);
    }
  });
});
