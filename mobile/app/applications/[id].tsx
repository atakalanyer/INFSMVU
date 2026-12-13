import React, { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { Text } from '../../src/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Button, Card, Chip, EmptyState, ErrorBanner, Loading, Row, Screen } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { useAuth } from '../../src/context/AuthContext';
import { Application, cvLink, fetchApplications, reviewApplication } from '../../src/lib/projects';
import { timeAgo } from '../../src/lib/mappers';

export default function Applications() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { getUser, cacheProfiles } = useAuth();
  const [list, setList] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const r = await fetchApplications(String(id)); setList(r.list); cacheProfiles(r.profiles); } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [id, cacheProfiles]);
  useEffect(() => { load(); }, [load]);
  const review = async (a: Application, s: 'accepted' | 'rejected') => {
    try { await reviewApplication(a.id, s); setList((p) => p.map((x) => (x.id === a.id ? { ...x, status: s } : x))); } catch (e: any) { Alert.alert('Hata', e.message); }
  };
  if (loading) return <Loading />;
  return (
    <Screen onRefresh={load}>
      <ErrorBanner message={error} onRetry={load} />
      {list.length === 0 ? <EmptyState title="Henüz başvuru yok" /> : list.map((a) => {
        const u = getUser(a.applicantId);
        return (
          <Card key={a.id} style={{ gap: 8 }}>
            <Row><Avatar uri={u.avatar} name={u.name} size={40} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.text }} onPress={() => router.push(`/profile/${a.applicantId}`)}>{u.name}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{a.kind === 'contact' ? 'İletişim' : 'Katılma'} · {timeAgo(a.createdAt)}{a.role ? ` · ${a.role}` : ''}</Text></View><Chip label={a.status === 'accepted' ? 'Kabul' : a.status === 'rejected' ? 'Red' : 'Bekliyor'} tone={a.status === 'accepted' ? 'success' : a.status === 'rejected' ? 'danger' : 'gold'} /></Row>
            <Text style={{ color: colors.text }}>{a.message}</Text>
            {a.cvPath ? <Button small variant="ghost" title="CV'yi aç" onPress={async () => { try { Linking.openURL(await cvLink(a.cvPath!)); } catch (e: any) { Alert.alert('Hata', e.message); } }} /> : null}
            {a.kind === 'join' && a.status === 'pending' ? <Row><Button small title="Kabul et" onPress={() => review(a, 'accepted')} style={{ flex: 1 }} /><Button small variant="secondary" title="Reddet" onPress={() => review(a, 'rejected')} style={{ flex: 1 }} /></Row> : null}
          </Card>
        );
      })}
    </Screen>
  );
}
