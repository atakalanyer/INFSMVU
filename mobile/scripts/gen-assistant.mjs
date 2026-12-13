// Generates src/lib/assistantEngine.ts (verbatim port of the web local engine) and src/lib/assistantGuide.ts (site-guide FAQ)
// from frontend/src. Run: node scripts/gen-assistant.mjs   (re-run when the web files change)
import fs from 'node:fs';
const W = '../frontend/src/';
const engine = fs.readFileSync(W + 'utils/assistantEngine.js', 'utf8');
const mock = fs.readFileSync(W + 'services/mockData.js', 'utf8');
const ast = fs.readFileSync(W + 'components/assistant/Assistant.jsx', 'utf8');
const tr = fs.readFileSync(W + 'i18n/tr.js', 'utf8');

// 1) engine: SKILLS from the web's SKILL_CATEGORIES
const cats = mock.slice(mock.indexOf('export const SKILL_CATEGORIES'), mock.indexOf('export const SKILLS'));
const skills = [...new Set([...cats.matchAll(/skills:\s*\[([\s\S]*?)\]/g)].flatMap((m) => [...m[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => x[1].replace(/\\'/g, "'"))))];
let eng = engine.replace("import { SKILLS } from '../services/mockData';", `const SKILLS: string[] = ${JSON.stringify(skills)};`);
eng = '// @ts-nocheck\n// GENERATED from frontend/src/utils/assistantEngine.js by scripts/gen-assistant.mjs — verbatim logic port (untyped on purpose).\n' + eng;
fs.writeFileSync('src/lib/assistantEngine.ts', eng);

// 2) guide: Turkish texts for ast.* keys
const text = {};
for (const m of tr.matchAll(/'(ast\.[^']+)':\s*'((?:[^'\\]|\\.)*)'/g)) text[m[1]] = m[2].replace(/\\'/g, "'").replace(/\\n/g, '\n');
for (const k of ['common.copy', 'common.copied']) { const m = tr.match(new RegExp(`'${k}':\\s*'((?:[^'\\\\]|\\\\.)*)'`)); if (m) text[k] = m[1]; }
const faqSrc = ast.slice(ast.indexOf('const FAQ = ['), ast.indexOf('const readChat'));
// keep only the "Öğrenci Alanı kapalı" branch of the conditional spread
const rules = [];
const re = /\{ re: (\/(?:\\\/|[^\n])*?\/), k: '(ast\.[^']+)'((?:, [a-z]+: [^,}]+)*) \}/g;
for (const m of faqSrc.matchAll(re)) {
  if (['ast.faq.docs', 'ast.faq.notebook', 'ast.faq.files'].includes(m[2])) continue;
  const to = m[3].match(/to: '([^']+)'/)?.[1];
  const menu = /menu: true/.test(m[3]); const short = /short: true/.test(m[3]);
  rules.push(`  { re: ${m[1]}, k: ${JSON.stringify(m[2])}${to ? `, to: ${JSON.stringify(to)}` : ''}${menu ? ', menu: true' : ''}${short ? ', short: true' : ''} },`);
}
const menu = [...ast.matchAll(/const MENU = \[([^\]]+)\]/g)][0][1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
const out = `// GENERATED from frontend/src/components/assistant/Assistant.jsx (+ tr.js) by scripts/gen-assistant.mjs. Offline site guide used when the AI service is unreachable.
export const AST_TEXT: Record<string, string> = ${JSON.stringify(text, null, 1)};
export const AST_MENU: string[] = ${JSON.stringify(menu)};
export type FaqRule = { re: RegExp; k: string; to?: string; menu?: boolean; short?: boolean };
export const AST_FAQ: FaqRule[] = [
${rules.join('\n')}
];
`;
fs.writeFileSync('src/lib/assistantGuide.ts', out);
console.log('skills', skills.length, 'faq', rules.length, 'texts', Object.keys(text).length);
