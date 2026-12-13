import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Text, tp } from '../../src/components/T';
import { Button, Card, ErrorBanner, Field, Row, Screen } from '../../src/components/ui';
import { MusicChip, MusicPicker, PeoplePicker } from '../../src/components/pickers';
import { StoryOverlayLayer } from '../../src/components/StoryOverlayLayer';
import { colors, radius } from '../../src/theme';
import { useAuth } from '../../src/context/AuthContext';
import { createStory } from '../../src/lib/stories';
import { Picked } from '../../src/lib/upload';
import { Music } from '../../src/lib/music';
import { DEF_SIZE, EMOJIS, FILTERS, LIM, LOC_VARIANTS, MAX_OVERLAYS, Overlay, SIZE_RANGE, SLIDER_EMOJIS, TEXT_ALIGNS, TEXT_BGS, TEXT_COLORS, TEXT_FONTS, packOverlays } from '../../src/lib/storyFx';

type Sel = Picked & { kind: 'image' | 'video' };
const PLACES = ['FSMVÜ', 'Haliç Kampüsü', 'Topkapı Kampüsü', 'Üsküdar Kampüsü', 'Kütüphane', 'Kantin', 'İstanbul'];
const DAY = 864e5;
let oid = 0;

function VideoPreview({ uri }: { uri: string }) {
  const p = useVideoPlayer(uri, (x) => { x.loop = true; x.muted = true; x.play(); });
  return <VideoView player={p} style={{ width: '100%', height: '100%' }} contentFit="cover" nativeControls={false} />;
}
const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.surface }}>
    <Text style={{ color: on ? colors.primary : colors.textSoft, fontWeight: '600', fontSize: 13 }}>{label}</Text>
  </Pressable>
);

/** Story creator: photo/video, stickers (text, emoji, mention, poll, question, slider, countdown, clock, location), filters, music, caption. Same table/columns as the web StoryCreator. */
export default function NewStory() {
  const { user } = useAuth();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const W = Math.min(260, width - 80), H = Math.round((W * 16) / 9);
  const [sel, setSel] = useState<Sel | null>(null);
  const [caption, setCaption] = useState('');
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [filter, setFilter] = useState('none');
  const [music, setMusic] = useState<Music | null>(null);
  const [sheet, setSheet] = useState<null | 'music' | 'mention' | 'emoji' | 'place'>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cur = overlays.find((o) => o.id === active) || null;

  const add = (o: Partial<Overlay> & { k: string }) => {
    if (overlays.length >= MAX_OVERLAYS) { setError(`En fazla ${MAX_OVERLAYS} öğe ekleyebilirsin.`); return; }
    const id = `n${++oid}`;
    setOverlays((a) => [...a, { id, idx: a.length, x: 50, y: 30 + (a.length % 5) * 10, rot: 0, size: DEF_SIZE[o.k], ...o } as Overlay]);
    setActive(id);
  };
  const patch = (p: Partial<Overlay>) => setOverlays((a) => a.map((o) => (o.id === active ? { ...o, ...p } : o)));
  const remove = () => { setOverlays((a) => a.filter((o) => o.id !== active)); setActive(null); };
  const has = (k: string) => overlays.some((o) => o.k === k);

  const pick = async (source: 'camera' | 'library') => {
    setError('');
    try {
      const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new Error(source === 'camera' ? 'Kamera izni verilmedi. Ayarlardan izin ver.' : 'Fotoğraf arşivi izni verilmedi. Ayarlardan izin ver.');
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 1, videoMaxDuration: 30, allowsEditing: true, aspect: [9, 16] };
      const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (r.canceled) return;
      const a = r.assets[0];
      const kind = a.type === 'video' ? 'video' : 'image';
      if (kind === 'video' && (a.fileSize ?? 0) > 25 * 1024 * 1024) throw new Error('Video en fazla 25 MB olabilir.');
      if (kind === 'video' && (a.duration ?? 0) > 30_500) throw new Error('Hikâye videosu en fazla 30 saniye olabilir.');
      setSel({ uri: a.uri, width: a.width, height: a.height, mimeType: a.mimeType, kind });
    } catch (e: any) { setError(e.message); }
  };
  const share = async () => {
    if (!sel || !user || busy) return;
    setError('');
    if (overlays.some((o) => o.k === 'countdown' && (!o.q?.trim() || !o.at))) { setError('Geri sayım için bir ad ve gelecekte bir zaman gerekli.'); return; }
    setBusy(true);
    try { await createStory(user.id, sel, { caption, music, overlays: packOverlays(overlays), filter }); router.back(); } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const rng = cur ? SIZE_RANGE[cur.k] : null;
  const bump = (d: number) => cur && rng && patch({ size: Math.round(Math.min(rng[1], Math.max(rng[0], (cur.size || DEF_SIZE[cur.k]) + d)) * 10) / 10 });
  const input = { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, color: colors.text } as const;

  return (
    <Screen scrollEnabled={!dragging}>
      <View style={{ alignSelf: 'center', width: W, height: H, backgroundColor: colors.surface2, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {sel?.kind === 'image' ? <Image source={{ uri: sel.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : sel ? <VideoPreview uri={sel.uri} /> : <Text style={{ color: colors.muted, textAlign: 'center', padding: 12 }}>Önce fotoğraf veya video seç</Text>}
        {sel ? <StoryOverlayLayer overlays={overlays} W={W} H={H} filter={filter} editable={{ selected: active, onSelect: setActive, onDragState: setDragging, onMove: (id, x, y) => setOverlays((a) => a.map((o) => (o.id === id ? { ...o, x, y } : o))) }} /> : null}
      </View>
      <Row>
        <Button title="Kamera" variant="secondary" onPress={() => pick('camera')} style={{ flex: 1 }} />
        <Button title="Galeri" variant="secondary" onPress={() => pick('library')} style={{ flex: 1 }} />
      </Row>

      {sel ? (
        <>
          <Text style={{ color: colors.textSoft, fontWeight: '700' }}>Çıkartmalar ve metin ({overlays.length}/{MAX_OVERLAYS})</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip label="Aa Metin" onPress={() => add({ k: 'text', text: '', color: '#ffffff', bg: 'none', font: 'sans', align: 'center', size: 7 })} />
            <Chip label="😀 Emoji" onPress={() => setSheet('emoji')} />
            <Chip label="@ Kişi" onPress={() => setSheet('mention')} />
            <Chip label="📍 Konum" onPress={() => { add({ k: 'location', text: '', variant: 'white' }); setSheet('place'); }} />
            <Chip label="📊 Anket" onPress={() => add({ k: 'poll', q: '', a: 'Evet', b: 'Hayır' })} />
            <Chip label="❓ Soru" onPress={() => add({ k: 'question', q: 'Bana bir şey sor' })} />
            <Chip label="🎚️ Kaydırıcı" onPress={() => add({ k: 'slider', q: '', e: '😍' })} />
            <Chip label="⏳ Geri sayım" onPress={() => add({ k: 'countdown', q: '', at: Date.now() + 7 * DAY })} />
            <Chip label="🕐 Saat" onPress={() => add({ k: 'clock', t: Date.now(), v: 'time' })} />
          </ScrollView>

          {cur ? (
            <Card style={{ gap: 10 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ color: colors.heading, fontWeight: '800' }}>Seçili öğeyi düzenle</Text>
                <Pressable onPress={remove} hitSlop={8} accessibilityLabel="Öğeyi sil"><Ionicons name="trash-outline" size={22} color={colors.danger} /></Pressable>
              </Row>
              {cur.k === 'text' ? (
                <>
                  <TextInput style={input} value={cur.text} onChangeText={(t) => patch({ text: t.slice(0, LIM.text) })} placeholder={tp('Metin yaz…')} placeholderTextColor={colors.placeholder} multiline />
                  <ScrollView horizontal contentContainerStyle={{ gap: 6 }}>{TEXT_COLORS.map((c) => <Pressable key={c} onPress={() => patch({ color: c })} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: cur.color === c ? 3 : 1, borderColor: cur.color === c ? colors.primary : colors.border }} />)}</ScrollView>
                  <Row style={{ flexWrap: 'wrap' }}>
                    {TEXT_BGS.map((b) => <Chip key={b} label={{ none: 'Zemin yok', dark: 'Koyu', light: 'Açık', color: 'Renkli' }[b]} on={cur.bg === b} onPress={() => patch({ bg: b })} />)}
                  </Row>
                  <Row style={{ flexWrap: 'wrap' }}>
                    {TEXT_FONTS.map((f) => <Chip key={f} label={{ sans: 'Sade', modern: 'Modern', bold: 'Kalın', serif: 'Klasik', mono: 'Daktilo', hand: 'El yazısı', neon: 'Neon' }[f]} on={cur.font === f} onPress={() => patch({ font: f })} />)}
                  </Row>
                  <Row>{TEXT_ALIGNS.map((a) => <Chip key={a} label={{ center: 'Ortala', left: 'Sola', right: 'Sağa' }[a]} on={cur.align === a} onPress={() => patch({ align: a })} />)}</Row>
                </>
              ) : null}
              {cur.k === 'location' ? (
                <>
                  <TextInput style={input} value={cur.text} onChangeText={(t) => patch({ text: t.slice(0, LIM.loc) })} placeholder={tp('Yer adı')} placeholderTextColor={colors.placeholder} />
                  <Row style={{ flexWrap: 'wrap' }}>{PLACES.map((p) => <Chip key={p} label={p} onPress={() => patch({ text: p })} />)}</Row>
                  <Chip label="Görünümü değiştir" onPress={() => patch({ variant: LOC_VARIANTS[(LOC_VARIANTS.indexOf(cur.variant) + 1) % LOC_VARIANTS.length] })} />
                  <Text style={{ color: colors.muted, fontSize: 12 }}>Yalnızca yer adı saklanır; GPS konumu paylaşılmaz.</Text>
                </>
              ) : null}
              {cur.k === 'poll' ? (
                <>
                  <TextInput style={input} value={cur.q} onChangeText={(t) => patch({ q: t.slice(0, LIM.q) })} placeholder={tp('Anket sorusu')} placeholderTextColor={colors.placeholder} />
                  <Row><TextInput style={[input, { flex: 1 }]} value={cur.a} onChangeText={(t) => patch({ a: t.slice(0, LIM.opt) })} placeholder="A" placeholderTextColor={colors.placeholder} /><TextInput style={[input, { flex: 1 }]} value={cur.b} onChangeText={(t) => patch({ b: t.slice(0, LIM.opt) })} placeholder="B" placeholderTextColor={colors.placeholder} /></Row>
                </>
              ) : null}
              {cur.k === 'question' ? <TextInput style={input} value={cur.q} onChangeText={(t) => patch({ q: t.slice(0, LIM.q) })} placeholder={tp('Soru')} placeholderTextColor={colors.placeholder} /> : null}
              {cur.k === 'slider' ? (
                <>
                  <TextInput style={input} value={cur.q} onChangeText={(t) => patch({ q: t.slice(0, LIM.q) })} placeholder={tp('Soru (isteğe bağlı)')} placeholderTextColor={colors.placeholder} />
                  <Row style={{ flexWrap: 'wrap' }}>{SLIDER_EMOJIS.map((e) => <Chip key={e} label={e} on={cur.e === e} onPress={() => patch({ e })} />)}</Row>
                </>
              ) : null}
              {cur.k === 'countdown' ? (
                <>
                  <TextInput style={input} value={cur.q} onChangeText={(t) => patch({ q: t.slice(0, LIM.cd) })} placeholder={tp('Geri sayım adı (örn. Final haftası)')} placeholderTextColor={colors.placeholder} />
                  <Row style={{ flexWrap: 'wrap' }}>
                    {[['Yarın', 1], ['3 gün', 3], ['1 hafta', 7], ['2 hafta', 14], ['1 ay', 30]].map(([l, d]) => <Chip key={String(l)} label={String(l)} on={Math.abs(cur.at - (Date.now() + Number(d) * DAY)) < DAY / 2} onPress={() => patch({ at: Date.now() + Number(d) * DAY })} />)}
                  </Row>
                </>
              ) : null}
              {cur.k === 'clock' ? <Row><Chip label="Saat" on={cur.v === 'time'} onPress={() => patch({ v: 'time' })} /><Chip label="Tarih" on={cur.v === 'date'} onPress={() => patch({ v: 'date' })} /></Row> : null}
              <Row style={{ flexWrap: 'wrap' }}>
                <Chip label="Küçült −" onPress={() => bump(-(rng![1] - rng![0]) / 8)} /><Chip label="Büyüt +" onPress={() => bump((rng![1] - rng![0]) / 8)} />
                <Chip label="↺ Döndür" onPress={() => patch({ rot: ((cur.rot || 0) + 15 > 180 ? -180 + 15 : (cur.rot || 0) + 15) })} /><Chip label="Düzelt" onPress={() => patch({ rot: 0 })} />
              </Row>
              <Text style={{ color: colors.muted, fontSize: 12 }}>Öğeyi önizlemede sürükleyerek taşıyabilirsin.</Text>
            </Card>
          ) : overlays.length ? <Text style={{ color: colors.muted, fontSize: 12 }}>Düzenlemek için önizlemede bir öğeye dokun.</Text> : null}

          <Text style={{ color: colors.textSoft, fontWeight: '700' }}>Filtre</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: -6 }}>Önizleme renk tonu olarak gösterilir; web'de tam filtre uygulanır.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{FILTERS.map((f) => <Chip key={f.id} label={f.label} on={filter === f.id} onPress={() => setFilter(f.id)} />)}</ScrollView>

          {music ? <MusicChip music={music} id="story-composer" onRemove={() => setMusic(null)} /> : <Button variant="secondary" title="🎵 Şarkı ekle" onPress={() => setSheet('music')} />}
          <Field label="Açıklama (isteğe bağlı)" value={caption} onChangeText={(v) => setCaption(v.slice(0, 200))} maxLength={200} />
        </>
      ) : null}
      <ErrorBanner message={error} />
      <Button title="Hikâyede paylaş" onPress={share} loading={busy} disabled={!sel} />

      <MusicPicker visible={sheet === 'music'} onClose={() => setSheet(null)} onPick={(m) => { setMusic(m); setSheet(null); }} />
      <PeoplePicker visible={sheet === 'mention'} title="Kişiyi etiketle" single exclude={[]} onClose={() => setSheet(null)} onDone={(_, ps) => { setSheet(null); if (ps[0]) add({ k: 'mention', uid: ps[0].id, name: ps[0].name }); }} />
      <Modal visible={sheet === 'emoji'} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }} onPress={() => setSheet(null)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, maxHeight: '60%' }}>
            <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {EMOJIS.map((e) => <Pressable key={e} onPress={() => { add({ k: 'emoji', e }); setSheet(null); }}><Text style={{ fontSize: 32 }}>{e}</Text></Pressable>)}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}
