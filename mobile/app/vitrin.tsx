import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../src/components/T';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, EmptyState, ErrorBanner, Loading, Screen } from '../src/components/ui';
import ProjectCard from '../src/components/ProjectCard';
import { colors } from '../src/theme';
import { useAuth } from '../src/context/AuthContext';
import { supabase } from '../src/lib/supabase';
import { PROJECT_SELECT, Project, toProject } from '../src/lib/mappers';
import { profilesOf } from '../src/lib/projects';
import { PROJECT_STATUSES } from '../src/lib/constants';
import { t } from '../src/i18n';

/** Showcase (web /vitrin): project of the week (weekly_project_id RPC) + completed projects. Real database data only. */
export default function Showcase() {
  const router = useRouter();
  const { cacheProfiles, getUser } = useAuth();
  const [weekly, setWeekly] = useState<Project | null>(null);
  const [done, setDone] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      let w: Project | null = null;
      try {
        const { data: id } = await supabase.rpc('weekly_project_id');
        if (id) { const { data } = await supabase.from('projects').select(PROJECT_SELECT).eq('id', id).maybeSingle(); if (data) w = toProject(data); }
      } catch { /* RPC missing → no weekly project, same as web */ }
      const { data: fin, error: e } = await supabase.from('projects').select(PROJECT_SELECT).eq('status', PROJECT_STATUSES.DONE).order('created_at', { ascending: false }).limit(30);
      if (e) throw new Error(e.message);
      const list = (fin || []).map(toProject);
      cacheProfiles(await profilesOf([...(w ? [w] : []), ...list]));
      setWeekly(w); setDone(list);
    } catch (e: any) { setError(e.message || 'Projeler yüklenemedi.'); }
    setLoading(false);
  }, [cacheProfiles]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Loading />;
  const owner = weekly ? getUser(weekly.ownerId) : null;
  return (
    <Screen onRefresh={load}>
      <Text style={{ color: colors.textSoft }}>{t('FSMVÜ öğrencilerinin hayata geçirdiği projeler.')}</Text>
      <ErrorBanner message={error} onRetry={load} />
      {weekly ? (
        <Pressable onPress={() => router.push(`/project/${weekly.id}`)} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 18, overflow: 'hidden' }} accessibilityRole="button">
          {weekly.image ? <Image source={{ uri: weekly.image }} style={{ height: 170 }} contentFit="cover" /> : null}
          <View style={{ padding: 14, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ionicons name="sparkles" size={14} color={colors.gold} /><Text style={{ color: colors.gold, fontWeight: '800', fontSize: 12 }}>{t('Haftanın projesi')}</Text></View>
            <Text style={{ fontSize: 19, fontWeight: '800', color: colors.heading }}>{weekly.title}</Text>
            <Text style={{ color: colors.textSoft }} numberOfLines={3}>{weekly.summary}</Text>
            {owner ? <Text style={{ color: colors.muted, fontSize: 13 }}>{owner.name} · {t('{n} beğeni', { n: weekly.likes })} · {t('{n} yorum', { n: weekly.commentCount })}</Text> : null}
          </View>
        </Pressable>
      ) : null}
      <Text style={{ fontSize: 17, fontWeight: '800', color: colors.heading }}>{t('Tamamlanan Projeler')}</Text>
      {done.length === 0 ? (
        <EmptyState title={t('Henüz tamamlanan proje yok')} text={t('Projeni bitirdiğinde proje sayfasından durumunu “Tamamlandı” yap; burada sergilensin.')} action={<Button small title={t('Proje ilanı')} onPress={() => router.push('/project/new')} />} />
      ) : done.map((p) => <ProjectCard key={p.id} project={p} />)}
    </Screen>
  );
}
