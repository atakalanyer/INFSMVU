import fs from 'node:fs';
const src = fs.readFileSync(process.argv[2], 'utf8');
const tr = fs.readFileSync(process.argv[3], 'utf8');
const names = {};
for (const m of tr.matchAll(/'cal\.([^']+)':\s*'((?:[^'\\]|\\.)*)'/g)) names[m[1]] = m[2].replace(/\\'/g, "'");
const ev = (arr) => [...src.matchAll(new RegExp(`\\{ id: '([^']+)', start: '([^']+)', end: '([^']+)', get title\\(\\) \\{ return t\\('cal\\.([^']+)'\\); \\}(?:, icon: '([^']+)')?(?:, tone: '([^']+)')?`, 'g'))];
const all = ev();
const term = all.filter((m) => !['cumhuriyet','ataturk','yilbasi','ramazan','23nisan','1mayis','kurban','19mayis'].includes(m[1]));
const spec = all.filter((m) => ['cumhuriyet','ataturk','yilbasi','ramazan','23nisan','1mayis','kurban','19mayis'].includes(m[1]));
const q = (s) => JSON.stringify(s);
const specTone = {};
for (const m of src.matchAll(/id: '([^']+)', start[^}]*tone: '([^']+)'/g)) specTone[m[1]] = m[2];
const out = `// GENERATED from frontend/src/config/academicCalendar.js (scripts/gen-calendar.mjs). Update the web file, then regenerate.
export type CalItem = { id: string; start: string; end: string; title: string; icon?: string; tone?: string };
export const TERM_EVENTS: CalItem[] = [
${term.map((m) => `  { id: ${q(m[1])}, start: ${q(m[2])}, end: ${q(m[3])}, title: ${q(names[m[4]])}${m[5] ? `, icon: ${q(m[5])}` : ''}${m[6] ? `, tone: ${q(m[6])}` : ''} },`).join('\n')}
];
export const SPECIAL_DAYS: CalItem[] = [
${spec.map((m) => `  { id: ${q(m[1])}, start: ${q(m[2])}, end: ${q(m[3])}, title: ${q(names[m[4]])}, tone: ${q(specTone[m[1]] || m[6] || 'celebrate')} },`).join('\n')}
];
`;
fs.writeFileSync(process.argv[4], out);
console.log(term.length, spec.length);
