import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Text, tp } from '../src/components/T';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, space } from '../src/theme';
import { AssistantError, askAssistant } from '../src/lib/assistant';
import { AstMsg, SITE_PATHS, appRoute, localAnswer } from '../src/lib/assistantLocal';
import { useAuth } from '../src/context/AuthContext';
import { useClub } from '../src/context/ClubContext';
import * as P from '../src/lib/projects';
import { t } from '../src/i18n';

const SUGGEST = ['Bu site ne işe yarıyor?', 'Gönderi nasıl paylaşırım?', 'Vize haftası için çalışma planı önerir misin?', 'Bir kulübe nasıl katılırım?'];
let memory: AstMsg[] = []; // chat survives leaving/re-opening the screen during this app session (web: sessionStorage 'asistan:sohbet')

/** Small safe Markdown (web Rich): **bold**, bullet/numbered lists, line breaks and tappable in-app paths. No HTML. */
function Rich({ text, color, onPath }: { text: string; color: string; onPath: (p: string) => void }) {
  const inline = (s: string, k: string) => s.split(/(\*\*[^*]+\*\*|\s\/[a-z][a-z/?=-]*)/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <Text key={`${k}${i}`} style={{ fontWeight: '800' }}>{part.slice(2, -2)}</Text>;
    const path = part.trim();
    if (part.startsWith(' ') && SITE_PATHS.includes(path.split('?')[0])) return <Text key={`${k}${i}`}> <Text onPress={() => onPath(path)} accessibilityRole="link" style={{ color: colors.primary, fontWeight: '700', textDecorationLine: 'underline' }}>{path}</Text></Text>;
    return <Text key={`${k}${i}`}>{part}</Text>;
  });
  const out: React.ReactNode[] = [];
  String(text).split('\n').forEach((ln, i) => {
    const m = ln.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (m) out.push(<View key={i} style={{ flexDirection: 'row', gap: 6, paddingLeft: 4 }}><Text style={{ color }}>•</Text><Text style={{ color, flex: 1, lineHeight: 21 }}>{inline(m[1], `l${i}`)}</Text></View>);
    else if (ln.trim()) out.push(<Text key={i} style={{ color, lineHeight: 21 }}>{inline(ln, `p${i}`)}</Text>);
  });
  return <View style={{ gap: 4 }}>{out}</View>;
}

/** FSMVÜ Asistanı: streams from the same /api/asistan function as the web; when the AI is unreachable it falls back to the offline site guide + people/project/event search (web local engine). */
export default function Assistant() {
  const { user } = useAuth();
  const { events } = useClub();
  const router = useRouter();
  const nav = useNavigation();
  const [msgs, setMsgsState] = useState<AstMsg[]>(memory);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const abort = useRef<AbortController | null>(null);
  const list = useRef<FlatList>(null);
  const projects = useRef<any[]>([]);
  const setMsgs = (fn: (m: AstMsg[]) => AstMsg[]) => setMsgsState((m) => { const n = fn(m); memory = n.slice(-30); return n; });
  useEffect(() => { P.fetchProjects(0).then((r: any) => { projects.current = r.list || r.projects || r || []; }).catch(() => {}); }, []);
  const go = (path: string) => { const r = appRoute(path); if (r) router.push(r as any); };
  const reset = () => { abort.current?.abort(); setMsgs(() => []); setNote(''); };
  React.useLayoutEffect(() => {
    nav.setOptions({ title: t('FSMVÜ Asistanı'), headerRight: () => <Pressable onPress={reset} accessibilityLabel={t('Yeni sohbet')} hitSlop={10}><Ionicons name="refresh" size={22} color="#fff" /></Pressable> });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav]);
  useEffect(() => { const id = setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60); return () => clearTimeout(id); }, [msgs, busy]);

  const fallback = async (q: string) => {
    if (!user) return;
    const fb = await localAnswer(q, { me: user, projects: projects.current, events });
    setMsgs((m) => [...m.filter((x, i) => !(i === m.length - 1 && x.role === 'model' && !x.text)), fb]);
    setNote(t('Yapay zekâ şu an kullanılamıyor; temel sorulara site rehberi yanıt veriyor.'));
  };
  const ask = async (raw: string) => {
    const q = raw.trim().slice(0, 1500);
    if (!q || busy) return;
    const history = msgs.filter((m) => !m.local && !m.error && m.text).slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setText(''); setNote('');
    setMsgs((m) => [...m, { role: 'user', text: q }, { role: 'model', text: '' }]);
    setBusy(true);
    const ctrl = new AbortController(); abort.current = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 35000);
    const patch = (fn: (last: AstMsg) => AstMsg) => setMsgs((m) => { const c = [...m]; c[c.length - 1] = fn(c[c.length - 1]); return c; });
    try {
      const r = await askAssistant(q, history, (chunk) => patch((l) => ({ ...l, text: l.text + chunk })), ctrl.signal);
      if (r.blocked) patch((l) => ({ ...l, text: l.text + (l.text ? '\n\n' : '') + t('Bu isteğe güvenlik kuralları nedeniyle cevap veremiyorum.') }));
      if (r.failed) patch((l) => ({ ...l, error: !l.text, text: l.text || t('Bir sorun oluştu, lütfen tekrar dener misin?') }));
    } catch (e: any) {
      if (e instanceof AssistantError && e.status === 429) patch(() => ({ role: 'model', error: true, text: t(e.message) || t('Biraz yavaş: birkaç saniye sonra tekrar sor.') }));
      else if (e?.name === 'AbortError') patch((l) => (l.text ? l : { role: 'model', error: true, text: t('Cevap zaman aşımına uğradı. Tekrar dene.') }));
      else await fallback(q);
    } finally { clearTimeout(timer); setBusy(false); abort.current = null; }
  };
  const copy = async (s: string) => { try { await Clipboard.setStringAsync(s); setNote(t('Kopyalandı')); setTimeout(() => setNote(''), 1500); } catch { /* ignore */ } };
  const first = (user?.name || '').split(' ')[0];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <FlatList
          ref={list} data={msgs} keyExtractor={(_, i) => String(i)} contentContainerStyle={{ padding: space.lg, gap: 10, flexGrow: 1 }} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={{ gap: 10, paddingTop: 24 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: colors.heading }}>{t('Merhaba {ad}, nasıl yardımcı olabilirim?', { ad: first })} 👋</Text>
              <Text style={{ color: colors.textSoft }}>{t('Siteyi kullanma, ders çalışma, sınav hazırlığı ve kampüs hayatı hakkında sorabilirsin.')}</Text>
              {SUGGEST.map((s) => <Pressable key={s} onPress={() => ask(t(s))} accessibilityRole="button" style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12 }}><Text style={{ color: colors.text }}>{t(s)}</Text></Pressable>)}
            </View>
          }
          renderItem={({ item, index }: { item: AstMsg; index: number }) => {
            const mine = item.role === 'user'; const typing = item.role === 'model' && !item.text && busy && index === msgs.length - 1;
            const fg = mine ? '#fff' : item.error ? colors.danger : colors.text;
            return (
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '92%', backgroundColor: mine ? colors.primary : item.error ? colors.dangerBg : colors.surface, borderRadius: 16, padding: 12, borderWidth: mine ? 0 : 1, borderColor: colors.border, gap: 8 }}>
                {typing ? <Text accessibilityLabel={t('Yazıyor')} style={{ color: colors.muted }}>…</Text> : mine ? <Text selectable style={{ color: fg, lineHeight: 21 }}>{item.text}</Text> : <Rich text={item.text} color={fg} onPath={go} />}
                {item.people?.slice(0, 5).map(({ user: p }) => (
                  <Pressable key={p.id} onPress={() => router.push(`/profile/${p.id}`)} accessibilityRole="button" style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: 6 }}>
                    <Text style={{ color: colors.heading, fontWeight: '700' }}>{p.name}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{[p.department, (p.skills || []).slice(0, 3).join(', ')].filter(Boolean).join(' · ')}</Text>
                  </Pressable>
                ))}
                {item.projects?.slice(0, 4).map(({ project: p }) => (
                  <Pressable key={p.id} onPress={() => router.push(`/project/${p.id}`)} accessibilityRole="button" style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: 6 }}>
                    <Text style={{ color: colors.heading, fontWeight: '700' }}>{p.title}</Text><Text numberOfLines={2} style={{ color: colors.muted, fontSize: 12 }}>{p.summary}</Text>
                  </Pressable>
                ))}
                {item.events?.slice(0, 3).map((e: any) => (
                  <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} accessibilityRole="button" style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: 6 }}>
                    <Text style={{ color: colors.heading, fontWeight: '700' }}>{e.title}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{[e.date || e.dateISO, e.campus].filter(Boolean).join(' · ')}</Text>
                  </Pressable>
                ))}
                {item.chips?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{item.chips.map((c) => <Pressable key={c} disabled={busy} onPress={() => ask(c)} accessibilityRole="button" style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 }}><Text style={{ color: colors.primary, fontSize: 13 }}>{c}</Text></Pressable>)}</View> : null}
                {item.links?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{item.links.map((l) => appRoute(l.to) ? <Pressable key={l.to} onPress={() => go(l.to)} accessibilityRole="button" style={{ backgroundColor: colors.primary, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{t(l.label)}</Text></Pressable> : null)}</View> : null}
                {!mine && item.text && !(busy && index === msgs.length - 1) ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {item.local ? <Text style={{ color: colors.muted, fontSize: 11 }}>{t('Site rehberi')}</Text> : null}
                    <Pressable onPress={() => copy(item.text)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Kopyala')}><Ionicons name="copy-outline" size={15} color={colors.muted} /></Pressable>
                  </View>
                ) : null}
              </View>
            );
          }}
        />
        {note ? <Text accessibilityRole="alert" style={{ color: colors.muted, fontSize: 12, textAlign: 'center', paddingHorizontal: 12, paddingBottom: 4 }}>{note}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
          <TextInput value={text} onChangeText={(v) => setText(v.slice(0, 1500))} placeholder={tp('Bir soru yaz…')} placeholderTextColor={colors.placeholder} multiline maxLength={1500}
            style={{ flex: 1, maxHeight: 110, backgroundColor: colors.bg, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, color: colors.text, borderWidth: 1, borderColor: colors.border }} />
          <Pressable onPress={() => (busy ? abort.current?.abort() : ask(text))} accessibilityRole="button" accessibilityLabel={busy ? t('Durdur') : t('Gönder')}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', opacity: !busy && !text.trim() ? 0.5 : 1 }}>
            <Ionicons name={busy ? 'stop' : 'send'} size={20} color="#fff" />
          </Pressable>
        </View>
        <Text style={{ color: colors.muted, fontSize: 11, textAlign: 'center', paddingHorizontal: 12, paddingBottom: 6, backgroundColor: colors.surface }}>{t('Yapay zekâ cevapları hatalı olabilir; önemli bilgileri doğrula. Kişisel bilgi paylaşma.')}</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
