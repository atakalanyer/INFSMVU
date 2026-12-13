-- =====================================================================
--  EK 9 — Hikâyede sürüklenen yazı, kişi etiketi, emoji ve filtre
--  Supabase > SQL Editor > New query > yapıştır > Run (önce ek-7 çalışmış olmalı).
--  Tekrar çalıştırmak güvenlidir.
-- =====================================================================
alter table public.stories add column if not exists overlays jsonb not null default '[]'::jsonb;
alter table public.stories add column if not exists filter text not null default 'none';

alter table public.stories drop constraint if exists stories_overlays_ok;
alter table public.stories add constraint stories_overlays_ok
  check (jsonb_typeof(overlays) = 'array' and jsonb_array_length(overlays) <= 12);
alter table public.stories drop constraint if exists stories_filter_ok;
alter table public.stories add constraint stories_filter_ok
  check (filter in ('none','bw','warm','cool','vivid','fade','dramatic'));

create or replace function public.stories_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; kind text; tx text; uid uuid;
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
    -- Sürüklenen öğeler: yalnızca bilinen türler, güvenli sınırlar, yazı filtresi
    for o in select * from jsonb_array_elements(new.overlays) loop
      if jsonb_typeof(o) <> 'object' then raise exception 'Geçersiz hikâye öğesi.'; end if;
      kind := o->>'k';
      if kind not in ('text','mention','emoji') then raise exception 'Geçersiz hikâye öğesi.'; end if;
      if jsonb_typeof(o->'x') <> 'number' or jsonb_typeof(o->'y') <> 'number'
         or (o->>'x')::numeric not between 0 and 100 or (o->>'y')::numeric not between 0 and 100 then
        raise exception 'Geçersiz öğe konumu.';
      end if;
      if kind = 'text' then
        tx := coalesce(o->>'text','');
        if length(btrim(tx)) < 1 or length(tx) > 120 then raise exception 'Hikâye yazısı 1–120 karakter olmalı.'; end if;
        if public.is_inappropriate(tx) then raise exception 'Hikâyendeki yazıda uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.'; end if;
      elsif kind = 'mention' then
        begin uid := (o->>'uid')::uuid; exception when others then raise exception 'Geçersiz etiket.'; end;
        if not exists (select 1 from public.profiles where id = uid) then raise exception 'Etiketlenen kişi bulunamadı.'; end if;
      else
        if length(coalesce(o->>'e','')) not between 1 and 16 then raise exception 'Geçersiz emoji.'; end if;
      end if;
    end loop;
    if (select count(*) from public.stories where author_id = auth.uid() and created_at > now() - interval '24 hours') >= 30 then
      raise exception 'Bir günde en fazla 30 hikâye paylaşabilirsin.';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.stories_guard() from public, anon, authenticated;

-- Etiketlenen kişiye bildirim
create or replace function public.stories_notify_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n text; uid uuid;
begin
  select coalesce(name, 'Biri') into n from public.profiles where id = new.author_id;
  for o in select * from jsonb_array_elements(new.overlays) loop
    if o->>'k' = 'mention' then
      uid := (o->>'uid')::uuid;
      perform public.notify(uid, new.author_id, 'story_mention', n || ' seni hikâyesinde etiketledi', coalesce(new.caption, ''), '/profil/' || new.author_id);
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public.stories_notify_mentions() from public, anon, authenticated;
drop trigger if exists stories_notify_mentions_trg on public.stories;
create trigger stories_notify_mentions_trg after insert on public.stories
  for each row execute function public.stories_notify_mentions();
