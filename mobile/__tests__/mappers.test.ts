jest.mock('../src/lib/upload', () => ({}));
jest.mock('../src/lib/supabase', () => ({ supabase: {}, publicUrl: (b: string, p: string) => (p ? `https://cdn/${b}/${p}` : '') }));
import { formatDate, timeAgo, toEvent, toPost, toProject, toUser, unique } from '../src/lib/mappers';
import { errText } from '../src/lib/errors';
import { extractTags } from '../src/lib/social';
import { mapLink } from '../src/lib/misc';

describe('row mappers', () => {
  test('toUser never exposes e-mail unless given and maps columns', () => {
    const u = toUser({ id: '1', name: 'Elif Kaya', role: 'club_rep', avatar_url: 'a.png', skills: ['React'] })!;
    expect(u).toMatchObject({ id: '1', name: 'Elif Kaya', role: 'club_rep', avatar: 'a.png', email: '', skills: ['React'] });
    expect(toUser(null)).toBeNull();
  });
  test('toPost builds public media urls and flags', () => {
    const p = toPost({ id: 'p', author_id: 'u', image_paths: ['u/1.jpg'], video_path: null, like_count: 3, pinned_at: 'x', poll: { q: 'Q', options: ['a', 'b'] } });
    expect(p.images).toEqual(['https://cdn/posts/u/1.jpg']);
    expect(p.pinned).toBe(true);
    expect(p.poll).toEqual({ q: 'Q', options: ['a', 'b'] });
    expect(p.likes).toBe(3);
  });
  test('toProject / toEvent defaults', () => {
    const pr = toProject({ id: 'a', owner_id: 'o', title: 't', team: [{ user_id: 'x', role: null }] });
    expect(pr.accent).toEqual(['#1a2a44', '#9b1c31']);
    expect(pr.team).toEqual([{ userId: 'x', role: '' }]);
    expect(toEvent({ id: 'e', club_id: 'c', event_date: '2026-12-31T00:00:00Z', spots: null }).dateISO).toBe('2026-12-31');
  });
  test('date helpers', () => {
    expect(formatDate('2026-12-31')).toMatch(/2026/);
    expect(timeAgo(new Date().toISOString())).toBe('şimdi');
    expect(timeAgo(new Date(Date.now() - 3 * 3600e3).toISOString())).toBe('3 sa');
    expect(unique([1, 2, 2, null, undefined, 3])).toEqual([1, 2, 3]);
  });
});

describe('errText', () => {
  test('maps known failures to Turkish messages', () => {
    expect(errText({ message: 'new row violates row-level security policy' })).toBe('Bu işlem için yetkiniz yok.');
    expect(errText({ message: 'Network request failed' })).toMatch(/Bağlantı/);
    expect(errText({ message: 'JWT expired' })).toMatch(/süresi doldu/);
    expect(errText({ message: 'Başlık çok kısa' })).toBe('Başlık çok kısa');
    expect(errText(null, 'x')).toBe('x');
  });
});

describe('hashtags and notification deep links', () => {
  test('extractTags', () => { expect(extractTags('Merhaba #Hackathon ve (#teknofest) #a')).toEqual(['hackathon', 'teknofest']); });
  test('mapLink converts web paths to mobile routes', () => {
    expect(mapLink('/proje/123')).toBe('/project/123');
    expect(mapLink('/gonderi/9')).toBe('/post/9');
    expect(mapLink('/mesajlar/5')).toBe('/chat/5');
    expect(mapLink('/kulup/7')).toBe('/club/7');
    expect(mapLink('/etkinlikler')).toBe('/events');
    expect(mapLink(null)).toBeNull();
  });
});
