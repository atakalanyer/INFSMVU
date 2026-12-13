import fs from 'node:fs';

// Removes duplicate keys from src/i18n/extras.ts (TS rejects duplicate object keys). Keeps the first occurrence.
const f = 'src/i18n/extras.ts';
const seen = new Set();
const BS = String.fromCharCode(92);
const re = new RegExp("^  '((?:[^'" + BS + BS + "]|" + BS + BS + ".)*)':");
const out = fs.readFileSync(f, 'utf8').split('\n').filter((l) => {
  const m = l.match(re);
  if (!m) return true;
  if (seen.has(m[1])) return false;
  seen.add(m[1]);
  return true;
}).join('\n');
fs.writeFileSync(f, out);
console.log('keys', seen.size);
