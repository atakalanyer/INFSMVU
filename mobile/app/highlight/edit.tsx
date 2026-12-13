import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text, tp } from '../../src/components/T';
import { Alert } from '../../src/lib/alert';
import { Button, ErrorBanner, Loading, Row, Screen } from '../../src/components/ui';
import { colors, radius } from '../../src/theme';
import { useAuth } from '../../src/context/AuthContext';
import { inappropriateMsg, isInappropriate } from '../../src/lib/contentFilter';
import { Highlight, Story, createHighlight, deleteHighlight, fetchArchive, fetchHighlights, highlightDiff, updateHighlight } from '../../src/lib/stories';
import { timeAgo } from '../../src/lib/mappers';

const thumb = (s: Story) => (s.type === 'video' ? s.poster : s.src);

/** Create / edit a highlight: title, stories from my archive (incl. expired, kept 30 days), cover, delete. Same tables as web HighlightModal. */
export default function HighlightEdit() {
  const { id, story } = useLocalSearchParams<{ id?: string; story?: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const [archive, setArchive] = useState<Story[] | null>(null);
  const [hl, setHl] = useState<Highlight | null>(null);
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState<string[]>(story ? [String(story)] : []);
  const [cover, setCover] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const orig = useRef<string[]>([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const a = await fetchArchive(user.id);
        let mineHl: Highlight | undefined;
        if (id) {
          mineHl = (await fetchHighlights(user.id, user.id)).find((h) => h.id === id);
          if (!mineHl) { setError('Öne çıkan bulunamadı.'); }
          else { setHl(mineHl); setTitle(mineHl.title); setPicked(mineHl.stories.map((s) => s.id)); orig.current = mineHl.stories.map((s) => s.id); setCover(mineHl.coverStoryId); }
        }
        // stories of other highlights that already expired are not in my archive list; keep them selectable
        const extra = (mineHl?.stories || []).filter((s) => !a.some((x) => x.id === s.id));
        setArchive([...a, ...extra].sort((x, y) => +new Date(y.createdAt) - +new Date(x.createdAt)));
      } catch (e: any) { setError(e.message); setArchive([]); }
    })();
  }, [user, id]);

  const save = async () => {
    if (!user || busy) return;
    const t = title.trim();
    if (!t) { setError('Öne çıkan için bir ad yaz.'); return; }
    if (isInappropriate(t)) { setError(inappropriateMsg()); return; }
    if (!picked.length) { setError('En az bir hikâye seç.'); return; }
    setBusy(true); setError('');
    try {
      const d = highlightDiff(orig.current, picked, cover);
      if (hl) await updateHighlight(hl.id, { title: t, ...d });
      else await createHighlight(user.id, t, picked, d.coverStoryId);
      router.back();
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const remove = () => Alert.alert('Öne çıkan silinsin mi?', 'Hikâyeler arşivinde kalır.', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: async () => { try { await deleteHighlight(hl!.id); router.back(); } catch (e: any) { setError(e.message); } } }]);

  if (archive === null) return <Loading />;
  const byId = Object.fromEntries(archive.map((x) => [x.id, x]));
  const inList = picked.map((pid) => byId[pid]).filter(Boolean) as Story[];
  const available = archive.filter((x) => !picked.includes(x.id));
  const coverId = cover && picked.includes(cover) ? cover : picked[0] || null;
  const Thumb = ({ s: st, size }: { s: Story; size: number }) => (thumb(st) ? <Image source={{ uri: thumb(st) }} style={{ width: size, height: size * (16 / 9), borderRadius: 10 }} contentFit="cover" /> : <View style={{ width: size, height: size * (16 / 9), borderRadius: 10, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="videocam" size={22} color={colors.muted} /></View>);
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: colors.primary, padding: 2, overflow: 'hidden', backgroundColor: colors.surface2 }}>
          {coverId && byId[coverId] && thumb(byId[coverId]) ? <Image source={{ uri: thumb(byId[coverId]) }} style={{ flex: 1, borderRadius: 40 }} contentFit="cover" /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="image-outline" size={24} color={colors.muted} /></View>}
        </View>
        <Text style={{ color: colors.muted, fontSize: 12 }}>Kapak</Text>
      </View>
      <TextInput value={title} onChangeText={(t) => setTitle(t.slice(0, 30))} placeholder={tp('Öne çıkan adı')} placeholderTextColor={colors.placeholder} maxLength={30} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.text, fontSize: 16 }} />

      <Text style={{ color: colors.heading, fontWeight: '800' }}>Bu öne çıkandaki hikâyeler ({inList.length})</Text>
      {inList.length ? <Text style={{ color: colors.muted, fontSize: 12 }}>Kapak yapmak için ⭐'a, çıkarmak için ✕'e dokun.</Text> : <Text style={{ color: colors.muted }}>Henüz hikâye seçmedin. Aşağıdaki arşivden ekle.</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {inList.map((st) => (
          <View key={st.id} style={{ width: 96 }}>
            <Thumb s={st} size={96} />
            <Pressable onPress={() => setPicked((p) => p.filter((x) => x !== st.id))} hitSlop={6} accessibilityLabel="Hikâyeyi çıkar" style={{ position: 'absolute', top: 4, right: 4, backgroundColor: '#000a', borderRadius: 12, padding: 2 }}><Ionicons name="close" size={18} color="#fff" /></Pressable>
            <Pressable onPress={() => setCover(st.id)} hitSlop={6} accessibilityLabel="Kapak yap" style={{ position: 'absolute', top: 4, left: 4, backgroundColor: '#000a', borderRadius: 12, padding: 2 }}><Ionicons name={coverId === st.id ? 'star' : 'star-outline'} size={18} color={coverId === st.id ? '#f6c95e' : '#fff'} /></Pressable>
            <Text style={{ color: colors.muted, fontSize: 10, textAlign: 'center', marginTop: 2 }}>{timeAgo(st.createdAt)}</Text>
          </View>
        ))}
      </ScrollView>

      <Text style={{ color: colors.heading, fontWeight: '800' }}>Arşivden ekle ({available.length})</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>Süresi dolan hikâyelerin 30 gün arşivde kalır.</Text>
      {!archive.length ? <Text style={{ color: colors.muted, textAlign: 'center', padding: 24 }}>Henüz arşivlenmiş hikâyen yok. Önce bir hikâye paylaş.</Text> : null}
      <Row style={{ flexWrap: 'wrap', gap: 8 }}>
        {available.map((st) => (
          <Pressable key={st.id} onPress={() => setPicked((p) => [...p, st.id])} style={{ width: '31%', aspectRatio: 9 / 16, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface2 }} accessibilityLabel="Hikâyeyi ekle">
            {thumb(st) ? <Image source={{ uri: thumb(st) }} style={{ flex: 1 }} contentFit="cover" /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="videocam" size={22} color={colors.muted} /></View>}
            <Text style={{ position: 'absolute', left: 4, bottom: 4, color: '#fff', fontSize: 10, backgroundColor: '#0009', paddingHorizontal: 4, borderRadius: 4 }}>{timeAgo(st.createdAt)}</Text>
            <Ionicons name="add-circle" size={24} color={colors.primary} style={{ position: 'absolute', top: 4, right: 4 }} />
          </Pressable>
        ))}
      </Row>
      <ErrorBanner message={error} />
      <Button title={hl ? 'Kaydet' : 'Oluştur'} onPress={save} loading={busy} />
      {hl ? <Button variant="danger" title="Öne çıkanı sil" onPress={remove} /> : null}
    </Screen>
  );
}
