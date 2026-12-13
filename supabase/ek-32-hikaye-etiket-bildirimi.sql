-- =====================================================================
--  EK 32 — Hikâyede etiketlenen kişiye bildirim (onarım + sağlamlaştırma)
--  Supabase > SQL Editor > New query > yapıştır > Run. Tekrar çalıştırmak güvenlidir.
--  Bildirim gitmiyorsa tetikleyici eksik ya da eski kalmış olabilir; bu betik yeniden kurar.
-- =====================================================================
create or replace function public.stories_notify_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n text; u uuid; done uuid[] := '{}';
begin
  select coalesce(name, 'Biri') into n from public.profiles where id = new.author_id;
  for o in select * from jsonb_array_elements(coalesce(new.overlays, '[]'::jsonb)) loop
    if o->>'k' = 'mention' then
      begin
        u := (o->>'uid')::uuid;
        if u is not null and u <> new.author_id and not (u = any (done)) then
          done := done || u;
          perform public.notify(u, new.author_id, 'story_mention', n || ' seni hikâyesinde etiketledi',
                                coalesce(new.caption, ''), '/profil/' || new.author_id);
        end if;
      exception when others then
        null; -- bildirim üretilemese bile hikâye paylaşımı bozulmasın
      end;
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public.stories_notify_mentions() from public, anon, authenticated;

drop trigger if exists stories_notify_mentions_trg on public.stories;
create trigger stories_notify_mentions_trg after insert on public.stories
  for each row execute function public.stories_notify_mentions();

-- Kontrol: tetikleyici kurulu mu? (1 satır dönmeli)
select tgname, tgenabled from pg_trigger where tgname = 'stories_notify_mentions_trg' and not tgisinternal;
