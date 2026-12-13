-- =====================================================================
--  EK 5 — Gönderiler (yazı / fotoğraf / video / proje paylaşımı), beğeni, yorum, yorum beğenisi, kaydetme
--  Supabase > SQL Editor > New query > yapıştır > Run
--  ÖNCE ek-4 çalıştırılmış olmalı (içerik filtresi orada). Tekrar çalıştırmak güvenlidir.
--
--  Güvenlik özeti:
--   • Herkes (giriş yapmış) gönderileri görür; yalnızca kendi adına gönderi/yorum/beğeni ekler.
--   • Beğeni ve kaydetme kayıtlarını yalnızca sahibi görür (kimin neyi kaydettiği gizli kalır).
--   • Sayaçlar (beğeni/yorum sayısı) yalnızca tetikleyicilerle değişir; istemci sahteleyemez.
--   • Küfür / +18 ifadeler veritabanında engellenir. Sıklık sınırı: saatte 10 gönderi, 5 dakikada 20 yorum.
--   • Yönetici her gönderi/yorumu silebilir; gönderi sahibi kendi gönderisindeki yorumları silebilir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Tablolar
-- ---------------------------------------------------------------------
create table if not exists public.posts (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid not null references public.profiles(id) on delete cascade,
  body          text check (body is null or char_length(body) between 1 and 2000),
  image_paths   text[] not null default '{}',
  video_path    text,
  poster_path   text,
  project_id    uuid references public.projects(id) on delete cascade,
  like_count    integer not null default 0,
  comment_count integer not null default 0,
  created_at    timestamptz not null default now(),
  constraint posts_images_max check (cardinality(image_paths) <= 4),
  constraint posts_media_exclusive check (video_path is null or cardinality(image_paths) = 0)
);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_author_idx on public.posts (author_id, created_at desc);

create table if not exists public.post_likes (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_likes_user_idx on public.post_likes (user_id);

create table if not exists public.post_saves (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_saves_user_idx on public.post_saves (user_id, created_at desc);

create table if not exists public.post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  parent_id  uuid references public.post_comments(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 500),
  like_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);

create table if not exists public.post_comment_likes (
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists post_comment_likes_user_idx on public.post_comment_likes (user_id);

-- ---------------------------------------------------------------------
-- 2) Denetim tetikleyicileri (eklemeden önce)
-- ---------------------------------------------------------------------
create or replace function public.posts_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare p text;
begin
  new.like_count := 0;
  new.comment_count := 0;
  if auth.uid() is not null then
    if new.author_id <> auth.uid() then raise exception 'Yetkisiz.'; end if;
    if new.body is not null then
      new.body := btrim(new.body);
      if new.body = '' then new.body := null; end if;
    end if;
    if new.body is null and cardinality(new.image_paths) = 0 and new.video_path is null and new.project_id is null then
      raise exception 'Gönderi boş olamaz: yazı, fotoğraf, video veya proje ekle.';
    end if;
    if new.body is not null and public.is_inappropriate(new.body) then
      raise exception 'Gönderinde uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
    end if;
    foreach p in array new.image_paths loop
      if split_part(p, '/', 1) <> auth.uid()::text then raise exception 'Geçersiz görsel yolu.'; end if;
    end loop;
    if new.video_path is not null and split_part(new.video_path, '/', 1) <> auth.uid()::text then raise exception 'Geçersiz video yolu.'; end if;
    if new.poster_path is not null and split_part(new.poster_path, '/', 1) <> auth.uid()::text then raise exception 'Geçersiz kapak yolu.'; end if;
    if new.project_id is not null and not exists (select 1 from public.projects where id = new.project_id and owner_id = auth.uid()) then
      raise exception 'Yalnızca kendi projeni paylaşabilirsin.';
    end if;
    if (select count(*) from public.posts where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
      raise exception 'Çok sık paylaşım yapıyorsun. Lütfen biraz sonra tekrar dene.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists posts_guard_trg on public.posts;
create trigger posts_guard_trg before insert on public.posts
  for each row execute function public.posts_guard();

create or replace function public.post_comments_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.like_count := 0;
  if auth.uid() is not null then
    if new.user_id <> auth.uid() then raise exception 'Yetkisiz.'; end if;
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
drop trigger if exists post_comments_guard_trg on public.post_comments;
create trigger post_comments_guard_trg before insert on public.post_comments
  for each row execute function public.post_comments_guard();

-- ---------------------------------------------------------------------
-- 3) Sayaçlar ve bildirimler (eklemeden / silmeden sonra)
-- ---------------------------------------------------------------------
create or replace function public.trg_post_like_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare po public.posts%rowtype; n text;
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
    select * into po from public.posts where id = new.post_id;
    select name into n from public.profiles where id = new.user_id;
    if po.id is not null then
      perform public.notify(po.author_id, new.user_id, 'post_like', coalesce(n, 'Biri') || ' gönderini beğendi',
        coalesce(po.body, 'Gönderin'), '/gonderi/' || po.id);
    end if;
  else
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists post_like_count_trg on public.post_likes;
create trigger post_like_count_trg after insert or delete on public.post_likes
  for each row execute function public.trg_post_like_count();

create or replace function public.trg_post_comment_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare po public.posts%rowtype; pc public.post_comments%rowtype; n text;
begin
  if tg_op = 'INSERT' then
    update public.posts set comment_count = comment_count + 1 where id = new.post_id;
    select * into po from public.posts where id = new.post_id;
    select name into n from public.profiles where id = new.user_id;
    if po.id is not null then
      perform public.notify(po.author_id, new.user_id, 'post_comment', coalesce(n, 'Biri') || ' gönderine yorum yaptı',
        new.body, '/gonderi/' || po.id);
    end if;
    if new.parent_id is not null then
      select * into pc from public.post_comments where id = new.parent_id;
      if pc.id is not null and pc.user_id is distinct from po.author_id then
        perform public.notify(pc.user_id, new.user_id, 'post_comment', coalesce(n, 'Biri') || ' yorumuna yanıt verdi',
          new.body, '/gonderi/' || new.post_id);
      end if;
    end if;
  else
    update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists post_comment_count_trg on public.post_comments;
create trigger post_comment_count_trg after insert or delete on public.post_comments
  for each row execute function public.trg_post_comment_count();

create or replace function public.trg_comment_like_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare pc public.post_comments%rowtype; n text;
begin
  if tg_op = 'INSERT' then
    update public.post_comments set like_count = like_count + 1 where id = new.comment_id;
    select * into pc from public.post_comments where id = new.comment_id;
    select name into n from public.profiles where id = new.user_id;
    if pc.id is not null then
      perform public.notify(pc.user_id, new.user_id, 'comment_like', coalesce(n, 'Biri') || ' yorumunu beğendi',
        pc.body, '/gonderi/' || pc.post_id);
    end if;
  else
    update public.post_comments set like_count = greatest(like_count - 1, 0) where id = old.comment_id;
  end if;
  return null;
end $$;
drop trigger if exists comment_like_count_trg on public.post_comment_likes;
create trigger comment_like_count_trg after insert or delete on public.post_comment_likes
  for each row execute function public.trg_comment_like_count();

-- Tetikleyici fonksiyonları istemciden doğrudan çağrılamaz
revoke execute on function public.posts_guard() from public, anon, authenticated;
revoke execute on function public.post_comments_guard() from public, anon, authenticated;
revoke execute on function public.trg_post_like_count() from public, anon, authenticated;
revoke execute on function public.trg_post_comment_count() from public, anon, authenticated;
revoke execute on function public.trg_comment_like_count() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) Satır düzeyi güvenlik (RLS)
-- ---------------------------------------------------------------------
alter table public.posts              enable row level security;
alter table public.post_likes         enable row level security;
alter table public.post_saves         enable row level security;
alter table public.post_comments      enable row level security;
alter table public.post_comment_likes enable row level security;

drop policy if exists posts_select on public.posts;
create policy posts_select on public.posts for select to authenticated using (true);
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated with check (author_id = auth.uid());
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated using (author_id = auth.uid() or public.is_admin());

drop policy if exists pl_select on public.post_likes;
create policy pl_select on public.post_likes for select to authenticated using (user_id = auth.uid());
drop policy if exists pl_insert on public.post_likes;
create policy pl_insert on public.post_likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists pl_delete on public.post_likes;
create policy pl_delete on public.post_likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists ps_select2 on public.post_saves;
create policy ps_select2 on public.post_saves for select to authenticated using (user_id = auth.uid());
drop policy if exists ps_insert2 on public.post_saves;
create policy ps_insert2 on public.post_saves for insert to authenticated with check (user_id = auth.uid());
drop policy if exists ps_delete2 on public.post_saves;
create policy ps_delete2 on public.post_saves for delete to authenticated using (user_id = auth.uid());

drop policy if exists pc_select on public.post_comments;
create policy pc_select on public.post_comments for select to authenticated using (true);
drop policy if exists pc_insert on public.post_comments;
create policy pc_insert on public.post_comments for insert to authenticated with check (user_id = auth.uid());
drop policy if exists pc_delete on public.post_comments;
create policy pc_delete on public.post_comments for delete to authenticated using (
  user_id = auth.uid()
  or public.is_admin()
  or exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid())
);

drop policy if exists pcl_select on public.post_comment_likes;
create policy pcl_select on public.post_comment_likes for select to authenticated using (user_id = auth.uid());
drop policy if exists pcl_insert on public.post_comment_likes;
create policy pcl_insert on public.post_comment_likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists pcl_delete on public.post_comment_likes;
create policy pcl_delete on public.post_comment_likes for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 5) Şikâyet türleri: gönderi ve gönderi yorumu
-- ---------------------------------------------------------------------
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('project','comment','user','message','event','announcement','post','post_comment'));

-- ---------------------------------------------------------------------
-- 6) Depolama: gönderi fotoğrafları ve videoları (herkese açık okuma, yalnızca kendi klasörüne yazma)
--    Dosya sınırı 25 MB (Supabase ücretsiz planı için güvenli; toplam depolama 1 GB).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('posts', 'posts', true, 26214400,
   cast('{image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime}' as text array))
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "posts_read" on storage.objects;
create policy "posts_read" on storage.objects for select using (bucket_id = 'posts');
drop policy if exists "posts_write_own" on storage.objects;
create policy "posts_write_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'posts' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "posts_delete_own" on storage.objects;
create policy "posts_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'posts' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));
