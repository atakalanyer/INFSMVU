-- =====================================================================
--  ek-27 · E-posta gönderim günlüğü (Yönetim > Geri Bildirim > "E-posta durumu" kutusu)
--  Supabase > SQL Editor'da çalıştır. Tekrar çalıştırmak güvenlidir.
--  Sıra: ek-21 → ek-22 → ek-24 → ek-25 → ek-26 → ek-27
--
--  Ne yapar?
--   fsm_eposta_gunlugu: sunucu (Netlify fonksiyonu, service_role) her geri bildirim / test e-postası
--   denemesinin SONUCUNU yazar: zaman, başarılı mı, hangi yöntem (gmail/smtp/resend), sade Türkçe neden.
--   Panel buradan "son başarılı gönderim" ve "son hata" bilgisini gösterir.
--   ŞİFRE / ANAHTAR / E-POSTA İÇERİĞİ YAZILMAZ. Öğrenciler ve anon bu tabloyu göremez (politika yok).
--   90 günden eski satırlar sunucu tarafından kendiliğinden silinir.
--  Bu dosya çalıştırılmasa da site çalışır (panel bu bilgileri "bilinmiyor" gösterir).
-- =====================================================================

create table if not exists public.fsm_eposta_gunlugu (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  tur        text not null check (char_length(tur) between 1 and 30),
  basarili   boolean not null,
  yontem     text check (yontem is null or char_length(yontem) <= 20),
  neden      text check (neden is null or char_length(neden) <= 400),
  adet       integer not null default 1 check (adet between 0 and 1000)
);
create index if not exists fsm_eposta_gunlugu_idx on public.fsm_eposta_gunlugu (created_at desc);
create index if not exists fsm_eposta_gunlugu_basari_idx on public.fsm_eposta_gunlugu (basarili, created_at desc);

alter table public.fsm_eposta_gunlugu enable row level security;   -- politika yok: yalnız service_role
revoke all on public.fsm_eposta_gunlugu from anon, authenticated;
grant select, insert, delete on public.fsm_eposta_gunlugu to service_role;
do $$ begin
  -- identity sütunu için sıra yetkisi (service_role zaten sahibi gibi davranır; yine de açıkça verilir)
  execute 'grant usage, select on sequence public.fsm_eposta_gunlugu_id_seq to service_role';
exception when others then null;
end $$;

-- Modül kaydı (ek-21 tablosu)
do $$ begin
  if to_regclass('public.fsm_moduller') is not null then
    insert into public.fsm_moduller (ad, surum) values ('eposta-gunlugu', 27)
      on conflict (ad) do update set surum = excluded.surum, updated_at = now();
  end if;
end $$;
