-- =====================================================================
--  ek-21 — Kişisel veri gizliliği, kullanıcı tercihleri, hoş geldin turu, asistan kotası
--  Supabase > SQL Editor > New query > tamamını yapıştır > Run.  TEKRAR ÇALIŞTIRILABİLİR.
--  Önek kuralı: bu dosyanın eklediği her şey "fsm_" ile başlar. Var olan tablo/kolon silinmez.
--
--  1) profiles tablosunda e-posta ve telefon artık BAŞKA KULLANICILARA görünmez (kolon yetkisi).
--     Kişi kendi bilgisini fsm_benim() ile okur; yönetici fsm_admin_kisiler() ile.
--     "İletişime geç" için kişi izin verdiyse fsm_iletisim(hedef) e-posta/telefonu döndürür.
--  2) profiles'a önekli kolonlar: fsm_hosgeldin_bitti_at, fsm_tercihler, fsm_aramada_gizle, fsm_iletisim_acik
--  3) fsm_moduller: hangi ek SQL'lerin çalıştığını arayüze bildirir (site, SQL yoksa "hazır değil" der).
--  4) fsm_asistan_kullanim + fsm_asistan_hak(): yapay zekâ asistanı için kullanıcı başına hız sınırı ve günlük kota.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) Modül kaydı
-- ---------------------------------------------------------------------
create table if not exists public.fsm_moduller (
  ad         text primary key,
  surum      integer not null,
  updated_at timestamptz not null default now()
);
alter table public.fsm_moduller enable row level security;
drop policy if exists fsm_moduller_select on public.fsm_moduller;
create policy fsm_moduller_select on public.fsm_moduller for select to authenticated using (true);
grant select on public.fsm_moduller to authenticated;
insert into public.fsm_moduller (ad, surum) values ('cekirdek', 21)
  on conflict (ad) do update set surum = excluded.surum, updated_at = now();

-- ---------------------------------------------------------------------
-- 1) Profil: önekli yeni kolonlar
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists fsm_hosgeldin_bitti_at timestamptz;
alter table public.profiles add column if not exists fsm_tercihler jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists fsm_aramada_gizle boolean not null default false;
alter table public.profiles add column if not exists fsm_iletisim_acik boolean not null default false;

-- ---------------------------------------------------------------------
-- 2) Kolon yetkileri: e-posta, telefon ve kişisel tercihler başkalarına kapalı
--    Tablo düzeyindeki SELECT kaldırılır, gizli olmayan TÜM kolonlara (başka kollardan gelen bilinmeyen kolonlar dahil)
--    tek tek SELECT verilir. İleride profiles'a yeni kolon eklenirse bu dosyayı yeniden çalıştırmak yeterli.
-- ---------------------------------------------------------------------
do $$
declare
  gizli text[] := array['email', 'phone', 'fsm_tercihler', 'fsm_hosgeldin_bitti_at'];
  kolonlar text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into kolonlar
  from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles' and column_name <> all (gizli);

  execute 'revoke select on public.profiles from anon';
  execute 'revoke select on public.profiles from authenticated';
  execute format('grant select (%s) on public.profiles to authenticated', kolonlar);
end $$;

-- Kişinin kendi gizli bilgileri (yalnız kendisi)
create or replace function public.fsm_benim() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'email', p.email,
    'phone', p.phone,
    'hosgeldin_bitti_at', p.fsm_hosgeldin_bitti_at,
    'tercihler', coalesce(p.fsm_tercihler, '{}'::jsonb),
    'aramada_gizle', p.fsm_aramada_gizle,
    'iletisim_acik', p.fsm_iletisim_acik
  )
  from public.profiles p where p.id = auth.uid();
$$;
revoke all on function public.fsm_benim() from public, anon;
grant execute on function public.fsm_benim() to authenticated;

-- Hoş geldin turu bitti / yeniden başlat
create or replace function public.fsm_hosgeldin(p_bitti boolean default true) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
  update public.profiles set fsm_hosgeldin_bitti_at = case when p_bitti then now() else null end
  where id = auth.uid() returning fsm_hosgeldin_bitti_at into v;
  return v;
end $$;
revoke all on function public.fsm_hosgeldin(boolean) from public, anon;
grant execute on function public.fsm_hosgeldin(boolean) to authenticated;

-- Tercihler (yalnızca bilinen anahtarlar, küçük boyut)
create or replace function public.fsm_tercih_kaydet(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  izinli text[] := array['tema', 'vurgu', 'dil', 'ses', 'genelKultur', 'hareket', 'yaziBoyutu'];
  temiz jsonb := '{}'::jsonb;
  k text;
begin
  if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Geçersiz tercih.'; end if;
  for k in select jsonb_object_keys(p) loop
    if k = any (izinli) and jsonb_typeof(p -> k) in ('string', 'boolean', 'number')
       and char_length((p ->> k)) <= 24 then
      temiz := temiz || jsonb_build_object(k, p -> k);
    end if;
  end loop;
  update public.profiles set fsm_tercihler = coalesce(fsm_tercihler, '{}'::jsonb) || temiz
  where id = auth.uid() returning fsm_tercihler into temiz;
  return temiz;
end $$;
revoke all on function public.fsm_tercih_kaydet(jsonb) from public, anon;
grant execute on function public.fsm_tercih_kaydet(jsonb) to authenticated;

-- Gizlilik anahtarları (kişi aramasında gizlen, iletişim bilgisini paylaş)
create or replace function public.fsm_gizlilik_kaydet(p_aramada_gizle boolean, p_iletisim_acik boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
  update public.profiles
     set fsm_aramada_gizle = coalesce(p_aramada_gizle, fsm_aramada_gizle),
         fsm_iletisim_acik = coalesce(p_iletisim_acik, fsm_iletisim_acik)
   where id = auth.uid();
end $$;
revoke all on function public.fsm_gizlilik_kaydet(boolean, boolean) from public, anon;
grant execute on function public.fsm_gizlilik_kaydet(boolean, boolean) to authenticated;

-- "İletişime geç": hedef kişi izin verdiyse (ve engel yoksa) e-posta/telefon
create or replace function public.fsm_iletisim(hedef uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  if auth.uid() is null then return null; end if;
  select id, email, phone, fsm_iletisim_acik into r from public.profiles where id = hedef;
  if not found then return null; end if;
  if r.id <> auth.uid() and not public.is_admin() then
    if not r.fsm_iletisim_acik then return json_build_object('acik', false); end if;
    if public.is_blocked_between(auth.uid(), hedef) then return json_build_object('acik', false); end if;
  end if;
  return json_build_object('acik', true, 'email', r.email, 'phone', r.phone);
end $$;
revoke all on function public.fsm_iletisim(uuid) from public, anon;
grant execute on function public.fsm_iletisim(uuid) to authenticated;

-- Yönetici: kişi listesi (e-posta dahil)
create or replace function public.fsm_admin_kisiler(p_ids uuid[] default null, p_limit integer default 300)
returns table (id uuid, name text, email text, role text, department text, year text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Yetkisiz.'; end if;
  return query
    select p.id, p.name, p.email, p.role, p.department, p.year, p.created_at
    from public.profiles p
    where p_ids is null or p.id = any (p_ids)
    order by p.created_at desc
    limit least(greatest(coalesce(p_limit, 300), 1), 1000);
end $$;
revoke all on function public.fsm_admin_kisiler(uuid[], integer) from public, anon;
grant execute on function public.fsm_admin_kisiler(uuid[], integer) to authenticated;

-- ---------------------------------------------------------------------
-- 3) Yapay zekâ asistanı: kullanıcı başına hız sınırı + günlük kota (yalnızca sunucu çağırır)
-- ---------------------------------------------------------------------
create table if not exists public.fsm_asistan_kullanim (
  user_id uuid not null references auth.users(id) on delete cascade,
  gun     date not null default (now() at time zone 'Europe/Istanbul')::date,
  sayi    integer not null default 0,
  son     timestamptz not null default now(),
  primary key (user_id, gun)
);
alter table public.fsm_asistan_kullanim enable row level security; -- politika yok: yalnız sunucu (service_role)

create or replace function public.fsm_asistan_hak(p_user uuid, p_gunluk integer default 60, p_ara_sn integer default 3)
returns json
language plpgsql security definer set search_path = public as $$
declare
  bugun date := (now() at time zone 'Europe/Istanbul')::date;
  r public.fsm_asistan_kullanim;
begin
  if p_user is null then return json_build_object('ok', false, 'neden', 'oturum'); end if;
  insert into public.fsm_asistan_kullanim (user_id, gun, sayi, son) values (p_user, bugun, 0, now() - interval '1 hour')
    on conflict (user_id, gun) do nothing;
  select * into r from public.fsm_asistan_kullanim where user_id = p_user and gun = bugun for update;
  if r.sayi >= p_gunluk then return json_build_object('ok', false, 'neden', 'kota', 'kalan', 0); end if;
  if r.son > now() - make_interval(secs => p_ara_sn) then return json_build_object('ok', false, 'neden', 'hiz', 'kalan', p_gunluk - r.sayi); end if;
  update public.fsm_asistan_kullanim set sayi = sayi + 1, son = now() where user_id = p_user and gun = bugun;
  -- eski kayıtları temizle (Free plan alanı)
  delete from public.fsm_asistan_kullanim where gun < bugun - 14;
  return json_build_object('ok', true, 'kalan', p_gunluk - r.sayi - 1);
end $$;
revoke all on function public.fsm_asistan_hak(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.fsm_asistan_hak(uuid, integer, integer) to service_role;

-- ---------------------------------------------------------------------
-- 4) Kişi arama (gizlilik tercihine saygılı): "aramada gizle" diyen kişiler listelenmez.
--    search_people'a (ek-10) dokunulmaz; arayüz önce bunu dener.
-- ---------------------------------------------------------------------
create or replace function public.fsm_kisi_ara(q text, lim int default 30, skip int default 0)
returns table(id uuid, name text, headline text, role text, faculty text, department text, year text,
              avatar_url text, skills text[], followers integer, i_follow boolean)
language sql stable security definer set search_path = public as $$
  with pat as (
    select lower(btrim(coalesce(q, ''))) as s,
           '%' || replace(replace(replace(lower(btrim(coalesce(q, ''))), '\', '\'), '%', '\%'), '_', '\_') || '%' as like_s
  )
  select p.id, p.name, p.headline, p.role, p.faculty, p.department, p.year, p.avatar_url, p.skills,
         (select count(*)::int from public.follows f where f.following_id = p.id),
         exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = p.id)
  from public.profiles p, pat
  where auth.uid() is not null
    and p.id <> auth.uid()
    and not coalesce(p.fsm_aramada_gizle, false)
    and not public.is_blocked_between(auth.uid(), p.id)
    and (
      pat.s = ''
      or lower(p.name) like pat.like_s
      or lower(coalesce(p.headline, '')) like pat.like_s
      or lower(coalesce(p.department, '')) like pat.like_s
      or lower(coalesce(p.faculty, '')) like pat.like_s
      or exists (select 1 from unnest(p.skills) sk where lower(sk) like pat.like_s)
    )
  order by (lower(p.name) like pat.s || '%') desc, p.name
  limit least(greatest(coalesce(lim, 30), 1), 60) offset greatest(coalesce(skip, 0), 0)
$$;
revoke all on function public.fsm_kisi_ara(text, int, int) from public, anon;
grant execute on function public.fsm_kisi_ara(text, int, int) to authenticated;
