import { SKILL_TREE } from './skillTree';

export { SKILL_TREE };
export const PROJECT_MAX_TAGS = 5;
export const PROJECT_MAX_ROLES = 5;
/** Same limits as the web (NewProjectPage.jsx / ek-13 triggers). */
export const PROJECT_RULES = { titleMax: 110, summaryMax: 220, descriptionMin: 40, descriptionMax: 1200, goalMin: 10, goalMax: 200, roleMax: 50, techMax: 10 };

/** Every distinct skill in the tree (same pool as the web search). */
export const ALL_SKILLS: string[] = [...new Set(SKILL_TREE.flatMap((c) => c.groups.flatMap((g) => g.skills)))];
const norm = (x: string) => x.toLocaleLowerCase('tr');
const byLower = new Map(ALL_SKILLS.map((x) => [norm(x), x]));
/** Canonical spelling of a skill ignoring case, or null. */
export const canonicalSkill = (name: string): string | null => byLower.get(norm(name)) || null;

/** Category + group ids containing the user's department (null when unknown). */
export function locateDepartment(department = ''): { categoryId: string; groupId: string } | null {
  for (const c of SKILL_TREE) {
    const g = c.groups.find((x) => x.department === department);
    if (g) return { categoryId: c.id, groupId: g.id };
  }
  return null;
}
/** "Category › Department" paths where a skill appears. */
export function pathsOfSkill(skill: string): string[] {
  const out: string[] = [];
  SKILL_TREE.forEach((c) => c.groups.forEach((g) => { if (g.skills.includes(skill)) out.push(`${c.label} › ${g.label}`); }));
  return out;
}

/** Role-skill option groups: the user's department first, then everything else (web roleSkillGroups). */
export function roleSkillGroups(department?: string): { id: string; label: string; skills: string[] }[] {
  const all = SKILL_TREE.flatMap((c) => c.groups.filter((g) => g.skills.length).map((g) => ({
    id: g.id, dept: g.department, label: c.id === 'genel' ? 'Genel & Ortak Yetenekler' : `${c.label} › ${g.label}`, skills: g.skills,
  })));
  const mine = all.filter((g) => g.dept && g.dept === department);
  return [...mine, ...all.filter((g) => !mine.includes(g))].map(({ id, label, skills }) => ({ id, label, skills }));
}
