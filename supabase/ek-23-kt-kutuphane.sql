-- =====================================================================
--  ek-23 — KÜTÜPHANE: kitaplar, dergiler, karikatür köşesi, okul tarihçesi, okuma ilerlemesi, yer imi, not
--  Supabase > SQL Editor > New query > tamamını yapıştır > Run.  TEKRAR ÇALIŞTIRILABİLİR.
--  Önek: kt_  (tablolar, fonksiyonlar, politikalar, kova "kt-icerik").  Var olan hiçbir şeye dokunmaz.
--  TELİF KURALI: Yalnızca kamu malı, açık lisanslı ya da okulun kendi içeriği. Her eserde kaynak + lisans ZORUNLU.
--  İçeriği yalnızca yönetici (profiles.is_admin) ekler; öğrenciler okur. Öğrenciler yalnızca KENDİ çizdikleri
--  karikatürü gönderebilir (telif beyanı + içerik filtresi + yönetici onayı).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Eserler
-- ---------------------------------------------------------------------
create table if not exists public.kt_eserler (
  id           uuid primary key default gen_random_uuid(),
  tur          text not null check (tur in ('kitap', 'dergi', 'karikatur')),
  baslik       text not null check (char_length(btrim(baslik)) between 1 and 160),
  yazar        text check (yazar is null or char_length(yazar) <= 160),
  aciklama     text check (aciklama is null or char_length(aciklama) <= 2000),
  dil          text not null default 'tr' check (dil ~ '^[a-z]{2}$'),
  bicim        text not null default 'metin' check (bicim in ('metin', 'pdf', 'gorsel')),
  bolumler     jsonb,          -- metin: [{"baslik": "...", "metin": "..."}]
  dosya_yol    text,           -- pdf/görsel: kt-icerik kovasındaki yol
  kapak_yol    text,
  kaynak       text not null check (char_length(btrim(kaynak)) between 3 and 300),
  kaynak_url   text check (kaynak_url is null or kaynak_url ~* '^https?://'),
  lisans       text not null check (char_length(btrim(lisans)) between 2 and 120),
  lisans_url   text check (lisans_url is null or lisans_url ~* '^https?://'),
  telif_notu   text check (telif_notu is null or char_length(telif_notu) <= 1000),
  sayfa_tahmini integer,
  yayinda      boolean not null default false,
  ekleyen      uuid references auth.users(id) on delete set null,
  basvuru_id   uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint kt_eser_icerik check (bicim <> 'metin' or jsonb_typeof(bolumler) = 'array'),
  constraint kt_eser_boyut check (bolumler is null or pg_column_size(bolumler) <= 4194304)
);
create index if not exists kt_eserler_tur_idx on public.kt_eserler (tur, yayinda, created_at desc);

-- Okuma ilerlemesi, yer imleri, notlar (yalnızca sahibi)
create table if not exists public.kt_ilerleme (
  sahip      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eser_id    uuid not null references public.kt_eserler(id) on delete cascade,
  oran       real not null default 0 check (oran between 0 and 1),
  konum      jsonb,
  updated_at timestamptz not null default now(),
  primary key (sahip, eser_id)
);
create table if not exists public.kt_yer_imleri (
  id         uuid primary key default gen_random_uuid(),
  sahip      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eser_id    uuid not null references public.kt_eserler(id) on delete cascade,
  oran       real not null check (oran between 0 and 1),
  etiket     text check (etiket is null or char_length(etiket) <= 200),
  created_at timestamptz not null default now()
);
create table if not exists public.kt_notlar (
  id         uuid primary key default gen_random_uuid(),
  sahip      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eser_id    uuid not null references public.kt_eserler(id) on delete cascade,
  bolum      integer not null default 0,
  paragraf   integer not null default 0,
  alinti     text not null check (char_length(alinti) between 1 and 1000),
  not_metni  text check (not_metni is null or char_length(not_metni) <= 2000),
  renk       text not null default 'sari' check (renk in ('sari', 'yesil', 'mavi', 'pembe')),
  created_at timestamptz not null default now()
);
create index if not exists kt_notlar_idx on public.kt_notlar (sahip, eser_id);

-- Karikatür başvuruları (öğrencinin KENDİ çizimi)
create table if not exists public.kt_karikatur_basvurulari (
  id          uuid primary key default gen_random_uuid(),
  sahip       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  baslik      text not null check (char_length(btrim(baslik)) between 2 and 120),
  aciklama    text check (aciklama is null or char_length(aciklama) <= 600),
  yol         text not null,
  beyan       boolean not null check (beyan),
  durum       text not null default 'bekliyor' check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
  red_nedeni  text check (red_nedeni is null or char_length(red_nedeni) <= 300),
  karar_at    timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists kt_kb_idx on public.kt_karikatur_basvurulari (durum, created_at desc);

-- Okul tarihçesi (yalnızca doğrulanabilir bilgiler; her kayıtta kaynak)
create table if not exists public.kt_tarihce (
  id         uuid primary key default gen_random_uuid(),
  yil        text not null check (char_length(yil) between 1 and 40),
  baslik     text not null check (char_length(baslik) between 2 and 160),
  metin      text check (metin is null or char_length(metin) <= 1500),
  kaynak     text not null check (char_length(kaynak) between 2 and 300),
  kaynak_url text check (kaynak_url is null or kaynak_url ~* '^https?://'),
  sira       integer not null default 0,
  yayinda    boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2) Bekçiler
-- ---------------------------------------------------------------------
create or replace function public.kt_sahip_bekci() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then new.sahip := auth.uid();
  elsif new.sahip <> old.sahip then raise exception 'Sahip değiştirilemez.'; end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['kt_ilerleme', 'kt_yer_imleri', 'kt_notlar', 'kt_karikatur_basvurulari'] loop
    execute format('drop trigger if exists kt_sahip_trg on public.%I', t);
    execute format('create trigger kt_sahip_trg before insert or update on public.%I for each row execute function public.kt_sahip_bekci()', t);
  end loop;
end $$;

-- Öğrenci başvurusu: içerik filtresi, yol yalnızca kendi klasörü, günde en fazla 5 başvuru; karar yalnız yöneticide
create or replace function public.kt_basvuru_bekci() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if public.is_inappropriate(new.baslik) or (new.aciklama is not null and public.is_inappropriate(new.aciklama)) then
      raise exception 'Başlık ya da açıklamada uygunsuz ifadeler var.';
    end if;
    if split_part(new.yol, '/', 1) <> 'basvuru' or split_part(new.yol, '/', 2) <> auth.uid()::text then
      raise exception 'Geçersiz dosya yolu.';
    end if;
    select count(*) into n from public.kt_karikatur_basvurulari where sahip = auth.uid() and created_at > now() - interval '1 day';
    if n >= 5 then raise exception 'Günde en fazla 5 karikatür gönderebilirsin.'; end if;
    new.durum := 'bekliyor'; new.karar_at := null; new.red_nedeni := null;
  elsif not public.is_admin() then
    if new.durum <> old.durum or new.yol <> old.yol or new.red_nedeni is distinct from old.red_nedeni then
      raise exception 'Bu alan değiştirilemez.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists kt_basvuru_bekci_trg on public.kt_karikatur_basvurulari;
create trigger kt_basvuru_bekci_trg before insert or update on public.kt_karikatur_basvurulari
  for each row execute function public.kt_basvuru_bekci();

create or replace function public.kt_eser_guncel() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists kt_eser_guncel_trg on public.kt_eserler;
create trigger kt_eser_guncel_trg before update on public.kt_eserler for each row execute function public.kt_eser_guncel();

-- ---------------------------------------------------------------------
-- 3) RLS
-- ---------------------------------------------------------------------
alter table public.kt_eserler enable row level security;
alter table public.kt_ilerleme enable row level security;
alter table public.kt_yer_imleri enable row level security;
alter table public.kt_notlar enable row level security;
alter table public.kt_karikatur_basvurulari enable row level security;
alter table public.kt_tarihce enable row level security;

drop policy if exists kt_eserler_sec on public.kt_eserler;
drop policy if exists kt_eserler_yonet on public.kt_eserler;
create policy kt_eserler_sec on public.kt_eserler for select to authenticated using (yayinda or public.is_admin());
create policy kt_eserler_yonet on public.kt_eserler for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists kt_tarihce_sec on public.kt_tarihce;
drop policy if exists kt_tarihce_yonet on public.kt_tarihce;
create policy kt_tarihce_sec on public.kt_tarihce for select to authenticated using (yayinda or public.is_admin());
create policy kt_tarihce_yonet on public.kt_tarihce for all to authenticated using (public.is_admin()) with check (public.is_admin());

do $$
declare t text;
begin
  foreach t in array array['kt_ilerleme', 'kt_yer_imleri', 'kt_notlar'] loop
    execute format('drop policy if exists %I on public.%I', t || '_kendi', t);
    execute format('create policy %I on public.%I for all to authenticated using (sahip = auth.uid()) with check (sahip = auth.uid())', t || '_kendi', t);
  end loop;
end $$;

drop policy if exists kt_kb_sec on public.kt_karikatur_basvurulari;
drop policy if exists kt_kb_ekle on public.kt_karikatur_basvurulari;
drop policy if exists kt_kb_guncelle on public.kt_karikatur_basvurulari;
drop policy if exists kt_kb_sil on public.kt_karikatur_basvurulari;
create policy kt_kb_sec on public.kt_karikatur_basvurulari for select to authenticated using (sahip = auth.uid() or public.is_admin());
create policy kt_kb_ekle on public.kt_karikatur_basvurulari for insert to authenticated with check (sahip = auth.uid() and beyan);
create policy kt_kb_guncelle on public.kt_karikatur_basvurulari for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy kt_kb_sil on public.kt_karikatur_basvurulari for delete to authenticated using ((sahip = auth.uid() and durum = 'bekliyor') or public.is_admin());

revoke all on public.kt_eserler, public.kt_ilerleme, public.kt_yer_imleri, public.kt_notlar, public.kt_karikatur_basvurulari, public.kt_tarihce from anon;
grant select, insert, update, delete on public.kt_eserler, public.kt_ilerleme, public.kt_yer_imleri, public.kt_notlar, public.kt_karikatur_basvurulari, public.kt_tarihce to authenticated;

-- Karikatür kararı (yalnız yönetici): onaylanırsa karikatür eseri olarak yayımlanır
create or replace function public.kt_karikatur_karar(p_id uuid, p_onay boolean, p_neden text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare b public.kt_karikatur_basvurulari; yeni uuid;
begin
  if not public.is_admin() then raise exception 'Yetkisiz.'; end if;
  select * into b from public.kt_karikatur_basvurulari where id = p_id for update;
  if not found then raise exception 'Başvuru bulunamadı.'; end if;
  update public.kt_karikatur_basvurulari set durum = case when p_onay then 'onaylandi' else 'reddedildi' end,
         red_nedeni = case when p_onay then null else left(p_neden, 300) end, karar_at = now() where id = p_id;
  if p_onay then
    insert into public.kt_eserler (tur, baslik, yazar, aciklama, bicim, dosya_yol, kaynak, lisans, telif_notu, yayinda, ekleyen, basvuru_id)
    select 'karikatur', b.baslik, p.name, b.aciklama, 'gorsel', b.yol, 'FSMVÜ Sosyal Ağ öğrenci katkısı',
           'Tüm hakları çizerine aittir', 'Çizer, çalışmanın kendisine ait olduğunu beyan etmiştir.', true, auth.uid(), b.id
      from public.profiles p where p.id = b.sahip
    returning id into yeni;
    perform public.notify(b.sahip, auth.uid(), 'karikatur', 'Karikatürün yayımlandı', b.baslik, '/kutuphane/karikatur');
  else
    perform public.notify(b.sahip, auth.uid(), 'karikatur', 'Karikatür başvurun onaylanmadı', coalesce(left(p_neden, 140), b.baslik), '/kutuphane/karikatur');
  end if;
  return yeni;
end $$;
revoke all on function public.kt_karikatur_karar(uuid, boolean, text) from public, anon;
grant execute on function public.kt_karikatur_karar(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) Özel kova: kt-icerik  (yayin/… yönetici yükler; basvuru/<uid>/… öğrenci yükler)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kt-icerik', 'kt-icerik', false, 41943040, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  execute 'drop policy if exists "kt_oku" on storage.objects';
  execute 'drop policy if exists "kt_yonetici_yaz" on storage.objects';
  execute 'drop policy if exists "kt_yonetici_degistir" on storage.objects';
  execute 'drop policy if exists "kt_yonetici_sil" on storage.objects';
  execute 'drop policy if exists "kt_basvuru_yukle" on storage.objects';
  execute 'drop policy if exists "kt_basvuru_sil" on storage.objects';
  execute $p$create policy "kt_oku" on storage.objects for select to authenticated using (
    bucket_id = 'kt-icerik' and (
      public.is_admin()
      or (split_part(name, '/', 1) = 'yayin' and exists (select 1 from public.kt_eserler e where e.yayinda and (e.dosya_yol = name or e.kapak_yol = name)))
      or (split_part(name, '/', 1) = 'basvuru' and split_part(name, '/', 2) = auth.uid()::text)
      or exists (select 1 from public.kt_eserler e where e.yayinda and e.dosya_yol = name)
    ))$p$;
  execute $p$create policy "kt_yonetici_yaz" on storage.objects for insert to authenticated
    with check (bucket_id = 'kt-icerik' and split_part(name, '/', 1) = 'yayin' and public.is_admin())$p$;
  execute $p$create policy "kt_yonetici_degistir" on storage.objects for update to authenticated
    using (bucket_id = 'kt-icerik' and public.is_admin()) with check (bucket_id = 'kt-icerik' and public.is_admin())$p$;
  execute $p$create policy "kt_yonetici_sil" on storage.objects for delete to authenticated
    using (bucket_id = 'kt-icerik' and public.is_admin())$p$;
  execute $p$create policy "kt_basvuru_yukle" on storage.objects for insert to authenticated
    with check (bucket_id = 'kt-icerik' and split_part(name, '/', 1) = 'basvuru' and split_part(name, '/', 2) = auth.uid()::text
      and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp'))$p$;
  execute $p$create policy "kt_basvuru_sil" on storage.objects for delete to authenticated
    using (bucket_id = 'kt-icerik' and split_part(name, '/', 1) = 'basvuru' and split_part(name, '/', 2) = auth.uid()::text)$p$;
end $$;

-- ---------------------------------------------------------------------
-- 5) Okul tarihçesi — başlangıç kayıtları (yalnızca kaynakta açıkça yazan, tarihli bilgiler)
--    Yönetici Kütüphane > Yönetim ekranından düzenleyebilir/silebilir. Sabit kimlikler: yeniden çalıştırınca çoğalmaz.
-- ---------------------------------------------------------------------
insert into public.kt_tarihce (id, yil, baslik, metin, kaynak, kaynak_url, sira) values
  ('7a1f0000-0000-4000-8000-000000001471', '1471', 'Fatih Sultan Mehmet Han Vakfiyesi',
   'Vakıflar arşivine göre üniversitenin kurucu vakıflarından Fatih Sultan Mehmet Han Vakfı’nın kuruluş yılı 1471’dir.',
   'Vikipedi: Fatih Sultan Mehmet Vakıf Üniversitesi', 'https://tr.wikipedia.org/wiki/Fatih_Sultan_Mehmet_Vak%C4%B1f_%C3%9Cniversitesi', 10),
  ('7a1f0000-0000-4000-8000-000000002009', '25 Ağustos 2009', 'Vakıflar Meclisi kararı',
   'Vakıflar Genel Müdürlüğünün 487/406 sayılı Vakıflar Meclisi kararı.',
   'Vikipedi: Fatih Sultan Mehmet Vakıf Üniversitesi', 'https://tr.wikipedia.org/wiki/Fatih_Sultan_Mehmet_Vak%C4%B1f_%C3%9Cniversitesi', 20),
  ('7a1f0000-0000-4000-8000-000000002010', '15 Nisan 2010', 'Üniversitenin kuruluşu (5981 sayılı Kanun)',
   'Üniversite; Fatih Sultan Mehmet Han, Sinan Ağa Bin Abdurrahman, Nurbanu Valide Sultan, Hatice Sultan ve Hacı Abdülaziz Ağa mazbut vakıfları tarafından İstanbul’da kuruldu.',
   'Vikipedi: Fatih Sultan Mehmet Vakıf Üniversitesi', 'https://tr.wikipedia.org/wiki/Fatih_Sultan_Mehmet_Vak%C4%B1f_%C3%9Cniversitesi', 30),
  ('7a1f0000-0000-4000-8000-000000002013', '2013', 'Prof. Dr. Fuat Sezgin İslam Bilim Tarihi Enstitüsü',
   'Enstitü 2013 yılında kuruldu.',
   'Vikipedi: Fatih Sultan Mehmet Vakıf Üniversitesi', 'https://tr.wikipedia.org/wiki/Fatih_Sultan_Mehmet_Vak%C4%B1f_%C3%9Cniversitesi', 40),
  ('7a1f0000-0000-4000-8000-000000002014', '2014', 'Kuruluş yılı ibaresi 1471 oldu',
   'Üniversitenin kuruluş yılı olarak yer alan 2010 ibaresi, 2014 yılında kurucu vakfın kuruluş yılı olan 1471 olarak değiştirildi.',
   'Vikipedi: Fatih Sultan Mehmet Vakıf Üniversitesi', 'https://tr.wikipedia.org/wiki/Fatih_Sultan_Mehmet_Vak%C4%B1f_%C3%9Cniversitesi', 50)
on conflict (id) do nothing;

create table if not exists public.fsm_moduller (ad text primary key, surum integer not null, updated_at timestamptz not null default now());
insert into public.fsm_moduller (ad, surum) values ('kutuphane', 23)
  on conflict (ad) do update set surum = excluded.surum, updated_at = now();
