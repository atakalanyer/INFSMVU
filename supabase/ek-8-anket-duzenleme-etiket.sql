-- =====================================================================
--  EK 8 — Anket, gönderi düzenleme, etiket arama
--  Supabase > SQL Editor > New query > yapıştır > Run (önce ek-1…ek-7 çalışmış olmalı).
--  Tekrar çalıştırmak güvenlidir.
-- =====================================================================

-- 1) Gönderi düzenleme: yalnızca yazı (body) değişir; filtre yine geçerli
alter table public.posts add column if not exists edited_at timestamptz;

create or replace function public.posts_edit_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    -- Sayaçlar ve medya yalnızca sistem tarafından değişir; kullanıcı sadece yazıyı düzenler
    if new.author_id is distinct from old.author_id
       or new.image_paths is distinct from old.image_paths
       or new.video_path is distinct from old.video_path
       or new.poster_path is distinct from old.poster_path
       or new.project_id is distinct from old.project_id
       or new.music is distinct from old.music
       or new.poll is distinct from old.poll
       or new.created_at is distinct from old.created_at then
      raise exception 'Yalnızca gönderi yazısı düzenlenebilir.';
    end if;
    if new.like_count is distinct from old.like_count or new.comment_count is distinct from old.comment_count then
      -- sayaç tetikleyicileri (security definer) auth.uid() dolu olsa da buraya gelir; izin ver
      return new;
    end if;
    if new.body is distinct from old.body then
      if new.body is not null then
        new.body := btrim(new.body);
        if new.body = '' then new.body := null; end if;
      end if;
      if new.body is null and cardinality(new.image_paths) = 0 and new.video_path is null and new.project_id is null and new.poll is null then
        raise exception 'Gönderi boş olamaz.';
      end if;
      if new.body is not null and public.is_inappropriate(new.body) then
        raise exception 'Gönderinde uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
      end if;
      new.edited_at := now();
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.posts_edit_guard() from public, anon, authenticated;

-- 2) Anket: posts.poll = {"q":"Soru","options":["A","B",...]} (2–4 seçenek)
alter table public.posts add column if not exists poll jsonb;
alter table public.posts drop constraint if exists posts_poll_ok;
alter table public.posts add constraint posts_poll_ok check (
  poll is null or (
    jsonb_typeof(poll) = 'object'
    and length(coalesce(poll->>'q','')) between 3 and 200
    and jsonb_typeof(poll->'options') = 'array'
    and jsonb_array_length(poll->'options') between 2 and 4
  ));

-- posts_edit_guard poll/music sütunları oluştuktan sonra eklenir
drop trigger if exists posts_edit_guard_trg on public.posts;
create trigger posts_edit_guard_trg before update on public.posts
  for each row execute function public.posts_edit_guard();

-- Anket içeriğini (soru + seçenekler) ekleme sırasında da denetle
create or replace function public.posts_poll_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare o text;
begin
  if new.poll is not null and auth.uid() is not null then
    if public.is_inappropriate(new.poll->>'q') then
      raise exception 'Anket sorusunda uygunsuz ifadeler var.';
    end if;
    for o in select jsonb_array_elements_text(new.poll->'options') loop
      if length(btrim(o)) < 1 or length(o) > 80 then raise exception 'Anket seçenekleri 1–80 karakter olmalı.'; end if;
      if public.is_inappropriate(o) then raise exception 'Anket seçeneğinde uygunsuz ifadeler var.'; end if;
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.posts_poll_guard() from public, anon, authenticated;
drop trigger if exists posts_poll_guard_trg on public.posts;
create trigger posts_poll_guard_trg before insert on public.posts
  for each row execute function public.posts_poll_guard();

-- Oylar: kişi başı tek oy, değiştirilemez
create table if not exists public.post_poll_votes (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  option_idx smallint not null check (option_idx between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_poll_votes enable row level security;
drop policy if exists poll_votes_select_own on public.post_poll_votes;
create policy poll_votes_select_own on public.post_poll_votes for select to authenticated using (user_id = auth.uid());
drop policy if exists poll_votes_insert on public.post_poll_votes;
create policy poll_votes_insert on public.post_poll_votes for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.posts p
                where p.id = post_id and p.poll is not null
                  and option_idx < jsonb_array_length(p.poll->'options'))
  );
grant select, insert on public.post_poll_votes to authenticated;

-- Sonuçlar: oy verenler kimlik görmeden toplam sayıları alır
create or replace function public.poll_counts(ids uuid[])
returns table(post_id uuid, option_idx smallint, n bigint)
language sql stable security definer set search_path = public as $$
  select v.post_id, v.option_idx, count(*) from public.post_poll_votes v
  where v.post_id = any (ids) group by v.post_id, v.option_idx
$$;
revoke execute on function public.poll_counts(uuid[]) from public, anon;
grant execute on function public.poll_counts(uuid[]) to authenticated;

-- 3) Gönderi güncelleme izni: yalnızca kendi gönderin (değişen tek alan yazıdır)
drop policy if exists posts_update_own on public.posts;
create policy posts_update_own on public.posts for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
revoke update on public.posts from authenticated;
grant update (body) on public.posts to authenticated;
