// Builds src/i18n/web-dict.json: Turkish text -> { en, ar } from the web app's own translation files
// (frontend/src/i18n/{tr,en,ar,serverText}.js), so the mobile app reuses exactly the same wording as the web app.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = path.resolve('..', 'frontend', 'src', 'i18n');
const load = async (f) => (await import(pathToFileURL(path.join(dir, f)).href)).default;
const [tr, en, ar] = await Promise.all([load('tr.js'), load('en.js'), load('ar.js')]);
const out = {};
for (const [k, v] of Object.entries(tr)) {
  if (typeof v !== 'string' || !v.trim() || v.includes('<')) continue;
  const e = en[k];
  const a = ar[k];
  if (typeof e === 'string' && e !== v) (out[v] ||= {}).en = e;
  if (typeof a === 'string' && a !== v) (out[v] ||= {}).ar = a;
}
// serverText.js: Turkish server messages -> [en, ar]
// names.js: fixed names stored in Turkish in the database (faculties, departments, campuses, project types...) -> [en, ar]
const q = "'((?:[^'\\\\]|\\\\.)*)'";
const re = new RegExp(`${q}\\s*:\\s*\\[\\s*${q}\\s*,\\s*${q}\\s*\\]`, 'g');
const un = (s) => s.replace(/\\'/g, "'");
for (const file of ['serverText.js', 'names.js']) {
  const text = fs.readFileSync(path.join(dir, file), 'utf8');
  for (const m of text.matchAll(re)) {
    const key = un(m[1]);
    (out[key] ||= {}).en = un(m[2]);
    out[key].ar = un(m[3]);
  }
}
// skills.js: skill tags stored in Turkish (the project/profile skill picker) -> [en, ar]. Never overrides an existing UI string.
const { SKILLS } = await import(pathToFileURL(path.join(dir, 'skills.js')).href);
for (const [k, v] of Object.entries(SKILLS)) { if (!out[k]) out[k] = { en: v[0], ar: v[1] }; }
fs.mkdirSync('src/i18n', { recursive: true });
fs.writeFileSync('src/i18n/web-dict.json', JSON.stringify(out));
console.log('entries', Object.keys(out).length);
