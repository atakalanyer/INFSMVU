import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Switch, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { GREETING_PREF } from '../src/components/FeedWelcome';
import { Ionicons } from '@expo/vector-icons';
import { Alert } from '../src/lib/alert';
import { Text } from '../src/components/T';
import { Avatar, Button, Card, ErrorBanner, Field, Notice, Row, Screen, SectionTitle, Segmented } from '../src/components/ui';
import { usePrefs } from '../src/context/PrefsContext';
import { LANGS, t } from '../src/i18n';
import { ACCENTS, colors } from '../src/theme';
import { useAuth } from '../src/context/AuthContext';
import { supabase } from '../src/lib/supabase';
import { errText } from '../src/lib/errors';
import { savePrefs, savePrivacy, setShowStatus } from '../src/lib/misc';
import { blockUser, loadBlocked, unblockUser } from '../src/lib/messages';
import { deleteAccount, requestOtp, resetPassword } from '../src/lib/api';
import { validatePassword } from '../src/lib/validators';
import { API_URL } from '../src/lib/config';
import { PROFILE_COLUMNS, User, toUser } from '../src/lib/mappers';

type Flow = null | { kind: 'password' | 'delete'; token: string };

/** Same groups -> notification types as the web NotificationSettingsPage (notify() reads muted_types). */
const NOTIF_GROUPS = [
  { id: 'likes', label: 'Beğeniler', text: 'Gönderi ve yorum beğenileri', types: ['post_like', 'comment_like', 'like'] },
  { id: 'comments', label: 'Yorumlar', text: 'Gönderilerine gelen yorumlar', types: ['post_comment', 'comment'] },
  { id: 'tags', label: 'Etiketler', text: 'Gönderi ve hikâyelerde etiketlenme', types: ['post_tag', 'story_mention', 'post_mention'] },
  { id: 'follows', label: 'Takipçiler', text: 'Seni takip edenler', types: ['follow'] },
  { id: 'messages', label: 'Mesajlar', text: 'Yeni mesajlar', types: ['message', 'team_chat'] },
  { id: 'projects', label: 'Projeler', text: 'Başvurular ve sonuçları', types: ['join', 'application', 'application_result'] },
  { id: 'clubs', label: 'Kulüpler', text: 'Duyurular, başvuru sonuçları, etkinlik hatırlatmaları', types: ['club_join', 'club_result', 'club_announcement', 'event_reminder'] },
];

const ACCENT_NAMES: Record<string, string> = { bordo: 'FSMVÜ bordo', lacivert: 'Lacivert', zumrut: 'Zümrüt', mor: 'Mor', gunbatimi: 'Gün batımı' };

export default function Settings() {
  const { user, signOut, refreshUser } = useAuth();
  const { lang, setLang, themePref, setThemePref, accent, setAccent } = usePrefs();
  const router = useRouter();
  const [greet, setGreet] = useState(true);
  useEffect(() => { AsyncStorage.getItem(GREETING_PREF).then((v) => setGreet(v !== 'kapali')).catch(() => {}); }, []);
  const [hidden, setHidden] = useState(!!user?.prefs?.aramadaGizle);
  const [contactOpen, setContactOpen] = useState(!!user?.prefs?.iletisimAcik);
  const [emailOn, setEmailOn] = useState(true);
  const [pushOn, setPushOn] = useState(true);
  const [muted, setMuted] = useState<string[]>([]);
  const [status, setStatus] = useState(true);
  const [blocked, setBlocked] = useState<User[]>([]);
  const [flow, setFlow] = useState<Flow>(null);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data }, ids] = await Promise.all([supabase.from('notification_prefs').select('email_on,push_on,muted_types').eq('user_id', user.id).maybeSingle(), loadBlocked()]);
    if (data) { setEmailOn(data.email_on !== false); setPushOn(data.push_on !== false); setMuted(data.muted_types || []); }
    if (ids.length) { const { data: p } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids); setBlocked((p || []).map(toUser).filter(Boolean) as User[]); } else setBlocked([]);
  }, [user]);
  useEffect(() => { load().catch(() => {}); }, [load]);
  if (!user) return null;

  const run = async (fn: () => Promise<void>, ok = 'Kaydedildi.'): Promise<boolean> => { setError(''); setInfo(''); try { await fn(); setInfo(ok); return true; } catch (e: any) { setError(e.message); return false; } };
  const savePref = (patch: Record<string, any>, revert: () => void) => run(async () => {
    const { error: e } = await supabase.from('notification_prefs').upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() });
    if (e) { revert(); throw new Error(errText(e, 'Kaydedilemedi.')); }
  });
  const startFlow = async (kind: 'password' | 'delete') => {
    setBusy(true); setError('');
    try { const r = await requestOtp(user.email); setFlow({ kind, token: r.token }); setCode(''); setPw(''); setInfo('Doğrulama kodu e-postana gönderildi.'); } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const finishFlow = async () => {
    if (!flow) return;
    setBusy(true); setError('');
    try {
      if (flow.kind === 'password') {
        const v = validatePassword(pw); if (v) throw new Error(v);
        await resetPassword({ email: user.email, password: pw, code, token: flow.token });
        setInfo('Parolan güncellendi.'); setFlow(null);
      } else {
        await deleteAccount(code, flow.token);
        await signOut();
      }
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  return (
    <Screen>
      <Card style={{ gap: 4 }}><Text style={{ fontWeight: '800', color: colors.heading, fontSize: 16 }}>{user.name}</Text><Text style={{ color: colors.muted }}>{user.email}</Text></Card>
      <Notice message={info} /><ErrorBanner message={error} />
      <SectionTitle>Gizlilik</SectionTitle>
      <Card style={{ gap: 12 }}>
        <SectionTitle>Görünüm</SectionTitle>
        <Text style={{ color: colors.muted }}>Tema</Text>
        <Segmented value={themePref} onChange={(v) => setThemePref(v as any)} options={[{ id: 'system', label: 'Sistem' }, { id: 'light', label: 'Açık' }, { id: 'dark', label: 'Koyu' }]} />
        <Text style={{ color: colors.muted }}>Vurgu rengi</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {ACCENTS.map((a) => (
            <Pressable key={a.id} onPress={() => { setAccent(a.id); savePrefs({ vurgu: a.id }).catch(() => {}); }} accessibilityRole="radio" accessibilityState={{ selected: accent === a.id }} accessibilityLabel={t(ACCENT_NAMES[a.id])} style={{ alignItems: 'center', gap: 4, width: 64 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: a.color, alignItems: 'center', justifyContent: 'center', borderWidth: accent === a.id ? 3 : 0, borderColor: colors.heading }}>{accent === a.id ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}</View>
              <Text style={{ fontSize: 11, color: colors.textSoft }}>{t(ACCENT_NAMES[a.id])}</Text>
            </Pressable>
          ))}
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ color: colors.text, flex: 1 }}>Asistan selamı (girişte kısa karşılama)</Text>
          <Switch value={greet} onValueChange={(v) => { setGreet(v); AsyncStorage.setItem(GREETING_PREF, v ? 'acik' : 'kapali').catch(() => {}); }} accessibilityLabel={t('Asistan selamı (girişte kısa karşılama)')} />
        </Row>
        <Button variant="secondary" title="Turu yeniden başlat" onPress={() => router.push('/(tabs)?tur=1')} />
        <Text style={{ color: colors.muted }}>Dil</Text>
        <Segmented value={lang} onChange={(v) => setLang(v as any)} options={LANGS.map((l) => ({ id: l.id, label: l.label }))} />
      </Card>
      <Card style={{ gap: 12 }}>
        <Row style={{ justifyContent: 'space-between' }}><Text style={{ flex: 1, color: colors.text }}>Kişi aramasında gizle</Text><Switch value={hidden} trackColor={{ true: colors.primary }} onValueChange={(v) => { setHidden(v); run(() => savePrivacy({ aramadaGizle: v })).then((ok) => { if (!ok) setHidden(!v); }); }} /></Row>
        <Row style={{ justifyContent: 'space-between' }}><Text style={{ flex: 1, color: colors.text }}>İletişim bilgilerimi paylaşıma aç</Text><Switch value={contactOpen} trackColor={{ true: colors.primary }} onValueChange={(v) => { setContactOpen(v); run(() => savePrivacy({ iletisimAcik: v })).then((ok) => { if (ok) refreshUser(); else setContactOpen(!v); }); }} /></Row>
        <Row style={{ justifyContent: 'space-between' }}><Text style={{ flex: 1, color: colors.text }}>Çevrimiçi durumumu göster</Text><Switch value={status} trackColor={{ true: colors.primary }} onValueChange={(v) => { setStatus(v); run(() => setShowStatus(v)).then((ok) => { if (!ok) setStatus(!v); }); }} /></Row>
      </Card>
      <SectionTitle>Bildirimler</SectionTitle>
      <Card style={{ gap: 12 }}>
        <Row style={{ justifyContent: 'space-between' }}><Text style={{ flex: 1, color: colors.text }}>E-posta bildirimleri</Text><Switch value={emailOn} trackColor={{ true: colors.primary }} onValueChange={(v) => { setEmailOn(v); savePref({ email_on: v }, () => setEmailOn(!v)); }} /></Row>
        <Row style={{ justifyContent: 'space-between' }}><Text style={{ flex: 1, color: colors.text }}>Anlık bildirimler</Text><Switch value={pushOn} trackColor={{ true: colors.primary }} onValueChange={(v) => { setPushOn(v); savePref({ push_on: v }, () => setPushOn(!v)); }} /></Row>
        {NOTIF_GROUPS.map((g) => {
          const on = !g.types.every((x) => muted.includes(x));
          return (
            <Row key={g.id} style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}><Text style={{ color: colors.text }}>{g.label}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{g.text}</Text></View>
              <Switch value={on} trackColor={{ true: colors.primary }} onValueChange={() => { const prev = muted; const next = on ? [...new Set([...muted, ...g.types])] : muted.filter((x) => !g.types.includes(x)); setMuted(next); savePref({ muted_types: next }, () => setMuted(prev)); }} />
            </Row>
          );
        })}
      </Card>
      <SectionTitle>Engellenenler</SectionTitle>
      <Card>{blocked.length === 0 ? <Text style={{ color: colors.muted }}>Engellediğin kimse yok.</Text> : blocked.map((b) => (
        <Row key={b.id} style={{ paddingVertical: 6 }}><Avatar uri={b.avatar} name={b.name} size={36} /><Text style={{ flex: 1, color: colors.text }}>{b.name}</Text><Button small variant="secondary" title="Kaldır" onPress={() => run(async () => { await unblockUser(user.id, b.id); setBlocked((a) => a.filter((x) => x.id !== b.id)); }, 'Engel kaldırıldı.')} /></Row>
      ))}</Card>
      <SectionTitle>Hesap</SectionTitle>
      {flow ? (
        <Card style={{ gap: 10 }}>
          <Text style={{ color: colors.text }}>{flow.kind === 'password' ? 'Yeni parola belirle' : 'Hesabını kalıcı olarak silmek üzeresin. Tüm verilerin silinir.'}</Text>
          <Field label="E-postana gelen kod" keyboardType="number-pad" maxLength={6} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} />
          {flow.kind === 'password' ? <Field label="Yeni parola" secureTextEntry value={pw} onChangeText={setPw} /> : null}
          <Button variant={flow.kind === 'delete' ? 'danger' : 'primary'} title={flow.kind === 'password' ? 'Parolayı güncelle' : 'Hesabı kalıcı sil'} onPress={finishFlow} loading={busy} />
          <Button variant="ghost" title="Vazgeç" onPress={() => setFlow(null)} />
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          <Button variant="secondary" title="Parolayı değiştir" onPress={() => startFlow('password')} loading={busy} />
          <Button variant="secondary" title="Çıkış yap" onPress={() => Alert.alert('Çıkış yapılsın mı?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Çıkış yap', onPress: signOut }])} />
          <Button variant="danger" title="Hesabımı sil" onPress={() => Alert.alert('Hesap silinsin mi?', 'Bu işlem geri alınamaz. Devam etmek için e-postana kod gönderilecek.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Devam', style: 'destructive', onPress: () => startFlow('delete') }])} />
        </View>
      )}
      <SectionTitle>Yasal</SectionTitle>
      <Row><Button small variant="ghost" title="KVKK" onPress={() => Linking.openURL(`${API_URL}/kvkk`)} /><Button small variant="ghost" title="Kullanım şartları" onPress={() => Linking.openURL(`${API_URL}/kullanim-sartlari`)} /></Row>
      <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 12 }}>İNFSMVÜ Mobil 1.0.0</Text>
    </Screen>
  );
}
