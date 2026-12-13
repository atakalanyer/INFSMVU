/**
 * Bildirim başlık/gövde kalıpları (veritabanı notify() metinleri Türkçe üretir).
 * Hem İSTEMCİ (src/i18n/serverText.js → notifText) hem SUNUCU (eposta-bildirim.mjs → e-posta konusu) kullanır.
 * Yalnız veri + saf fonksiyon; başka modül içe aktarmaz. {1}, {2} = kişi/kulüp adları (çevrilmez).
 */
export const BILDIRIM_KALIPLARI = [
  [/^(.+) seni takip etmeye başladı$/, '{1} started following you', '{1} بدأ متابعتك'],
  [/^(.+) projene yorum yaptı$/, '{1} commented on your project', '{1} علّق على مشروعك'],
  [/^(.+) projeni beğendi$/, '{1} liked your project', '{1} أُعجب بمشروعك'],
  [/^(.+) gönderine yorum yaptı$/, '{1} commented on your post', '{1} علّق على منشورك'],
  [/^(.+) gönderini beğendi$/, '{1} liked your post', '{1} أُعجب بمنشورك'],
  [/^(.+) yorumuna yanıt verdi$/, '{1} replied to your comment', '{1} ردّ على تعليقك'],
  [/^(.+) yorumunu beğendi$/, '{1} liked your comment', '{1} أُعجب بتعليقك'],
  [/^(.+) seni bir gönderide etiketledi$/, '{1} tagged you in a post', '{1} أشار إليك في منشور'],
  [/^(.+) seni hikâyesinde etiketledi$/, '{1} mentioned you in their story', '{1} أشار إليك في قصته'],
  [/^(.+) sana mesaj gönderdi$/, '{1} sent you a message', '{1} أرسل إليك رسالة'],
  [/^(.+) takımına başvurdu$/, '{1} applied to join your team', '{1} تقدّم للانضمام إلى فريقك'],
  [/^(.+) ekip sohbetine yazdı$/, '{1} wrote in the team chat', '{1} كتب في دردشة الفريق'],
  [/^(.+) kulübüne üyelik başvurusu yaptı$/, '{1} applied for club membership', '{1} تقدّم بطلب عضوية في النادي'],
  [/^(.+) kulübüne başvurdu \((.+)\)$/, '{1} applied to your club ({2})', '{1} تقدّم إلى ناديك ({2})'],
  [/^(.+) kulübüne başvurdu$/, '{1} applied to your club', '{1} تقدّم إلى ناديك'],
  [/^(.+) üyeliğin onaylandı 🎉$/, 'Your {1} membership was approved 🎉', 'تمت الموافقة على عضويتك في {1} 🎉'],
  [/^(.+) üyelik başvurun sonuçlandı$/, 'Your {1} membership application has been decided', 'تم البتّ في طلب عضويتك في {1}'],
  [/^Yarın: (.+)$/, 'Tomorrow: {1}', 'غدًا: {1}'],
  [/^1 saat sonra: (.+)$/, 'In 1 hour: {1}', 'بعد ساعة: {1}'],
  [/^Yeni geri bildirim: (\d)★ · Anonim$/, 'New feedback: {1}★ · Anonymous', 'ملاحظة جديدة: {1}★ · مجهول'],
  [/^Yeni geri bildirim: (\d)★ · (.+)$/, 'New feedback: {1}★ · {2}', 'ملاحظة جديدة: {1}★ · {2}'],
  [/^Başvurun kabul edildi 🎉$/, 'Your application was accepted 🎉', 'تم قبول طلبك 🎉'],
  [/^Başvurun değerlendirildi$/, 'Your application has been reviewed', 'تمت مراجعة طلبك'],
  [/^Geri bildirimine yanıt geldi$/, 'You received a reply to your feedback', 'وصلك رد على ملاحظتك'],
  [/^Kulüp temsilciliği başvurun sonuçlandı$/, 'Your club representative application has been decided', 'تم البتّ في طلبك لتمثيل النادي'],
  [/^Kulüp temsilciliğin onaylandı 🎉$/, 'Your club representative role was approved 🎉', 'تمت الموافقة على تمثيلك للنادي 🎉'],
  [/^Başvurun şimdilik onaylanmadı\.$/, 'Your application was not approved for now.', 'لم تتم الموافقة على طلبك حاليًا.'],
  [/^\(yorum yazılmadı\)$/, '(no comment written)', '(لم يُكتب تعليق)'],
  [/^Çıkış yapıp "Kulüp Temsilcisi" seçeneğiyle giriş yaptığında Kulübüm menüsü açılır\.$/, 'Sign out and sign in again with the "Club Representative" option to see the My Club menu.', 'سجّل الخروج ثم ادخل باختيار «ممثل النادي» لتظهر قائمة «ناديّ».'],
  [/^Karikatürün yayımlandı$/, 'Your cartoon was published', 'نُشر رسمك الكاريكاتيري'],
  [/^Karikatür başvurun onaylanmadı$/, 'Your cartoon submission was not approved', 'لم تتم الموافقة على رسمك الكاريكاتيري'],
];

/** Türkçe bildirim metnini 'en' | 'ar' diline çevirir; tanınmayan metin (kullanıcı içeriği) aynen döner. */
export function bildirimCevir(metin, dil) {
  const s = String(metin ?? '');
  if (!s || (dil !== 'en' && dil !== 'ar')) return s;
  const i = dil === 'ar' ? 2 : 1;
  for (const row of BILDIRIM_KALIPLARI) {
    const m = row[0].exec(s);
    if (m) return row[i].replace(/\{(\d)\}/g, (_, k) => m[Number(k)] ?? '');
  }
  return s;
}
