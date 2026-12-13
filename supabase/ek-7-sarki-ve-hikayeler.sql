-- EK 7 — gönderiye şarkı (posts.music)
alter table public.posts add column if not exists music jsonb;
alter table public.posts drop constraint if exists posts_music_ok;
alter table public.posts add constraint posts_music_ok check (
  music is null or (
    jsonb_typeof(music) = 'object'
    and length(coalesce(music->>'title','')) between 1 and 200
    and length(coalesce(music->>'artist','')) <= 200
    and (music->>'preview_url') ~* '^https://[a-z0-9.-]+\.(itunes\.apple\.com|mzstatic\.com|apple\.com)/'
  ));

-- =====================================================================
--  HİKÂYELER (24 saat sonra kaybolur). Dosyalar 'posts' kovasında,
--  <kullanıcı-id>/hikaye-... yolunda tutulur (yeni kova gerekmez).
-- =====================================================================
create table if not exists public.stories (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references public.profiles(id) on delete cascade,
  media_path  text not null,
  media_type  text not null check (media_type in ('image','video')),
  poster_path text,
  caption     text check (caption is null or char_length(caption) between 1 and 200),
  music       jsonb,
  view_count  integer not null default 0,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours',
  constraint stories_music_ok check (
    music is null or (
      jsonb_typeof(music) = 'object'
      and length(coalesce(music->>'title','')) between 1 and 200
      and length(coalesce(music->>'artist','')) <= 200
      and (music->>'preview_url') ~* '^https://[a-z0-9.-]+\.(itunes\.apple\.com|mzstatic\.com|apple\.com)/'
    ))
);
create index if not exists stories_author_idx on public.stories (author_id, created_at desc);
create index if not exists stories_expires_idx on public.stories (expires_at);

create table if not exists public.story_views (
  story_id  uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
create index if not exists story_views_viewer_idx on public.story_views (viewer_id);

create or replace function public.stories_guard() returns trigger
language plpgsql security definer set search_path = public as $$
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

create or replace function public.story_views_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.stories set view_count = view_count + 1 where id = new.story_id;
  return null;
end $$;
revoke execute on function public.story_views_after() from public, anon, authenticated;
drop trigger if exists story_views_after_trg on public.story_views;
create trigger story_views_after_trg after insert on public.story_views
  for each row execute function public.story_views_after();

alter table public.stories enable row level security;
alter table public.story_views enable row level security;

drop policy if exists stories_select on public.stories;
create policy stories_select on public.stories for select to authenticated
  using (expires_at > now() or author_id = auth.uid());
drop policy if exists stories_insert on public.stories;
create policy stories_insert on public.stories for insert to authenticated with check (author_id = auth.uid());
drop policy if exists stories_delete on public.stories;
create policy stories_delete on public.stories for delete to authenticated using (author_id = auth.uid() or public.is_admin());

drop policy if exists story_views_select on public.story_views;
create policy story_views_select on public.story_views for select to authenticated
  using (viewer_id = auth.uid() or exists (select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid()));
drop policy if exists story_views_insert on public.story_views;
create policy story_views_insert on public.story_views for insert to authenticated
  with check (viewer_id = auth.uid() and exists (select 1 from public.stories s where s.id = story_id and s.author_id <> auth.uid() and s.expires_at > now()));

grant select, insert, delete on public.stories to authenticated;
grant select, insert on public.story_views to authenticated;
