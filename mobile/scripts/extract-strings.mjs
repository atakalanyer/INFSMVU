import fs from 'node:fs';
import path from 'node:path';
const dict = JSON.parse(fs.readFileSync('src/i18n/web-dict.json', 'utf8'));
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!['node_modules', '__tests__', 'i18n'].includes(f.name)) walk(p); } else if (/\.tsx?$/.test(f.name)) files.push(p); } })('app');
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (f.name !== 'i18n') walk(p); } else if (/\.tsx?$/.test(f.name)) files.push(p); } })('src');
const found = new Map();
const rx = /(['"`])((?:(?!\1)[^\\\n])*?)\1|>([^<>{}\n]+)</g;
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(rx)) {
    const t = (m[2] ?? m[3] ?? '').trim();
    if (t.length < 2 || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(t) || /^[a-z][\w./-]*$/.test(t) || /^[#@/.]|^\w+:\/\//.test(t) || /[{}=;]/.test(t) && !t.includes('${')) continue;
    if (!/[ÇĞİÖŞÜçğıöşü ]/.test(t) && !/^[A-ZÇĞİÖŞÜ]/.test(t)) continue;
    found.set(t, (found.get(t) || 0) + 1);
  }
}
const miss = [...found.keys()].filter((t) => !dict[t]);
console.log('literals', found.size, 'in web dict', found.size - miss.length, 'missing', miss.length);
fs.writeFileSync(process.argv[2] || 'missing.json', JSON.stringify(miss, null, 1));
