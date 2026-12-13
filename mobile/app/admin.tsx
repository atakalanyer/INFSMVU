import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Alert } from '../src/lib/alert';
import { Text } from '../src/components/T';
import { Button, Card, Chip, EmptyState, ErrorBanner, Field, Loading, Notice, Row, Screen } from '../src/components/ui';
import { colors } from '../src/theme';
import { useAuth } from '../src/context/AuthContext';
import { adminStats, decideRep, repApplications } from '../src/lib/misc';
import * as A from '../src/lib/adminTools';
import { listReports } from '../src/lib/misc';
import { timeAgo } from '../src/lib/mappers';
import { localeCode, t } from '../src/i18n';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const TABS = [['ozet', 'Özet'], ['sikayet', 'Şikâyetler'], ['kulup', 'Kulüpler'], ['geri', 'Geri Bildirim'], ['proje', 'Projeler'], ['kisi', 'Kullanıcılar'], ['giris', 'Giriş Kayıtları']] as const;
const fmt = (iso: string) => new Date(iso).toLocaleString(localeCode(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const TARGET: Record<string, string> = { project: 'Proje', comment: 'Yorum', user: 'Kullanıcı', message: 'Mesaj', event: 'Etkinlik', announcement: 'Duyuru', post: 'Gönderi', post_comment: 'Yorum' };
const confirm = (title: string, msg: string, ok: string, go: () => void, danger = true) =>
  Alert.alert(title, msg, [{ text: 'Vazgeç', style: 'cancel' }, { text: ok, style: danger ? 'destructive' : 'default', onPress: go }]);

/** Small text prompt (Alert.prompt is iOS-only). */
function Prompt({ visible, title, onCancel, onSubmit, multiline }: { visible: boolean; title: string; onCancel: () => void; onSubmit: (v: string) => void; multiline?: boolean }) {
  const [v, setV] = useState('');
  useEffect(() => { if (visible) setV(''); }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: '#0009', justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 10 }}>
          <Text style={{ fontWeight: '800', color: colors.heading }}>{t(title)}</Text>
          <TextInput value={v} onChangeText={setV} multiline={multiline} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, minHeight: multiline ? 80 : undefined, color: colors.text }} placeholderTextColor={colors.placeholder} autoFocus />
          <Row><Button small variant="secondary" title="Vazgeç" onPress={onCancel} style={{ flex: 1 }} /><Button small title="Tamam" onPress={() => onSubmit(v)} style={{ flex: 1 }} /></Row>
        </View>
      </View>
    </Modal>
  );
}
const useAsync = <T,>(fn: () => Promise<T>, deps: any[] = []) => {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => { setError(''); try { setData(await fn()); } catch (e: any) { setError(e.message); setData((d) => d); } }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  return { data, setData, error, reload: load };
};

function Overview() {
  const { data: s, error, reload } = useAsync(() => adminStats());
  if (error) return <ErrorBanner message={error} onRetry={reload} />;
  if (!s) return <Loading />;
  const cards: [string, any, string?][] = [
    ['Kullanıcı', s.users, t('{s} öğrenci · {r} kulüp temsilcisi', { s: s.students, r: s.club_reps })], ['Proje', s.projects], ['Kulüp', s.clubs, s.clubs_unverified ? t('{n} onay bekliyor', { n: s.clubs_unverified }) : t('hepsi onaylı')],
    ['Etkinlik', s.events], ['Mesaj', s.messages], ['Yorum', s.comments], ['Açık şikâyet', s.reports_open], ['Okunmamış geri bildirim', s.feedback_pending, t('toplam {n}', { n: s.feedback })], ['Son 7 gün giriş', s.logins_7d],
  ];
  const sign: { day: string; n: number }[] = s.signups || [];
  const max = Math.max(1, ...sign.map((d) => d.n));
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {cards.map(([l, v, h]) => (
          <View key={l} style={{ flexGrow: 1, flexBasis: '45%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12 }}>
            <Text style={{ fontSize: 24, fontWeight: '800', color: colors.heading }}>{v ?? '–'}</Text>
            <Text style={{ color: colors.textSoft }}>{t(l)}</Text>
            {h ? <Text style={{ color: colors.muted, fontSize: 11 }}>{h}</Text> : null}
          </View>
        ))}
      </View>
      <Card style={{ gap: 8 }}>
        <Text style={{ fontWeight: '800', color: colors.heading }}>{t('Son 14 günde yeni üyeler')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 3 }} accessibilityLabel={t('Günlük yeni üye sayısı')}>
          {sign.map((d) => (
            <View key={d.day} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
              <Text style={{ fontSize: 9, color: colors.muted }}>{d.n}</Text>
              <View style={{ width: '100%', height: `${(d.n / max) * 70}%`, minHeight: 2, backgroundColor: colors.primary, borderRadius: 3 }} />
              <Text style={{ fontSize: 8, color: colors.muted }}>{String(d.day).slice(8, 10)}.{String(d.day).slice(5, 7)}</Text>
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}

function Reports() {
  const router = useRouter();
  const { data, error, reload } = useAsync(async () => { const rows = await listReports(); return { rows, names: await A.nameMap(rows.map((r: any) => r.reporter_id)) }; });
  const [msg, setMsg] = useState('');
  if (!data) return error ? <ErrorBanner message={error} onRetry={reload} /> : <Loading />;
  const label = (x: string) => t(TARGET[x] || x);
  const act = async (fn: () => Promise<void>) => { try { await fn(); setMsg(''); reload(); } catch (e: any) { setMsg(t(e.message)); } };
  return (
    <>
      <ErrorBanner message={msg || error} />
      {data.rows.length === 0 ? <EmptyState title={t('Şikâyet yok.')} /> : data.rows.map((r: any) => {
        const to = A.targetPath(r.target_type, r.target_id);
        return (
          <Card key={r.id} style={[{ gap: 4 }, r.resolved_at && { opacity: 0.6 }]}>
            <Text style={{ fontWeight: '800', color: colors.heading }}>{label(r.target_type)} <Text style={{ color: colors.muted, fontWeight: '400' }}>· {data.names[r.reporter_id]?.name || t('Kullanıcı')} · {timeAgo(r.created_at)}</Text></Text>
            <Text style={{ color: colors.text }}>{r.reason}</Text>
            <Row style={{ flexWrap: 'wrap' }}>
              {to ? <Button small variant="ghost" title={t('İçeriği aç')} onPress={() => router.push(to as any)} /> : null}
              {r.resolved_at ? <Text style={{ color: colors.success, fontWeight: '700' }}>{t('Çözüldü')}</Text> : (
                <>
                  <Button small variant="secondary" title={t('Çözüldü say')} onPress={() => act(() => A.resolveReport(r.id))} />
                  {A.TARGET_TABLE[r.target_type] ? <Button small variant="danger" title={t('İçeriği kaldır')} onPress={() => confirm('Emin misin?', t('{x} kalıcı olarak silinsin mi?', { x: label(r.target_type) }), 'Sil', () => act(async () => { await A.removeReported(r.target_type, r.target_id); await A.resolveReport(r.id); }))} /> : null}
                </>
              )}
            </Row>
          </Card>
        );
      })}
    </>
  );
}

function Clubs() {
  const router = useRouter();
  const reps = useAsync(() => repApplications());
  const clubs = useAsync(() => A.adminClubs());
  const [msg, setMsg] = useState('');
  const [reject, setReject] = useState<any>(null);
  const decide = async (r: any, ok: boolean, note: string | null) => { try { await decideRep(r.id, ok, note); setMsg(t(ok ? "Onaylandı: kişi artık kulüp temsilcisi ve kulübü açıldı." : 'Başvuru reddedildi.')); reps.reload(); } catch (e: any) { setMsg(t(e.message)); } };
  if (!reps.data || !clubs.data) return reps.error ? <ErrorBanner message={reps.error} onRetry={reps.reload} /> : <Loading />;
  const waiting = reps.data.filter((r) => r.durum === 'bekliyor');
  return (
    <>
      <Notice message={msg} />
      <Text style={{ fontWeight: '800', color: colors.heading, fontSize: 16 }}>{t("Temsilci başvuruları")}{waiting.length ? ` (${waiting.length})` : ''}</Text>
      {reps.data.length === 0 ? <Text style={{ color: colors.muted }}>{t('Başvuru yok')}</Text> : reps.data.slice(0, 40).map((r) => (
        <Card key={r.id} style={[{ gap: 4 }, r.durum !== 'bekliyor' && { opacity: 0.65 }]}>
          <Pressable onPress={() => router.push(`/profile/${r.user_id}`)}><Text style={{ fontWeight: '800', color: colors.heading }}>{r.ad}</Text></Pressable>
          <Text style={{ color: colors.textSoft }}>{r.kulup_adi} · {r.bolum} · {timeAgo(r.created_at)}</Text>
          <Chip label={t(r.durum === 'bekliyor' ? 'Bekliyor' : r.durum === 'onaylandi' ? 'Onaylandı' : 'Reddedildi')} tone={r.durum === 'bekliyor' ? 'gold' : r.durum === 'onaylandi' ? 'success' : 'danger'} />
          {r.karar_notu ? <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Not')}: {r.karar_notu}</Text> : null}
          {r.durum === 'bekliyor' ? <Row><Button small title={t('Onayla')} style={{ flex: 1 }} onPress={() => confirm('Temsilcilik onaylansın mı?', `${r.ad} — ${r.kulup_adi}`, 'Onayla', () => decide(r, true, null), false)} /><Button small variant="secondary" title={t('Reddet')} style={{ flex: 1 }} onPress={() => setReject(r)} /></Row> : null}
        </Card>
      ))}
      <Text style={{ fontWeight: '800', color: colors.heading, fontSize: 16, marginTop: 8 }}>{t('Kulüpler')}</Text>
      {clubs.data.length === 0 ? <Text style={{ color: colors.muted }}>{t('Henüz kulüp yok.')}</Text> : clubs.data.map((c) => (
        <Card key={c.id} style={{ gap: 6 }}>
          <Pressable onPress={() => router.push(`/club/${c.id}`)}><Text style={{ fontWeight: '800', color: colors.heading }}>{c.name}</Text></Pressable>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{c.category || t('Kategori yok')} · {timeAgo(c.created_at)}</Text>
          <Button small variant={c.verified ? 'secondary' : 'primary'} title={t(c.verified ? 'Onayı kaldır' : 'Onayla')} onPress={async () => { try { await A.setClubVerified(c.id, !c.verified); clubs.reload(); } catch (e: any) { Alert.alert('Hata', e.message); } }} />
        </Card>
      ))}
      <Prompt visible={!!reject} title={"Ret nedeni (öğrenciye bildirim olarak gider, isteğe bağlı):"} onCancel={() => setReject(null)} onSubmit={(v) => { const r = reject; setReject(null); decide(r, false, v || null); }} multiline />
    </>
  );
}

function FeedbackImages({ paths }: { paths: string[] }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => { A.feedbackImageUrls(paths).then(setUrls).catch(() => {}); }, [paths]);
  return <Row style={{ flexWrap: 'wrap' }}>{urls.map((u) => <Image key={u} source={{ uri: u }} style={{ width: 90, height: 90, borderRadius: 10 }} contentFit="cover" />)}</Row>;
}
const METHOD_LABEL: Record<string, string> = { gmail: 'Gmail', smtp: 'SMTP', resend: 'Resend' };
function MailStatus({ onChanged }: { onChanged: () => void }) {
  const [help, setHelp] = useState(false);
  const [st, setSt] = useState<A.MailStatusInfo | null | false>(null); // null = loading, false = server unreachable
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<A.MailTestResult | null>(null);
  const load = useCallback(async () => { const r = await A.mailStatus(); setSt(r || false); }, []);
  useEffect(() => { load(); }, [load]);
  const test = async () => {
    if (testing) return;
    setTesting(true); setResult(null);
    const r = await A.mailTest();
    setResult(r); setTesting(false); load(); onChanged();
  };
  const reason = (n?: string) => (n === 'noServer' ? t('Sunucuya ulaşılamadı. Yerelde "netlify dev" ile (http://localhost:8888) açman gerekir.') : n === 'failed' ? t('Test e-postası gönderilemedi.') : t(n || 'Test e-postası gönderilemedi.'));
  const m = (st && st.yontemler) || {};
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '800', color: colors.heading, flex: 1 }}>✉ {t('E-posta durumu')}</Text>
        <Button small title={testing ? t('Gönderiliyor…') : t('Test e-postası gönder')} onPress={test} disabled={testing || st === false} loading={testing} />
      </Row>
      {st === null ? <Loading /> : null}
      {st === false ? <Notice message={t('Sunucuya ulaşılamadı. Yerelde "netlify dev" ile (http://localhost:8888) açman gerekir.')} /> : null}
      {st ? (<>
        <Text style={{ color: colors.muted }}>{t('Gönderim yöntemi')}</Text>
        <Row style={{ flexWrap: 'wrap' }}>{['gmail', 'smtp', 'resend'].map((k) => <Text key={k} style={{ color: m[k] ? colors.success : colors.muted, fontWeight: '700' }}>{m[k] ? '✓' : '✗'} {METHOD_LABEL[k]} · {m[k] ? t('ayarlı') : t('ayarsız')}</Text>)}</Row>
        <Text style={{ color: colors.text }}>{t('Alıcı adres')}: <Text style={{ fontWeight: '700' }}>{st.alici}</Text>{st.alici_varsayilan ? <Text style={{ color: colors.muted }}> · {t('varsayılan (FEEDBACK_NOTIFY_EMAIL boş)')}</Text> : null}</Text>
        <Text style={{ color: colors.text }}>{t('Son başarılı gönderim')}: {st.son_basari ? `${fmt(st.son_basari.created_at)}${st.son_basari.yontem ? ` · ${METHOD_LABEL[st.son_basari.yontem] || st.son_basari.yontem}` : ''}${st.son_basari.yaklasik ? ` (${t('yaklaşık')})` : ''}` : t('Henüz yok')}</Text>
        <Text style={{ color: colors.text }}>{t('Gönderilemeyen')}: <Text style={{ fontWeight: '800', color: st.gonderilemeyen ? colors.danger : colors.text }}>{st.gonderilemeyen ?? 0}</Text>{st.bekleyen ? <Text style={{ color: colors.muted }}> · {t('{n} bekliyor', { n: st.bekleyen })}</Text> : null}</Text>
        {!st.posta ? <Notice message={t('E-posta ayarı yapılmamış: geri bildirimler yalnızca bu panelde görünür. Aşağıdaki "Nasıl ayarlanır?" adımlarını izle.')} /> : null}
        {st.son_hata && !result ? <Text style={{ color: colors.gold }}>{t('Son hata')} ({fmt(st.son_hata.created_at)}): {st.son_hata.neden}</Text> : null}
      </>) : null}
      {result ? (
        <View accessibilityRole="alert" style={{ gap: 4 }}>
          {result.ok
            ? <Notice message={t('Test e-postası {to} adresine gönderildi ({yontem}, {sn} sn). Gelen kutusunu (ve Spam klasörünü) kontrol et.', { to: result.alici || '', yontem: METHOD_LABEL[result.yontem || ''] || result.yontem || '', sn: ((result.sure_ms || 0) / 1000).toFixed(1) })} />
            : <ErrorBanner message={`${t('Test e-postası gönderilemedi.')} ${reason(result.neden)}`} />}
          {!result.ok && (result.denemeler?.length || 0) > 1 ? result.denemeler!.map((d, i) => <Text key={i} style={{ color: colors.textSoft, fontSize: 12 }}>{METHOD_LABEL[d.yontem] || d.yontem}: {d.neden}</Text>) : null}
        </View>
      ) : null}
      <Pressable onPress={() => setHelp((h) => !h)} accessibilityRole="button" accessibilityState={{ expanded: help }}><Text style={{ color: colors.primary, fontWeight: '700' }}>{help ? '▾' : '▸'} {t('Nasıl ayarlanır? (Gmail)')}</Text></Pressable>
      {help ? ['infsmvu@gmail.com hesabında 2 adımlı doğrulamayı aç (myaccount.google.com > Güvenlik).', 'myaccount.google.com/apppasswords adresinde bir uygulama şifresi oluştur (16 harf).', 'frontend\\.env dosyasına MAIL_USER=infsmvu@gmail.com ve MAIL_PASS=<uygulama şifresi> satırlarını ekle (canlıda Netlify ortam değişkenlerine).', '"netlify dev"i kapatıp yeniden başlat.', 'Bu sayfada "Test e-postası gönder" düğmesine bas; sonuç burada görünür.'].map((s, i) => <Text key={i} style={{ color: colors.textSoft, fontSize: 13 }}>{i + 1}. {t(s)}</Text>) : null}
    </Card>
  );
}
const FB_CATS: Record<string, string> = { oneri: 'Öneri', hata: 'Hata bildirimi', tesekkur: 'Teşekkür', diger: 'Diğer' };
const FB_ST: Record<string, string> = { yeni: 'Yeni', okundu: 'Okundu', cozuldu: 'Çözüldü' };
function Feedback() {
  const { data, error, reload, setData } = useAsync(() => A.adminFeedback());
  const { data: legacy } = useAsync(() => A.adminLegacyFeedback());
  const [mailKey, setMailKey] = useState(0);
  const [showLegacy, setShowLegacy] = useState(false);
  const [legNames, setLegNames] = useState<Record<string, { name: string }>>({});
  useEffect(() => { if (legacy?.length) A.nameMap(legacy.map((x) => x.user_id)).then(setLegNames).catch(() => {}); }, [legacy]);
  const [f, setF] = useState({ q: '', kategori: '', puan: '', durum: '' });
  const [reply, setReply] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const shown = useMemo(() => {
    const term = f.q.trim().toLocaleLowerCase('tr');
    return (data || []).filter((r) => (!f.kategori || r.kategori === f.kategori) && (!f.puan || String(r.puan) === f.puan) && (!f.durum || r.durum === f.durum) && (!term || `${r.mesaj || ''} ${r.ad || ''} ${r.bolum || ''}`.toLocaleLowerCase('tr').includes(term)));
  }, [data, f]);
  if (!data) return error ? <ErrorBanner message={error} onRetry={reload} /> : <Loading />;
  const avg = data.length ? (data.reduce((s, r) => s + r.puan, 0) / data.length).toFixed(1) : '–';
  const failedMail = data.filter((r) => r.eposta_durum === 'gonderilemedi').length;
  const exportCsv = async (onlyResearch: boolean) => {
    try {
      const csv = A.feedbackCsv(data, { cat: (k) => t(FB_CATS[k] || k), st: (k) => t(FB_ST[k] || k), anon: t('Anonim'), yes: t('Evet'), no: t('Hayır'), fmt }, onlyResearch);
      const file = new File(Paths.cache, A.csvFileName(onlyResearch));
      if (file.exists) file.delete();
      file.create(); file.write(csv);
      if (!(await Sharing.isAvailableAsync())) { Alert.alert(t('Hata'), t('Paylaşım bu cihazda kullanılamıyor.')); return; }
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: file.name, UTI: 'public.comma-separated-values-text' });
    } catch (e: any) { Alert.alert(t('Hata'), e?.message || t('Dışa aktarılamadı.')); }
  };
  const retry = async (id?: string) => { setBusy(id || 'hepsi'); try { const j = await A.retryFeedbackMail(id); setMsg(t(j.eposta === 'gonderildi' ? "Geri bildirim e-postayla iletildi." : "E-posta gönderilemedi; kayıt panelde duruyor.")); reload(); setMailKey((k) => k + 1); } catch (e: any) { setMsg(t(e.message)); } setBusy(''); };
  const send = async (r: A.AdminFeedback) => {
    const text = (reply[r.id] || '').trim(); if (!text) return;
    setBusy(r.id);
    try { const notified = await A.replyFeedback(r.id, text); setMsg(t(notified ? 'Yanıt kaydedildi; öğrenciye bildirim gitti.' : 'Yanıt kaydedildi (öğrenci anonim ya da yanıt istemedi; bildirim gitmedi).')); setReply((x) => ({ ...x, [r.id]: '' })); reload(); } catch (e: any) { setMsg(t(e.message)); }
    setBusy('');
  };
  return (
    <>
      <Notice message={msg} />
      <MailStatus key={mailKey} onChanged={reload} />
      {failedMail > 0 ? <Card style={{ gap: 6 }}><Text style={{ color: colors.gold, fontWeight: '700' }}>{t('{n} geri bildirim e-postayla gönderilemedi. Kayıtlar kaybolmadı; aşağıda duruyor.', { n: failedMail })}</Text><Button small title={busy === 'hepsi' ? t('Deneniyor…') : t('Hepsini yeniden dene')} onPress={() => retry()} loading={busy === 'hepsi'} /></Card> : null}
      <Text style={{ color: colors.muted }}>{t('{n} geri bildirim · ortalama {avg} ★ · {yeni} yeni · {ar} araştırma izinli', { n: data.length, avg, yeni: data.filter((r) => r.durum === 'yeni').length, ar: data.filter((r) => r.arastirma_izni).length })}</Text>
      <Row style={{ flexWrap: 'wrap' }}><Button small variant="secondary" title={t('CSV (tümü)')} onPress={() => exportCsv(false)} /><Button small variant="secondary" title={t('CSV (araştırma · yalnız izinli, anonim)')} onPress={() => exportCsv(true)} /></Row>
      <Field placeholder={t('Mesajda / adda ara…')} value={f.q} onChangeText={(q) => setF({ ...f, q })} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row>
        <Chip label={t('Tüm kategoriler')} active={!f.kategori} onPress={() => setF({ ...f, kategori: '' })} />{Object.entries(FB_CATS).map(([k, l]) => <Chip key={k} label={t(l)} active={f.kategori === k} onPress={() => setF({ ...f, kategori: f.kategori === k ? '' : k })} />)}
        {[5, 4, 3, 2, 1].map((n) => <Chip key={n} label={`${n}★`} active={f.puan === String(n)} onPress={() => setF({ ...f, puan: f.puan === String(n) ? '' : String(n) })} />)}
        {Object.entries(FB_ST).map(([k, l]) => <Chip key={k} label={t(l)} active={f.durum === k} onPress={() => setF({ ...f, durum: f.durum === k ? '' : k })} />)}
      </Row></ScrollView>
      {shown.length === 0 ? <Text style={{ color: colors.muted }}>{t("Bu filtreye uyan geri bildirim yok.")}</Text> : shown.map((r) => (
        <Card key={r.id} style={{ gap: 6 }}>
          <Text style={{ color: colors.gold, fontWeight: '800' }}>{'★'.repeat(r.puan)}{'☆'.repeat(5 - r.puan)} <Text style={{ color: colors.muted, fontWeight: '400', fontSize: 12 }}>{t(FB_CATS[r.kategori] || r.kategori)} · {fmt(r.created_at)}</Text></Text>
          <Text style={{ color: colors.textSoft, fontSize: 12 }}>{r.adimi_paylas ? `${r.ad || ''}${r.bolum ? ` · ${r.bolum}` : ''}` : t('Anonim')}{r.arastirma_izni ? ' · 🎓' : ''}{r.eposta_durum === 'gonderilemedi' ? ' · ✉️⚠️' : ''}</Text>
          {r.mesaj ? <Text style={{ color: colors.text }}>{r.mesaj}</Text> : null}
          {r.gorseller?.length ? <FeedbackImages paths={r.gorseller} /> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row>{Object.entries(FB_ST).map(([k, l]) => <Chip key={k} label={t(l)} active={r.durum === k} onPress={async () => { try { await A.setFeedbackStatus(r.id, k); setData((d) => (d || []).map((x) => (x.id === r.id ? { ...x, durum: k } : x))); } catch (e: any) { setMsg(e.message); } }} />)}</Row></ScrollView>
          {r.yanit ? <Text style={{ color: colors.primary }}><Text style={{ fontWeight: '800', color: colors.primary }}>{t('Yönetici yanıtı')}: </Text>{r.yanit}</Text> : null}
          {r.adimi_paylas ? (
            <>
              <TextInput value={reply[r.id] || ''} onChangeText={(v) => setReply((x) => ({ ...x, [r.id]: v }))} placeholder={t("Öğrenciye yanıt yaz (uygulama içi bildirim gider)…")} placeholderTextColor={colors.placeholder} multiline style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 8, color: colors.text, minHeight: 44 }} />
              <Button small variant="secondary" title={t('Yanıtla')} loading={busy === r.id} onPress={() => send(r)} />
            </>
          ) : null}
          {r.eposta_durum === 'gonderilemedi' ? <Button small variant="ghost" title={t('E-postayı yeniden dene')} onPress={() => retry(r.id)} loading={busy === r.id} /> : null}
          <Button small variant="danger" title={t('Sil')} onPress={() => confirm('Emin misin?', 'Bu geri bildirim ve görselleri kalıcı olarak silinsin mi?', 'Sil', async () => { try { await A.deleteFeedback(r); setData((d) => (d || []).filter((x) => x.id !== r.id)); } catch (e: any) { setMsg(e.message); } })} />
        </Card>
      ))}
      {legacy && legacy.length > 0 ? (<>
        <Pressable onPress={() => setShowLegacy((s) => !s)} accessibilityRole="button" accessibilityState={{ expanded: showLegacy }}><Text style={{ color: colors.primary, fontWeight: '800' }}>{showLegacy ? '▾' : '▸'} {t('Eski geri bildirimler ({n})', { n: legacy.length })}</Text></Pressable>
        {showLegacy ? legacy.map((r) => (
          <Card key={r.id} style={{ gap: 4 }}>
            <Text style={{ color: colors.gold, fontWeight: '800' }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} <Text style={{ color: colors.muted, fontWeight: '400', fontSize: 12 }}>· {legNames[r.user_id || '']?.name || t('Kullanıcı')} · {r.category} · {timeAgo(r.created_at)}</Text></Text>
            {r.message ? <Text style={{ color: colors.text }}>{r.message}</Text> : null}
            {r.image_paths?.length ? <FeedbackImages paths={r.image_paths} /> : null}
          </Card>
        )) : null}
      </>) : null}
    </>
  );
}

function Projects() {
  const router = useRouter();
  const { data, error, reload } = useAsync(() => A.adminProjects());
  if (!data) return error ? <ErrorBanner message={error} onRetry={reload} /> : <Loading />;
  const run = async (fn: () => Promise<void>) => { try { await fn(); reload(); } catch (e: any) { Alert.alert('Hata', e.message); } };
  return (
    <>
      <Text style={{ color: colors.muted }}>{t("“Haftanın projesi” olarak öne çıkardığın proje Vitrin’de en üstte görünür. Hiçbiri seçili değilse son 7 günde en çok beğeni alan proje gösterilir.")}</Text>
      {data.map((p) => (
        <Card key={p.id} style={{ gap: 6 }}>
          <Pressable onPress={() => router.push(`/project/${p.id}`)}><Text style={{ fontWeight: '800', color: colors.heading }}>{p.title}</Text></Pressable>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{t(p.status)} · {t('{n} beğeni', { n: p.like_count })} · {timeAgo(p.created_at)}</Text>
          <Row>
            <Button small variant="secondary" title={t(p.featured ? 'Öne çıkarmayı kaldır' : 'Haftanın projesi yap')} onPress={() => run(() => A.setFeatured(p.id, !p.featured))} />
            <Button small variant="danger" title={t('Sil')} onPress={() => confirm('Emin misin?', t('“{x}” projesi kalıcı olarak silinsin mi?', { x: p.title }), 'Sil', () => run(() => A.adminDeleteProject(p.id)))} />
          </Row>
        </Card>
      ))}
    </>
  );
}

function People() {
  const router = useRouter();
  const { user } = useAuth();
  const { data, error, reload, setData } = useAsync(() => A.adminPeople());
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [block, setBlock] = useState<A.AdminPerson | null>(null);
  const list = useMemo(() => { const term = q.trim().toLocaleLowerCase('tr'); return (data?.people || []).filter((p) => !term || `${p.name} ${p.email || ''} ${p.department || ''}`.toLocaleLowerCase('tr').includes(term)); }, [data, q]);
  if (!data) return error ? <ErrorBanner message={error} onRetry={reload} /> : <Loading />;
  const apply = async (p: A.AdminPerson, on: boolean, reason: string) => {
    setBusy(p.id); setMsg('');
    try { await A.adminBlock(p.id, on, reason); setData((d) => (d ? { ...d, blocked: { ...d.blocked, [p.id]: on } } : d)); setMsg(t(on ? '{ad} engellendi.' : '{ad} için engel kaldırıldı.', { ad: p.name })); } catch (e: any) { setMsg(t(e.message || 'İşlem yapılamadı. Tekrar dene.')); }
    setBusy('');
  };
  const toggle = (p: A.AdminPerson) => {
    const on = !data.blocked[p.id];
    if (on) setBlock(p); else confirm('Emin misin?', t('{ad} için engel kaldırılsın mı?', { ad: p.name }), 'Engeli kaldır', () => apply(p, false, ''), false);
  };
  return (
    <>
      <Field placeholder={t('İsim, e-posta veya bölüm ara…')} value={q} onChangeText={setQ} autoCapitalize="none" />
      <Text style={{ color: colors.muted, fontSize: 12 }}>{t('{n} kullanıcı gösteriliyor. Hesap silmek için Supabase > Authentication > Users kullanılır.', { n: list.length })}</Text>
      <Notice message={msg} />
      {list.map((p) => (
        <Card key={p.id} style={{ gap: 4 }}>
          <Pressable onPress={() => router.push(`/profile/${p.id}`)}><Text style={{ fontWeight: '800', color: colors.heading }}>{p.name}{data.blocked[p.id] ? `  · ${t('Engelli')}` : ''}</Text></Pressable>
          {p.email ? <Text style={{ color: colors.muted, fontSize: 12 }}>{p.email}</Text> : null}
          <Text style={{ color: colors.textSoft, fontSize: 12 }}>{[p.role === 'club_rep' ? t('Kulüp Temsilcisi') : t('Öğrenci'), p.department && t(p.department), p.year && t(p.year)].filter(Boolean).join(' · ')}{p.created_at ? ` · ${t('kayıt')}: ${fmt(p.created_at)}` : ''}</Text>
          {p.id !== user?.id ? <Button small variant={data.blocked[p.id] ? 'secondary' : 'danger'} title={t(data.blocked[p.id] ? 'Engeli kaldır' : 'Engelle')} loading={busy === p.id} onPress={() => toggle(p)} /> : null}
        </Card>
      ))}
      <Prompt visible={!!block} title="Sebep (isteğe bağlı, yalnızca yöneticiler görür):" onCancel={() => setBlock(null)} onSubmit={(reason) => { const p = block!; setBlock(null); confirm('Emin misin?', t('{ad} siteden engellensin mi? Giriş yapamaz ve siteyi kullanamaz.', { ad: p.name }), 'Engelle', () => apply(p, true, reason)); }} />
    </>
  );
}

function Logins() {
  const { data, error, reload } = useAsync(() => A.loginLogs());
  if (!data) return error ? <ErrorBanner message={error} onRetry={reload} /> : <Loading />;
  return (
    <>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Her başarılı girişte bir kayıt oluşur (en son 200). Kayıtlar yalnızca yöneticiler tarafından görülür.')}</Text>
      {data.length === 0 ? <Text style={{ color: colors.muted }}>{t('Henüz kayıt yok.')}</Text> : data.map((r) => (
        <Card key={r.id} style={{ gap: 2 }}><Text style={{ fontWeight: '700', color: colors.text }}>{r.email}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{fmt(r.created_at)} · {(r.user_agent || '').slice(0, 60)}</Text></Card>
      ))}
    </>
  );
}

/** Admin console: same 7 tabs as the web /yonetim. Every query/RPC is authorized on the server; non-admins are refused by RLS and by this gate. */
export default function Admin() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('ozet');
  if (!isAdmin) return <EmptyState title={t('Yetkisiz')} text={t('Bu alan yalnızca yöneticiler içindir.')} />;
  const View_ = { ozet: Overview, sikayet: Reports, kulup: Clubs, geri: Feedback, proje: Projects, kisi: People, giris: Logins }[tab];
  return (
    <Screen>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}><Row>{TABS.map(([id, l]) => <Chip key={id} label={t(l)} active={tab === id} onPress={() => setTab(id)} />)}</Row></ScrollView>
      <View_ key={tab} />
    </Screen>
  );
}
