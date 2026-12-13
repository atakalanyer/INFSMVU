-- =====================================================================
--  ek-22 — ÖĞRENCİ ALANI: defterler, sayfalar, klasörler, dosyalar (özel kova + kota), ders programı
--  Supabase > SQL Editor > New query > tamamını yapıştır > Run.  TEKRAR ÇALIŞTIRILABİLİR.
--  Önek: oa_  (tablolar, fonksiyonlar, politikalar, kova "oa-dosyalar").  Var olan hiçbir şeye dokunmaz.
--  İlke: HER ŞEY YALNIZCA SAHİBİNE AÇIK. Yöneticiler dahil kimse başkasının defterini/dosyasını göremez.
--  Kota: kullanıcı başına varsayılan 200 MB, dosya başına 25 MB.
--        Değiştirmek için: insert into public.app_settings(key, value) values ('oa_kota_mb', '300')
--                          on conflict (key) do update set value = excluded.value;
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) Yapılandırma
-- ---------------------------------------------------------------------
create or replace function public.oa_kota_bayt() returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(regexp_replace(value, '\D', '', 'g'), '')::bigint from public.app_settings where key = 'oa_kota_mb'), 200) * 1024 * 1024
$$;
create or replace function public.oa_dosya_siniri() returns bigint
language sql immutable as $$ select 25::bigint * 1024 * 1024 $$;

-- İzin verilen türler (uzantı → MIME). Çalıştırılabilir/betik içerebilen türler (exe, bat, js, html, svg…) YOK.
create or replace function public.oa_izinli_mime(p_uzanti text, p_mime text) returns boolean
language sql immutable as $$
  select (lower(p_uzanti), lower(p_mime)) in (
    ('pdf', 'application/pdf'),
    ('doc', 'application/msword'),
    ('docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    ('ppt', 'application/vnd.ms-powerpoint'),
    ('pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
    ('xls', 'application/vnd.ms-excel'),
    ('xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    ('txt', 'text/plain'),
    ('jpg', 'image/jpeg'), ('jpeg', 'image/jpeg'),
    ('png', 'image/png'),
    ('webp', 'image/webp')
  )
$$;

-- ---------------------------------------------------------------------
-- 1) Tablolar
-- ---------------------------------------------------------------------
create table if not exists public.oa_klasorler (
  id         uuid primary key default gen_random_uuid(),
  sahip      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ad         text not null check (char_length(btrim(ad)) between 1 and 60),
  renk       text not null default '#6d28d9' check (renk ~ '^#[0-9a-fA-F]{6}$'),
  sira       integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists oa_klasorler_sahip_idx on public.oa_klasorler (sahip, sira);

create table if not exists public.oa_defterler (
  id          uuid primary key default gen_random_uuid(),
  sahip       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  klasor_id   uuid references public.oa_klasorler(id) on delete set null,
  baslik      text not null check (char_length(btrim(baslik)) between 1 and 80),
  kagit       text not null default 'kareli' check (kagit in ('kareli', 'cizgili', 'noktali', 'bos', 'cornell')),
  kapak_renk  text not null default '#a3162f' check (kapak_renk ~ '^#[0-9a-fA-F]{6}$'),
  sira        integer not null default 0,
  sayfa_sayisi integer not null default 0,
  son_acilis  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists oa_defterler_sahip_idx on public.oa_defterler (sahip, updated_at desc);

create table if not exists public.oa_sayfalar (
  id         uuid primary key default gen_random_uuid(),
  defter_id  uuid not null references public.oa_defterler(id) on delete cascade,
  sahip      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sira       integer not null default 0,
  veri       jsonb not null default '{"v":1,"items":[]}'::jsonb,
  arka       jsonb,   -- PDF arka planı: {"dosya": "<oa_dosyalar.id>", "s": sayfa_no}
  surum      integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint oa_sayfa_boyut check (pg_column_size(veri) <= 1572864)
);
create index if not exists oa_sayfalar_defter_idx on public.oa_sayfalar (defter_id, sira);

create table if not exists public.oa_dosyalar (
  id         uuid primary key default gen_random_uuid(),
  sahip      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  klasor_id  uuid references public.oa_klasorler(id) on delete set null,
  ad         text not null check (char_length(ad) between 1 and 200),
  yol        text not null unique,
  mime       text not null,
  boyut      bigint not null check (boyut > 0),
  tur        text not null default 'dosya' check (tur in ('dosya', 'defter-gorsel', 'defter-pdf')),
  dogrulandi boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists oa_dosyalar_sahip_idx on public.oa_dosyalar (sahip, created_at desc);

create table if not exists public.oa_dersler (
  id         uuid primary key default gen_random_uuid(),
  sahip      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ad         text not null check (char_length(btrim(ad)) between 1 and 80),
  gun        smallint not null check (gun between 1 and 7),
  baslangic  time not null,
  bitis      time not null,
  yer        text check (yer is null or char_length(yer) <= 80),
  renk       text not null default '#1d4ed8' check (renk ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  constraint oa_ders_saat check (bitis > baslangic)
);
create index if not exists oa_dersler_sahip_idx on public.oa_dersler (sahip, gun, baslangic);

create table if not exists public.oa_hatirlaticilar (
  id         uuid primary key default gen_random_uuid(),
  sahip      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  baslik     text not null check (char_length(btrim(baslik)) between 1 and 120),
  tur        text not null default 'sinav' check (tur in ('sinav', 'odev', 'diger')),
  zaman      timestamptz not null,
  ders       text check (ders is null or char_length(ders) <= 80),
  notlar     text check (notlar is null or char_length(notlar) <= 500),
  tamam      boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists oa_hatirlaticilar_sahip_idx on public.oa_hatirlaticilar (sahip, zaman);

-- ---------------------------------------------------------------------
-- 2) Bekçiler: sahip her zaman oturumdaki kişi; sayfa yalnız kendi defterine; sınırlar
-- ---------------------------------------------------------------------
create or replace function public.oa_sahip_bekci() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;  -- sunucu (service_role) işlemleri
  if tg_op = 'INSERT' then
    new.sahip := auth.uid();
  elsif new.sahip <> old.sahip then
    raise exception 'Sahip değiştirilemez.';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['oa_klasorler', 'oa_defterler', 'oa_sayfalar', 'oa_dosyalar', 'oa_dersler', 'oa_hatirlaticilar'] loop
    execute format('drop trigger if exists oa_sahip_trg on public.%I', t);
    execute format('create trigger oa_sahip_trg before insert or update on public.%I for each row execute function public.oa_sahip_bekci()', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Kullanıcı başına sınırlar (kötüye kullanım / Free plan alanı)
create or replace function public.oa_sinir_bekci() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then return new; end if;
  if tg_table_name = 'oa_defterler' then
    select count(*) into n from public.oa_defterler where sahip = auth.uid();
    if n >= 300 then raise exception 'En fazla 300 defter oluşturabilirsin.'; end if;
  elsif tg_table_name = 'oa_sayfalar' then
    if not exists (select 1 from public.oa_defterler d where d.id = new.defter_id and d.sahip = auth.uid()) then
      raise exception 'Bu deftere sayfa ekleyemezsin.';
    end if;
    select count(*) into n from public.oa_sayfalar where defter_id = new.defter_id;
    if n >= 400 then raise exception 'Bir defterde en fazla 400 sayfa olabilir.'; end if;
  elsif tg_table_name = 'oa_klasorler' then
    select count(*) into n from public.oa_klasorler where sahip = auth.uid();
    if n >= 100 then raise exception 'En fazla 100 klasör oluşturabilirsin.'; end if;
  elsif tg_table_name = 'oa_dersler' then
    select count(*) into n from public.oa_dersler where sahip = auth.uid();
    if n >= 80 then raise exception 'Ders programına en fazla 80 ders eklenebilir.'; end if;
  elsif tg_table_name = 'oa_hatirlaticilar' then
    select count(*) into n from public.oa_hatirlaticilar where sahip = auth.uid() and not tamam;
    if n >= 200 then raise exception 'En fazla 200 açık hatırlatıcı olabilir.'; end if;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['oa_defterler', 'oa_sayfalar', 'oa_klasorler', 'oa_dersler', 'oa_hatirlaticilar'] loop
    execute format('drop trigger if exists oa_sinir_trg on public.%I', t);
    execute format('create trigger oa_sinir_trg before insert on public.%I for each row execute function public.oa_sinir_bekci()', t);
  end loop;
end $$;

-- Sayfa değişince sürüm artar, defterin "güncellendi" zamanı ve sayfa sayısı tutulur
create or replace function public.oa_sayfa_sonra() returns trigger
language plpgsql security definer set search_path = public as $$
declare d uuid := coalesce(new.defter_id, old.defter_id);
begin
  update public.oa_defterler
     set updated_at = now(), sayfa_sayisi = (select count(*) from public.oa_sayfalar where defter_id = d)
   where id = d;
  return null;
end $$;
drop trigger if exists oa_sayfa_sonra_trg on public.oa_sayfalar;
create trigger oa_sayfa_sonra_trg after insert or delete or update of veri on public.oa_sayfalar
  for each row execute function public.oa_sayfa_sonra();

create or replace function public.oa_sayfa_surum() returns trigger
language plpgsql as $$
begin
  if new.defter_id <> old.defter_id then raise exception 'Sayfa başka deftere taşınamaz.'; end if;
  if new.veri is distinct from old.veri or new.arka is distinct from old.arka then
    new.surum := old.surum + 1;
    new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger if exists oa_sayfa_surum_trg on public.oa_sayfalar;
create trigger oa_sayfa_surum_trg before update on public.oa_sayfalar
  for each row execute function public.oa_sayfa_surum();

-- Dosya kaydında boyut/ad/tür yalnız ayırma fonksiyonu ile belirlenir; istemci yalnız ad ve klasörü değiştirebilir
create or replace function public.oa_dosya_bekci() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' and coalesce(current_setting('oa.ayirma', true), '') <> '1' then
    raise exception 'Dosya kaydı yalnızca yükleme işlemiyle oluşturulur.';
  end if;
  if tg_op = 'UPDATE' and (new.yol <> old.yol or new.mime <> old.mime or new.boyut <> old.boyut or new.tur <> old.tur
       or new.dogrulandi <> old.dogrulandi) and coalesce(current_setting('oa.ayirma', true), '') <> '1' then
    raise exception 'Dosya bilgileri değiştirilemez.';
  end if;
  return new;
end $$;
drop trigger if exists oa_dosya_bekci_trg on public.oa_dosyalar;
create trigger oa_dosya_bekci_trg before insert or update on public.oa_dosyalar
  for each row execute function public.oa_dosya_bekci();

-- ---------------------------------------------------------------------
-- 3) RLS: yalnızca sahibi
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['oa_klasorler', 'oa_defterler', 'oa_sayfalar', 'oa_dosyalar', 'oa_dersler', 'oa_hatirlaticilar'] loop
    execute format('drop policy if exists %I on public.%I', t || '_sec', t);
    execute format('drop policy if exists %I on public.%I', t || '_ekle', t);
    execute format('drop policy if exists %I on public.%I', t || '_guncelle', t);
    execute format('drop policy if exists %I on public.%I', t || '_sil', t);
    execute format('create policy %I on public.%I for select to authenticated using (sahip = auth.uid())', t || '_sec', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (sahip = auth.uid())', t || '_ekle', t);
    execute format('create policy %I on public.%I for update to authenticated using (sahip = auth.uid()) with check (sahip = auth.uid())', t || '_guncelle', t);
    execute format('create policy %I on public.%I for delete to authenticated using (sahip = auth.uid())', t || '_sil', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4) Özel kova + kota
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('oa-dosyalar', 'oa-dosyalar', false, 26214400, array[
  'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Gerçek kullanım: kovadaki dosyaların boyutu + henüz yüklenmemiş ayrılmış kayıtlar
create or replace function public.oa_kullanim() returns json
language plpgsql stable security definer set search_path = public, storage as $$
declare
  u uuid := auth.uid();
  gercek bigint;
  bekleyen bigint;
begin
  if u is null then return null; end if;
  select coalesce(sum(coalesce((o.metadata ->> 'size')::bigint, 0)), 0) into gercek
    from storage.objects o where o.bucket_id = 'oa-dosyalar' and o.name like u::text || '/%';
  select coalesce(sum(d.boyut), 0) into bekleyen
    from public.oa_dosyalar d
   where d.sahip = u and not exists (select 1 from storage.objects o where o.bucket_id = 'oa-dosyalar' and o.name = d.yol);
  return json_build_object('kullanilan', gercek + bekleyen, 'kota', public.oa_kota_bayt(), 'dosya_siniri', public.oa_dosya_siniri(),
                           'dosya_sayisi', (select count(*) from public.oa_dosyalar where sahip = u and tur = 'dosya'));
end $$;
revoke all on function public.oa_kullanim() from public, anon;
grant execute on function public.oa_kullanim() to authenticated;

-- Yüklemeden önce yer ayır: tür/boyut/kota denetimi; güvenli yol üretir
create or replace function public.oa_dosya_ayir(p_ad text, p_mime text, p_boyut bigint, p_klasor uuid default null, p_tur text default 'dosya')
returns json
language plpgsql security definer set search_path = public as $$
declare
  u uuid := auth.uid();
  ext text := lower(substring(coalesce(p_ad, '') from '\.([A-Za-z0-9]{1,5})$'));
  k json;
  yeni public.oa_dosyalar;
  ad_temiz text := left(regexp_replace(btrim(coalesce(p_ad, '')), '[\x00-\x1f/\\<>:"|?*]', '_', 'g'), 200);
  son_saat integer;
begin
  if u is null then raise exception 'Oturum gerekli.'; end if;
  if ext is null or not public.oa_izinli_mime(ext, p_mime) then
    raise exception 'Bu dosya türüne izin verilmiyor. PDF, Word, PowerPoint, Excel, metin veya JPG/PNG/WEBP yükleyebilirsin.';
  end if;
  if p_boyut is null or p_boyut <= 0 then raise exception 'Dosya boş.'; end if;
  if p_boyut > public.oa_dosya_siniri() then raise exception 'Dosya en fazla 25 MB olabilir.'; end if;
  if p_tur not in ('dosya', 'defter-gorsel', 'defter-pdf') then raise exception 'Geçersiz tür.'; end if;
  if p_klasor is not null and not exists (select 1 from public.oa_klasorler where id = p_klasor and sahip = u) then
    raise exception 'Klasör bulunamadı.';
  end if;
  select count(*) into son_saat from public.oa_dosyalar where sahip = u and created_at > now() - interval '1 hour';
  if son_saat >= 120 then raise exception 'Çok fazla yükleme yaptın; biraz sonra tekrar dene.'; end if;
  k := public.oa_kullanim();
  if (k ->> 'kullanilan')::bigint + p_boyut > (k ->> 'kota')::bigint then
    raise exception 'Depolama kotan doldu. Eski dosyaları silerek yer açabilirsin.';
  end if;
  perform set_config('oa.ayirma', '1', true);
  insert into public.oa_dosyalar (sahip, klasor_id, ad, yol, mime, boyut, tur)
  values (u, p_klasor, case when ad_temiz = '' then 'dosya.' || ext else ad_temiz end,
          u::text || '/' || gen_random_uuid()::text || '.' || ext, lower(p_mime), p_boyut, p_tur)
  returning * into yeni;
  perform set_config('oa.ayirma', '', true);
  return json_build_object('id', yeni.id, 'yol', yeni.yol);
end $$;
revoke all on function public.oa_dosya_ayir(text, text, bigint, uuid, text) from public, anon;
grant execute on function public.oa_dosya_ayir(text, text, bigint, uuid, text) to authenticated;

-- Yüklemeden sonra doğrula: gerçek boyutu yaz; ayrılandan büyükse ya da kota aşıldıysa "ok=false" (istemci dosyayı siler)
create or replace function public.oa_dosya_dogrula(p_id uuid) returns json
language plpgsql security definer set search_path = public, storage as $$
declare
  d public.oa_dosyalar;
  gercek bigint;
  k json;
begin
  select * into d from public.oa_dosyalar where id = p_id and sahip = auth.uid();
  if not found then return json_build_object('ok', false, 'neden', 'yok'); end if;
  select (metadata ->> 'size')::bigint into gercek from storage.objects where bucket_id = 'oa-dosyalar' and name = d.yol;
  if gercek is null then return json_build_object('ok', false, 'neden', 'yuklenmedi'); end if;
  k := public.oa_kullanim();
  if gercek > d.boyut + 1024 or gercek > public.oa_dosya_siniri() or (k ->> 'kullanilan')::bigint > (k ->> 'kota')::bigint then
    return json_build_object('ok', false, 'neden', 'boyut');
  end if;
  perform set_config('oa.ayirma', '1', true);
  update public.oa_dosyalar set boyut = gercek, dogrulandi = true where id = d.id;
  perform set_config('oa.ayirma', '', true);
  return json_build_object('ok', true);
end $$;
revoke all on function public.oa_dosya_dogrula(uuid) from public, anon;
grant execute on function public.oa_dosya_dogrula(uuid) to authenticated;

-- Kova politikaları: yalnız kendi klasörü; yükleme yalnız ayrılmış yola
do $$
begin
  execute 'drop policy if exists "oa_dosya_oku" on storage.objects';
  execute 'drop policy if exists "oa_dosya_yukle" on storage.objects';
  execute 'drop policy if exists "oa_dosya_guncelle" on storage.objects';
  execute 'drop policy if exists "oa_dosya_sil" on storage.objects';
  execute $p$create policy "oa_dosya_oku" on storage.objects for select to authenticated
    using (bucket_id = 'oa-dosyalar' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  execute $p$create policy "oa_dosya_yukle" on storage.objects for insert to authenticated
    with check (bucket_id = 'oa-dosyalar' and (storage.foldername(name))[1] = auth.uid()::text
      and exists (select 1 from public.oa_dosyalar d where d.yol = name and d.sahip = auth.uid()))$p$;
  execute $p$create policy "oa_dosya_guncelle" on storage.objects for update to authenticated
    using (bucket_id = 'oa-dosyalar' and (storage.foldername(name))[1] = auth.uid()::text)
    with check (bucket_id = 'oa-dosyalar' and (storage.foldername(name))[1] = auth.uid()::text
      and exists (select 1 from public.oa_dosyalar d where d.yol = name and d.sahip = auth.uid()))$p$;
  execute $p$create policy "oa_dosya_sil" on storage.objects for delete to authenticated
    using (bucket_id = 'oa-dosyalar' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
end $$;

-- Temizlik: 1 günden eski, hiç yüklenmemiş ayrılmış kayıtlar (kota şişmesin)
create or replace function public.oa_temizle() returns integer
language plpgsql security definer set search_path = public, storage as $$
declare n integer;
begin
  perform set_config('oa.ayirma', '1', true);
  delete from public.oa_dosyalar d
   where d.sahip = auth.uid() and d.created_at < now() - interval '1 day'
     and not exists (select 1 from storage.objects o where o.bucket_id = 'oa-dosyalar' and o.name = d.yol);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.oa_temizle() from public, anon;
grant execute on function public.oa_temizle() to authenticated;

create table if not exists public.fsm_moduller (ad text primary key, surum integer not null, updated_at timestamptz not null default now());
insert into public.fsm_moduller (ad, surum) values ('ogrenci_alani', 22)
  on conflict (ad) do update set surum = excluded.surum, updated_at = now();
