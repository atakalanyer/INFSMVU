const mockCalls: any[] = [];
let mockSelectResult: any = { data: null, error: null };
let mockUpdateResult: any = { data: null, error: null };
const mockBuilder = (table: string) => {
  const b: any = { table, ops: [] as any[] };
  for (const m of ['select', 'eq', 'in', 'order', 'limit', 'insert', 'update', 'upsert', 'delete']) b[m] = (...a: any[]) => { b.ops.push([m, ...a]); return b; };
  const done = () => { mockCalls.push(b); return b.ops.some((o: any[]) => o[0] === 'update') ? mockUpdateResult : mockSelectResult; };
  b.maybeSingle = () => Promise.resolve(done());
  b.single = () => Promise.resolve(done());
  b.then = (res: any, rej: any) => Promise.resolve(done()).then(res, rej);
  return b;
};
jest.mock('../src/lib/supabase', () => ({ supabase: { from: (t: string) => mockBuilder(t), rpc: jest.fn() }, publicUrl: (b: string, p: string) => `https://x.supabase.co/storage/v1/object/public/${b}/${p}` }));
const mockRemove = jest.fn();
jest.mock('../src/lib/upload', () => ({
  putFile: jest.fn(), removePostFiles: (...a: any[]) => mockRemove(...a), resizeJpeg: jest.fn(),
  uploadPostImage: jest.fn(async () => ({ path: 'u/new.jpg', w: 800, h: 600 })), uploadPostVideo: jest.fn(async () => 'u/new.mp4'),
}));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

import { cleanMusic, fromRow, toTrack } from '../src/lib/music';
import { cleanOverlays, packOverlays, usesNewKinds } from '../src/lib/storyFx';
import { updatePost } from '../src/lib/social';
import { createHighlight, updateHighlight } from '../src/lib/stories';

const OK = 'https://audio-ssl.itunes.apple.com/x/y.m4a';
beforeEach(() => { mockCalls.length = 0; mockRemove.mockClear(); });

describe('music (same rules as the web utils/music.js and the DB check)', () => {
  it('accepts only https apple/itunes/mzstatic preview urls', () => {
    expect(cleanMusic({ title: 'A', artist: 'B', preview: OK })?.preview_url).toBe(OK);
    expect(cleanMusic({ title: 'A', preview_url: 'http://itunes.apple.com/a.m4a' })).toBeNull();
    expect(cleanMusic({ title: 'A', preview_url: 'https://evil.example.com/a.m4a' })).toBeNull();
    expect(cleanMusic(null)).toBeNull();
    expect(cleanMusic('x')).toBeNull();
  });
  it('round-trips between DB row and view model', () => {
    const row = cleanMusic({ title: 'Şımarık', artist: 'Tarkan', preview: OK, artwork: 'https://is1-ssl.mzstatic.com/a/100x100bb.jpg' });
    expect(fromRow(row)).toEqual({ title: 'Şımarık', artist: 'Tarkan', preview: OK, artwork: 'https://is1-ssl.mzstatic.com/a/100x100bb.jpg' });
  });
  it('maps iTunes results and drops entries without a valid preview', () => {
    expect(toTrack({ trackId: 1, trackName: 'T', artistName: 'A', previewUrl: OK, artworkUrl100: 'https://is1-ssl.mzstatic.com/a/100x100bb.jpg' })?.artwork).toContain('300x300');
    expect(toTrack({ trackId: 2, trackName: 'T', previewUrl: 'https://x.com/a.m4a' })).toBeNull();
  });
});

describe('story overlays (same limits as ek-33/ek-34)', () => {
  it('cleans unknown kinds, clamps numbers and strips local ids when packing', () => {
    const packed = packOverlays([
      { k: 'text', text: 'Merhaba', x: 120, y: -5, rot: 400, color: 'red', size: 99 },
      { k: 'bogus' }, { k: 'poll', q: 'Q', a: '', b: 'B' }, { k: 'location', text: '<b>Haliç</b>', variant: 'white', lat: 41, lng: 28 },
    ]);
    expect(packed).toHaveLength(2); // empty poll dropped, unknown kind dropped
    expect(packed[0]).toMatchObject({ k: 'text', x: 100, y: 0, rot: 180, color: '#ffffff', size: 16 });
    expect(packed[0].id).toBeUndefined();
    expect(packed[1]).toEqual(expect.objectContaining({ k: 'location', text: 'bHaliç/b' }));
    expect(JSON.stringify(packed[1])).not.toMatch(/lat|lng/); // coordinates are never stored
  });
  it('limits to 20 overlays and detects the ek-33 kinds', () => {
    expect(cleanOverlays(Array.from({ length: 30 }, () => ({ k: 'emoji', e: '🔥' })))).toHaveLength(20);
    expect(usesNewKinds([{ k: 'poll' }])).toBe(true);
    expect(usesNewKinds([{ k: 'text' }])).toBe(false);
  });
});

describe('updatePost mirrors the web updatePost', () => {
  it('only sends changed fields, converts null to remove, and deletes files no longer used', async () => {
    mockSelectResult = { data: { image_paths: ['u/a.jpg', 'u/b.jpg'], video_path: null, poster_path: null }, error: null };
    mockUpdateResult = { data: { image_paths: ['u/b.jpg', 'u/new.jpg'], video_path: null, poster_path: null }, error: null };
    await updatePost('u', 'p1', {
      body: ' Merhaba ', music: null, poll: null, projectId: null, tagged: ['x', 'x', 'y'], pinned: true,
      media: [{ path: 'u/b.jpg', w: 1, h: 2, alt: 'kedi' }, { uri: 'file://n.jpg', width: 1, height: 1, alt: 'yeni' }],
    });
    const upd = mockCalls.find((c) => c.ops.some((o: any[]) => o[0] === 'update'));
    const row = upd.ops.find((o: any[]) => o[0] === 'update')[1];
    expect(row).toMatchObject({ body: 'Merhaba', music: null, poll: null, project_id: null, tagged: ['x', 'y'], image_paths: ['u/b.jpg', 'u/new.jpg'] });
    expect(row.media_meta).toEqual([{ w: 1, h: 2, alt: 'kedi' }, { w: 800, h: 600, alt: 'yeni' }]);
    expect(row.pinned_at).toEqual(expect.any(String));
    expect(row).not.toHaveProperty('comments_off'); // untouched fields are not sent
    expect(mockRemove).toHaveBeenCalledWith(['u/a.jpg']);
  });
  it('removes newly uploaded files when the save fails', async () => {
    mockSelectResult = { data: { image_paths: [], video_path: null, poster_path: null }, error: null };
    mockUpdateResult = { data: null, error: { message: 'boom' } };
    await expect(updatePost('u', 'p1', { media: [{ uri: 'file://n.jpg', width: 1, height: 1 }] })).rejects.toThrow();
    expect(mockRemove).toHaveBeenCalledWith(['u/new.jpg']);
  });
});

describe('highlights', () => {
  it('creates with the last story as default cover and trims the title to 30 chars', async () => {
    mockSelectResult = { data: { id: 'h1' }, error: null };
    const id = await createHighlight('me', ' ' + 'x'.repeat(40), ['s1', 's2']);
    expect(id).toBe('h1');
    const ins = mockCalls[0].ops.find((o: any[]) => o[0] === 'insert')[1];
    expect(ins).toEqual({ owner_id: 'me', title: 'x'.repeat(30), cover_story_id: 's2' });
    const items = mockCalls[1].ops.find((o: any[]) => o[0] === 'insert')[1];
    expect(items).toEqual([{ highlight_id: 'h1', story_id: 's1' }, { highlight_id: 'h1', story_id: 's2' }]);
  });
  it('add upserts ignoring duplicates, remove deletes only the given stories', async () => {
    mockSelectResult = { data: null, error: null };
    await updateHighlight('h1', { add: ['s3'], remove: ['s1'] });
    const ops = mockCalls.flatMap((c) => c.ops);
    expect(ops.find((o: any[]) => o[0] === 'upsert')[2]).toEqual({ onConflict: 'highlight_id,story_id', ignoreDuplicates: true });
    expect(ops.find((o: any[]) => o[0] === 'in')).toEqual(['in', 'story_id', ['s1']]);
  });
});
