import React, { useEffect, useState } from 'react';
import { Share } from 'react-native';
import { Text } from '../../src/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, ErrorBanner, Field, Notice, Screen } from '../../src/components/ui';
import { colors } from '../../src/theme';
import { checkinCode, eventCheckin } from '../../src/lib/clubs';

/** Attendee: enter the code (or open the infsmvu://checkin/<id>?k=<code> link). Organizer (?manage=1): see/share the code. */
export default function Checkin() {
  const { id, k, manage } = useLocalSearchParams<{ id: string; k?: string; manage?: string }>();
  const router = useRouter();
  const [code, setCode] = useState(k ? String(k) : '');
  const [mine, setMine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  useEffect(() => { if (manage) checkinCode(String(id)).then(setMine).catch((e) => setError(e.message)); }, [manage, id]);
  const submit = async () => {
    setBusy(true); setError(''); setOk('');
    try { await eventCheckin(String(id), code.trim()); setOk('Yoklaman alındı ✓'); } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  if (manage) {
    return (
      <Screen>
        <Card style={{ gap: 8, alignItems: 'center' }}>
          <Text style={{ color: colors.muted }}>Yoklama kodu</Text>
          <Text selectable style={{ fontSize: 28, fontWeight: '800', letterSpacing: 2, color: colors.heading }}>{mine || '—'}</Text>
          <Text style={{ color: colors.muted, textAlign: 'center' }}>Yoklama yalnızca etkinlik günü alınabilir.</Text>
        </Card>
        <ErrorBanner message={error} />
        {mine ? <Button title="Bağlantıyı paylaş" onPress={() => Share.share({ message: `Yoklama: infsmvu://checkin/${id}?k=${mine}` })} /> : null}
      </Screen>
    );
  }
  return (
    <Screen>
      <Text style={{ color: colors.text }}>Etkinlik organizatörünün paylaştığı yoklama kodunu gir.</Text>
      <Field label="Yoklama kodu" autoCapitalize="none" value={code} onChangeText={setCode} />
      <ErrorBanner message={error} /><Notice message={ok} />
      {ok ? <Button title="Katılım belgesini gör" variant="secondary" onPress={() => router.push(`/certificate/${id}`)} /> : null}
      <Button title="Yoklamayı gönder" onPress={submit} loading={busy} disabled={!code.trim()} />
    </Screen>
  );
}
