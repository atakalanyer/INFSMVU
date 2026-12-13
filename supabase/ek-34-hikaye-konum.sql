-- =====================================================================
--  EK 34 — Hikâye "Konum" çıkartması (gerçek yer adı, Instagram gibi)
--    · Konum öğesi: yalnız yer adı (≤ 60 karakter) + görünüm (variant). Enlem/boylam SAKLANMAZ:
--      hiçbir öğede lat/lng/lon/latitude/longitude/coords… alanına izin verilmez.
--    · Fotoğraf/video yerleşimi: video kırpma öğesinde (crop) "fit" (cover/contain) ve "r" (döndürme) alanları.
--    · Çizimde fosforlu kalem (h) alanı.
--    · story_guard_version() → 34 : uygulama, konumlu hikâyeyi paylaşmadan önce bu dosyanın kurulu olduğunu bununla anlar.
--  Supabase > SQL Editor > New query > yapıştır > Run.
--  ÖNCE ek-33 çalışmış olmalı (anket oyları vb. orada). Tekrar çalıştırmak güvenlidir (idempotent).
--  ek-33'teki tüm kurallar (kendi adına paylaşma, dosya yolu, günde 30 hikâye, en fazla 20 öğe, uygunsuz içerik filtresi) aynen korunur.
-- =====================================================================

-- 0) Yardımcı (ek-33 ile aynı; burada da tanımlı ki dosya tek başına çalışsın)
create or replace function public.story_num(j jsonb, lo numeric, hi numeric) returns boolean
language sql immutable set search_path = public as $$
  select case when j is not null and jsonb_typeof(j) = 'number' then (j #>> '{}')::numeric between lo and hi else false end
$$;

-- 1) Öğe sayısı sınırı: 20 (ek-33 ile aynı)
alter table public.stories drop constraint if exists stories_overlays_ok;
alter table public.stories add constraint stories_overlays_ok
  check (jsonb_typeof(overlays) = 'array' and jsonb_array_length(overlays) <= 20);

-- 2) Hikâye kuralı: ek-33'ün üstüne konum (yer adı) kuralları ve koordinat yasağı
create or replace function public.stories_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb; kind text; tx text; uid uuid; s jsonb; n int; pts int := 0; draws int := 0;
  now_ms numeric := extract(epoch from now()) * 1000;
begin
  new.view_count := 0;
  new.expires_at := now() + interval '24 hours';
  if auth.uid() is not null then
    if new.author_id <> auth.uid() then raise exception 'Yetkisiz.'; end if;
    if split_part(new.media_path, '/', 1) <> auth.uid()::text then raise exception 'Geçersiz dosya yolu.'; end if;
    if new.poster_path is not null and split_part(new.poster_path, '/', 1) <> auth.uid()::text then raise exception 'Geçersiz kapak yolu.'; end if;
    if new.caption is not null then
      new.caption := btrim(new.caption);
      if new.caption = '' then new.caption := null; end if;
    end if;
    if new.caption is not null and public.is_inappropriate(new.caption) then
      raise exception 'Hikâyendeki yazıda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
    end if;

    if jsonb_typeof(coalesce(new.overlays, '[]'::jsonb)) <> 'array' then raise exception 'Geçersiz hikâye öğesi.'; end if;
    if octet_length(new.overlays::text) > 150000 then raise exception 'Hikâye öğeleri çok büyük.'; end if;

    -- Sürüklenen öğeler: yalnızca bilinen türler, güvenli sınırlar, yazı filtresi
    for o in select * from jsonb_array_elements(new.overlays) loop
      if jsonb_typeof(o) <> 'object' then raise exception 'Geçersiz hikâye öğesi.'; end if;
      kind := o->>'k';
      if kind is null or kind not in ('text','mention','emoji','poll','question','slider','countdown','clock','location','draw','crop') then
        raise exception 'Geçersiz hikâye öğesi.';
      end if;
      -- GİZLİLİK: hiçbir öğe koordinat taşıyamaz (konum çıkartması yalnız yer adı saklar)
      if o ?| array['lat','lng','lon','long','latitude','longitude','coords','coordinates','geo','gps','accuracy'] then
        raise exception 'Hikâye öğesinde konum koordinatı bulunamaz.';
      end if;
      if not public.story_num(o->'x', 0, 100) or not public.story_num(o->'y', 0, 100) then
        raise exception 'Geçersiz öğe konumu.';
      end if;
      if o ? 'size' and not public.story_num(o->'size', 0, 60) then raise exception 'Geçersiz hikâye öğesi.'; end if;
      if o ? 'rot' and not public.story_num(o->'rot', -180, 180) then raise exception 'Geçersiz hikâye öğesi.'; end if;

      if kind = 'text' then
        tx := coalesce(o->>'text','');
        if length(btrim(tx)) < 1 or length(tx) > 120 then raise exception 'Hikâye yazısı 1–120 karakter olmalı.'; end if;
        if public.is_inappropriate(tx) then raise exception 'Hikâyendeki yazıda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.'; end if;
        if o ? 'color' and coalesce(o->>'color','') !~* '^#[0-9a-f]{6}$' then raise exception 'Geçersiz hikâye öğesi.'; end if;
        if length(coalesce(o->>'font','')) > 12 or length(coalesce(o->>'bg','')) > 12 or length(coalesce(o->>'align','')) > 12 then
          raise exception 'Geçersiz hikâye öğesi.';
        end if;

      elsif kind = 'mention' then
        begin uid := (o->>'uid')::uuid; exception when others then raise exception 'Geçersiz etiket.'; end;
        if uid is null or not exists (select 1 from public.profiles where id = uid) then raise exception 'Etiketlenen kişi bulunamadı.'; end if;

      elsif kind = 'emoji' then
        if length(coalesce(o->>'e','')) not between 1 and 16 then raise exception 'Geçersiz emoji.'; end if;

      elsif kind = 'location' then
        tx := coalesce(o->>'text','');
        if length(btrim(tx)) < 1 or length(tx) > 60 then raise exception 'Konum 1–60 karakter olmalı.'; end if;
        if tx ~ '[<>{}]' then raise exception 'Konum adında geçersiz karakter var.'; end if;
        if o ? 'variant' and coalesce(o->>'variant','') not in ('white','whiteLower','color','colorLower') then
          raise exception 'Geçersiz hikâye öğesi.';
        end if;
        if (select count(*) from jsonb_object_keys(o) k where k not in ('k','x','y','size','rot','text','variant')) > 0 then
          raise exception 'Geçersiz hikâye öğesi.';
        end if;
        if public.is_inappropriate(tx) then raise exception 'Hikâyendeki yazıda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.'; end if;

      elsif kind = 'poll' then
        if length(coalesce(o->>'q','')) > 80 then raise exception 'Soru en fazla 80 karakter olabilir.'; end if;
        if length(btrim(coalesce(o->>'a',''))) not between 1 and 25 or length(btrim(coalesce(o->>'b',''))) not between 1 and 25
           or length(o->>'a') > 25 or length(o->>'b') > 25 then
          raise exception 'Anket seçenekleri 1–25 karakter olmalı.';
        end if;
        if public.is_inappropriate(coalesce(o->>'q','') || ' ' || (o->>'a') || ' ' || (o->>'b')) then
          raise exception 'Hikâyendeki yazıda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
        end if;

      elsif kind = 'question' then
        tx := coalesce(o->>'q','');
        if length(btrim(tx)) < 1 or length(tx) > 80 then raise exception 'Soru 1–80 karakter olmalı.'; end if;
        if public.is_inappropriate(tx) then raise exception 'Hikâyendeki yazıda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.'; end if;

      elsif kind = 'slider' then
        tx := coalesce(o->>'q','');
        if length(tx) > 80 then raise exception 'Soru en fazla 80 karakter olabilir.'; end if;
        if length(coalesce(o->>'e','')) not between 1 and 16 then raise exception 'Geçersiz emoji.'; end if;
        if tx <> '' and public.is_inappropriate(tx) then raise exception 'Hikâyendeki yazıda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.'; end if;

      elsif kind = 'countdown' then
        tx := coalesce(o->>'q','');
        if length(btrim(tx)) < 1 or length(tx) > 40
           or not public.story_num(o->'at', now_ms - 86400000, now_ms + 366::numeric * 86400000) then
          raise exception 'Geri sayım için bir ad ve gelecekte bir zaman gerekli.';
        end if;
        if public.is_inappropriate(tx) then raise exception 'Hikâyendeki yazıda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.'; end if;

      elsif kind = 'clock' then
        if not public.story_num(o->'t', 0, 4102444800000) or coalesce(o->>'v','time') not in ('time','date') then
          raise exception 'Geçersiz hikâye öğesi.';
        end if;

      elsif kind = 'crop' then
        if not public.story_num(o->'z', 0.5, 4) or not public.story_num(o->'cx', -150, 150) or not public.story_num(o->'cy', -150, 150)
           or (o ? 'r' and not public.story_num(o->'r', -180, 180))
           or (o ? 'fit' and coalesce(o->>'fit','') not in ('cover','contain')) then
          raise exception 'Geçersiz hikâye öğesi.';
        end if;

      elsif kind = 'draw' then
        draws := draws + 1;
        if draws > 1 or jsonb_typeof(o->'s') is distinct from 'array' or jsonb_array_length(o->'s') not between 1 and 300 then
          raise exception 'Geçersiz çizim.';
        end if;
        for s in select * from jsonb_array_elements(o->'s') loop
          if jsonb_typeof(s) <> 'object' or jsonb_typeof(s->'p') is distinct from 'array' then raise exception 'Geçersiz çizim.'; end if;
          if coalesce(s->>'c','') !~* '^#[0-9a-f]{6}$' or not public.story_num(s->'w', 0.3, 6) then raise exception 'Geçersiz çizim.'; end if;
          if s ? 'e' and not public.story_num(s->'e', 0, 1) then raise exception 'Geçersiz çizim.'; end if;
          if s ? 'h' and not public.story_num(s->'h', 0, 1) then raise exception 'Geçersiz çizim.'; end if;
          n := jsonb_array_length(s->'p');
          if n < 2 or n % 2 = 1 then raise exception 'Geçersiz çizim.'; end if;
          pts := pts + n / 2;
          if pts > 4000 then raise exception 'Çizim çok uzun. Biraz sil ve tekrar dene.'; end if;
          if exists (select 1 from jsonb_array_elements(s->'p') v where not public.story_num(v, 0, 100)) then
            raise exception 'Geçersiz çizim.';
          end if;
        end loop;
      end if;
    end loop;

    if (select count(*) from public.stories where author_id = auth.uid() and created_at > now() - interval '24 hours') >= 30 then
      raise exception 'Bir günde en fazla 30 hikâye paylaşabilirsin.';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.stories_guard() from public, anon, authenticated;
drop trigger if exists stories_guard_trg on public.stories;
create trigger stories_guard_trg before insert on public.stories
  for each row execute function public.stories_guard();

-- 3) Sürüm işareti: uygulama konum çıkartmasının veritabanında desteklendiğini buradan anlar
create or replace function public.story_guard_version() returns integer
language sql immutable set search_path = public as $$ select 34 $$;
revoke execute on function public.story_guard_version() from public, anon;
grant execute on function public.story_guard_version() to authenticated;

-- Kontrol: iki sütun da "true", sürüm 34 olmalı
select
  exists (select 1 from pg_trigger where tgname = 'stories_guard_trg' and not tgisinternal) as hikaye_kurali_kurulu,
  public.story_guard_version()                                                            as hikaye_kurali_surumu,
  position('latitude' in pg_get_functiondef('public.stories_guard()'::regprocedure)) > 0          as koordinat_yasagi_var;
