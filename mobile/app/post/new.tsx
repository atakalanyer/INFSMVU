import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { Text, tp } from '../../src/components/T';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, ErrorBanner, Field, Loading, Row, Screen } from '../../src/components/ui';
import { MusicChip, MusicPicker, PeoplePicker, ProjectPicker } from '../../src/components/pickers';
import { colors, radius } from '../../src/theme';
import { useAuth } from '../../src/context/AuthContext';
import { Picked, pickImages, pickVideo, takePhoto } from '../../src/lib/upload';
import { EditPatch, createPost, fetchPost, updatePost } from '../../src/lib/social';
import { Music } from '../../src/lib/music';
import { postMediaUrl } from '../../src/lib/mappers';
import { fetchProject } from '../../src/lib/projects';

const MAX = 10;
const PLACES = ['FSMVÜ', 'FSMVÜ Haliç Kampüsü', 'FSMVÜ Topkapı Kampüsü', 'FSMVÜ Üsküdar Kampüsü', 'İstanbul'];
type Photo = { key: string; uri: string; path?: string; w: number; h: number; alt: string; picked?: Picked };
type VideoState = { old: true; uri: string } | { old?: false; picked: Picked } | null;
let seq = 0;
const nk = () => `p${++seq}`;

/** Create a post, or edit one (?edit=<id>): photos (add/remove/reorder/alt text), video, poll, shared project, music, tags, location, options. */
export default function NewPost() {
  const { edit, tur } = useLocalSearchParams<{ edit?: string; tur?: string }>();
  const router = useRouter();
  const { user, getUser, cacheProfiles } = useAuth();
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [video, setVideo] = useState<VideoState>(null);
  const [poll, setPoll] = useState<{ q: string; options: string[] } | null>(null);
  const [project, setProject] = useState<{ id: string; title: string } | null>(null);
  const [music, setMusic] = useState<Music | null>(null);
  const [tagged, setTagged] = useState<string[]>([]);
  const [location, setLocation] = useState('');
  const [commentsOff, setCommentsOff] = useState(false);
  const [hideLikes, setHideLikes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!!edit);
  const [sheet, setSheet] = useState<null | 'music' | 'people' | 'project'>(null);
  const [activeAlt, setActiveAlt] = useState<string | null>(null);
  const orig = useRef<any>(null);
  const submitting = useRef(false);

  // Feed composer shortcuts (?tur=foto|video|proje|anket): jump straight into that part of the creation flow (new posts only).
  const turDone = useRef(false);
  useEffect(() => {
    if (edit || !tur || turDone.current) return;
    turDone.current = true;
    if (tur === 'anket') setPoll({ q: '', options: ['', ''] });
    else if (tur === 'proje') setSheet('project');
    else if (tur === 'foto') setTimeout(() => { addPhotos(false); }, 350);
    else if (tur === 'video') setTimeout(() => { addVideo(); }, 350);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tur, edit]);

  useEffect(() => {
    if (!edit || !user) return;
    (async () => {
      try {
        const r = await fetchPost(user.id, String(edit));
        if (!r) { setError('Gönderi bulunamadı.'); setLoading(false); return; }
        const p = r.post;
        if (p.ownerId !== user.id) { setError('Yalnızca kendi gönderini düzenleyebilirsin.'); setLoading(false); return; }
        cacheProfiles(r.profiles || []);
        setBody(p.body); setLocation(p.location); setCommentsOff(p.commentsOff); setHideLikes(p.hideLikes);
        setPhotos(p.media.map((m) => ({ key: nk(), uri: m.src, path: m.path, w: m.w, h: m.h, alt: m.alt })));
        setVideo(p.video ? { old: true, uri: p.video } : null);
        setPoll(p.poll ? { q: p.poll.q, options: [...p.poll.options] } : null);
        setMusic(p.music); setTagged(p.tagged);
        if (p.projectId) { const pr = await fetchProject(p.projectId).catch(() => null); setProject(pr ? { id: pr.project.id, title: pr.project.title } : { id: p.projectId, title: '…' }); }
        orig.current = p;
      } catch (e: any) { setError(e.message); }
      setLoading(false);
    })();
  }, [edit, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const addPhotos = async (cam: boolean) => {
    try {
      const room = MAX - photos.length;
      if (room <= 0) { setError(`En fazla ${MAX} fotoğraf ekleyebilirsin.`); return; }
      const got = cam ? [await takePhoto()].filter(Boolean) as Picked[] : await pickImages(true, room);
      if (!got.length) return;
      setPhotos((a) => [...a, ...got.slice(0, room).map((p) => ({ key: nk(), uri: p.uri, w: p.width, h: p.height, alt: '', picked: p }))]);
      setVideo(null);
    } catch (e: any) { setError(e.message); }
  };
  const addVideo = async () => { try { const v = await pickVideo(); if (v) { setVideo({ picked: v }); setPhotos([]); } } catch (e: any) { setError(e.message); } };
  const move = (i: number, d: number) => setPhotos((a) => { const b = [...a]; const j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; });

  const submit = async () => {
    if (!user || submitting.current) return;
    setError('');
    const options = (poll?.options || []).map((o) => o.trim()).filter(Boolean);
    if (poll && (poll.q.trim().length < 3 || options.length < 2)) { setError('Anket için bir soru ve en az 2 seçenek gir.'); return; }
    if (!body.trim() && !photos.length && !video && !poll && !music && !project && !tagged.length) { setError('Bir şey yaz ya da fotoğraf/video ekle.'); return; }
    submitting.current = true; setBusy(true);
    try {
      const pollVal = poll ? { q: poll.q.trim(), options } : null;
      if (edit) {
        const o = orig.current;
        const patch: EditPatch = {};
        if (body !== o.body) patch.body = body;
        if (location !== o.location) patch.location = location;
        if (commentsOff !== o.commentsOff) patch.commentsOff = commentsOff;
        if (hideLikes !== o.hideLikes) patch.hideLikes = hideLikes;
        if (JSON.stringify(tagged) !== JSON.stringify(o.tagged)) patch.tagged = tagged;
        if ((music?.preview || '') !== (o.music?.preview || '')) patch.music = music;
        if ((project?.id || null) !== (o.projectId || null)) patch.projectId = project?.id || null;
        if (JSON.stringify(pollVal) !== JSON.stringify(o.poll ? { q: o.poll.q, options: o.poll.options } : null)) patch.poll = pollVal;
        const sig = (l: { path?: string; alt?: string }[]) => JSON.stringify(l.map((x) => [x.path || 'new', x.alt || '']));
        if (sig(photos) !== sig(o.media)) patch.media = photos.map((p) => (p.path ? { path: p.path, w: p.w, h: p.h, alt: p.alt } : { ...(p.picked as Picked), alt: p.alt }));
        if (video === null && o.video) patch.video = null;
        else if (video && !video.old) patch.video = video.picked;
        if (Object.keys(patch).length) await updatePost(user.id, String(edit), patch);
        router.back();
      } else {
        const row = await createPost(user.id, {
          body, images: photos.map((p) => ({ ...(p.picked as Picked), alt: p.alt })), video: video && !video.old ? video.picked : null,
          location, commentsOff, hideLikes, poll: pollVal, music, tagged, projectId: project?.id || null,
        });
        router.replace(`/post/${row.id}`);
      }
    } catch (e: any) { setError(e.message); }
    submitting.current = false; setBusy(false);
  };
  if (loading) return <Loading />;
  const row = (icon: any, label: string, value?: string, onPress?: () => void) => (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '600' }}>{label}</Text>{value ? <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{value}</Text> : null}</View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
  const alt = photos.find((p) => p.key === activeAlt);
  return (
    <Screen>
      <Field placeholder="Ne paylaşmak istersin? #etiket kullanabilirsin" value={body} onChangeText={setBody} multiline maxLength={2000} style={{ minHeight: 120 }} />

      {photos.length ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.textSoft, fontWeight: '700' }}>Fotoğraflar {photos.length}/{MAX}</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {photos.map((p, i) => (
              <View key={p.key} style={{ width: 96, gap: 4 }}>
                <Pressable onPress={() => setActiveAlt(p.key === activeAlt ? null : p.key)}>
                  <Image source={{ uri: p.uri }} style={{ width: 96, height: 96, borderRadius: 10, borderWidth: p.key === activeAlt ? 2 : 0, borderColor: colors.primary }} />
                  {p.alt ? <Text style={{ position: 'absolute', left: 4, bottom: 4, backgroundColor: '#000b', color: '#fff', fontSize: 10, paddingHorizontal: 4, borderRadius: 4 }}>ALT</Text> : null}
                </Pressable>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Pressable onPress={() => move(i, -1)} hitSlop={6} disabled={i === 0}><Ionicons name="arrow-back" size={18} color={i === 0 ? colors.border : colors.primary} /></Pressable>
                  <Pressable onPress={() => setPhotos((a) => a.filter((x) => x.key !== p.key))} hitSlop={6} accessibilityLabel="Fotoğrafı kaldır"><Ionicons name="trash-outline" size={18} color={colors.danger} /></Pressable>
                  <Pressable onPress={() => move(i, 1)} hitSlop={6} disabled={i === photos.length - 1}><Ionicons name="arrow-forward" size={18} color={i === photos.length - 1 ? colors.border : colors.primary} /></Pressable>
                </Row>
              </View>
            ))}
          </Row>
          {alt ? <Field label="Alternatif metin (görme engelliler için)" placeholder="Fotoğrafı kısaca anlat" value={alt.alt} maxLength={200} onChangeText={(t) => setPhotos((a) => a.map((x) => (x.key === alt.key ? { ...x, alt: t } : x)))} /> : <Text style={{ color: colors.muted, fontSize: 12 }}>Alternatif metin eklemek için bir fotoğrafa dokun.</Text>}
        </View>
      ) : null}
      {video ? (
        <Card style={{ gap: 8 }}>
          <Text style={{ color: colors.text }}>🎬 {video.old ? 'Mevcut video' : 'Video seçildi'}</Text>
          <Row><Button small variant="secondary" title="Videoyu değiştir" onPress={addVideo} /><Button small variant="danger" title="Videoyu kaldır" onPress={() => setVideo(null)} /></Row>
        </Card>
      ) : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Button small variant="secondary" title="Galeri" onPress={() => addPhotos(false)} disabled={photos.length >= MAX || busy} />
        <Button small variant="secondary" title="Kamera" onPress={() => addPhotos(true)} disabled={photos.length >= MAX || busy} />
        {!video ? <Button small variant="secondary" title="Video" onPress={addVideo} disabled={busy} /> : null}
        <Button small variant={poll ? 'primary' : 'secondary'} title="Anket" onPress={() => setPoll(poll ? null : { q: '', options: ['', ''] })} disabled={busy} />
      </Row>

      {poll ? (
        <Card style={{ gap: 8 }}>
          <Field placeholder="Anket sorusu" value={poll.q} onChangeText={(q) => setPoll({ ...poll, q })} maxLength={140} />
          {poll.options.map((o, i) => (
            <Row key={i}><View style={{ flex: 1 }}><Field placeholder={`Seçenek ${i + 1}`} value={o} onChangeText={(t) => setPoll({ ...poll, options: poll.options.map((x, k) => (k === i ? t : x)) })} maxLength={60} /></View>
              {poll.options.length > 2 ? <Pressable onPress={() => setPoll({ ...poll, options: poll.options.filter((_, k) => k !== i) })} hitSlop={8}><Ionicons name="close-circle" size={22} color={colors.muted} /></Pressable> : null}</Row>
          ))}
          {poll.options.length < 4 ? <Button small variant="ghost" title="+ Seçenek ekle" onPress={() => setPoll({ ...poll, options: [...poll.options, ''] })} /> : null}
          {edit && orig.current?.poll ? <Text style={{ color: colors.gold, fontSize: 12 }}>Anketi değiştirirsen verilen oylar sıfırlanır.</Text> : null}
          <Button small variant="danger" title="Anketi kaldır" onPress={() => setPoll(null)} />
        </Card>
      ) : null}

      <Card style={{ paddingVertical: 4 }}>
        {row('people-outline', 'Kişileri etiketle', tagged.length ? tagged.map((id) => getUser(id).name).slice(0, 3).join(', ') + (tagged.length > 3 ? ` +${tagged.length - 3}` : '') : undefined, () => setSheet('people'))}
        {row('briefcase-outline', project ? 'Projeyi değiştir' : 'Proje paylaş', project?.title, () => setSheet('project'))}
        {row('musical-notes-outline', music ? 'Şarkıyı değiştir' : 'Şarkı ekle', undefined, () => setSheet('music'))}
      </Card>
      {project ? <Button small variant="ghost" title="Paylaşılan projeyi kaldır" onPress={() => setProject(null)} /> : null}
      {music ? <MusicChip music={music} id="composer" onRemove={() => setMusic(null)} /> : null}

      <View style={{ gap: 6 }}>
        <TextInput value={location} onChangeText={setLocation} maxLength={80} placeholder={tp('Konum (isteğe bağlı)')} placeholderTextColor={colors.placeholder} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.text }} />
        <Row style={{ flexWrap: 'wrap' }}>{PLACES.map((p) => <Pressable key={p} onPress={() => setLocation(p)} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}><Text style={{ color: colors.textSoft, fontSize: 12 }}>{p}</Text></Pressable>)}</Row>
      </View>
      <Row style={{ justifyContent: 'space-between' }}><Text style={{ color: colors.text }}>Yorumları kapat</Text><Switch value={commentsOff} onValueChange={setCommentsOff} trackColor={{ true: colors.primary }} /></Row>
      <Row style={{ justifyContent: 'space-between' }}><Text style={{ color: colors.text }}>Beğeni sayısını gizle</Text><Switch value={hideLikes} onValueChange={setHideLikes} trackColor={{ true: colors.primary }} /></Row>
      <ErrorBanner message={error} />
      <Button title={edit ? 'Kaydet' : 'Paylaş'} onPress={submit} loading={busy} />

      <MusicPicker visible={sheet === 'music'} onClose={() => setSheet(null)} onPick={(m) => { setMusic(m); setSheet(null); }} />
      <PeoplePicker visible={sheet === 'people'} title="Kişileri etiketle" selected={tagged} onClose={() => setSheet(null)} exclude={user ? [user.id] : []}
        onDone={(ids, ps) => { cacheProfiles(ps.map((p) => ({ id: p.id, name: p.name, avatar_url: p.avatar, role: p.role, faculty: p.faculty, department: p.department, year: p.year, headline: p.headline, skills: p.skills }))); setTagged(ids); setSheet(null); }} />
      <ProjectPicker visible={sheet === 'project'} userId={user?.id || ''} onClose={() => setSheet(null)} onPick={(p) => { setProject({ id: p.id, title: p.title }); setSheet(null); }} />
    </Screen>
  );
}
