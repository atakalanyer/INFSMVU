import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '../src/components/T';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../src/components/ui';
import { colors } from '../src/theme';
import { FACULTIES } from '../src/lib/constants';
import { t } from '../src/i18n';

/** Campus page (web /kampus): campuses, official film link, heritage timeline, founding foundations, faculties. Static content mirrors the web page. */
const OFFICIAL = 'https://www.fsm.edu.tr/resim/Dosya/';
const CAMPUSES = [
  { id: 'halic', title: 'Haliç Kampüsü', photo: 'Halic_Yerleskesi2022-03-21-11-21-53am.jpg', about: 'Halıcıoğlu’nda, Beyoğlu’nda. Mühendislik, Sanat-Tasarım-Mimarlık, Hukuk ve Meslek Yüksekokulu burada.' },
  { id: 'topkapi', title: 'Topkapı Kampüsü', photo: 'Topkapi_Yerleskesi2022-03-21-11-22-25am.jpg', about: 'Yenikapı Mevlevihanesi Külliyesi’nde. Türk Hava Yolları Merkez Kütüphanesi ve araştırma merkezleri burada.' },
  { id: 'uskudar', title: 'Üsküdar Kampüsü', photo: 'Uskudar_Yerleskesi2022-03-21-11-22-33am.jpg', about: 'İnsan ve Toplum Bilimleri ile Eğitim Fakültesi ve sanat meslek yüksekokulu birimleri.' },
  { id: 'gulhane', title: 'Gülhane Kampüsü', photo: '432024-02-01-04-58-16pm.jpg', about: 'Tarihi Soğukçeşme Askerî Lisesi binasında, sanat eğitimine ayrılmış kampüs.' },
  { id: 'ayasofya', title: 'Ayasofya Kampüsü', photo: 'Ayasofya_Yerleskesi2022-05-12-10-44-21am.jpg', about: 'Ayasofya Camii’nin yanında. Ayasofya Araştırmaları ve Evliya Çelebi Araştırma Merkezleri.' },
];
const FILM_ID = 'NOaTrN0Ih48';
const HERITAGE: { year: string; t: string; p: string; now?: boolean }[] = [
  { year: '1570–1579', t: 'Atik Valide Külliyesi', p: 'Mimar Sinan’ın eseri; bugün Üsküdar yerleşkesi (Toptaşı).' },
  { year: '1597', t: 'Yenikapı Mevlevihanesi', p: 'Bugün üniversitenin Rektörlük binası (Zeytinburnu, Merkezefendi).' },
  { year: '1794–1795', t: 'Humbaracı Kışlası', p: 'Haliç yerleşkesi bu tarihî kışlanın yerinde (Sütlüce, Beyoğlu).' },
  { year: '1875', t: 'Soğukçeşme Askerî Rüştiyesi', p: 'Bugün Gülhane binası (Alemdar, Fatih).' },
  { year: '1914', t: 'Zeyrek’teki neoklasik bina', p: 'Eski kaymakamlık binası; bugün Fatih yerleşkesi.' },
  { year: '2010', t: 'Üniversite kuruldu', p: 'Vakıflar Genel Müdürlüğü öncülüğünde, 5981 sayılı kanunla (15 Nisan 2010).' },
  { year: '2022', t: 'Ayasofya yerleşkesi', p: 'Yeniden inşa edilen tarihî medrese binası 15 Nisan 2022’de üniversiteye açıldı.' },
  { year: '2024–2025', t: 'Topkapı yerleşkesi', p: 'Yeni yerleşkenin ilk etabı hizmete girdi.', now: true },
];
const FOUNDATIONS = ['Fatih Sultan Mehmet Han', 'Sinan Ağa bin Abdurrahman', 'Nurbanu Valide Sultan', 'Hatice Sultan', 'Abdullahoğlu Hacı Abdülaziz Ağa'];
const STATS: [string, string, string][] = [['7', 'Fakülte', 'school-outline'], ['45+', 'Öğrenci kulübü', 'people-outline'], ['5', 'Kurucu vakıf', 'business-outline'], ['2', 'Enstitü', 'flask-outline'], ['2010', 'Kuruluş yılı', 'calendar-outline']];

export default function Campus() {
  const open = (u: string) => Linking.openURL(u).catch(() => {});
  const H = ({ children }: { children: string }) => <Text style={{ fontSize: 18, fontWeight: '800', color: colors.heading, marginTop: 8 }}>{t(children)}</Text>;
  return (
    <Screen>
      <View style={{ backgroundColor: colors.navy800, borderRadius: 20, padding: 18, gap: 6 }}>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{t('FSMVÜ Kampüsleri')}</Text>
        <Text style={{ color: '#d3dcf0' }}>{t('Yerleşkeler, fakülteler ve resmi tanıtım filmi tek sayfada.')}</Text>
        <Text style={{ color: '#f0b44a', fontWeight: '700', marginTop: 4 }}>{t('Haliç’ten Üsküdar’a, tek üniversite.')}</Text>
      </View>
      <H>Sayılarla FSMVÜ</H>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {STATS.map(([n, l, ic]) => (
          <View key={l} style={{ flexGrow: 1, flexBasis: '30%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, alignItems: 'center', gap: 2 }}>
            <Ionicons name={ic as any} size={20} color={colors.primary} />
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.heading }}>{n}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{t(l)}</Text>
          </View>
        ))}
      </View>
      <Pressable onPress={() => open(`https://www.youtube.com/watch?v=${FILM_ID}`)} accessibilityRole="link" style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }}>
        <Image source={{ uri: `https://i.ytimg.com/vi/${FILM_ID}/hqdefault.jpg` }} style={{ height: 190 }} contentFit="cover" />
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play-circle" size={64} color="#fff" /></View>
        <View style={{ padding: 10, backgroundColor: colors.navy800 }}><Text style={{ color: '#fff', fontWeight: '700' }}>{t('FSMVÜ Tanıtım Filmi')} · {t('Video açılmıyorsa YouTube’da izle')}</Text></View>
      </Pressable>
      <H>Yerleşkeler</H>
      {CAMPUSES.map((c) => (
        <View key={c.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, overflow: 'hidden' }}>
          <Image source={{ uri: OFFICIAL + c.photo }} style={{ height: 150, backgroundColor: colors.surface2 }} contentFit="cover" transition={150} />
          <View style={{ padding: 12, gap: 4 }}>
            <Text style={{ fontWeight: '800', fontSize: 16, color: colors.heading }}>{t(c.title)}</Text>
            <Text style={{ color: colors.textSoft }}>{t(c.about)}</Text>
          </View>
        </View>
      ))}
      <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Bilgiler ve görseller FSMVÜ’nün resmi web sitesinden (fsm.edu.tr) alınmıştır.')}</Text>
      <H>Beş asırlık bir miras</H>
      <Text style={{ color: colors.textSoft }}>{t('FSMVÜ, İstanbul’un tarihî yapılarında eğitim veren bir vakıf üniversitesi. Derslerin işlendiği binaların hikâyesi:')}</Text>
      <View style={{ gap: 10, borderStartWidth: 2, borderStartColor: colors.border, paddingStart: 14 }}>
        {HERITAGE.map((h) => (
          <View key={h.year} style={{ gap: 2 }}>
            <Text style={{ color: h.now ? colors.primary : colors.muted, fontWeight: '800', fontSize: 12 }}>{h.year}</Text>
            <Text style={{ fontWeight: '800', color: colors.heading }}>{t(h.t)}</Text>
            <Text style={{ color: colors.textSoft }}>{t(h.p)}</Text>
          </View>
        ))}
      </View>
      <Text style={{ color: colors.textSoft }}><Text style={{ fontWeight: '800', color: colors.heading }}>{t('Kurucu vakıflar')}</Text> — {t('üniversite, beş mazbut vakfın mirası üzerine kuruldu:')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {FOUNDATIONS.map((f) => <View key={f} style={{ borderColor: colors.border, borderWidth: 1, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10, backgroundColor: colors.surface }}><Text style={{ color: colors.text, fontSize: 12.5 }}>{t('{x} Vakfı', { x: f })}</Text></View>)}
      </View>
      <H>Fakülteler ve Meslek Yüksekokulu</H>
      {FACULTIES.filter((f) => f.level !== 'lisansustu').map((f) => (
        <View key={f.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, gap: 4 }}>
          <Text style={{ fontWeight: '800', color: colors.heading }}>{t(f.name)}</Text>
          <Text style={{ color: colors.textSoft, fontSize: 13 }}>{f.departments.map((d) => t(d)).join(' · ')}</Text>
        </View>
      ))}
    </Screen>
  );
}
