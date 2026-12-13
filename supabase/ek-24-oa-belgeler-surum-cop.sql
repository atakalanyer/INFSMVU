-- =====================================================================
--  ek-24 — ÖĞRENCİ ALANIM: Belgeler (Word benzeri), çakışmasız kayıt (sürüm + istemci kimliği),
--          sabitleme, çöp kutusu (30 gün), kâğıt rengi / kenar boşluğu, klasör kapağı.
--  Önce ek-22 çalışmış olmalı.  Supabase > SQL Editor > tamamını yapıştır > Run.  TEKRAR ÇALIŞTIRILABİLİR.
--  Hiçbir tabloyu silmez, var olan kolonların türünü/CHECK'lerini değiştirmez; yalnızca oa_ önekli kolon ekler.
--  (Ders programı tabloları oa_dersler / oa_hatirlaticilar arayüzden kaldırıldı ama VERİ KORUNUR.)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Var olan oa_ tablolarına yeni kolonlar
-- ---------------------------------------------------------------------
alter table public.oa_defterler add column if not exists oa_kagit_renk text not null default 'beyaz';
alter table public.oa_defterler add column if not exists oa_kenar boolean not null default false;
alter table public.oa_defterler add column if not exists oa_sabit boolean not null default false;
alter table public.oa_defterler add column if not exists oa_silindi_at timestamptz;
alter table public.oa_sayfalar  add column if not exists oa_istemci text;
alter table public.oa_dosyalar  add column if not exists oa_sabit boolean not null default false;
alter table public.oa_dosyalar  add column if not exists oa_silindi_at timestamptz;
alter table public.oa_klasorler add column if not exists oa_kapak text not null default 'folder';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'oa_defter_kagit_renk_chk') then
    alter table public.oa_defterler add constraint oa_defter_kagit_renk_chk check (oa_kagit_renk in ('beyaz', 'krem', 'koyu'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'oa_sayfa_istemci_chk') then
    alter table public.oa_sayfalar add constraint oa_sayfa_istemci_chk check (oa_istemci is null or oa_istemci ~ '^[A-Za-z0-9_-]{6,64}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'oa_klasor_kapak_chk') then
    alter table public.oa_klasorler add constraint oa_klasor_kapak_chk check (oa_kapak ~ '^[a-zA-Z]{2,20}$');
  end if;
end $$;

create index if not exists oa_defterler_cop_idx on public.oa_defterler (sahip, oa_silindi_at) where oa_silindi_at is not null;
create index if not exists oa_dosyalar_cop_idx on public.oa_dosyalar (sahip, oa_silindi_at) where oa_silindi_at is not null;

-- ---------------------------------------------------------------------
-- 2) Belgeler (Word benzeri). İçerik temizlenmiş HTML olarak saklanır (en fazla 2 MB).
-- ---------------------------------------------------------------------
create table if not exists public.oa_belgeler (
  id            uuid primary key default gen_random_uuid(),
  sahip         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  klasor_id     uuid references public.oa_klasorler(id) on delete set null,
  baslik        text not null default 'Adsız belge' check (char_length(btrim(baslik)) between 1 and 120),
  govde         text not null default '<p></p>',
  kelime        integer not null default 0 check (kelime >= 0),
  yerlesim      text not null default 'a4' check (yerlesim in ('a4', 'genis')),
  surum         integer not null default 1,
  oa_istemci    text check (oa_istemci is null or oa_istemci ~ '^[A-Za-z0-9_-]{6,64}$'),
  sabit         boolean not null default false,
  silindi_at    timestamptz,
  son_acilis    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint oa_belge_boyut check (octet_length(govde) <= 2097152)
);
create index if not exists oa_belgeler_sahip_idx on public.oa_belgeler (sahip, updated_at desc);

-- İçerik bekçisi: tehlikeli HTML'yi veritabanı da reddeder (istemcide DOMPurify ayrıca temizler)
create or replace function public.oa_belge_bekci() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.sahip := auth.uid();
      select count(*) into n from public.oa_belgeler where sahip = auth.uid();
      if n >= 500 then raise exception 'En fazla 500 belge oluşturabilirsin.'; end if;
    elsif new.sahip <> old.sahip then
      raise exception 'Sahip değiştirilemez.';
    end if;
  end if;
  if new.klasor_id is not null and not exists (select 1 from public.oa_klasorler k where k.id = new.klasor_id and k.sahip = new.sahip) then
    raise exception 'Klasör bulunamadı.';
  end if;
  if new.govde ~* '<\s*/?\s*(script|iframe|object|embed|style|link|meta|form|input|button|svg|math|base)\y'
     or new.govde ~* '<[^>]*\son[a-z]+\s*='
     or new.govde ~* '(href|src)\s*=\s*["'']?\s*(javascript|vbscript|data:text)' then
    raise exception 'Belge izin verilmeyen içerik barındırıyor.';
  end if;
  if tg_op = 'UPDATE' and (new.govde is distinct from old.govde or new.baslik is distinct from old.baslik) then
    new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger if exists oa_belge_bekci_trg on public.oa_belgeler;
create trigger oa_belge_bekci_trg before insert or update on public.oa_belgeler
  for each row execute function public.oa_belge_bekci();

alter table public.oa_belgeler enable row level security;
drop policy if exists oa_belgeler_sec on public.oa_belgeler;
drop policy if exists oa_belgeler_ekle on public.oa_belgeler;
drop policy if exists oa_belgeler_guncelle on public.oa_belgeler;
drop policy if exists oa_belgeler_sil on public.oa_belgeler;
create policy oa_belgeler_sec on public.oa_belgeler for select to authenticated using (sahip = auth.uid());
create policy oa_belgeler_ekle on public.oa_belgeler for insert to authenticated with check (sahip = auth.uid());
create policy oa_belgeler_guncelle on public.oa_belgeler for update to authenticated using (sahip = auth.uid()) with check (sahip = auth.uid());
create policy oa_belgeler_sil on public.oa_belgeler for delete to authenticated using (sahip = auth.uid());
revoke all on public.oa_belgeler from anon;
grant select, insert, update, delete on public.oa_belgeler to authenticated;

-- ---------------------------------------------------------------------
-- 3) Çakışmasız kayıt. Kural:
--    - İstemci bildiği sürümü (p_taban) gönderir. Sunucudaki sürüm hâlâ o ise yazılır (sürüm +1).
--    - Sunucudaki son yazan AYNI istemciyse (ör. yanıtı kaybolan kendi kaydımız) bu ÇAKIŞMA DEĞİLDİR; yazılır.
--    - Yalnızca BAŞKA bir istemci, bizim bildiğimiz sürümden sonra yazdıysa çakışma döner (sunucu içeriğiyle).
--    Saat bilgisine dayanmaz.
-- ---------------------------------------------------------------------
create or replace function public.oa_sayfa_kaydet(p_id uuid, p_veri jsonb, p_taban integer, p_istemci text)
returns json
language plpgsql security invoker set search_path = public as $$
declare r public.oa_sayfalar;
begin
  if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
  if p_istemci is null or p_istemci !~ '^[A-Za-z0-9_-]{6,64}$' then raise exception 'Geçersiz istemci.'; end if;
  if p_veri is null or jsonb_typeof(p_veri -> 'items') <> 'array' then raise exception 'Geçersiz sayfa verisi.'; end if;
  select * into r from public.oa_sayfalar where id = p_id for update;   -- RLS: yalnız sahibi bulur
  if not found then return json_build_object('ok', false, 'neden', 'yok'); end if;
  if r.surum = p_taban or r.oa_istemci = p_istemci then
    update public.oa_sayfalar set veri = p_veri, oa_istemci = p_istemci where id = p_id
      returning * into r;                                              -- sürümü oa_sayfa_surum tetikleyicisi artırır
    return json_build_object('ok', true, 'surum', r.surum, 'updated_at', r.updated_at);
  end if;
  return json_build_object('ok', false, 'cakisma', true, 'surum', r.surum, 'veri', r.veri, 'updated_at', r.updated_at);
end $$;
revoke all on function public.oa_sayfa_kaydet(uuid, jsonb, integer, text) from public, anon;
grant execute on function public.oa_sayfa_kaydet(uuid, jsonb, integer, text) to authenticated;

create or replace function public.oa_belge_kaydet(p_id uuid, p_baslik text, p_govde text, p_kelime integer, p_taban integer, p_istemci text)
returns json
language plpgsql security invoker set search_path = public as $$
declare r public.oa_belgeler;
begin
  if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
  if p_istemci is null or p_istemci !~ '^[A-Za-z0-9_-]{6,64}$' then raise exception 'Geçersiz istemci.'; end if;
  select * into r from public.oa_belgeler where id = p_id for update;
  if not found then return json_build_object('ok', false, 'neden', 'yok'); end if;
  if r.surum = p_taban or r.oa_istemci = p_istemci then
    update public.oa_belgeler
       set baslik = left(coalesce(nullif(btrim(p_baslik), ''), 'Adsız belge'), 120),
           govde = coalesce(p_govde, '<p></p>'), kelime = greatest(coalesce(p_kelime, 0), 0),
           surum = r.surum + 1, oa_istemci = p_istemci
     where id = p_id returning * into r;
    return json_build_object('ok', true, 'surum', r.surum, 'updated_at', r.updated_at);
  end if;
  return json_build_object('ok', false, 'cakisma', true, 'surum', r.surum, 'baslik', r.baslik, 'govde', r.govde, 'updated_at', r.updated_at);
end $$;
revoke all on function public.oa_belge_kaydet(uuid, text, text, integer, integer, text) from public, anon;
grant execute on function public.oa_belge_kaydet(uuid, text, text, integer, integer, text) to authenticated;

-- Görsel başka bir defterde/belgede hâlâ kullanılıyor mu? (çoğaltılan defterin görselleri silinmesin)
create or replace function public.oa_dosya_kullanimda(p_dosya uuid, p_haric_defter uuid default null, p_haric_belge uuid default null)
returns boolean
language sql stable security invoker set search_path = public as $$
  select exists (
      select 1 from public.oa_sayfalar s
       where s.sahip = auth.uid() and (p_haric_defter is null or s.defter_id <> p_haric_defter)
         and s.veri -> 'items' @> jsonb_build_array(jsonb_build_object('dosya', p_dosya::text)))
      or exists (
      select 1 from public.oa_belgeler b
       where b.sahip = auth.uid() and (p_haric_belge is null or b.id <> p_haric_belge)
         and position(p_dosya::text in b.govde) > 0)
$$;
revoke all on function public.oa_dosya_kullanimda(uuid, uuid, uuid) from public, anon;
grant execute on function public.oa_dosya_kullanimda(uuid, uuid, uuid) to authenticated;

insert into public.fsm_moduller (ad, surum) values ('oa_belgeler', 24)
  on conflict (ad) do update set surum = excluded.surum, updated_at = now();
