import { useEffect, useMemo, useState } from 'react';
import { withBusy } from '../utils/busy';
import { t as tt, useT } from '../i18n';
import { tn } from '../i18n/names';
import { toast } from '../utils/toast';
import PageArt from '../components/common/SchoolArt';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DEPARTMENTS, PROJECT_STATUSES, PROJECT_TYPES } from '../services/mockData';
import { SKILL_TREE, DEPT_SKILLS, GENERAL_SKILLS } from '../services/skillTree';
import { useAuth } from '../context/AuthContext';
import { usePosts } from '../context/PostsContext';
import FormField from '../components/auth/FormField';
import Icon from '../components/common/Icon';
import SkillPicker from '../components/common/SkillPicker';
import ImageUploader from '../components/common/ImageUploader';
import ProjectCard from '../components/explore/ProjectCard';
import { inappropriateMsg, isInappropriate } from '../utils/contentFilter';
import { celebrate } from '../utils/celebrate';

import { serverText } from '../i18n/serverText';
// Proje ilanı kuralları (hocanın isteği; veritabanında ek-13 ile aynı)
export const PROJECT_RULES = { titleMax: 110, summaryMax: 220, descriptionMin: 40, descriptionMax: 1200 };

const MAX_TAGS = 5;
const MAX_ROLES = 5;

export default function NewProjectPage() {
  const { projectId } = useParams();
  const editing = Boolean(projectId);
  useT();
  const { user } = useAuth();
  const { addPost, updateProject, fetchProject } = usePosts();
  const navigate = useNavigate();
  const [loadState, setLoadState] = useState(editing ? 'loading' : 'ready'); // loading | ready | forbidden | missing

  // Rol yeteneği listesi: önce kullanıcının bölümü, sonra tüm kategoriler/bölümler
  const roleSkillGroups = useMemo(() => {
    const all = SKILL_TREE.flatMap((c) =>
      c.groups.filter((g) => g.skills.length).map((g) => ({ id: g.id, dept: g.department, label: c.id === 'genel' ? 'Genel & Ortak' /* i18n-yok: tn ile */ : `${c.label} › ${g.label}`, skills: g.skills }))
    );
    const mine = all.filter((g) => g.dept && g.dept === user.department);
    return [...mine, ...all.filter((g) => !mine.includes(g))];
  }, [user.department]);
  const DEFAULT_ROLE_SKILL = DEPT_SKILLS[user.department]?.[0] || GENERAL_SKILLS[0];

  const [form, setForm] = useState({
    title: '',
    summary: '',
    description: '',
    goal: '',
    type: PROJECT_TYPES[0],
    department: user.department || DEPARTMENTS[0].name,
    status: PROJECT_STATUSES.RECRUITING,
    tags: [],
    technologies: '',
    image: '',
    roles: [{ role: '', skill: DEFAULT_ROLE_SKILL, count: 1 }],
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Düzenleme: mevcut ilanı forma doldur (yalnızca sahibi)
  useEffect(() => {
    if (!editing) return undefined;
    let alive = true;
    (async () => {
      const p = await fetchProject(projectId).catch(() => null);
      if (!alive) return;
      if (!p) { setLoadState('missing'); return; }
      if (p.ownerId !== user.id) { setLoadState('forbidden'); return; }
      setForm({
        title: p.title || '',
        summary: p.summary || '',
        description: p.description || '',
        goal: p.goal || '',
        type: p.type || PROJECT_TYPES[0],
        department: p.department || user.department || DEPARTMENTS[0].name,
        status: p.status || PROJECT_STATUSES.RECRUITING,
        tags: p.tags || [],
        technologies: (p.technologies || []).join(', '),
        image: p.image || '',
        roles: (p.lookingFor || []).length
          ? p.lookingFor.map((r) => ({ role: r.role || '', skill: (r.skills || [])[0] || DEFAULT_ROLE_SKILL, count: r.count || 1 }))
          : [{ role: '', skill: DEFAULT_ROLE_SKILL, count: 1 }],
      });
      setLoadState('ready');
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, projectId, user.id]);
  const [submitError, setSubmitError] = useState('');

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const updateRole = (index, patch) => {
    setForm((f) => ({ ...f, roles: f.roles.map((r, i) => (i === index ? { ...r, ...patch } : r)) }));
    setErrors((e) => ({ ...e, roles: undefined }));
  };
  const addRole = () =>
    form.roles.length < MAX_ROLES && set('roles', [...form.roles, { role: '', skill: DEFAULT_ROLE_SKILL, count: 1 }]);
  const removeRole = (index) => set('roles', form.roles.filter((_, i) => i !== index));

  const technologies = form.technologies
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 10);

  const lookingFor = form.roles
    .filter((r) => r.role.trim())
    .map((r) => ({ role: r.role.trim(), skills: [r.skill], count: Math.max(1, Number(r.count) || 1) }));

  // Canlı önizleme için taslak proje nesnesi
  const draft = useMemo(
    () => ({
      id: 'draft',
      title: form.title.trim() || tt('npj.pvTitle'),
      summary: form.summary.trim() || tt('npj.pvSummary'),
      type: form.type,
      status: form.status,
      department: form.department,
      ownerId: user.id,
      tags: form.tags,
      lookingFor,
      likes: 0,
      image: form.image,
      accent: ['#1a2a44', '#9b1c31'],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, user.id]
  );

  const validate = () => {
    const next = {};
    const desc = form.description.trim();
    if (!form.title.trim()) next.title = serverText('Proje başlığı boş bırakılamaz.');
    else if (form.title.trim().length > PROJECT_RULES.titleMax) next.title = tt('npj.titleMax', { n: PROJECT_RULES.titleMax });
    if (!form.summary.trim()) next.summary = serverText('Kısa açıklama boş bırakılamaz.');
    else if (form.summary.trim().length > PROJECT_RULES.summaryMax) next.summary = tt('npj.summaryMax', { n: PROJECT_RULES.summaryMax });
    if (desc.length < PROJECT_RULES.descriptionMin) {
      next.description = desc.length
        ? tt('npj.descMin', { n: PROJECT_RULES.descriptionMin, x: desc.length })
        : tt('npj.descEmpty');
    } else if (desc.length > PROJECT_RULES.descriptionMax) next.description = tt('npj.descMax', { n: PROJECT_RULES.descriptionMax });
    // Küfür / uygunsuz içerik filtresi (veritabanında da var)
    if (!next.title && isInappropriate(form.title)) next.title = inappropriateMsg();
    if (!next.summary && isInappropriate(form.summary)) next.summary = inappropriateMsg();
    if (!next.description && isInappropriate(form.description)) next.description = inappropriateMsg();
    if (isInappropriate(form.goal)) next.goal = inappropriateMsg();
    if (lookingFor.some((r) => isInappropriate(r.role))) next.roles = serverText('Aranan rollerde uygunsuz ifadeler var.');
    if (form.goal.trim().length < 10) next.goal = tt('npj.goalRequired');
    if (form.tags.length === 0) next.tags = tt('npj.tagsRequired');
    if (form.status === PROJECT_STATUSES.RECRUITING && lookingFor.length === 0) {
      next.roles = tt('npj.rolesRequired');
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !validate()) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        title: form.title.trim(),
        summary: form.summary.trim(),
        description: form.description.trim(),
        goal: form.goal.trim(),
        type: form.type,
        status: form.status,
        department: form.department,
        image: form.image || '',
        accent: ['#1a2a44', '#9b1c31'],
        tags: form.tags,
        technologies: technologies.length ? technologies : form.tags,
        lookingFor,
        deliverables: [],
      };
      const saved = await withBusy(() => (editing ? updateProject(projectId, payload) : addPost(payload)), { label: tt(editing ? 'busy.saving' : 'busy.sharing') });
      if (!editing) celebrate();
      toast(editing ? tt('npj.updated') : `${tt('npj.published')} 🚀`);
      navigate(`/proje/${saved.id}`);
    } catch (err) {
      setSubmitError(err.message || (editing ? tt('npj.updateFailed') : tt('npj.publishFailed')));
      setSubmitting(false);
    }
  };

  if (loadState === 'loading') return <div className="boot-loader boot-loader--inline"><span className="spinner spinner--lg" /></div>;
  if (loadState !== 'ready') {
    return (
      <div className="empty card">
        <span className="empty__icon"><Icon name="alert" size={28} /></span>
        <h3>{loadState === 'forbidden' ? tt('npj.cantEdit') : tt('pd.notFound')}</h3>
        <p>{loadState === 'forbidden' ? tt('npj.onlyOwner') : tt('npj.maybeDeleted')}</p>
        <Link to="/kesfet" className="btn btn--primary btn--sm">{tt('npj.backToProjects')}</Link>
      </div>
    );
  }

  return (
    <div className="new-project">
      <header className="explore__head">
        <div>
          <h1>{editing ? tt('npj.editTitle') : tt('npj.newTitle')}</h1>
          <p>{editing ? tt('npj.editText') : tt('npj.newText')}</p>
          <PageArt kind="projects" />
        </div>
      </header>

      <div className="new-project__layout">
        <form className="card new-project__form" onSubmit={handleSubmit} noValidate>
          <FormField
            id="np-title"
            label={tt('npj.title')}
            maxLength={PROJECT_RULES.titleMax}
            hint={`${form.title.length}/${PROJECT_RULES.titleMax}`}
            placeholder={tt('npj.titlePh')}
            value={form.title}
            error={errors.title}
            onChange={(e) => set('title', e.target.value)}
          />

          <FormField
            id="np-summary"
            label={tt('npj.summary')}
            as="textarea"
            rows={3}
            maxLength={PROJECT_RULES.summaryMax}
            hint={`${form.summary.length}/${PROJECT_RULES.summaryMax} · ${tt('npj.summaryHint')}`}
            value={form.summary}
            error={errors.summary}
            onChange={(e) => set('summary', e.target.value)}
          />

          <FormField
            id="np-description"
            label={tt('npj.desc')}
            as="textarea"
            rows={6}
            maxLength={PROJECT_RULES.descriptionMax}
            hint={`${form.description.trim().length}/${PROJECT_RULES.descriptionMax} · en az ${PROJECT_RULES.descriptionMin} karakter`}
            value={form.description}
            error={errors.description}
            onChange={(e) => set('description', e.target.value)}
          />

          <FormField
            id="np-goal"
            label={tt('pd.goal')}
            placeholder={tt('npj.goalPh')}
            maxLength={200}
            value={form.goal}
            error={errors.goal}
            onChange={(e) => set('goal', e.target.value)}
          />

          <div className="form-row">
            <FormField id="np-type" label={tt('npj.type')} as="select" value={form.type} onChange={(e) => set('type', e.target.value)}>
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {tn(t)}
                </option>
              ))}
            </FormField>
            <FormField
              id="np-department"
              label={tt('pd.dept')}
              as="select"
              value={form.department}
              onChange={(e) => set('department', e.target.value)}
            >
              {DEPARTMENTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {tn(d.name)}
                </option>
              ))}
            </FormField>
          </div>

          <FormField id="np-status" label="Durum" as="select" value={form.status} onChange={(e) => set('status', e.target.value)}>
            {Object.values(PROJECT_STATUSES).map((s) => (
              <option key={s} value={s}>{tn(s)}</option>
            ))}
          </FormField>

          <SkillPicker
            label="Yetenek & Teknoloji Etiketleri"
            value={form.tags}
            max={MAX_TAGS}
            allowCustom={false}
            department={user?.department}
            error={errors.tags}
            onChange={(tags) => set('tags', tags)}
          />

          <FormField
            id="np-tech"
            label={tt('pd.tech')}
            placeholder={tt('npj.techPh')}
            value={form.technologies}
            onChange={(e) => set('technologies', e.target.value)}
          />

          <div className={`field ${errors.roles ? 'field--error' : ''}`}>
            <span className="field__label">Aranan Roller</span>
            <ul className="role-editor">
              {form.roles.map((r, i) => (
                <li key={i}>
                  <input
                    type="text"
                    aria-label={tt('npj.roleName', { i: i + 1 })}
                    placeholder={tt('npj.rolePh')}
                    value={r.role}
                    maxLength={50}
                    onChange={(e) => updateRole(i, { role: e.target.value })}
                  />
                  <select
                    aria-label={tt('npj.roleSkill', { i: i + 1 })}
                    value={r.skill}
                    onChange={(e) => updateRole(i, { skill: e.target.value })}
                  >
                    {roleSkillGroups.map((g) => (
                      <optgroup key={g.id} label={g.label.split(' › ').map((x) => tn(x)).join(' › ')}>
                        {g.skills.map((s) => (
                          <option key={`${g.id}-${s}`} value={s}>
                            {tn(s)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    max="9"
                    aria-label={tt('npj.roleCount', { i: i + 1 })}
                    value={r.count}
                    onChange={(e) => updateRole(i, { count: e.target.value })}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => removeRole(i)}
                    disabled={form.roles.length === 1}
                    aria-label={tt('npj.deleteRole')}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </li>
              ))}
            </ul>
            {errors.roles && <p className="field__error">{errors.roles}</p>}
            {form.roles.length < MAX_ROLES && (
              <button type="button" className="btn btn--outline btn--sm" onClick={addRole}>
                <Icon name="plus" size={16} /> {tt('npj.addRole')}
              </button>
            )}
          </div>

          <ImageUploader
            label={tt('npj.image')}
            value={form.image}
            onChange={(u) => set('image', u)}
            bucket="media"
            variant="wide"
            aspect={16 / 10}
            hint={tt('npj.imageHint')}
          />

          {submitError && (
            <div className="alert alert--error" role="alert">
              <Icon name="alert" size={18} />
              <span>{submitError}</span>
            </div>
          )}

          <div className="modal__actions">
            <button type="button" className="btn btn--outline" onClick={() => navigate(-1)}>
              {tt('common.cancel')}
            </button>
            <button type="submit" className="btn btn--primary" disabled={submitting}>
              {submitting && <span className="spinner" aria-hidden="true" />}
              {submitting ? (editing ? tt('common.saving') : tt('npj.publishing')) : (editing ? tt('np.saveChanges') : tt('npj.publish'))}
            </button>
          </div>
        </form>

        <aside className="new-project__preview" aria-label={tt('np.preview')}>
          <h2>{tt('npj.cardPreview')}</h2>
          <div className="preview-wrap" aria-hidden="true">
            <ProjectCard project={draft} />
          </div>
        </aside>
      </div>
    </div>
  );
}
