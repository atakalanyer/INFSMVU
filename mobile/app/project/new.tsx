import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../../src/components/T';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, ErrorBanner, Field, Loading, Screen, SelectField } from '../../src/components/ui';
import SkillPicker, { RoleSkillSelect } from '../../src/components/SkillPicker';
import ProjectCard from '../../src/components/ProjectCard';
import { colors } from '../../src/theme';
import { useAuth } from '../../src/context/AuthContext';
import { FACULTIES, PROJECT_STATUSES, PROJECT_TYPES } from '../../src/lib/constants';
import { DEPT_SKILLS, GENERAL_SKILLS } from '../../src/lib/skillTree';
import { PROJECT_MAX_ROLES, PROJECT_MAX_TAGS, PROJECT_RULES } from '../../src/lib/skills';
import { inappropriateMsg, isInappropriate } from '../../src/lib/contentFilter';
import * as P from '../../src/lib/projects';
import { pickImages, uploadImage } from '../../src/lib/upload';
import { Alert } from '../../src/lib/alert';
import { t } from '../../src/i18n';
import type { Project } from '../../src/lib/mappers';

const DEPTS = FACULTIES.flatMap((f) => f.departments);
type RoleRow = { role: string; skill: string; count: string };

/** Create or edit (?edit=<id>) a project listing. Mirrors web NewProjectPage: same fields, limits, validation, skill tree and payload. */
export default function NewProject() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const defaultSkill = DEPT_SKILLS[user?.department || '']?.[0] || GENERAL_SKILLS[0];
  const blankRole = (): RoleRow => ({ role: '', skill: defaultSkill, count: '1' });
  const [f, setF] = useState({ title: '', summary: '', description: '', goal: '', type: PROJECT_TYPES[0], status: PROJECT_STATUSES.RECRUITING, department: user?.department || DEPTS[0], image: '', technologies: '' });
  const [tags, setTags] = useState<string[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([blankRole()]);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | 'forbidden' | 'missing'>(edit ? 'loading' : 'ready');
  const set = (k: string, v: string) => { setF((p) => ({ ...p, [k]: v })); setErrs((e) => ({ ...e, [k]: '' })); };

  useEffect(() => {
    if (!edit || !user) return;
    let alive = true;
    P.fetchProject(String(edit)).then((r) => {
      if (!alive) return;
      if (!r) return setState('missing');
      const p = r.project;
      if (p.ownerId !== user.id) return setState('forbidden');
      setF({ title: p.title, summary: p.summary, description: p.description, goal: p.goal, type: p.type || PROJECT_TYPES[0], status: p.status || PROJECT_STATUSES.RECRUITING, department: p.department || user.department || DEPTS[0], image: p.image, technologies: p.technologies.join(', ') });
      setTags(p.tags || []);
      setRoles(p.lookingFor?.length ? p.lookingFor.map((x: any) => ({ role: x.role || '', skill: x.skills?.[0] || defaultSkill, count: String(x.count || 1) })) : [blankRole()]);
      setState('ready');
    }).catch((e) => { if (alive) { setError(e.message); setState('missing'); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit, user?.id]);

  const technologies = f.technologies.split(',').map((x) => x.trim()).filter(Boolean).slice(0, PROJECT_RULES.techMax);
  const lookingFor = roles.filter((r) => r.role.trim()).map((r) => ({ role: r.role.trim(), skills: [r.skill], count: Math.max(1, Math.min(9, Number(r.count) || 1)) }));
  const updRole = (i: number, patch: Partial<RoleRow>) => { setRoles((a) => a.map((x, k) => (k === i ? { ...x, ...patch } : x))); setErrs((e) => ({ ...e, roles: '' })); };

  const preview = useMemo<Project>(() => ({
    id: 'draft', title: f.title.trim() || t('Proje başlığın burada görünecek'), summary: f.summary.trim() || t('Kısa açıklaman kart üzerinde bu şekilde gösterilir.'), description: '', goal: f.goal, type: f.type, status: f.status,
    ownerId: user?.id || '', department: f.department, image: f.image, accent: ['#1a2a44', '#9b1c31'], tags, technologies, lookingFor, team: [], deliverables: [], createdAt: '', likes: 0, commentCount: 0,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [f, tags, roles, user?.id]);

  const pick = async () => {
    try { const [p] = await pickImages(false); if (p && user) set('image', await uploadImage(p, 'media', user.id)); } catch (e: any) { setError(e.message); }
  };
  const validate = () => {
    const n: Record<string, string> = {};
    const desc = f.description.trim();
    if (!f.title.trim()) n.title = t('Proje başlığı boş bırakılamaz.');
    else if (f.title.trim().length > PROJECT_RULES.titleMax) n.title = t('Proje başlığı en fazla {n} karakter olabilir.', { n: PROJECT_RULES.titleMax });
    if (!f.summary.trim()) n.summary = t('Kısa açıklama boş bırakılamaz.');
    else if (f.summary.trim().length > PROJECT_RULES.summaryMax) n.summary = t('Kısa açıklama en fazla {n} karakter olabilir.', { n: PROJECT_RULES.summaryMax });
    if (desc.length < PROJECT_RULES.descriptionMin) n.description = desc.length ? t('Ayrıntılı açıklama en az {n} karakter olmalı (şu an {x}).', { n: PROJECT_RULES.descriptionMin, x: desc.length }) : t('Ayrıntılı açıklama boş bırakılamaz (en az 40 karakter).');
    else if (desc.length > PROJECT_RULES.descriptionMax) n.description = t('Ayrıntılı açıklama en fazla {n} karakter olabilir.', { n: PROJECT_RULES.descriptionMax });
    if (!n.title && isInappropriate(f.title)) n.title = inappropriateMsg();
    if (!n.summary && isInappropriate(f.summary)) n.summary = inappropriateMsg();
    if (!n.description && isInappropriate(f.description)) n.description = inappropriateMsg();
    if (isInappropriate(f.goal)) n.goal = inappropriateMsg();
    if (lookingFor.some((r) => isInappropriate(r.role))) n.roles = t('Aranan rollerde uygunsuz ifadeler var.');
    if (f.goal.trim().length < PROJECT_RULES.goalMin) n.goal = t('Projenin amacını bir cümleyle yaz.');
    if (tags.length === 0) n.tags = t('En az bir yetenek/teknoloji etiketi seç.');
    if (f.status === PROJECT_STATUSES.RECRUITING && lookingFor.length === 0) n.roles = t('Takım arıyorsan en az bir rol tanımla.');
    setErrs(n);
    return Object.keys(n).length === 0;
  };
  const submit = async () => {
    if (!user || busy || !validate()) return;
    setBusy(true); setError('');
    const form: P.ProjectForm = {
      title: f.title.trim(), summary: f.summary.trim(), description: f.description.trim(), goal: f.goal.trim(), type: f.type, status: f.status, department: f.department,
      image: f.image || '', tags, technologies: technologies.length ? technologies : tags, lookingFor, deliverables: [],
    };
    try {
      const p = edit ? await P.updateProject(String(edit), form) : await P.createProject(user.id, form);
      router.replace(`/project/${p.id}`);
      Alert.alert(t(edit ? 'İlan güncellendi' : 'Proje ilanın yayında'));
    } catch (er: any) { setError(t(er.message || (edit ? 'Proje güncellenemedi. Lütfen tekrar deneyin.' : 'Proje yayınlanamadı. Lütfen tekrar deneyin.'))); }
    setBusy(false);
  };

  if (state === 'loading') return <Loading />;
  if (state !== 'ready') {
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: 8, paddingTop: 40 }}>
          <Ionicons name="alert-circle-outline" size={40} color={colors.muted} />
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.heading }}>{state === 'forbidden' ? t('Bu projeyi düzenleyemezsin') : t('Proje bulunamadı')}</Text>
          <Text style={{ color: colors.textSoft, textAlign: 'center' }}>{state === 'forbidden' ? t('Yalnızca projenin sahibi ilanı düzenleyebilir.') : t('Proje silinmiş olabilir.')}</Text>
          <Button title={t('Projelere dön')} onPress={() => router.replace('/(tabs)/explore')} />
        </View>
      </Screen>
    );
  }
  return (
    <Screen>
      <Field label={t('Proje Başlığı')} placeholder={t('Örn. Kampüs için Akıllı Otopark Yönetim Sistemi')} value={f.title} onChangeText={(v) => set('title', v)} error={errs.title} maxLength={PROJECT_RULES.titleMax} hint={`${f.title.length}/${PROJECT_RULES.titleMax}`} />
      <Field label={t('Kısa Açıklama')} value={f.summary} onChangeText={(v) => set('summary', v)} error={errs.summary} multiline maxLength={PROJECT_RULES.summaryMax} hint={`${f.summary.length}/${PROJECT_RULES.summaryMax} · ${t('Akış kartında görünür')}`} />
      <Field label={t('Ayrıntılı Açıklama')} value={f.description} onChangeText={(v) => set('description', v)} error={errs.description} multiline maxLength={PROJECT_RULES.descriptionMax} style={{ minHeight: 140 }} hint={`${f.description.trim().length}/${PROJECT_RULES.descriptionMax} · ${t('en az {n} karakter', { n: PROJECT_RULES.descriptionMin })}`} />
      <Field label={t('Projenin Amacı')} placeholder={t('Bu dönem sonunda neyi başarmak istiyorsun?')} value={f.goal} onChangeText={(v) => set('goal', v)} error={errs.goal} maxLength={PROJECT_RULES.goalMax} />
      <SelectField label={t('Proje Türü')} value={f.type} options={PROJECT_TYPES} onChange={(v) => set('type', v)} />
      <SelectField label={t('Bölüm')} value={f.department} options={DEPTS} onChange={(v) => set('department', v)} />
      <SelectField label={t('Durum')} value={f.status} options={Object.values(PROJECT_STATUSES)} onChange={(v) => set('status', v)} />
      <SkillPicker label={t('Yetenek & Teknoloji Etiketleri')} value={tags} max={PROJECT_MAX_TAGS} department={user?.department} error={errs.tags} onChange={(v) => { setTags(v); setErrs((e) => ({ ...e, tags: '' })); }} />
      <Field label={t('Kullanılan Teknolojiler')} placeholder={t('Virgülle ayırın: React, Node.js, Figma')} value={f.technologies} onChangeText={(v) => set('technologies', v)} autoCapitalize="none" />
      <View style={{ gap: 8 }}>
        <Text style={{ fontWeight: '700', color: colors.textSoft }}>{t('Aranan Roller')}</Text>
        {roles.map((r, i) => (
          <View key={i} style={{ gap: 8, borderWidth: 1, borderColor: errs.roles ? colors.danger : colors.border, borderRadius: 12, padding: 10, backgroundColor: colors.surface }}>
            <Field placeholder={t('Rol (örn. Frontend Geliştirici)')} accessibilityLabel={t('{i}. rol adı', { i: i + 1 })} value={r.role} maxLength={PROJECT_RULES.roleMax} onChangeText={(v) => updRole(i, { role: v })} />
            <RoleSkillSelect label={t('{i}. rol için yetenek', { i: i + 1 })} value={r.skill} department={user?.department} onChange={(v) => updRole(i, { skill: v })} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ color: colors.textSoft }}>{t('Kişi sayısı')}</Text>
              <Pressable onPress={() => updRole(i, { count: String(Math.max(1, (Number(r.count) || 1) - 1)) })} hitSlop={8} accessibilityLabel="-"><Ionicons name="remove-circle-outline" size={26} color={colors.primary} /></Pressable>
              <Text style={{ fontWeight: '800', color: colors.heading, minWidth: 18, textAlign: 'center' }}>{Math.max(1, Math.min(9, Number(r.count) || 1))}</Text>
              <Pressable onPress={() => updRole(i, { count: String(Math.min(9, (Number(r.count) || 1) + 1)) })} hitSlop={8} accessibilityLabel="+"><Ionicons name="add-circle-outline" size={26} color={colors.primary} /></Pressable>
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => setRoles((a) => a.filter((_, k) => k !== i))} disabled={roles.length === 1} hitSlop={8} accessibilityLabel={t('Rolü sil')} style={{ opacity: roles.length === 1 ? 0.35 : 1 }}>
                <Ionicons name="trash-outline" size={22} color={colors.danger} />
              </Pressable>
            </View>
          </View>
        ))}
        {errs.roles ? <Text style={{ color: colors.danger, fontSize: 12 }}>{errs.roles}</Text> : null}
        {roles.length < PROJECT_MAX_ROLES ? <Button small variant="secondary" title={t('Rol Ekle')} onPress={() => setRoles((a) => [...a, blankRole()])} icon={<Ionicons name="add" size={16} color={colors.primary} />} /> : null}
      </View>
      <View style={{ gap: 6 }}>
        <Text style={{ fontWeight: '700', color: colors.textSoft }}>{t('Proje görseli (isteğe bağlı)')}</Text>
        {f.image ? (
          <>
            <Image source={{ uri: f.image }} style={{ height: 160, borderRadius: 12 }} contentFit="cover" />
            <View style={{ flexDirection: 'row', gap: 8 }}><Button small variant="secondary" title={t('Değiştir')} onPress={pick} /><Button small variant="danger" title={t('Kaldır')} onPress={() => set('image', '')} /></View>
          </>
        ) : <Button variant="secondary" title={t('Görsel seç')} onPress={pick} icon={<Ionicons name="image-outline" size={18} color={colors.primary} />} />}
        <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Kapak olarak kartlarda görünür. Yüklemezsen proje başlığına göre otomatik bir kapak gösterilir.')}</Text>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={{ fontWeight: '700', color: colors.textSoft }}>{t('Kart Önizlemesi')}</Text>
        <View pointerEvents="none"><ProjectCard project={preview} /></View>
      </View>
      <ErrorBanner message={error} />
      <Button title={busy ? t(edit ? 'Kaydediliyor…' : 'Yayınlanıyor…') : t(edit ? 'Değişiklikleri kaydet' : 'Projeyi Yayınla')} onPress={submit} loading={busy} />
    </Screen>
  );
}
