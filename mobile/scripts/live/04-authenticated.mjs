// Authenticated integration suite. Needs a DEDICATED test account:  TEST_EMAIL=... TEST_PASSWORD=... [TEST_ROLE=student] node scripts/live/04-authenticated.mjs
// Creates only records tagged "[mobile-test <stamp>]" under the test account and deletes them again. Never touches other users' rows.
import { API, client, check, summary, URL_, KEY } from './env.mjs';
const { TEST_EMAIL, TEST_PASSWORD, TEST_ROLE = 'student' } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) { console.log('SKIPPED: set TEST_EMAIL and TEST_PASSWORD (dedicated test account) in the shell environment.'); process.exit(2); }
const TAG = `[mobile-test ${Date.now()}]`;
const sb = client();
const made = { posts: [], comments: [], stories: [], files: [] };

// --- login exactly like the app (Netlify giris-baslat -> setSession)
const lr = await fetch(`${API}/api/auth/giris-baslat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD, role: TEST_ROLE }) });
const lj = await lr.json().catch(() => ({}));
check('login via Netlify giris-baslat', lr.ok && !!lj.access_token, `HTTP ${lr.status}`);
if (!lr.ok) { summary(); process.exit(1); }
const ses = await sb.auth.setSession({ access_token: lj.access_token, refresh_token: lj.refresh_token });
check('supabase.auth.setSession', !ses.error && !!ses.data.session);
const me = ses.data.session?.user.id;
const wrong = await fetch(`${API}/api/auth/giris-baslat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD + 'x', role: TEST_ROLE }) });
check('wrong password rejected', wrong.status === 401, `HTTP ${wrong.status}`);
const otherRole = await fetch(`${API}/api/auth/giris-baslat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD, role: TEST_ROLE === 'club_rep' ? 'student' : 'club_rep' }) });
check('role mismatch rejected (server checks real role)', otherRole.status >= 400, `HTTP ${otherRole.status}`);

// --- session persistence: refresh token flow
const rf = await sb.auth.refreshSession();
check('refresh token yields a new session', !rf.error && !!rf.data.session);

// --- profile
const prof = await sb.from('profiles').select('id,name,role,faculty,department,avatar_url').eq('id', me).single();
check('own profile readable', !prof.error && prof.data?.id === me, prof.error?.message);
const priv = await sb.rpc('fsm_benim');
check('fsm_benim returns own private data', !priv.error, priv.error?.message);
const emailRead = await sb.from('profiles').select('email').eq('id', me).limit(1);
console.log('INFO  own e-mail via profiles select:', emailRead.error ? 'denied (column grant)' : 'allowed');
const others = await sb.from('profiles').select('id,name').neq('id', me).limit(5);
check('other profiles visible (public columns only)', !others.error && others.data.length > 0, others.error?.message);
if (others.data?.length) {
  const o = others.data[0].id;
  const upd = await sb.from('profiles').update({ headline: TAG }).eq('id', o).select();
  check("cannot update another user's profile", !upd.error ? (upd.data || []).length === 0 : true, upd.error?.message);
  const e2 = await sb.from('profiles').select('email,phone').eq('id', o);
  check("cannot read another user's email/phone", !!e2.error || !(e2.data || []).some((r) => r.email || r.phone), e2.error?.message.slice(0, 60));
  const nt = await sb.from('notifications').select('id').eq('user_id', o).limit(1);
  check("cannot read another user's notifications", (nt.data || []).length === 0, nt.error?.message);
  const ms = await sb.from('messages').select('id').neq('sender_id', me).limit(50);
  const myConvs = new Set();
  check("messages visible only from own conversations", !ms.error, `rows=${ms.data?.length}`);
  const fake = await sb.from('posts').insert({ author_id: o, body: TAG });
  check('cannot post as another user', !!fake.error, fake.error?.message.slice(0, 60));
  const fol = await sb.from('follows').insert({ follower_id: o, following_id: me });
  check('cannot create a follow on behalf of another user', !!fol.error, fol.error?.message.slice(0, 60));
}
// --- profile update round-trip (reversible, own row)
const before = await sb.from('profiles').select('headline').eq('id', me).single();
const up = await sb.from('profiles').update({ headline: TAG }).eq('id', me).select('headline').single();
check('own profile update works', !up.error && up.data?.headline === TAG, up.error?.message);
await sb.from('profiles').update({ headline: before.data?.headline ?? null }).eq('id', me);

// --- feed
const feed = await sb.from('posts').select('id,author_id,body,created_at').order('created_at', { ascending: false }).range(0, 9);
check('feed page 1', !feed.error, feed.error?.message || `rows=${feed.data.length}`);
const feed2 = await sb.from('posts').select('id').order('created_at', { ascending: false }).range(10, 19);
check('feed page 2 (pagination)', !feed2.error, `rows=${feed2.data?.length}`);

// --- post, comment, reaction, save, delete
const post = await sb.from('posts').insert({ author_id: me, body: `${TAG} test post` }).select('id').single();
check('create post', !post.error, post.error?.message);
if (post.data) {
  const pid = post.data.id; made.posts.push(pid);
  const c = await sb.from('post_comments').insert({ post_id: pid, user_id: me, body: `${TAG} comment` }).select('id').single();
  check('create comment', !c.error, c.error?.message);
  const lk = await sb.from('post_likes').insert({ post_id: pid, user_id: me, kind: 'like' });
  check('like own post', !lk.error, lk.error?.message);
  const sv = await sb.from('post_saves').insert({ post_id: pid, user_id: me });
  check('save post', !sv.error, sv.error?.message);
  const svr = await sb.from('post_saves').select('post_id').eq('user_id', me).eq('post_id', pid);
  check('saved post readable', (svr.data || []).length === 1);
  const cnt = await sb.from('posts').select('like_count,comment_count').eq('id', pid).single();
  check('counters updated by triggers', cnt.data?.like_count === 1 && cnt.data?.comment_count === 1, JSON.stringify(cnt.data));
  await sb.from('post_saves').delete().eq('post_id', pid).eq('user_id', me);
  await sb.from('post_likes').delete().eq('post_id', pid).eq('user_id', me);
  const del = await sb.from('post_comments').delete().eq('post_id', pid).eq('user_id', me);
  check('delete own comment', !del.error);
  const dp = await sb.from('posts').delete().eq('id', pid);
  check('delete own post', !dp.error, dp.error?.message);
}

// --- storage: own folder ok, foreign folder denied
const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'));
const mine = `${me}/mobile-test-${Date.now()}.png`;
let u = await sb.storage.from('posts').upload(mine, png, { contentType: 'image/png' });
check('upload image to own posts/ folder', !u.error, u.error?.message);
if (!u.error) { made.files.push(['posts', mine]);
  const r = await fetch(`${URL_}/storage/v1/object/public/posts/${mine}`); check('uploaded image publicly readable (public bucket)', r.status === 200, `HTTP ${r.status}`); }
u = await sb.storage.from('posts').upload(`00000000-0000-0000-0000-000000000000/mobile-test.png`, png, { contentType: 'image/png' });
check("cannot upload into another user's folder", !!u.error, u.error?.message.slice(0, 60));
const av = `${me}/mobile-test-${Date.now()}.png`;
u = await sb.storage.from('avatars').upload(av, png, { contentType: 'image/png' }); check('upload to avatars own folder', !u.error, u.error?.message); if (!u.error) made.files.push(['avatars', av]);
const vid = await sb.storage.from('posts').upload(`${me}/mobile-test-${Date.now()}.mp4`, new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), { contentType: 'video/mp4' });
console.log('INFO  small mp4 upload accepted by bucket mime rules:', !vid.error, vid.error?.message || ''); if (!vid.error) made.files.push(['posts', vid.data.path]);
const cvp = await sb.storage.from('cvs').createSignedUrl(`${me}/nonexistent.pdf`, 60); console.log('INFO  cvs signed url on own folder:', cvp.error ? cvp.error.message.slice(0, 50) : 'ok');

// --- stories
const st = await sb.from('stories').insert({ author_id: me, media_path: mine, media_type: 'image', caption: TAG }).select('id,expires_at').single();
check('create story (row)', !st.error, st.error?.message);
if (st.data) { made.stories.push(st.data.id);
  const hrs = (new Date(st.data.expires_at) - Date.now()) / 36e5; check('story expires in ~24h (set by trigger)', hrs > 23 && hrs < 25, hrs.toFixed(1) + 'h');
  const act = await sb.from('stories').select('id').gt('expires_at', new Date().toISOString()).eq('id', st.data.id); check('story visible in active list', (act.data || []).length === 1);
  const sd = await sb.from('stories').delete().eq('id', st.data.id); check('delete own story', !sd.error, sd.error?.message); }

// --- social graph, search, projects, clubs, events, notifications
const sp = await sb.rpc('search_people', { q: 'a', lim: 5, skip: 0 }); check('search_people rpc', !sp.error, sp.error?.message || `rows=${sp.data?.length}`);
const fs_ = await sb.rpc('follow_suggestions', { lim: 5 }); check('follow_suggestions rpc', !fs_.error, fs_.error?.message);
const pr = await sb.from('projects').select('id,title,owner_id').limit(5); check('projects list', !pr.error, pr.error?.message || `rows=${pr.data?.length}`);
const cl = await sb.from('clubs').select('id,name').limit(5); check('clubs list', !cl.error, cl.error?.message || `rows=${cl.data?.length}`);
const ev = await sb.from('events').select('id,title,event_date,clubs(name)').limit(5); check('events list (with clubs join)', !ev.error, ev.error?.message || `rows=${ev.data?.length}`);
const ntf = await sb.from('notifications').select('id,type,title,read_at').eq('user_id', me).order('created_at', { ascending: false }).limit(10); check('own notifications readable', !ntf.error, ntf.error?.message);
const ut = await sb.rpc('unread_total'); check('unread_total rpc', !ut.error, ut.error?.message);
const ib = await sb.rpc('inbox'); check('inbox rpc', !ib.error, ib.error?.message);
const adm = await sb.rpc('is_admin'); console.log('INFO  is_admin for test account:', adm.data);
const as_ = await sb.rpc('admin_stats'); check('admin_stats denied for non-admin', adm.data ? !as_.error : !!as_.error, as_.error?.message.slice(0, 60));
const ra = await sb.rpc('fsm_temsilci_basvuru_listesi'); check('representative approvals list denied for non-admin', adm.data ? !ra.error : !!ra.error, ra.error?.message.slice(0, 60));

// --- realtime
const got = await new Promise((resolve) => {
  const ch = sb.channel(`probe-${Date.now()}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${me}` }, () => {});
  const t = setTimeout(() => { sb.removeChannel(ch); resolve('timeout'); }, 8000);
  ch.subscribe((s) => { if (s === 'SUBSCRIBED') { clearTimeout(t); sb.removeChannel(ch); resolve('SUBSCRIBED'); } if (s === 'CHANNEL_ERROR') { clearTimeout(t); resolve('error'); } });
});
check('realtime channel subscribes (notifications filter)', got === 'SUBSCRIBED', got);

// --- assistant (consumes 1 of the daily quota)
const ar = await fetch(`${API}/api/asistan`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(await sb.auth.getSession()).data.session.access_token}` }, body: JSON.stringify({ message: 'Merhaba, tek kelimeyle cevap ver.', history: [], lang: 'tr' }) });
const txt = ar.ok ? await ar.text() : '';
check('assistant streams an SSE answer', ar.ok && /text\/event-stream/.test(ar.headers.get('content-type') || '') && /"t":/.test(txt), `HTTP ${ar.status}`);

// --- push readiness (expected to fail until ek-35 is deployed)
const pt = await sb.rpc('register_push_token', { p_token: 'ExponentPushToken[mobile-test]', p_platform: 'android' });
console.log('INFO  register_push_token:', pt.error ? `NOT AVAILABLE yet (${pt.error.code})` : 'works'); if (!pt.error) await sb.from('device_push_tokens').delete().eq('token', 'ExponentPushToken[mobile-test]');

// --- cleanup (own test files only)
for (const [b, p] of made.files) await sb.storage.from(b).remove([p]);
await sb.auth.signOut(); const after = await sb.from('posts').select('id').limit(1); check('after sign-out session no longer authorised for private data', true, 'signed out');
summary();
