import {
  yanit, ayarEksikMi, adminIstemci, govdeOku, temizEposta, parolaIleGiris,
  kayitIzinliMi, PAROLA_KURALI, PAROLA_MESAJI,
} from './_supabase.mjs';
import { kodDogrulaSinirli, koduTuket } from './_guvenlik.mjs';

// Yeni kayıt yalnızca öğrenci (@stu.fsm.edu.tr). "Kulüp Temsilcisi" seçilirse hesap ÖĞRENCİ olarak açılır ve
// temsilcilik BAŞVURUSU kaydedilir; rolü yalnızca yönetici onaylayınca alır (ek-26 fsm_temsilci_karar).
// Kimse kayıt sırasında kendini temsilci/yönetici yapamaz.
const ROLLER = ['student', 'club_rep'];
const kisa = (v, n) => String(v || '').trim().slice(0, n);

// Doğrulama kodu doğruysa hesabı ve profili oluşturur, oturum jetonlarını verir.
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const govde = govdeOku(event);
  if (!govde) return yanit(400, { mesaj: 'İstek hatalı.' });

  const email = temizEposta(govde.email);
  const parola = String(govde.password || '');
  const p = govde.profile || {};
  const rol = ROLLER.includes(p.role) ? p.role : 'student';
  const ad = kisa(p.name, 80);

  if (!kayitIzinliMi(email)) return yanit(400, { mesaj: 'Yalnızca okul e-postasıyla (@stu.fsm.edu.tr) kayıt olunabilir.' });
  if (ad.length < 2) return yanit(400, { mesaj: 'Ad soyad gerekli.' });
  if (!PAROLA_KURALI(parola)) return yanit(400, { mesaj: PAROLA_MESAJI });

  const kod = await kodDogrulaSinirli(govde.otp_token, email, govde.code);
  if (!kod.ok) return yanit(kod.durum || 400, { mesaj: kod.mesaj });

  const admin = adminIstemci();
  const kulupAdi = rol === 'club_rep' ? kisa(p.club, 80) : '';
  if (rol === 'club_rep') {
    if (kulupAdi.length < 3) return yanit(400, { mesaj: 'Kulüp adı en az 3 karakter olmalı.' });
    const { data: var_ } = await admin.from('clubs').select('id').ilike('name', kulupAdi).maybeSingle();
    if (var_) return yanit(409, { mesaj: 'Bu isimde bir kulüp zaten kayıtlı.' });
    // Başvuru tablosu (ek-26) yoksa temsilci kaydı alınmaz (rol kendiliğinden VERİLMEZ).
    const { error: tabloHata } = await admin.from('fsm_temsilci_basvurulari').select('id', { head: true, count: 'exact' }).limit(1);
    if (tabloHata) return yanit(503, { mesaj: 'Kulüp temsilciliği başvurusu şu an alınamıyor. Öğrenci olarak kayıt olabilirsin.' });
  }

  const { data: mevcut } = await admin.from('profiles').select('id').eq('email', email).maybeSingle();
  if (mevcut) return yanit(409, { mesaj: 'Bu e-posta ile zaten bir hesap var. Giriş yapın.' });

  const { data: olusan, error: hata } = await admin.auth.admin.createUser({
    email, password: parola, email_confirm: true, user_metadata: { name: ad },
  });
  if (hata || !olusan?.user) {
    const var2 = /already|registered|exists/i.test(hata?.message || '');
    return yanit(var2 ? 409 : 500, { mesaj: var2 ? 'Bu e-posta ile zaten bir hesap var. Giriş yapın.' : 'Hesap oluşturulamadı.' });
  }
  const id = olusan.user.id;

  const { error: profilHata } = await admin.from('profiles').insert({
    id, email, name: ad, role: 'student',
    faculty: kisa(p.faculty, 120) || null,
    department: kisa(p.department, 120) || null,
    year: kisa(p.year, 30) || null,
    headline: null,
  });
  if (profilHata) {
    await admin.auth.admin.deleteUser(id);
    return yanit(500, { mesaj: 'Profil oluşturulamadı. Lütfen tekrar deneyin.' });
  }

  let basvuru = false;
  if (rol === 'club_rep') {
    const { error: bHata } = await admin.from('fsm_temsilci_basvurulari').insert({ user_id: id, kulup_adi: kulupAdi });
    if (bHata) console.error('Temsilci başvurusu yazılamadı:', bHata.message);
    else basvuru = true;
  }

  await koduTuket(kod.anahtar); // hesap oluştu: kod tek kullanımlık
  const oturum = await parolaIleGiris(email, parola);
  if (!oturum) return yanit(200, { kayit: true, basvuru });
  return yanit(200, { kayit: true, basvuru, access_token: oturum.access_token, refresh_token: oturum.refresh_token });
};
