import { URL_, KEY, API, client, check, summary } from './env.mjs';
const sb = client();
let r = await fetch(`${URL_}/rest/v1/`, { headers: { apikey: KEY } }).catch((e) => ({ status: 0, e }));
check('Supabase REST reachable with anon key', r.status === 200, `HTTP ${r.status}`);
r = await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } }).catch(() => ({ status: 0 }));
check('Supabase Auth reachable', r.status === 200, `HTTP ${r.status}`);
if (r.status === 200) { const s = await r.json(); check('Auth settings: email signup flag readable', typeof s.external?.email === 'boolean', `email=${s.external?.email}, autoconfirm=${s.mailer_autoconfirm}`); }
const st = await sb.rpc('public_stats');
check('RPC public_stats (anon)', !st.error, st.error ? st.error.message : JSON.stringify(st.data).slice(0, 120));
r = await fetch(`${API}/api/asistan`).catch(() => ({ status: 0 }));
check('Netlify /api/asistan GET diagnostic', r.status === 200, `HTTP ${r.status}` + (r.status === 200 ? ` ${JSON.stringify(await r.json())}` : ''));
r = await fetch(`${API}/api/push/anahtar`).catch(() => ({ status: 0 }));
check('Netlify /api/push/anahtar (web push configured?)', r.status === 200 || r.status === 503, `HTTP ${r.status} (503 = VAPID not set)`);
r = await fetch(`${API}/api/auth/giris-baslat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nobody-test@example.invalid', password: 'x', role: 'student' }) }).catch(() => ({ status: 0 }));
check('Netlify giris-baslat rejects unknown user (4xx JSON)', r.status >= 400 && r.status < 500, `HTTP ${r.status}`);
r = await fetch(`${API}/api/auth/giris-baslat`).catch(() => ({ status: 0 }));
check('Netlify giris-baslat rejects GET', r.status === 405, `HTTP ${r.status}`);
summary();
