import React, { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { Text } from '../../src/components/T';
import { useLocalSearchParams } from 'expo-router';
import { Button, Card, EmptyState, Loading, Screen } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { supabase } from '../../src/lib/supabase';
import { useAuth } from '../../src/context/AuthContext';
import { localeCode, t } from '../../src/i18n';

type Cert = { title: string; date: string; campus?: string; club?: string; at: string };

/** Attendance certificate: same data as the web /belge/:eventId page (event_checkins + events + clubs). */
export default function Certificate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [cert, setCert] = useState<Cert | null | undefined>(undefined);
  useEffect(() => {
    (async () => {
      if (!user) return;
      const { data: ck } = await supabase.from('event_checkins').select('created_at').eq('event_id', id).eq('user_id', user.id).maybeSingle();
      if (!ck) { setCert(null); return; }
      const { data: e } = await supabase.from('events').select('title,event_date,campus,clubs(name)').eq('id', id).maybeSingle();
      const club: any = Array.isArray((e as any)?.clubs) ? (e as any).clubs[0] : (e as any)?.clubs;
      setCert(e ? { title: e.title, date: e.event_date, campus: e.campus || undefined, club: club?.name, at: ck.created_at } : null);
    })();
  }, [id, user]);

  if (cert === undefined) return <Loading />;
  if (!cert) return <Screen><EmptyState title="Belge bulunamadı" text="Bu etkinlik için yoklama kaydın yok. Belge, etkinlikte yoklaman alındıktan sonra oluşur." /></Screen>;
  const date = new Date(cert.date).toLocaleDateString(localeCode(), { day: 'numeric', month: 'long', year: 'numeric' });
  const no = String(id).slice(0, 8).toUpperCase();
  const share = () => Share.share({ message: `${t('Katılım belgesi')}: ${user?.name} — “${cert.title}” (${date}). ${t('Belge No')}: ${no}` });
  return (
    <Screen>
      <Card style={{ alignItems: 'center', gap: 10, borderColor: colors.primary, borderWidth: 2, paddingVertical: 28 }}>
        <Text style={{ color: colors.muted, fontSize: 11, letterSpacing: 1, textAlign: 'center' }}>FATİH SULTAN MEHMET VAKIF ÜNİVERSİTESİ · İNFSMVÜ</Text>
        <Text style={{ fontSize: 26, fontWeight: '800', color: colors.primary }}>Katılım Belgesi</Text>
        <Text style={{ color: colors.textSoft }}>Bu belge, aşağıdaki kişinin</Text>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.heading, textAlign: 'center' }}>{user?.name}</Text>
        <Text style={{ color: colors.textSoft, textAlign: 'center' }}>{date}{cert.campus ? ` · ${cert.campus}` : ''}{cert.club ? ` · ${cert.club}` : ''}</Text>
        <Text style={{ fontSize: 19, fontWeight: '800', color: colors.heading, textAlign: 'center' }}>“{cert.title}”</Text>
        <Text style={{ color: colors.textSoft }}>etkinliğine katıldığını belgeler.</Text>
        <View style={{ height: 1, backgroundColor: colors.border, alignSelf: 'stretch', marginVertical: 6 }} />
        <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Belge No')}: {no}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Doğrulandı')}: {new Date(cert.at).toLocaleString(localeCode())}</Text>
      </Card>
      <Button title="Paylaş" onPress={share} />
    </Screen>
  );
}
