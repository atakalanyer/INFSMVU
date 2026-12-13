import { client, check, summary, URL_, KEY } from './env.mjs';
const sb = client();
const count = async (t, cols = '*') => { const r = await sb.from(t).select(cols, { count: 'exact' }).limit(1); return { n: r.data?.length ?? 0, err: r.error?.message, code: r.error?.code }; };
for (const t of ['messages', 'conversations', 'notifications', 'push_subscriptions', 'app_settings', 'notification_prefs', 'user_blocks', 'reports', 'event_checkins', 'project_applications', 'post_saves', 'story_views', 'club_members']) {
  const r = await count(t);
  check(`anon cannot read ${t}`, r.n === 0, r.err ? `denied: ${r.err.slice(0, 60)}` : 'empty result (RLS)');
}
for (const col of ['email', 'phone']) {
  const r = await sb.from('profiles').select(col).limit(1);
  check(`anon cannot read profiles.${col} (column grant)`, !!r.error || (r.data || []).length === 0, r.error ? r.error.message.slice(0, 70) : `rows=${r.data.length}`);
}
const pub = await sb.from('profiles').select('id,name,faculty').limit(3);
check('anon profile select of public columns', !pub.error, pub.error ? pub.error.message : `rows visible to anon: ${pub.data.length}`);
const star = await sb.from('profiles').select('*').limit(1);
check('anon select(*) on profiles does not leak email/phone', !star.error ? !('email' in (star.data?.[0] || {})) && !('phone' in (star.data?.[0] || {})) : true, star.error ? 'select(*) denied' : 'columns: ' + Object.keys(star.data?.[0] || {}).length);
// anon writes
let r = await sb.from('posts').insert({ author_id: '00000000-0000-0000-0000-000000000000', body: 'x' });
check('anon cannot insert posts', !!r.error, r.error?.message.slice(0, 60));
r = await sb.from('follows').insert({ follower_id: '00000000-0000-0000-0000-000000000000', following_id: '00000000-0000-0000-0000-000000000001' });
check('anon cannot insert follows', !!r.error, r.error?.message.slice(0, 60));
r = await sb.rpc('is_admin');
check('anon is_admin() is false/denied', !!r.error || r.data === false, r.error ? r.error.message.slice(0, 60) : String(r.data));
r = await sb.rpc('admin_stats');
check('anon cannot call admin_stats', !!r.error, r.error?.message.slice(0, 60));
r = await sb.rpc('fsm_benim');
check('anon cannot call fsm_benim', !!r.error || !r.data, r.error?.message.slice(0, 60));
r = await sb.rpc('notify', { target: '00000000-0000-0000-0000-000000000000', actor: null, ntype: 'x', ntitle: 'x', nbody: 'x', nlink: '/' });
check('anon cannot call notify() (revoked)', !!r.error, r.error?.message.slice(0, 60));
r = await sb.rpc('register_push_token', { p_token: 'ExponentPushToken[x]', p_platform: 'android' });
check('register_push_token rejects anon (or not deployed yet)', !!r.error, r.error?.message.slice(0, 80));
r = await sb.from('device_push_tokens').select('id').limit(1);
console.log('INFO  device_push_tokens table:', r.error ? `not present/denied (${r.error.code})` : 'present');
// storage
const bucketsPublic = ['avatars', 'covers', 'media', 'posts'];
for (const b of bucketsPublic) { const u = await sb.storage.from(b).upload(`anon-probe/${Date.now()}.txt`, new Blob(['x'], { type: 'image/png' }), { contentType: 'image/png' }); check(`anon cannot upload to ${b}`, !!u.error, u.error?.message.slice(0, 60)); }
for (const b of ['cvs', 'msgfiles', 'feedback']) { const l = await sb.storage.from(b).list('', { limit: 1 }); check(`anon cannot list private bucket ${b}`, !!l.error || (l.data || []).length === 0, l.error?.message.slice(0, 60) || 'empty'); }
const dl = await fetch(`${URL_}/storage/v1/object/public/cvs/x/y.pdf`); check('private bucket cvs not publicly readable', dl.status >= 400, `HTTP ${dl.status}`);
summary();
