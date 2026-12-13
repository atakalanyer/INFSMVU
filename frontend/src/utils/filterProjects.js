import { FACULTIES, PROJECT_STATUSES } from '../services/mockData';

export const EMPTY_FILTERS = {
  query: '',
  skills: [],
  faculty: '',
  department: '',
  types: [],
  recruitingOnly: false,
};

const norm = (value = '') => value.toLocaleLowerCase('tr-TR');

/** Bir projenin eşleşme havuzu: etiketler + aranan rollerin yetenekleri. */
export function projectSkillPool(project) {
  return new Set([...project.tags, ...project.lookingFor.flatMap((r) => r.skills)]);
}

export function countActiveFilters(filters) {
  return (
    (filters.query.trim() ? 1 : 0) +
    filters.skills.length +
    (filters.faculty ? 1 : 0) +
    (filters.department ? 1 : 0) +
    filters.types.length +
    (filters.recruitingOnly ? 1 : 0)
  );
}

/**
 * Eşleşme algoritması:
 *  1) Arama: başlık, özet, etiket, teknoloji ve aranan rollerde anlık metin araması
 *  2) Proje türü: seçilenlerden herhangi biri
 *  3) Fakülte / Bölüm: bölüm seçiliyse bölüm, yoksa fakültedeki bölümlerden biri
 *  4) Yetenek: seçilenlerden en az biri eşleşmeli; daha çok eşleşen proje üstte sıralanır
 *
 * @returns {{ project: object, matched: string[] }[]}
 */
export function filterProjects(projects, filters) {
  const q = norm(filters.query.trim());
  const facultyDepartments = filters.faculty
    ? FACULTIES.find((f) => f.name === filters.faculty)?.departments || []
    : null;

  const results = [];

  for (const project of projects) {
    if (q) {
      const haystack = norm(
        [
          project.title,
          project.summary,
          ...project.tags,
          ...project.technologies,
          ...project.lookingFor.flatMap((r) => [r.role, ...r.skills]),
        ].join(' | ')
      );
      if (!haystack.includes(q)) continue;
    }

    if (filters.types.length > 0 && !filters.types.includes(project.type)) continue;

    if (filters.department) {
      if (project.department !== filters.department) continue;
    } else if (facultyDepartments && !facultyDepartments.includes(project.department)) {
      continue;
    }

    if (filters.recruitingOnly && project.status !== PROJECT_STATUSES.RECRUITING) continue;

    const pool = projectSkillPool(project);
    const matched = filters.skills.filter((s) => pool.has(s));
    if (filters.skills.length > 0 && matched.length === 0) continue;

    results.push({ project, matched });
  }

  return results.sort(
    (a, b) =>
      b.matched.length - a.matched.length ||
      new Date(b.project.createdAt).getTime() - new Date(a.project.createdAt).getTime()
  );
}
