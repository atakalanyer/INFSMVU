import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { Text } from '../../src/components/T';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Button, Card, Chip, EmptyState, ErrorBanner, Field, Loading, Notice, Row, Screen, SectionTitle, SelectField } from '../../src/components/ui';
import Comments from '../../src/components/Comments';
import { colors } from '../../src/theme';
import { useAuth } from '../../src/context/AuthContext';
import { Project, formatDate } from '../../src/lib/mappers';
import * as P from '../../src/lib/projects';
import { pickPdf, uploadCv } from '../../src/lib/upload';
import { PROJECT_STATUSES } from '../../src/lib/constants';
import { openConversation } from '../../src/lib/messages';
import TeamChat from '../../src/components/TeamChat';

export default function ProjectDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pid = String(id);
  const router = useRouter();
  const { user, getUser, cacheProfiles, isAdmin } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [appStatus, setAppStatus] = useState<string | null>(null);
  const [comments, setComments] = useState<P.ProjectComment[]>([]);
  const [applying, setApplying] = useState(false);
  const [role, setRole] = useState('');
  const [message, setMessage] = useState('');
  const [cv, setCv] = useState<{ uri: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      const [r, st, cm] = await Promise.all([P.fetchProject(pid), P.myProjectState(user.id), P.fetchProjectComments(pid)]);
      setProject(r?.project ?? null); if (r) cacheProfiles(r.profiles);
      setLiked(st.liked.includes(pid)); setSaved(st.saved.includes(pid));
      setAppStatus(st.applications.find((a) => a.project_id === pid && a.kind === 'join')?.status ?? null);
      setComments(cm.comments); cacheProfiles(cm.profiles);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [user, pid, cacheProfiles]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Loading />;
  if (!project || !user) return <EmptyState title="Proje bulunamadı" text={error} />;
  const mine = project.ownerId === user.id;
  const owner = getUser(project.ownerId);
  const roles = project.lookingFor.map((r: any) => r.role).filter(Boolean);

  const react = async (table: 'project_likes' | 'project_saves') => {
    const isLike = table === 'project_likes';
    const was = isLike ? liked : saved;
    isLike ? setLiked(!was) : setSaved(!was);
    if (isLike) setProject({ ...project, likes: Math.max(0, project.likes + (was ? -1 : 1)) });
    try { await P.setProjectReaction(table, pid, user.id, !was); } catch (e: any) { isLike ? setLiked(was) : setSaved(was); Alert.alert('Hata', e.message); }
  };
  const apply = async () => {
    if (message.trim().length < 10) { setError('Mesajın en az 10 karakter olmalı.'); return; }
    setBusy(true); setError('');
    try {
      const cvPath = cv ? await uploadCv(cv.uri, user.id) : null;
      await P.sendApplication(user.id, { projectId: pid, role: role || null, message: message.trim(), cvPath });
      setAppStatus('pending'); setApplying(false); setDone('Başvurun gönderildi. Proje sahibi bilgilendirildi.');
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const contact = async () => { try { router.push(`/chat/${await openConversation(project.ownerId)}`); } catch (e: any) { Alert.alert('Hata', e.message); } };
  const changeStatus = (s: string) => Alert.alert('Durum', `"${s}" olarak güncellensin mi?`, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Güncelle', onPress: async () => { try { await P.updateProjectStatus(pid, s); setProject({ ...project, status: s }); } catch (e: any) { Alert.alert('Hata', e.message); } } }]);
  const remove = () => Alert.alert('Proje silinsin mi?', 'Bu işlem geri alınamaz.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await P.deleteProject(pid); router.back(); } catch (e: any) { Alert.alert('Hata', e.message); } } }]);

  return (
    <Screen onRefresh={load}>
      {project.image ? <Image source={{ uri: project.image }} style={{ height: 180, borderRadius: 14 }} contentFit="cover" /> : null}
      <Row style={{ flexWrap: 'wrap' }}><Chip label={project.type} /><Chip label={project.status} tone={project.status === 'Takım Arıyor' ? 'gold' : undefined} />{project.department ? <Chip label={project.department} /> : null}</Row>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.heading }}>{project.title}</Text>
      <Text style={{ color: colors.textSoft, fontSize: 15, lineHeight: 22 }}>{project.summary}</Text>
      <Row style={{ gap: 20 }}>
        <Pressable onPress={() => react('project_likes')} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Ionicons name={liked ? 'heart' : 'heart-outline'} size={24} color={liked ? colors.like : colors.textSoft} /><Text style={{ color: colors.textSoft, fontWeight: '600' }}>{project.likes}</Text></Pressable>
        <Pressable onPress={() => react('project_saves')}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={23} color={saved ? colors.primary : colors.textSoft} /></Pressable>
      </Row>
      <Notice message={done} />
      <ErrorBanner message={error} />
      <Card onPress={() => router.push(`/profile/${project.ownerId}`)}><Row><Avatar uri={owner.avatar} name={owner.name} size={44} /><View><Text style={{ fontWeight: '700', color: colors.text }}>{owner.name}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>Proje sahibi · {formatDate(project.createdAt)}</Text></View></Row></Card>
      <SectionTitle>Açıklama</SectionTitle>
      <Text style={{ color: colors.text, lineHeight: 22 }}>{project.description}</Text>
      {project.goal ? (<><SectionTitle>Hedef</SectionTitle><Text style={{ color: colors.text, lineHeight: 22 }}>{project.goal}</Text></>) : null}
      {project.technologies.length ? (<><SectionTitle>Teknolojiler</SectionTitle><Row style={{ flexWrap: 'wrap' }}>{project.technologies.map((t) => <Chip key={t} label={t} />)}</Row></>) : null}
      {project.tags.length ? <Row style={{ flexWrap: 'wrap' }}>{project.tags.map((t) => <Chip key={t} label={`#${t}`} />)}</Row> : null}
      {project.lookingFor.length ? (<><SectionTitle>Aranan roller</SectionTitle>{project.lookingFor.map((r: any, i: number) => <Text key={i} style={{ color: colors.text }}>• {r.role}{r.count > 1 ? ` (${r.count})` : ''}{r.skills?.[0] ? ` — ${r.skills[0]}` : ''}</Text>)}</>) : null}
      {project.team.length ? (<><SectionTitle>Takım</SectionTitle>{project.team.map((t) => { const u = getUser(t.userId); return <Pressable key={t.userId} onPress={() => router.push(`/profile/${t.userId}`)}><Row style={{ paddingVertical: 4 }}><Avatar uri={u.avatar} name={u.name} size={34} /><Text style={{ color: colors.text }}>{u.name} <Text style={{ color: colors.muted }}>· {t.role || 'Takım üyesi'}</Text></Text></Row></Pressable>; })}</>) : null}

      {mine || project.team.some((m) => m.userId === user.id) ? (
        <View style={{ gap: 6 }}>
          <SectionTitle>Ekip Sohbeti</SectionTitle>
          <Text style={{ color: colors.muted, fontSize: 12 }}>Yalnızca bu projenin takım üyeleri görür. Yeni mesajlar bildirim olarak gelir.</Text>
          <TeamChat projectId={pid} />
        </View>
      ) : null}

      {mine ? (
        <Card style={{ gap: 10 }}>
          <SectionTitle>Proje yönetimi</SectionTitle>
          <Button title="Başvuruları gör" onPress={() => router.push(`/applications/${pid}`)} />
          <Button variant="secondary" title="Düzenle" onPress={() => router.push(`/project/new?edit=${pid}`)} />
          <SelectField label="Durum" value={project.status} options={Object.values(PROJECT_STATUSES)} onChange={changeStatus} />
          <Button variant="danger" title="Projeyi sil" onPress={remove} />
        </Card>
      ) : (
        <Card style={{ gap: 10 }}>
          {appStatus ? <Notice message={appStatus === 'accepted' ? 'Başvurun kabul edildi 🎉' : appStatus === 'rejected' ? 'Başvurun reddedildi.' : 'Başvurun inceleniyor.'} /> : project.status === 'Takım Arıyor' ? (
            applying ? (<>
              <SectionTitle>Takıma katıl</SectionTitle>
              {roles.length ? <SelectField label="Rol (isteğe bağlı)" value={role} options={roles} onChange={setRole} /> : null}
              <Field label="Mesajın" multiline value={message} onChangeText={setMessage} maxLength={1200} hint="Kendini ve neden katılmak istediğini anlat (en az 10 karakter)." />
              <Button variant="secondary" title={cv ? `CV: ${cv.name}` : 'CV ekle (PDF, en fazla 5 MB)'} onPress={async () => { try { const r = await pickPdf(5); if (r) setCv(r); } catch (e: any) { setError(e.message); } }} />
              <Button title="Başvuruyu gönder" onPress={apply} loading={busy} />
              <Button variant="ghost" title="Vazgeç" onPress={() => setApplying(false)} />
            </>) : <Button title="Takıma katıl" onPress={() => setApplying(true)} />
          ) : <Text style={{ color: colors.muted }}>Bu proje şu an takım aramıyor.</Text>}
          <Button variant="secondary" title="Proje sahibiyle iletişime geç" onPress={contact} />
        </Card>
      )}
      <SectionTitle>Yorumlar ({comments.length})</SectionTitle>
      <Comments items={comments.map((c) => ({ id: c.id, userId: c.userId, text: c.text, createdAt: c.createdAt }))}
        canDelete={(c) => c.userId === user.id || mine || isAdmin}
        onAdd={async (t) => { const c = await P.addProjectComment(pid, user.id, t); setComments((p) => [...p, c]); }}
        onDelete={async (c) => { await P.deleteProjectComment(c.id); setComments((p) => p.filter((x) => x.id !== c.id)); }} />
    </Screen>
  );
}
