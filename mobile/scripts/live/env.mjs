import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const o = {};
for (const l of fs.readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/); if (m) o[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
}
export const URL_ = o.EXPO_PUBLIC_SUPABASE_URL, KEY = o.EXPO_PUBLIC_SUPABASE_ANON_KEY, API = o.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
export const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let n = 0, fail = 0;
export const check = (name, ok, info = '') => { n++; if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
export const summary = () => { console.log(`\n${n - fail}/${n} passed`); process.exitCode = fail ? 1 : 0; };
