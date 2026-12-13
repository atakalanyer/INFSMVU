-- =====================================================================
--  EK 33 — Hikâye çıkartmaları (Instagram gibi) ve anket oyları
--    · Yeni öğe türleri: anket (poll), soru (question), emoji kaydırıcı (slider),
--      geri sayım (countdown), saat/tarih (clock), konum (location), çizim (draw),
--      video yakınlaştırma (crop — görünmez öğe)
--    · Öğe sınırı 12 → 20; çizimde en fazla 4000 nokta
--    · Anket / kaydırıcı oyları: story_poll_votes tablosu + story_poll_results() fonksiyonu
--  Supabase > SQL Editor > New query > yapıştır > Run.
--  Önce ek-7, ek-9 ve ek-10 çalışmış olmalı. Tekrar çalıştırmak güvenlidir (idempotent).
--  Eski hikâyeler (yalnız yazı/emoji/etiket) aynen geçerli kalır.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) Yardımcı: JSON değeri sayı mı ve aralıkta mı? (CASE sırası garanti: önce tür, sonra değer)
-- ---------------------------------------------------------------------
create or replace function public.story_num(j jsonb, lo numeric, hi numeric) returns boolean
language sql immutable set search_path = public as $$
  select case when j is not null and jsonb_typeof(j) = 'number' then (j #>> '{}')::numeric between lo and hi else false end
$$;

-- ---------------------------------------------------------------------
-- 1) Öğe sayısı sınırı: 20
-- ---------------------------------------------------------------------
alter table public.stories drop constraint if exists stories_overlays_ok;
alter table public.stories add constraint stories_overlays_ok
  check (jsonb_typeof(overlays) = 'array' and jsonb_array_length(overlays) <= 20);

-- ---------------------------------------------------------------------
-- 2) Hikâye kuralı (ek-7/ek-9'daki tüm kontroller korunur, yeni türler eklenir)
-- ---------------------------------------------------------------------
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
        if length(btrim(tx)) < 1 or length(tx) > 40 then raise exception 'Konum 1–40 karakter olmalı.'; end if;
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
        if not public.story_num(o->'z', 0.5, 4) or not public.story_num(o->'cx', -150, 150) or not public.story_num(o->'cy', -150, 150) then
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

-- ---------------------------------------------------------------------
-- 3) Anket / emoji kaydırıcı oyları
--    idx = öğenin hikâyedeki sırası (0'dan başlar). choice: anket 0/1, kaydırıcı 0–100.
--    Her kişi her ankete bir kez oy verir; oy değiştirilemez (Instagram gibi).
-- ---------------------------------------------------------------------
create table if not exists public.story_poll_votes (
  story_id   uuid not null references public.stories(id) on delete cascade,
  idx        smallint not null check (idx between 0 and 19),
  voter_id   uuid not null references public.profiles(id) on delete cascade,
  choice     smallint not null check (choice between 0 and 100),
  created_at timestamptz not null default now(),
  primary key (story_id, idx, voter_id)
);
create index if not exists story_poll_votes_voter_idx on public.story_poll_votes (voter_id);

create or replace function public.story_poll_votes_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare st record; o jsonb;
begin
  if auth.uid() is null or new.voter_id is distinct from auth.uid() then raise exception 'Yetkisiz.'; end if;
  select author_id, expires_at, overlays into st from public.stories where id = new.story_id;
  if not found then raise exception 'Hikâye bulunamadı.'; end if;
  if st.author_id = auth.uid() then raise exception 'Kendi anketine oy veremezsin.'; end if;
  if st.expires_at <= now() then raise exception 'Bu hikâyenin süresi doldu.'; end if;
  o := st.overlays -> (new.idx::int);
  if o is null or jsonb_typeof(o) <> 'object' then raise exception 'Anket bulunamadı.'; end if;
  if o->>'k' = 'poll' then
    if new.choice not in (0, 1) then raise exception 'Geçersiz seçim.'; end if;
  elsif o->>'k' = 'slider' then
    if new.choice not between 0 and 100 then raise exception 'Geçersiz seçim.'; end if;
  else
    raise exception 'Anket bulunamadı.';
  end if;
  new.created_at := now();
  return new;
end $$;
revoke execute on function public.story_poll_votes_guard() from public, anon, authenticated;
drop trigger if exists story_poll_votes_guard_trg on public.story_poll_votes;
create trigger story_poll_votes_guard_trg before insert on public.story_poll_votes
  for each row execute function public.story_poll_votes_guard();

alter table public.story_poll_votes enable row level security;

-- Herkes yalnız kendi oyunu görür; hikâye sahibi kendi hikâyesindeki tüm oyları görür.
drop policy if exists story_poll_votes_select on public.story_poll_votes;
create policy story_poll_votes_select on public.story_poll_votes for select to authenticated
  using (voter_id = auth.uid() or exists (select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid()));
-- Herkes yalnız kendi adına oy ekler (geri kalan kontroller tetikleyicide).
drop policy if exists story_poll_votes_insert on public.story_poll_votes;
create policy story_poll_votes_insert on public.story_poll_votes for insert to authenticated
  with check (voter_id = auth.uid());

revoke all on public.story_poll_votes from anon;
grant select, insert on public.story_poll_votes to authenticated;

-- ---------------------------------------------------------------------
-- 4) Sonuçlar: herkese yüzde (anket) / ortalama (kaydırıcı) ve kendi oyu; sahibine ayrıca tam sayılar.
--    Dönüş: [{ idx, my?, p0?, p1?, avg?, n?, c0?, c1? }]
-- ---------------------------------------------------------------------
create or replace function public.story_poll_results(p_story uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st record; me uuid := auth.uid(); res jsonb;
begin
  if me is null then return '[]'::jsonb; end if;
  select id, author_id, expires_at, overlays into st from public.stories where id = p_story;
  if not found then return '[]'::jsonb; end if;
  if not (st.expires_at > now() or st.author_id = me or public.story_in_highlight(st.id)) then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(x.obj order by x.idx), '[]'::jsonb) into res
  from (
    select v.idx,
      jsonb_strip_nulls(jsonb_build_object(
        'idx', v.idx,
        'my',  max(case when v.voter_id = me then v.choice end),
        'p0',  case when st.overlays -> (v.idx::int) ->> 'k' = 'poll'
                    then round(100.0 * count(*) filter (where v.choice = 0) / count(*))::int end,
        'p1',  case when st.overlays -> (v.idx::int) ->> 'k' = 'poll'
                    then 100 - round(100.0 * count(*) filter (where v.choice = 0) / count(*))::int end,
        'avg', case when st.overlays -> (v.idx::int) ->> 'k' = 'slider' then round(avg(v.choice))::int end,
        'n',   case when st.author_id = me then count(*) end,
        'c0',  case when st.author_id = me and st.overlays -> (v.idx::int) ->> 'k' = 'poll' then count(*) filter (where v.choice = 0) end,
        'c1',  case when st.author_id = me and st.overlays -> (v.idx::int) ->> 'k' = 'poll' then count(*) filter (where v.choice = 1) end
      )) as obj
    from public.story_poll_votes v
    where v.story_id = p_story
    group by v.idx
  ) x;
  return res;
end $$;
revoke execute on function public.story_poll_results(uuid) from public, anon;
grant execute on function public.story_poll_results(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Kontrol: üç sütun da "true" olmalı
-- ---------------------------------------------------------------------
select
  exists (select 1 from pg_trigger where tgname = 'stories_guard_trg' and not tgisinternal) as hikaye_kurali_kurulu,
  to_regclass('public.story_poll_votes') is not null                                     as oy_tablosu_var,
  exists (select 1 from pg_proc where proname = 'story_poll_results')                     as sonuc_fonksiyonu_var;
