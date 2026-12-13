import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, View } from 'react-native';

import { useRouter } from 'expo-router';
import { Button, Chip, EmptyState, ErrorBanner, Field, Loading, Row, SectionTitle, Segmented } from '../../src/components/ui';
import ProjectCard from '../../src/components/ProjectCard';
import PersonRow from '../../src/components/PersonRow';
import { colors } from '../../src/theme';
import { Project } from '../../src/lib/mappers';
import { fetchProjects } from '../../src/lib/projects';
import { Person, followSuggestions, searchPeople } from '../../src/lib/people';
import { PROJECT_STATUSES, PROJECT_TYPES } from '../../src/lib/constants';
import { useAuth } from '../../src/context/AuthContext';

export default function Explore() {
  const router = useRouter();
  const { cacheProfiles, user } = useAuth();
  const [mode, setMode] = useState('projects');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [pLoading, setPLoading] = useState(false);

  const load = useCallback(async (isMore = false, isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError('');
    try {
      const r = await fetchProjects(isMore ? projects.length : 0);
      cacheProfiles(r.profiles);
      setProjects((p) => (isMore ? [...p, ...r.list.filter((n) => !p.some((x) => x.id === n.id))] : r.list));
      setMore(r.more);
    } catch (e: any) { setError(e.message); }
    setLoading(false); setRefreshing(false);
  }, [projects.length, cacheProfiles]);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  // People search (debounced) / suggestions when the box is empty
  useEffect(() => {
    if (mode !== 'people') return;
    setPLoading(true);
    const t = setTimeout(async () => {
      try { setPeople(q.trim() ? await searchPeople(q) : await followSuggestions(20)); } catch { setPeople([]); }
      setPLoading(false);
    }, 300);
    return () => clearTimeout(t);
  }, [mode, q]);

  const filtered = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    return projects.filter((p) =>
      (!type || p.type === type) && (!status || p.status === status) && (!onlyMine || p.ownerId === user?.id) &&
      (!s || [p.title, p.summary, p.department, ...p.tags, ...p.technologies].join(' ').toLocaleLowerCase('tr').includes(s)));
  }, [projects, q, type, status, onlyMine, user?.id]);

  const head = (
    <View style={{ gap: 10, paddingBottom: 8 }}>
      <Segmented value={mode} onChange={setMode} options={[{ id: 'projects', label: 'Projeler' }, { id: 'people', label: 'Kişiler' }]} />
      <Field placeholder={mode === 'projects' ? 'Proje, teknoloji, etiket ara…' : 'Kişi ara (ad, bölüm, beceri)…'} value={q} onChangeText={setQ} autoCapitalize="none" returnKeyType="search" />
      {mode === 'projects' ? (<>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row>
          <Chip label="Tüm türler" active={!type} onPress={() => setType('')} />
          {PROJECT_TYPES.map((t) => <Chip key={t} label={t} active={type === t} onPress={() => setType(type === t ? '' : t)} />)}
        </Row></ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row>
          <Chip label="Tüm durumlar" active={!status} onPress={() => setStatus('')} />
          {Object.values(PROJECT_STATUSES).map((t) => <Chip key={t} label={t} active={status === t} onPress={() => setStatus(status === t ? '' : t)} />)}
          <Chip label="Projelerim" active={onlyMine} onPress={() => setOnlyMine(!onlyMine)} />
        </Row></ScrollView>
        <Button title="Proje ilanı ver" variant="secondary" onPress={() => router.push('/project/new')} />
      </>) : <SectionTitle>{q.trim() ? 'Sonuçlar' : 'Sana önerilenler'}</SectionTitle>}
      <ErrorBanner message={error} onRetry={() => load()} />
    </View>
  );
  if (mode === 'people') {
    return (
      <FlatList data={people} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16 }} ListHeaderComponent={head} keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <PersonRow id={item.id} name={item.name} avatar={item.avatar} role={item.role} subtitle={item.department || item.headline} iFollow={item.iFollow} />}
        ListEmptyComponent={pLoading ? <Loading /> : <EmptyState title="Kimse bulunamadı" />} />
    );
  }
  if (loading) return <Loading />;
  return (
    <FlatList data={filtered} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16, gap: 14 }} ListHeaderComponent={head} keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => <ProjectCard project={item} />}
      ListEmptyComponent={error ? undefined : <EmptyState title="Proje bulunamadı" text="Filtreleri değiştirmeyi dene." />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(false, true)} tintColor={colors.primary} />}
      onEndReached={() => { if (more) load(true); }} onEndReachedThreshold={0.5} />
  );
}
