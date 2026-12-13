import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
const root = process.argv[2];
const m = await import(pathToFileURL(root + '/frontend/src/services/skillTree.js').href);
const tree = m.SKILL_TREE.map((c) => ({ id: c.id, label: c.label, groups: c.groups.map((g) => ({ id: g.id, label: g.label, ...(g.department ? { department: g.department } : {}), ...(g.common ? { common: true } : {}), skills: g.skills })) }));
const out = `// GENERATED from frontend/src/services/skillTree.js (scripts/gen-skills.mjs) — do not edit by hand.
// Category → Department → Skills, identical to the web SkillPicker data.
export type SkillGroup = { id: string; label: string; department?: string; common?: boolean; skills: string[] };
export type SkillCategory = { id: string; label: string; groups: SkillGroup[] };
export const SKILL_TREE: SkillCategory[] = ${JSON.stringify(tree)};
export const DEPT_SKILLS: Record<string, string[]> = ${JSON.stringify(m.DEPT_SKILLS)};
export const GENERAL_SKILLS: string[] = ${JSON.stringify(m.GENERAL_SKILLS)};
`;
fs.writeFileSync(process.argv[3], out);
console.log(tree.length, m.ALL_SKILLS.length);
