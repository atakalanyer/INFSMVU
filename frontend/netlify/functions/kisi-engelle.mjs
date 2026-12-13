import { yanit, ayarEksikMi, adminIstemci, govdeOku } from './_supabase.mjs';

// Yönetici bir kişiyi siteden engeller / engeli kaldırır.
// Çağıran oturumun yöneticiliği sunucuda doğrulanır; engel Supabase "ban" ile uygulanır (giriş ve oturum yenileme kapanır).
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return yanit(405, { mesaj: 'Yalnızca POST.' });
  if (ayarEksikMi()) return yanit(503, { mesaj: 'Sunucu ayarı eksik.' });
  const govde = govdeOku(event);
  if (!govde) return yanit(400, { mesaj: 'İstek hatalı.' });

  const jeton = String(event.headers.authorization || event.headers.Authorization || '').replace(/^Bearer\s+/i, '');
  if (!jeton) return yanit(401, { mesaj: 'Oturum gerekli.' });
  const admin = adminIstemci();
  const { data: cagiran, error } = await admin.auth.getUser(jeton);
  if (error || !cagiran?.user) return yanit(401, { mesaj: 'Oturum geçersiz. Yeniden giriş yapın.' });
  const { data: ben } = await admin.from('profiles').select('is_admin').eq('id', cagiran.user.id).maybeSingle();
  if (!ben?.is_admin) return yanit(403, { mesaj: 'Bu işlem için yönetici yetkisi gerekir.' });

  const hedef = String(govde.user_id || '');
  if (!/^[0-9a-f-]{36}$/i.test(hedef)) return yanit(400, { mesaj: 'Kişi bilgisi hatalı.' });
  if (hedef === cagiran.user.id) return yanit(400, { mesaj: 'Kendi hesabını engelleyemezsin.' });
  const { data: h } = await admin.from('profiles').select('is_admin').eq('id', hedef).maybeSingle();
  if (!h) return yanit(404, { mesaj: 'Kişi bulunamadı.' });
  if (h.is_admin) return yanit(400, { mesaj: 'Yönetici hesabı engellenemez.' });

  const engelle = govde.engelle !== false;
  const { error: bHata } = await admin.auth.admin.updateUserById(hedef, { ban_duration: engelle ? '876000h' : 'none' });
  if (bHata) return yanit(500, { mesaj: 'İşlem yapılamadı. Lütfen tekrar deneyin.' });
  try {
    if (engelle) {
      await admin.from('fsm_engelli').upsert({ user_id: hedef, sebep: String(govde.sebep || '').slice(0, 300) || null, engelleyen: cagiran.user.id });
    } else {
      await admin.from('fsm_engelli').delete().eq('user_id', hedef);
    }
  } catch { /* ek-31 çalışmamış olabilir; engel yine de uygulandı */ }
  return yanit(200, { ok: true, engelli: engelle });
};
