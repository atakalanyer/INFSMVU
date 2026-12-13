jest.mock('../src/lib/supabase', () => ({ supabase: {}, publicUrl: (b: string, p: string) => `https://x.supabase.co/storage/v1/object/public/${b}/${p}` }));
jest.mock('../src/lib/upload', () => ({ putFile: jest.fn(), removePostFiles: jest.fn(), resizeJpeg: jest.fn() }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
import { groupStories, toStory } from '../src/lib/stories';
import { parseSse } from '../src/lib/assistant';

const row = (id: string, author: string, at: string) => ({ id, author_id: author, media_type: 'image', media_path: `${author}/hikaye-${id}.jpg`, poster_path: null, caption: null, view_count: 0, created_at: at, expires_at: '2099-01-01T00:00:00Z' });

describe('stories', () => {
  it('maps a row to a story with a public storage url', () => {
    const s = toStory(row('1', 'a', '2026-01-01T10:00:00Z'));
    expect(s.src).toBe('https://x.supabase.co/storage/v1/object/public/posts/a/hikaye-1.jpg');
    expect(s.paths).toEqual(['a/hikaye-1.jpg']);
  });
  it('orders own group first, then unseen, then newest', () => {
    const st = [row('1', 'me', '2026-01-01T10:00:00Z'), row('2', 'b', '2026-01-01T11:00:00Z'), row('3', 'c', '2026-01-01T12:00:00Z'), row('4', 'd', '2026-01-01T09:00:00Z')].map(toStory);
    const g = groupStories(st, new Set(['3']), 'me');
    expect(g.map((x) => x.authorId)).toEqual(['me', 'b', 'd', 'c']);
    expect(g[3].allSeen).toBe(true);
  });
});

describe('assistant SSE parser', () => {
  it('parses complete events and keeps the partial rest', () => {
    const r = parseSse('data: {"t":"Mer"}\n\ndata: {"t":"haba"}\n\ndata: {"son":tr');
    expect(r.events).toEqual([{ t: 'Mer' }, { t: 'haba' }]);
    expect(r.rest).toBe('data: {"son":tr');
  });
  it('skips malformed and non-data lines', () => {
    const r = parseSse(': ping\n\ndata: not-json\n\ndata: {"son":true,"kalan":5}\n\n');
    expect(r.events).toEqual([{ son: true, kalan: 5 }]);
  });
});
