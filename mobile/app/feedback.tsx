import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Text } from '../src/components/T';
import { Button, Card, Chip, ErrorBanner, Field, Row, Screen } from '../src/components/ui';
import { colors } from '../src/theme';
import { useAuth } from '../src/context/AuthContext';
import { FEEDBACK_CATEGORIES } from '../src/lib/misc';
import { FEEDBACK_MAX_IMAGES, FEEDBACK_MAX_TEXT, MyFeedback, myFeedback, submitFeedback } from '../src/lib/feedback';
import { Picked, pickImages } from '../src/lib/upload';
import { inappropriateMsg, isInappropriate } from '../src/lib/contentFilter';
import { localeCode, t } from '../src/i18n';

const RATING = ['Çok kötü', 'Kötü', 'Orta', 'İyi', 'Çok iyi'];
const STATUS: Record<string, string> = { yeni: 'Yeni', okundu: 'Okundu', cozuldu: 'Çözüldü' };

/** Feedback (web FeedbackPage): stars, category, message, up to 3 images, privacy switches, retry on failure, "mine" list with admin replies. */
export default function Feedback() {
  const { user } = useAuth();
  const { yanit } = useLocalSearchParams<{ yanit?: string }>();
  const [category, setCategory] = useState('oneri');
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState('');
  const [images, setImages] = useState<Picked[]>([]);
  const [shareName, setShareName] = useState(true); // same default as web: admin sees who wrote; off = fully anonymous
  const [wantReply, setWantReply] = useState(false);
  const [research, setResearch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const [mine, setMine] = useState<MyFeedback[]>([]);
  const loadMine = useCallback(() => { if (user) myFeedback(user.id).then(setMine).catch(() => {}); }, [user]);
  useEffect(() => { loadMine(); }, [loadMine]);

  const addImages = async () => {
    const room = FEEDBACK_MAX_IMAGES - images.length;
    if (room <= 0) { setError(t('En fazla {n} görsel ekleyebilirsin.', { n: FEEDBACK_MAX_IMAGES })); return; }
    try {
      const got = await pickImages(true, room);
      setImages((a) => [...a, ...got].slice(0, FEEDBACK_MAX_IMAGES));
      if (got.length > room) setError(t('En fazla {n} görsel ekleyebilirsin.', { n: FEEDBACK_MAX_IMAGES }));
    } catch (e: any) { setError(e.message); }
  };
  const submit = async () => {
    if (busy || !user) return;
    setFailed(false);
    if (!rating) { setError(t('Lütfen yıldızla bir puan ver.')); return; }
    const text = message.trim();
    if (text && text.length < 3) { setError(t('Yorumun en az 3 karakter olmalı.')); return; }
    if (isInappropriate(text)) { setError(t('Mesajında uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.')); return; }
    setBusy(true); setError('');
    try {
      await submitFeedback(user.id, { category, rating, message: text, shareName, wantReply: shareName && wantReply, research, images });
      setDone(true); setRating(0); setMessage(''); setImages([]); setCategory('oneri');
      loadMine();
    } catch (e: any) { setError(t(e.message || 'Gönderilemedi. Lütfen tekrar dene.')); setFailed(true); }
    setBusy(false);
  };
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(localeCode(), { day: 'numeric', month: 'short', year: 'numeric' });
  const sw = { trackColor: { true: colors.primary, false: colors.border } } as const;
  return (
    <Screen>
      <Text style={{ color: colors.textSoft }}>{t('Puanın, yorumun ve önerilerin siteyi birlikte geliştirmemizi sağlıyor. Teşekkürler!')}</Text>
      <Row><Ionicons name="lock-closed-outline" size={14} color={colors.muted} /><Text style={{ color: colors.muted, fontSize: 12, flex: 1 }}>{t('Geri bildirimin yalnızca site yöneticisine (ve yönetici e-postasına) iletilir; diğer kullanıcılar göremez. "Adımı paylaş" açıkken yönetici adını, bölümünü ve sınıfını görür; kapatırsan tamamen ANONİM gönderilir (adın ve e-postan hiçbir yerde kaydedilmez).')}</Text></Row>
      {done ? (
        <Card style={{ gap: 8, alignItems: 'center' }}>
          <Text style={{ fontWeight: '800', fontSize: 18, color: colors.heading }}>{t('Teşekkürler!')} 🎉</Text>
          <Text style={{ color: colors.textSoft }}>{t('Geri bildirimin yöneticiye ulaştı.')}</Text>
          <Button small variant="secondary" title={t('Yeni bir bildirim yaz')} onPress={() => setDone(false)} />
        </Card>
      ) : (
        <>
          <Row style={{ alignItems: 'center' }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => { setRating(n); setError(''); }} accessibilityLabel={t('{n} yıldız', { n })} hitSlop={4}><Text style={{ fontSize: 34, color: n <= rating ? colors.gold : colors.borderStrong }}>★</Text></Pressable>
            ))}
            <Text style={{ color: colors.muted, marginStart: 8 }}>{rating ? t(RATING[rating - 1]) : t('Puan ver')}</Text>
          </Row>
          <Row style={{ flexWrap: 'wrap' }}>{FEEDBACK_CATEGORIES.map((c) => <Chip key={c.id} label={t(c.label)} active={category === c.id} onPress={() => setCategory(c.id)} />)}</Row>
          <Field label={t('Mesajın')} placeholder={t('Neyi beğendin, neyi geliştirelim? Önerilerini yaz…')} value={message} onChangeText={(v) => { setMessage(v); setError(''); }} multiline maxLength={FEEDBACK_MAX_TEXT} style={{ minHeight: 110 }} hint={`${message.length} / ${FEEDBACK_MAX_TEXT}`} />
          <View style={{ gap: 8 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '700', color: colors.heading, flex: 1 }}>{t('Görsel ekle')} <Text style={{ color: colors.muted, fontWeight: '400', fontSize: 12 }}>({t('isteğe bağlı · en fazla {n}', { n: FEEDBACK_MAX_IMAGES })})</Text></Text>
              <Button small variant="secondary" title={t('Görsel seç')} onPress={addImages} disabled={busy || images.length >= FEEDBACK_MAX_IMAGES} icon={<Ionicons name="image-outline" size={15} color={colors.primary} />} />
            </Row>
            {images.length ? (
              <Row>{images.map((im, i) => (
                <View key={im.uri + i}>
                  <Image source={{ uri: im.uri }} style={{ width: 84, height: 84, borderRadius: 10 }} contentFit="cover" />
                  <Pressable onPress={() => setImages((a) => a.filter((_, k) => k !== i))} disabled={busy} accessibilityLabel={t('Görseli kaldır')} style={{ position: 'absolute', top: 4, right: 4, backgroundColor: '#000a', borderRadius: 999, padding: 3 }}><Ionicons name="close" size={13} color="#fff" /></Pressable>
                </View>
              ))}</Row>
            ) : null}
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t('JPG, PNG veya WebP; hata ekranı gibi görseller işimize yarar. Görsellerde kişisel bilgi (ad, numara) olmamasına dikkat et. Uygunsuz görsel eklemek Kullanım Şartları’na aykırıdır.')}</Text>
          </View>
          <View style={{ gap: 12 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.heading }}>{t('Adımı paylaş')}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{shareName ? t('Açık: yönetici adını ({ad}), bölümünü ve sınıfını görür. E-posta adresin paylaşılmaz. Anonim göndermek istersen bu anahtarı kapat.', { ad: user?.name || '' }) : t('Kapalı: ANONİM gönderilir. Adın, e-postan ve kimliğin kaydedilmez; yönetici kimin yazdığını göremez (e-postada da "Anonim" yazar).')}</Text></View>
              <Switch value={shareName} onValueChange={(v) => { setShareName(v); if (!v) setWantReply(false); }} {...sw} />
            </Row>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', opacity: shareName ? 1 : 0.5 }}>
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.heading }}>{t('Yanıt almak istiyorum')}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{shareName ? t('Yönetici yanıt yazarsa uygulama içinde bildirim alırsın.') : t('Yanıt alabilmek için adını paylaşman gerekir.')}</Text></View>
              <Switch value={wantReply} disabled={!shareName} onValueChange={setWantReply} {...sw} />
            </Row>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.heading }}>{t('Anonim olarak araştırmada / ders bildirisinde kullanılabilir')}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{t('İsteğe bağlı. İşaretlersen mesajın ve puanın, adın olmadan, akademik bir çalışmada örnek olarak kullanılabilir. İşaretlemezsen araştırma dışa aktarımlarına hiç girmez.')}</Text></View>
              <Switch value={research} onValueChange={setResearch} {...sw} />
            </Row>
          </View>
          <ErrorBanner message={error} onRetry={failed ? submit : undefined} />
          <Button title={busy ? t('Gönderiliyor…') : t('Gönder')} onPress={submit} loading={busy} icon={<Ionicons name="send" size={16} color="#fff" />} />
        </>
      )}
      {mine.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.heading }}>{t('Adımla gönderdiklerim ve yanıtlar')}</Text>
          {mine.map((m) => (
            <Card key={m.id} style={[{ gap: 4 }, yanit === m.id && { borderColor: colors.primary, borderWidth: 2 }]}>
              <Text style={{ color: colors.gold, fontWeight: '800' }}>{'★'.repeat(m.puan)}{'☆'.repeat(5 - m.puan)}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{t(FEEDBACK_CATEGORIES.find((c) => c.id === m.kategori)?.label || m.kategori)} · {fmt(m.created_at)} · {t(STATUS[m.durum] || m.durum)}</Text>
              {m.mesaj ? <Text style={{ color: colors.text }}>{m.mesaj}</Text> : null}
              {m.yanit ? <Text style={{ color: colors.primary }}><Text style={{ fontWeight: '800', color: colors.primary }}>{t('Yönetici yanıtı')}: </Text>{m.yanit}</Text> : <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Henüz yanıt yok.')}</Text>}
            </Card>
          ))}
          <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Anonim gönderdiklerin burada görünmez; çünkü kimseyle (seninle de) eşleştirilmez.')}</Text>
        </View>
      ) : null}
    </Screen>
  );
}
