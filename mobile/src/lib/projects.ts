import { supabase } from './supabase';
import { errText } from './errors';
import { PROFILE_COLUMNS, PROJECT_SELECT, Project, toProject, unique } from './mappers';

export const PROJECT_PAGE = 20;
export async function fetchProjects(from = 0) {
  const { data, error } = await supabase.from('projects').select(PROJECT_SELECT).order('created_at', { ascending: false }).range(from, from + PROJECT_PAGE - 1);
  if (error) throw new Error(errText(error, 'Projeler yüklenemedi.'));
  const list = (data || []).map(toProject);
  return { list, profiles: await profilesOf(list), more: list.length === PROJECT_PAGE };
}
export async function profilesOf(list: Project[]) {
  const ids = unique(list.flatMap((p) => [p.ownerId, ...p.team.map((t) => t.userId)]));
  if (!ids.length) return [];
  const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
  return data || [];
}
export async function fetchProject(id: string) {
  const { data, error } = await supabase.from('projects').select(PROJECT_SELECT).eq('id', id).maybeSingle();
  if (error) throw new Error(errText(error, 'Proje yüklenemedi.'));
  if (!data) return null;
  const p = toProject(data);
  return { project: p, profiles: await profilesOf([p]) };
}
export async function fetchUserProjects(userId: string) {
  const { data } = await supabase.from('projects').select(PROJECT_SELECT).or(`owner_id.eq.${userId}`).order('created_at', { ascending: false }).limit(50);
  const list = (data || []).map(toProject);
  return { list, profiles: await profilesOf(list) };
}
export async function myProjectState(userId: string) {
  const [likes, saves, apps] = await Promise.all([
    supabase.from('project_likes').select('project_id').eq('user_id', userId),
    supabase.from('project_saves').select('project_id').eq('user_id', userId),
    supabase.from('project_applications').select('id,project_id,kind,role,status,created_at').eq('applicant_id', userId),
  ]);
  return {
    liked: (likes.data || []).map((r: any) => r.project_id as string),
    saved: (saves.data || []).map((r: any) => r.project_id as string),
    applications: (apps.data || []) as { id: string; project_id: string; kind: string; role: string | null; status: string }[],
  };
}
export async function setProjectReaction(table: 'project_likes' | 'project_saves', projectId: string, userId: string, on: boolean) {
  const r = on ? await supabase.from(table).insert({ project_id: projectId, user_id: userId }) : await supabase.from(table).delete().eq('project_id', projectId).eq('user_id', userId);
  if (r.error && r.error.code !== '23505') throw new Error(errText(r.error));
}
export type ProjectComment = { id: string; userId: string; text: string; createdAt: string };
export async function fetchProjectComments(projectId: string) {
  const { data, error } = await supabase.from('project_comments').select('*').eq('project_id', projectId).order('created_at', { ascending: true }).limit(200);
  if (error) throw new Error(errText(error, 'Yorumlar yüklenemedi.'));
  const list = (data || []).map((r: any) => ({ id: r.id, userId: r.user_id, text: r.body, createdAt: r.created_at }));
  const ids = unique(list.map((c) => c.userId));
  const { data: profs } = ids.length ? await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids) : { data: [] as any[] };
  return { comments: list as ProjectComment[], profiles: profs || [] };
}
export async function addProjectComment(projectId: string, userId: string, text: string) {
  const { data, error } = await supabase.from('project_comments').insert({ project_id: projectId, user_id: userId, body: text.trim() }).select('*').single();
  if (error) throw new Error(errText(error, 'Yorum gönderilemedi.'));
  return { id: data.id, userId: data.user_id, text: data.body, createdAt: data.created_at } as ProjectComment;
}
export async function deleteProjectComment(id: string) {
  const { error } = await supabase.from('project_comments').delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Yorum silinemedi.'));
}
export type ProjectForm = {
  title: string; summary: string; description: string; goal: string; type: string; status: string; department: string; image: string;
  tags: string[]; technologies: string[]; lookingFor: { role: string; skills: string[]; count: number }[]; deliverables?: string[];
};
export async function createProject(userId: string, f: ProjectForm) {
  const row = {
    owner_id: userId, title: f.title, summary: f.summary, description: f.description, goal: f.goal || null, type: f.type, status: f.status,
    department: f.department || null, image_url: f.image || null, accent: [], tags: f.tags, technologies: f.technologies,
    looking_for: f.lookingFor, deliverables: f.deliverables || [],
  };
  const { data, error } = await supabase.from('projects').insert(row).select(PROJECT_SELECT).single();
  if (error) throw new Error(errText(error, 'Proje kaydedilemedi.'));
  return toProject(data);
}
export async function updateProject(id: string, f: ProjectForm) {
  const row = {
    title: f.title, summary: f.summary, description: f.description, goal: f.goal || null, type: f.type, status: f.status,
    department: f.department || null, image_url: f.image || null, tags: f.tags, technologies: f.technologies, looking_for: f.lookingFor,
  };
  const { data, error } = await supabase.from('projects').update(row).eq('id', id).select(PROJECT_SELECT).maybeSingle();
  if (error) throw new Error(errText(error, 'Proje güncellenemedi.'));
  if (!data) throw new Error('Yalnızca proje sahibi düzenleyebilir.');
  return toProject(data);
}
export async function updateProjectStatus(id: string, status: string) {
  const { error } = await supabase.from('projects').update({ status }).eq('id', id);
  if (error) throw new Error(errText(error, 'Durum güncellenemedi.'));
}
export async function deleteProject(id: string) {
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw new Error(errText(error, 'Proje silinemedi.'));
}
export async function sendApplication(userId: string, a: { projectId: string; role?: string | null; message: string; cvPath?: string | null; kind?: 'join' | 'contact' }) {
  const { error } = await supabase.from('project_applications').insert({
    project_id: a.projectId, applicant_id: userId, kind: a.kind || 'join', role: a.role || null, message: a.message, cv_path: a.cvPath || null,
  });
  if (error) {
    if (/applications_one_join|duplicate/i.test(error.message)) throw new Error('Bu projeye zaten başvurdun.');
    throw new Error(errText(error, 'Başvuru gönderilemedi.'));
  }
}
export type Application = { id: string; applicantId: string; kind: string; role: string | null; message: string; cvPath: string | null; status: string; createdAt: string };
export async function fetchApplications(projectId: string) {
  const { data, error } = await supabase.from('project_applications').select('*').eq('project_id', projectId).order('created_at', { ascending: false });
  if (error) throw new Error(errText(error, 'Başvurular yüklenemedi.'));
  const ids = unique((data || []).map((a: any) => a.applicant_id));
  const { data: profs } = ids.length ? await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids) : { data: [] as any[] };
  return {
    list: (data || []).map((a: any): Application => ({ id: a.id, applicantId: a.applicant_id, kind: a.kind, role: a.role, message: a.message, cvPath: a.cv_path, status: a.status, createdAt: a.created_at })),
    profiles: profs || [],
  };
}
export async function reviewApplication(id: string, status: 'accepted' | 'rejected') {
  const { error } = await supabase.from('project_applications').update({ status }).eq('id', id);
  if (error) throw new Error(errText(error, 'Güncellenemedi.'));
}
export async function cvLink(path: string) {
  const { data, error } = await supabase.storage.from('cvs').createSignedUrl(path, 600);
  if (error) throw new Error('CV bağlantısı alınamadı.');
  return data.signedUrl;
}
