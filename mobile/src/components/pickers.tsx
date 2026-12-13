import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, tp } from './T';
import { Avatar, Button, ErrorBanner } from './ui';
import { colors, radius } from '../theme';
import { Music, MusicTrack, searchMusic } from '../lib/music';
import { playingKey, stopPreview, subscribePlaying, togglePreview } from '../lib/musicPlayer';
import { Person, searchPeople, followSuggestions } from '../lib/people';
import { fetchUserProjects } from '../lib/projects';
import { Project } from '../lib/mappers';

const usePlaying = () => useSyncExternalStore(subscribePlaying, playingKey);

/** Song card with artwork, title, artist and a play/pause button for the official 30 s preview. */
export function MusicChip({ music, id, onRemove }: { music: Music; id: string; onRemove?: () => void }) {
  const on = usePlaying() === id;
  useEffect(() => () => { if (playingKey() === id) stopPreview(); }, [id]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface2, borderRadius: radius.md, padding: 8, borderWidth: 1, borderColor: colors.border }}>
      {music.artwork ? <Image source={{ uri: music.artwork }} style={{ width: 44, height: 44, borderRadius: 8 }} /> : <View style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="musical-notes" size={20} color={colors.primary} /></View>}
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>{music.title}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{music.artist}</Text>
      </View>
      <Pressable onPress={() => togglePreview(id, music.preview)} hitSlop={8} accessibilityLabel={on ? 'Duraklat' : 'Çal'}>
        <Ionicons name={on ? 'pause-circle' : 'play-circle'} size={34} color={colors.primary} />
      </Pressable>
      {onRemove ? <Pressable onPress={onRemove} hitSlop={8} accessibilityLabel="Şarkıyı kaldır"><Ionicons name="close-circle-outline" size={24} color={colors.muted} /></Pressable> : null}
    </View>
  );
}

function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10, borderBottomWidth: 1, borderColor: colors.border }}>
          <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.heading }}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10}><Text style={{ color: colors.primary, fontWeight: '700' }}>Kapat</Text></Pressable>
        </View>
        {children}
      </SafeAreaView>
    </Modal>
  );
}
const input = { margin: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, color: colors.text, fontSize: 15 } as const;

/** Song search (iTunes) with preview before choosing. */
export function MusicPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (m: Music) => void }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<MusicTrack[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const seq = useRef(0);
  useEffect(() => {
    if (!visible) return;
    const term = q.trim();
    if (term.length < 2) { setRows([]); setErr(''); return; }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true); setErr('');
      try { const r = await searchMusic(term); if (my === seq.current) setRows(r); } catch (e: any) { if (my === seq.current) setErr(e.message); }
      if (my === seq.current) setBusy(false);
    }, 400);
    return () => clearTimeout(t);
  }, [q, visible]);
  const close = () => { stopPreview(); onClose(); };
  return (
    <Sheet visible={visible} title="Şarkı ekle" onClose={close}>
      <TextInput value={q} onChangeText={setQ} placeholder={tp('Şarkı veya sanatçı ara… (örn. Tarkan Şımarık)')} placeholderTextColor={colors.placeholder} autoFocus style={input} />
      <Text style={{ marginHorizontal: 14, color: colors.muted, fontSize: 12 }}>Gerçek şarkılar aranır; paylaşılan kısım şarkının resmî 30 saniyelik önizlemesidir (telif hakkına uygundur).</Text>
      <ErrorBanner message={err} />
      {busy ? <ActivityIndicator style={{ margin: 16 }} color={colors.primary} /> : null}
      <FlatList data={rows} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: 12, gap: 8 }} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={!busy && q.trim().length >= 2 && !err ? <Text style={{ color: colors.muted, textAlign: 'center', padding: 20 }}>Sonuç bulunamadı. Farklı yazmayı dene.</Text> : undefined}
        renderItem={({ item }) => (
          <View style={{ gap: 6 }}>
            <MusicChip music={item} id={`pick-${item.id}`} />
            <Button small title="Seç" onPress={() => { stopPreview(); onPick({ title: item.title, artist: item.artist, preview: item.preview, artwork: item.artwork }); }} />
          </View>
        )} />
    </Sheet>
  );
}

/** Pick people (multi or single) via the existing search_people / follow_suggestions RPCs. */
export function PeoplePicker({ visible, title, onClose, selected, max = 20, single, onDone, exclude }: {
  visible: boolean; title: string; onClose: () => void; selected?: string[]; max?: number; single?: boolean; onDone: (ids: string[], people: Person[]) => void; exclude?: string[];
}) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Person[]>([]);
  const [sel, setSel] = useState<string[]>(selected || []);
  const known = useRef<Record<string, Person>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (visible) { setSel(selected || []); setQ(''); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!visible) return;
    const term = q.trim();
    const t = setTimeout(async () => {
      setBusy(true); setErr('');
      try { const r = term.length >= 2 ? await searchPeople(term, 30, 0) : await followSuggestions(20); r.forEach((p) => { known.current[p.id] = p; }); setRows(r.filter((p) => !(exclude || []).includes(p.id))); } catch (e: any) { setErr(e.message); }
      setBusy(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q, visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) => {
    if (single) { onDone([id], [known.current[id]].filter(Boolean)); return; }
    setSel((a) => (a.includes(id) ? a.filter((x) => x !== id) : a.length >= max ? a : [...a, id]));
  };
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <TextInput value={q} onChangeText={setQ} placeholder={tp('Kişi ara')} placeholderTextColor={colors.placeholder} style={input} autoCapitalize="none" />
      <ErrorBanner message={err} />
      {busy ? <ActivityIndicator style={{ margin: 10 }} color={colors.primary} /> : null}
      <FlatList data={rows} keyExtractor={(p) => p.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 6 }}
        renderItem={({ item }) => (
          <Pressable onPress={() => toggle(item.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: radius.md, backgroundColor: sel.includes(item.id) ? colors.primarySoft : 'transparent' }}>
            <Avatar uri={item.avatar} name={item.name} size={40} />
            <View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '700' }}>{item.name}</Text><Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{item.headline || item.department}</Text></View>
            {!single ? <Ionicons name={sel.includes(item.id) ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={sel.includes(item.id) ? colors.primary : colors.muted} /> : null}
          </Pressable>
        )} />
      {!single ? <View style={{ padding: 12 }}><Button title={`Tamam (${sel.length})`} onPress={() => onDone(sel, sel.map((i) => known.current[i]).filter(Boolean))} /></View> : null}
    </Sheet>
  );
}

/** Choose one of my own projects to share in a post. */
export function ProjectPicker({ visible, userId, onClose, onPick }: { visible: boolean; userId: string; onClose: () => void; onPick: (p: Project) => void }) {
  const [rows, setRows] = useState<Project[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { if (visible) { setRows(null); fetchUserProjects(userId).then((r) => setRows(r.list)).catch((e) => setErr(e.message)); } }, [visible, userId]);
  return (
    <Sheet visible={visible} title="Paylaşılacak proje" onClose={onClose}>
      <ErrorBanner message={err} />
      {rows === null && !err ? <ActivityIndicator style={{ margin: 20 }} color={colors.primary} /> : null}
      <FlatList data={rows || []} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 12, gap: 8 }}
        ListEmptyComponent={rows ? <Text style={{ color: colors.muted, textAlign: 'center', padding: 20 }}>Henüz proje ilanın yok.</Text> : undefined}
        renderItem={({ item }) => <Pressable onPress={() => onPick(item)} style={{ backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, borderWidth: 1, borderColor: colors.border }}><Text style={{ color: colors.text, fontWeight: '700' }}>{item.title}</Text><Text style={{ color: colors.muted }} numberOfLines={2}>{item.summary}</Text></Pressable>} />
    </Sheet>
  );
}
