-- =====================================================================
--  EK 10 — Gönderi düzenleme (foto/video/şarkı/anket), alt metin, konum, kişi etiketleme,
--          sabitleme, yorumları kapatma, tepki türleri, öne çıkan hikâyeler, hikâye arşivi,
--          bildirim ayarları, takip önerileri, kişi arama, profil bölümleri (deneyim/eğitim...)
--
--  Supabase > SQL Editor > New query > bu dosyanın TAMAMINI yapıştır > Run
--  ÖNCE schema.sql ve ek-1 ... ek-9 çalıştırılmış olmalı. Tekrar çalıştırmak güvenlidir.
--
--  Güvenlik özeti:
--   • Gönderiyi yalnızca sahibi düzenler. Sayaçlar, yazar, tarih değiştirilemez.
--   • Dosya yolları yalnızca kişinin kendi klasöründen olabilir; küfür filtresi her alanda çalışır.
--   • Etiketlenen kişi gerçek olmalı, en fazla 20 kişi; engellenmiş kişiler etiketlenemez.
--   • Tepkiler: kim neye tepki verdi listesi herkese açık (Instagram/LinkedIn gibi), "beğeni sayısını gizle"
--     açıksa yalnızca gönderi sahibi görür.
--   • Kişi arama e-posta ve telefon DÖNDÜRMEZ.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Gönderiye yeni alanlar
-- ---------------------------------------------------------------------
alter table public.posts add column if not exists media_meta   jsonb not null default '[]'::jsonb; -- [{w,h,alt}] fotoğraf sırasıyla
alter table public.posts add column if not exists location     text;
alter table public.posts add column if not exists tagged       uuid[] not null default '{}';
alter table public.posts add column if not exists pinned_at    timestamptz;
alter table public.posts add column if not exists comments_off boolean not null default false;
alter table public.posts add column if not exists hide_likes   boolean not null default false;
alter table public.posts add column if not exists edited_at    timestamptz;

alter table public.posts drop constraint if exists posts_media_meta_ok;
alter table public.posts add constraint posts_media_meta_ok
  check (jsonb_typeof(media_meta) = 'array' and jsonb_array_length(media_meta) <= 10);
alter table public.posts drop constraint if exists posts_location_ok;
alter table public.posts add constraint posts_location_ok
  check (location is null or char_length(location) between 1 and 80);
alter table public.posts drop constraint if exists posts_tagged_ok;
alter table public.posts add constraint posts_tagged_ok check (cardinality(tagged) <= 20);

create index if not exists posts_pinned_idx on public.posts (author_id, pinned_at desc) where pinned_at is not null;
create index if not exists posts_tagged_idx on public.posts using gin (tagged);

-- ---------------------------------------------------------------------
-- 2) Yeni alanların denetimi (ekleme + düzenleme)
-- ---------------------------------------------------------------------
create or replace function public.posts_extra_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb; a text; u uuid; n int;
  ins boolean := (tg_op = 'INSERT');
  ch_loc boolean; ch_meta boolean; ch_tag boolean; ch_pin boolean;
begin
  if auth.uid() is null then return new; end if;
  -- Düzenlemede yalnızca DEĞİŞEN alanlar denetlenir (ör. beğeni sayacı güncellenirken eski etiketler yüzünden hata çıkmasın)
  if ins then
    ch_loc := true; ch_meta := true; ch_tag := true; ch_pin := new.pinned_at is not null;
  else
    ch_loc  := new.location is distinct from old.location;
    ch_meta := new.media_meta is distinct from old.media_meta or new.image_paths is distinct from old.image_paths;
    ch_tag  := new.tagged is distinct from old.tagged;
    ch_pin  := new.pinned_at is not null and old.pinned_at is null;
  end if;

  -- Konum
  if ch_loc and new.location is not null then
    new.location := btrim(new.location);
    if new.location = '' then new.location := null; end if;
    if new.location is not null and public.is_inappropriate(new.location) then
      raise exception 'Konum alanında uygunsuz ifadeler var.';
    end if;
  end if;

  -- Fotoğraf bilgileri (boyut + erişilebilirlik metni)
  if ch_meta then
    if jsonb_typeof(new.media_meta) <> 'array' then raise exception 'Geçersiz fotoğraf bilgisi.'; end if;
    if jsonb_array_length(new.media_meta) > cardinality(new.image_paths) then
      raise exception 'Fotoğraf bilgisi fotoğraf sayısıyla uyuşmuyor.';
    end if;
    for m in select * from jsonb_array_elements(new.media_meta) loop
      if jsonb_typeof(m) <> 'object' then raise exception 'Geçersiz fotoğraf bilgisi.'; end if;
      if m ? 'w' and (jsonb_typeof(m->'w') <> 'number' or (m->>'w')::numeric not between 1 and 20000) then raise exception 'Geçersiz fotoğraf boyutu.'; end if;
      if m ? 'h' and (jsonb_typeof(m->'h') <> 'number' or (m->>'h')::numeric not between 1 and 20000) then raise exception 'Geçersiz fotoğraf boyutu.'; end if;
      if m ? 'alt' and jsonb_typeof(m->'alt') <> 'string' then raise exception 'Geçersiz erişilebilirlik metni.'; end if;
      a := m->>'alt';
      if a is not null then
        if length(a) > 200 then raise exception 'Erişilebilirlik metni en fazla 200 karakter olabilir.'; end if;
        if public.is_inappropriate(a) then raise exception 'Erişilebilirlik metninde uygunsuz ifadeler var.'; end if;
      end if;
    end loop;
  end if;

  -- Kişi etiketleme (yalnızca yeni eklenen kişiler denetlenir)
  if ch_tag and cardinality(new.tagged) > 0 then
    if (select count(distinct x) from unnest(new.tagged) x) <> cardinality(new.tagged) then
      raise exception 'Aynı kişi iki kez etiketlenemez.';
    end if;
    foreach u in array new.tagged loop
      if ins or not (u = any (old.tagged)) then
        if u = new.author_id then raise exception 'Kendini etiketleyemezsin.'; end if;
        if not exists (select 1 from public.profiles where id = u) then raise exception 'Etiketlenen kişi bulunamadı.'; end if;
        if public.is_blocked_between(new.author_id, u) then raise exception 'Bu kişiyi etiketleyemezsin.'; end if;
      end if;
    end loop;
  end if;

  -- Sabitleme: zaman sunucudan, en fazla 3 gönderi
  if ch_pin then
    new.pinned_at := now();
    select count(*) into n from public.posts where author_id = new.author_id and pinned_at is not null and id <> new.id;
    if n >= 3 then raise exception 'Profilinde en fazla 3 gönderi sabitleyebilirsin. Önce birinin sabitlemesini kaldır.'; end if;
  elsif not ins and new.pinned_at is not null and old.pinned_at is not null then
    new.pinned_at := old.pinned_at;
  end if;
  return new;
end $$;
revoke execute on function public.posts_extra_guard() from public, anon, authenticated;
drop trigger if exists posts_extra_guard_trg on public.posts;
create trigger posts_extra_guard_trg before insert or update on public.posts
  for each row execute function public.posts_extra_guard();

-- ---------------------------------------------------------------------
-- 3) Gönderi düzenleme koruması (ek-8'dekinin yerine): artık medya, şarkı, anket, proje,
--    konum, etiket de değişebilir; ama yine her şey denetlenir.
-- ---------------------------------------------------------------------
create or replace function public.posts_edit_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare p text; o text; content_changed boolean;
begin
  if auth.uid() is null then return new; end if;   -- sunucu / bakım işleri

  if new.author_id is distinct from old.author_id or new.created_at is distinct from old.created_at then
    raise exception 'Gönderinin sahibi ve tarihi değiştirilemez.';
  end if;

  content_changed :=
       new.body        is distinct from old.body
    or new.image_paths is distinct from old.image_paths
    or new.video_path  is distinct from old.video_path
    or new.poster_path is distinct from old.poster_path
    or new.project_id  is distinct from old.project_id
    or new.music       is distinct from old.music
    or new.poll        is distinct from old.poll
    or new.media_meta  is distinct from old.media_meta
    or new.location    is distinct from old.location
    or new.tagged      is distinct from old.tagged;

  -- Sayaç tetikleyicileri (beğeni/yorum) yalnızca sayaçları değiştirir: geç
  if not content_changed then
    new.edited_at := old.edited_at;
    return new;
  end if;

  -- Yazı
  if new.body is not null then
    new.body := btrim(new.body);
    if new.body = '' then new.body := null; end if;
  end if;
  if new.body is not null and public.is_inappropriate(new.body) then
    raise exception 'Gönderinde uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
  end if;

  -- Dosya yolları yalnızca kişinin kendi klasöründen
  if cardinality(new.image_paths) > 10 then raise exception 'Bir gönderide en fazla 10 fotoğraf olabilir.'; end if;
  foreach p in array new.image_paths loop
    if split_part(p, '/', 1) <> auth.uid()::text then raise exception 'Geçersiz görsel yolu.'; end if;
  end loop;
  if (select count(distinct x) from unnest(new.image_paths) x) <> cardinality(new.image_paths) then
    raise exception 'Aynı fotoğraf iki kez eklenemez.';
  end if;
  if new.video_path is not null and split_part(new.video_path, '/', 1) <> auth.uid()::text then raise exception 'Geçersiz video yolu.'; end if;
  if new.poster_path is not null and split_part(new.poster_path, '/', 1) <> auth.uid()::text then raise exception 'Geçersiz kapak yolu.'; end if;
  if new.video_path is null then new.poster_path := null; end if;

  -- Proje: yalnızca kendi projen
  if new.project_id is distinct from old.project_id and new.project_id is not null
     and not exists (select 1 from public.projects where id = new.project_id and owner_id = auth.uid()) then
    raise exception 'Yalnızca kendi projeni paylaşabilirsin.';
  end if;

  -- Anket: değişirse içerik denetlenir ve eski oylar sıfırlanır (yanıltıcı sonuç olmasın)
  if new.poll is distinct from old.poll then
    if new.poll is not null then
      if public.is_inappropriate(new.poll->>'q') then raise exception 'Anket sorusunda uygunsuz ifadeler var.'; end if;
      for o in select jsonb_array_elements_text(new.poll->'options') loop
        if length(btrim(o)) < 1 or length(o) > 80 then raise exception 'Anket seçenekleri 1–80 karakter olmalı.'; end if;
        if public.is_inappropriate(o) then raise exception 'Anket seçeneğinde uygunsuz ifadeler var.'; end if;
      end loop;
    end if;
    delete from public.post_poll_votes where post_id = old.id;
  end if;

  if new.body is null and cardinality(new.image_paths) = 0 and new.video_path is null
     and new.project_id is null and new.poll is null then
    raise exception 'Gönderi boş olamaz: yazı, fotoğraf, video, anket veya proje kalmalı.';
  end if;

  new.edited_at := now();
  return new;
end $$;
revoke execute on function public.posts_edit_guard() from public, anon, authenticated;
drop trigger if exists posts_edit_guard_trg on public.posts;
create trigger posts_edit_guard_trg before update on public.posts
  for each row execute function public.posts_edit_guard();

-- Düzenleme izni: yalnızca bu sütunlar (sayaçlar, yazar, tarih, edited_at istemciye kapalı)
drop policy if exists posts_update_own on public.posts;
create policy posts_update_own on public.posts for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
revoke update on public.posts from authenticated;
grant update (body, image_paths, video_path, poster_path, project_id, music, poll,
              media_meta, location, tagged, pinned_at, comments_off, hide_likes)
  on public.posts to authenticated;

-- ---------------------------------------------------------------------
-- 4) Gönderide etiketlenen kişiye bildirim (yalnızca yeni eklenenlere)
-- ---------------------------------------------------------------------
create or replace function public.trg_notify_post_tags() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid; n text;
begin
  if cardinality(new.tagged) = 0 then return null; end if;
  select coalesce(name, 'Biri') into n from public.profiles where id = new.author_id;
  foreach u in array new.tagged loop
    if tg_op = 'INSERT' or not (u = any (old.tagged)) then
      perform public.notify(u, new.author_id, 'post_tag', n || ' seni bir gönderide etiketledi',
        coalesce(new.body, ''), '/gonderi/' || new.id);
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public.trg_notify_post_tags() from public, anon, authenticated;
drop trigger if exists notify_post_tags_trg on public.posts;
create trigger notify_post_tags_trg after insert or update of tagged on public.posts
  for each row execute function public.trg_notify_post_tags();

-- ---------------------------------------------------------------------
-- 5) Yorumları kapatma: kapalıysa yalnızca gönderi sahibi yorum yazabilir
--    (ek-5'teki post_comments_guard aynen korunur, tek satır eklenir)
-- ---------------------------------------------------------------------
create or replace function public.post_comments_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.like_count := 0;
  if auth.uid() is not null then
    if new.user_id <> auth.uid() then raise exception 'Yetkisiz.'; end if;
    if exists (select 1 from public.posts p where p.id = new.post_id and p.comments_off and p.author_id <> auth.uid()) then
      raise exception 'Bu gönderide yorumlar kapalı.';
    end if;
    new.body := btrim(new.body);
    if new.body = '' then raise exception 'Yorum boş olamaz.'; end if;
    if public.is_inappropriate(new.body) then
      raise exception 'Yorumunda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
    end if;
    if new.parent_id is not null and not exists (
         select 1 from public.post_comments c where c.id = new.parent_id and c.post_id = new.post_id and c.parent_id is null) then
      raise exception 'Yanıt verilen yorum bulunamadı.';
    end if;
    if (select count(*) from public.post_comments where user_id = auth.uid() and created_at > now() - interval '5 minutes') >= 20 then
      raise exception 'Çok hızlı yorum yazıyorsun. Birkaç dakika sonra tekrar dene.';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.post_comments_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6) TEPKİ TÜRLERİ (LinkedIn gibi): beğen, tebrikler, destek, sevgi, ilham verici, komik
--    post_likes tablosu korunur; her satıra "kind" eklenir. Toplam sayı like_count'ta kalır.
-- ---------------------------------------------------------------------
alter table public.post_likes add column if not exists kind text not null default 'like';
alter table public.post_likes drop constraint if exists post_likes_kind_ok;
alter table public.post_likes add constraint post_likes_kind_ok
  check (kind in ('like','celebrate','support','love','insightful','funny'));

drop policy if exists pl_update on public.post_likes;
create policy pl_update on public.post_likes for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.post_likes from authenticated;
grant update (kind) on public.post_likes to authenticated;

create or replace function public.reaction_label(k text) returns text
language sql immutable set search_path = public as $$
  select case k
    when 'celebrate'  then 'gönderini tebrik etti'
    when 'support'    then 'gönderini destekledi'
    when 'love'       then 'gönderine bayıldı'
    when 'insightful' then 'gönderini ilham verici buldu'
    when 'funny'      then 'gönderini komik buldu'
    else 'gönderini beğendi' end
$$;

create or replace function public.trg_post_like_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare po public.posts%rowtype; n text;
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
    select * into po from public.posts where id = new.post_id;
    select name into n from public.profiles where id = new.user_id;
    if po.id is not null then
      perform public.notify(po.author_id, new.user_id, 'post_like',
        coalesce(n, 'Biri') || ' ' || public.reaction_label(new.kind),
        coalesce(po.body, 'Gönderin'), '/gonderi/' || po.id);
    end if;
  else
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
revoke execute on function public.trg_post_like_count() from public, anon, authenticated;

-- Tepki özetleri: gönderi başına tür sayıları (kimlik yok)
create or replace function public.post_reaction_counts(ids uuid[])
returns table(post_id uuid, kind text, n bigint)
language sql stable security definer set search_path = public as $$
  select l.post_id, l.kind, count(*) from public.post_likes l
  join public.posts p on p.id = l.post_id
  where l.post_id = any (ids) and (not p.hide_likes or p.author_id = auth.uid())
  group by l.post_id, l.kind
$$;
revoke execute on function public.post_reaction_counts(uuid[]) from public, anon;
grant execute on function public.post_reaction_counts(uuid[]) to authenticated;

-- Kim tepki verdi listesi (Instagram "beğenenler" gibi). Gizliyse yalnızca sahibi görür.
create or replace function public.post_reactors(pid uuid, lim int default 100)
returns table(user_id uuid, kind text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.user_id, l.kind, l.created_at from public.post_likes l
  join public.posts p on p.id = l.post_id
  where l.post_id = pid
    and (not p.hide_likes or p.author_id = auth.uid())
    and not public.is_blocked_between(auth.uid(), l.user_id)
  order by l.created_at desc
  limit least(greatest(coalesce(lim, 100), 1), 300)
$$;
revoke execute on function public.post_reactors(uuid, int) from public, anon;
grant execute on function public.post_reactors(uuid, int) to authenticated;

-- ---------------------------------------------------------------------
-- 7) HİKÂYE ARŞİVİ ve ÖNE ÇIKANLAR (Instagram highlights)
--    Süresi dolan hikâyeler 30 gün sahibinin arşivinde kalır (öne çıkanlara eklenebilsin diye);
--    öne çıkanlara eklenen hikâyeler herkes tarafından görülebilir ve silinmez.
-- ---------------------------------------------------------------------
create table if not exists public.story_highlights (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles(id) on delete cascade,
  title          text not null check (char_length(title) between 1 and 30),
  cover_story_id uuid references public.stories(id) on delete set null,
  position       integer not null default 0,
  created_at     timestamptz not null default now()
);
create index if not exists story_highlights_owner_idx on public.story_highlights (owner_id, position, created_at);

create table if not exists public.story_highlight_items (
  highlight_id uuid not null references public.story_highlights(id) on delete cascade,
  story_id     uuid not null references public.stories(id) on delete cascade,
  added_at     timestamptz not null default now(),
  primary key (highlight_id, story_id)
);
create index if not exists story_highlight_items_story_idx on public.story_highlight_items (story_id);

create or replace function public.story_in_highlight(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.story_highlight_items where story_id = sid)
$$;
grant execute on function public.story_in_highlight(uuid) to authenticated;

create or replace function public.story_highlights_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.owner_id <> auth.uid() then raise exception 'Yetkisiz.'; end if;
  new.title := btrim(new.title);
  if new.title = '' then raise exception 'Öne çıkan için bir ad yaz.'; end if;
  if public.is_inappropriate(new.title) then raise exception 'Başlıkta uygunsuz ifadeler var.'; end if;
  if new.cover_story_id is not null and not exists (select 1 from public.stories where id = new.cover_story_id and author_id = auth.uid()) then
    raise exception 'Kapak yalnızca kendi hikâyelerinden seçilebilir.';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.story_highlights where owner_id = auth.uid()) >= 30 then
    raise exception 'En fazla 30 öne çıkan oluşturabilirsin.';
  end if;
  return new;
end $$;
revoke execute on function public.story_highlights_guard() from public, anon, authenticated;
drop trigger if exists story_highlights_guard_trg on public.story_highlights;
create trigger story_highlights_guard_trg before insert or update on public.story_highlights
  for each row execute function public.story_highlights_guard();

create or replace function public.story_highlight_items_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if not exists (select 1 from public.story_highlights where id = new.highlight_id and owner_id = auth.uid()) then
    raise exception 'Yetkisiz.';
  end if;
  if not exists (select 1 from public.stories where id = new.story_id and author_id = auth.uid()) then
    raise exception 'Yalnızca kendi hikâyelerini ekleyebilirsin.';
  end if;
  if (select count(*) from public.story_highlight_items where highlight_id = new.highlight_id) >= 100 then
    raise exception 'Bir öne çıkanda en fazla 100 hikâye olabilir.';
  end if;
  return new;
end $$;
revoke execute on function public.story_highlight_items_guard() from public, anon, authenticated;
drop trigger if exists story_highlight_items_guard_trg on public.story_highlight_items;
create trigger story_highlight_items_guard_trg before insert on public.story_highlight_items
  for each row execute function public.story_highlight_items_guard();

alter table public.story_highlights enable row level security;
alter table public.story_highlight_items enable row level security;

drop policy if exists sh_select on public.story_highlights;
create policy sh_select on public.story_highlights for select to authenticated using (true);
drop policy if exists sh_insert on public.story_highlights;
create policy sh_insert on public.story_highlights for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists sh_update on public.story_highlights;
create policy sh_update on public.story_highlights for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists sh_delete on public.story_highlights;
create policy sh_delete on public.story_highlights for delete to authenticated using (owner_id = auth.uid() or public.is_admin());

drop policy if exists shi_select on public.story_highlight_items;
create policy shi_select on public.story_highlight_items for select to authenticated using (true);
drop policy if exists shi_insert on public.story_highlight_items;
create policy shi_insert on public.story_highlight_items for insert to authenticated
  with check (exists (select 1 from public.story_highlights h where h.id = highlight_id and h.owner_id = auth.uid()));
drop policy if exists shi_delete on public.story_highlight_items;
create policy shi_delete on public.story_highlight_items for delete to authenticated
  using (exists (select 1 from public.story_highlights h where h.id = highlight_id and (h.owner_id = auth.uid() or public.is_admin())));

grant select, insert, update, delete on public.story_highlights to authenticated;
grant select, insert, delete on public.story_highlight_items to authenticated;

-- Hikâye görünürlüğü: 24 saat içinde herkes; sonrası yalnızca sahibi (arşiv); öne çıkandaysa herkes
drop policy if exists stories_select on public.stories;
create policy stories_select on public.stories for select to authenticated
  using (expires_at > now() or author_id = auth.uid() or public.story_in_highlight(id));

-- Şikâyet türlerine hikâye eklensin
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('project','comment','user','message','event','announcement','post','post_comment','story'));

-- ---------------------------------------------------------------------
-- 8) BİLDİRİM AYARLARI: tür bazında kapatma + anlık bildirim (push) aç/kapa
-- ---------------------------------------------------------------------
alter table public.notification_prefs add column if not exists muted_types text[] not null default '{}';
alter table public.notification_prefs add column if not exists push_on boolean not null default true;
alter table public.notification_prefs drop constraint if exists notification_prefs_muted_ok;
alter table public.notification_prefs add constraint notification_prefs_muted_ok check (cardinality(muted_types) <= 40);

create or replace function public.notify(target uuid, actor uuid, ntype text, ntitle text, nbody text, nlink text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if target is null or target = actor then return; end if;
  -- Engellenmiş kişilerden bildirim gelmesin
  if actor is not null and public.is_blocked_between(target, actor) then return; end if;
  -- Kişi bu türü kapattıysa bildirim üretme (güvenlik/yönetim bildirimleri kapatılamaz)
  if ntype not in ('feedback','contact') and exists (
       select 1 from public.notification_prefs where user_id = target and ntype = any (muted_types)) then
    return;
  end if;
  insert into public.notifications (user_id, actor_id, type, title, body, link)
  values (target, actor, ntype, ntitle, left(nbody, 160), nlink);
end $$;
-- GÜVENLİK: önceden her kullanıcı notify'ı doğrudan çağırıp başkasına sahte bildirim gönderebiliyordu. Kapatıldı.
-- (Bildirimleri üreten tüm tetikleyiciler SECURITY DEFINER olduğu için etkilenmez.)
revoke execute on function public.notify(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.notify(uuid, uuid, text, text, text, text) to service_role;

create or replace function public.push_after_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  if exists (select 1 from public.notification_prefs where user_id = new.user_id and not push_on) then return null; end if;
  select value into u from public.app_settings where key = 'push_url';
  select value into s from public.app_settings where key = 'push_secret';
  if u is null or u = '' or s is null or s = '' then return null; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = new.user_id) then return null; end if;
  begin
    execute 'select net.http_post(url := $1, headers := $2, body := $3)'
      using u,
            jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s),
            jsonb_build_object('user_id', new.user_id, 'title', new.title, 'body', new.body, 'link', new.link);
  exception when others then
    null;
  end;
  return null;
end $$;
revoke execute on function public.push_after_notification() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 9) TAKİP ÖNERİLERİ ve ORTAK TAKİPÇİLER
-- ---------------------------------------------------------------------
create or replace function public.follow_suggestions(lim int default 12)
returns table(id uuid, mutual integer, reason text)
language sql stable security definer set search_path = public as $$
  with me as (
    select id, department, faculty from public.profiles where id = auth.uid()
  ), mine as (
    select following_id from public.follows where follower_id = auth.uid()
  ), fof as (
    select f.following_id as id, count(*)::int as mutual
    from public.follows f where f.follower_id in (select following_id from mine)
    group by f.following_id
  )
  select p.id,
         coalesce(fof.mutual, 0),
         case when coalesce(fof.mutual, 0) > 0 then 'mutual'
              when p.department is not null and p.department = me.department then 'department'
              when p.faculty is not null and p.faculty = me.faculty then 'faculty'
              else 'new' end
  from public.profiles p
  cross join me
  left join fof on fof.id = p.id
  where p.id <> me.id
    and p.id not in (select following_id from mine)
    and not public.is_blocked_between(me.id, p.id)
  order by coalesce(fof.mutual, 0) desc,
           (p.department is not distinct from me.department) desc,
           (p.faculty is not distinct from me.faculty) desc,
           p.created_at desc
  limit least(greatest(coalesce(lim, 12), 1), 50)
$$;
revoke execute on function public.follow_suggestions(int) from public, anon;
grant execute on function public.follow_suggestions(int) to authenticated;

-- Benim takip ettiğim ve bu kişiyi de takip eden kişiler (LinkedIn "ortak bağlantılar")
create or replace function public.mutual_followers(target uuid, lim int default 3)
returns table(id uuid, total integer)
language sql stable security definer set search_path = public as $$
  with m as (
    select f2.follower_id as id
    from public.follows f1
    join public.follows f2 on f2.follower_id = f1.following_id and f2.following_id = target
    where f1.follower_id = auth.uid() and f1.following_id <> target
  )
  select m.id, (select count(*)::int from m) from m limit least(greatest(coalesce(lim, 3), 1), 20)
$$;
revoke execute on function public.mutual_followers(uuid, int) from public, anon;
grant execute on function public.mutual_followers(uuid, int) to authenticated;

-- ---------------------------------------------------------------------
-- 10) KİŞİ ARAMA (e-posta ve telefon DÖNMEZ)
-- ---------------------------------------------------------------------
create or replace function public.search_people(q text, lim int default 30, skip int default 0)
returns table(id uuid, name text, headline text, role text, faculty text, department text, year text,
              avatar_url text, skills text[], followers integer, i_follow boolean)
language sql stable security definer set search_path = public as $$
  with t as (
    select lower(btrim(coalesce(q, ''))) as s
  ), pat as (
    select s, '%' || replace(replace(replace(s, '\', '\\'), '%', '\%'), '_', '\_') || '%' as like_s from t
  )
  select p.id, p.name, p.headline, p.role, p.faculty, p.department, p.year, p.avatar_url, p.skills,
         (select count(*)::int from public.follows f where f.following_id = p.id),
         exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = p.id)
  from public.profiles p, pat
  where p.id <> auth.uid()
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
revoke execute on function public.search_people(text, int, int) from public, anon;
grant execute on function public.search_people(text, int, int) to authenticated;

-- ---------------------------------------------------------------------
-- 11) PROFİL: LinkedIn bölümleri (deneyim, eğitim, gönüllülük, sertifika, ödül, dil, yayın)
--     + profilde isteğe bağlı konum ve web sitesi
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists location text;
alter table public.profiles add column if not exists website  text;
alter table public.profiles drop constraint if exists profiles_location_ok;
alter table public.profiles add constraint profiles_location_ok check (location is null or char_length(location) <= 80);
alter table public.profiles drop constraint if exists profiles_website_ok;
alter table public.profiles add constraint profiles_website_ok
  check (website is null or (char_length(website) <= 300 and website ~* '^https?://'));

-- Profil yazılarında da küfür filtresi (yalnızca değişen alanlar denetlenir)
create or replace function public.profiles_text_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.name is distinct from old.name and public.is_inappropriate(new.name) then raise exception 'Adında uygunsuz ifadeler var.'; end if;
  if new.headline is distinct from old.headline and new.headline is not null and public.is_inappropriate(new.headline) then raise exception 'Başlıkta uygunsuz ifadeler var.'; end if;
  if new.bio is distinct from old.bio and new.bio is not null and public.is_inappropriate(new.bio) then raise exception 'Biyografide uygunsuz ifadeler var.'; end if;
  if new.location is distinct from old.location and new.location is not null and public.is_inappropriate(new.location) then raise exception 'Konumda uygunsuz ifadeler var.'; end if;
  return new;
end $$;
revoke execute on function public.profiles_text_guard() from public, anon, authenticated;
drop trigger if exists profiles_text_guard_trg on public.profiles;
create trigger profiles_text_guard_trg before update on public.profiles
  for each row execute function public.profiles_text_guard();

create table if not exists public.profile_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('experience','education','volunteer','certificate','award','language','publication')),
  title       text not null check (char_length(title) between 1 and 120),
  org         text check (org is null or char_length(org) <= 120),
  location    text check (location is null or char_length(location) <= 80),
  start_date  date,
  end_date    date,
  is_current  boolean not null default false,
  description text check (description is null or char_length(description) <= 1000),
  url         text check (url is null or (char_length(url) <= 300 and url ~* '^https?://')),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint profile_entries_dates_ok check (end_date is null or start_date is null or end_date >= start_date)
);
create index if not exists profile_entries_user_idx on public.profile_entries (user_id, kind, position);

create or replace function public.profile_entries_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.user_id <> auth.uid() then raise exception 'Yetkisiz.'; end if;
  new.title := btrim(new.title);
  if new.title = '' then raise exception 'Başlık boş olamaz.'; end if;
  if new.org is not null then new.org := nullif(btrim(new.org), ''); end if;
  if new.location is not null then new.location := nullif(btrim(new.location), ''); end if;
  if new.description is not null then new.description := nullif(btrim(new.description), ''); end if;
  if public.is_inappropriate(concat_ws(' ', new.title, new.org, new.location, new.description)) then
    raise exception 'Bu bölümde uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
  end if;
  if new.is_current then new.end_date := null; end if;
  if tg_op = 'INSERT' and (select count(*) from public.profile_entries where user_id = auth.uid()) >= 60 then
    raise exception 'Profiline en fazla 60 kayıt ekleyebilirsin.';
  end if;
  return new;
end $$;
revoke execute on function public.profile_entries_guard() from public, anon, authenticated;
drop trigger if exists profile_entries_guard_trg on public.profile_entries;
create trigger profile_entries_guard_trg before insert or update on public.profile_entries
  for each row execute function public.profile_entries_guard();

alter table public.profile_entries enable row level security;
drop policy if exists pe_select on public.profile_entries;
create policy pe_select on public.profile_entries for select to authenticated using (true);
drop policy if exists pe_insert on public.profile_entries;
create policy pe_insert on public.profile_entries for insert to authenticated with check (user_id = auth.uid());
drop policy if exists pe_update on public.profile_entries;
create policy pe_update on public.profile_entries for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists pe_delete on public.profile_entries;
create policy pe_delete on public.profile_entries for delete to authenticated using (user_id = auth.uid() or public.is_admin());
grant select, insert, update, delete on public.profile_entries to authenticated;

-- Bitti. Sayfayı yenilemen yeterli.
