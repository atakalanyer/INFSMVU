-- =====================================================================
--  EK 6 — 4 kurucu üye rozeti + gönderide en fazla 10 fotoğraf
--  Supabase > SQL Editor > New query > yapıştır > Run
--  Önce ek-1 ... ek-5 çalıştırılmış olmalı. Tekrar çalıştırmak güvenlidir.
--
--  Bu dosya ne yapar?
--   1) Aşağıdaki 4 e-posta sahibini "Kurucu Üye" yapar (hesabı varsa hemen, yoksa kayıt olduğu anda otomatik).
--   2) Kimse siteden kendini kurucu yapamaz; ekleme yalnızca SQL ile olur.
--   3) Bir gönderiye en fazla 10 fotoğraf eklenebilsin (Instagram gibi kaydırmalı).
-- =====================================================================

-- 1) Kurucu e-postaları (değiştirmek istersen yalnızca bu listeyi düzenle)
create or replace function public.founder_emails() returns text[]
language sql immutable set search_path = public as $$
  select array[
    'omerfaruk.gurur@stu.fsm.edu.tr',
    'salih.dinc@stu.fsm.edu.tr',
    'ata.kalanyer@stu.fsm.edu.tr',
    'enes.bacagikirik@stu.fsm.edu.tr'
  ]
$$;

-- 2) Hesabı zaten olanlar hemen kurucu olsun
insert into public.founders (user_id, title)
select p.id, 'Kurucu Üye'
from public.profiles p
where lower(p.email) = any (public.founder_emails())
on conflict (user_id) do nothing;

-- 3) Sonradan kayıt olan kurucular otomatik kurucu olsun
create or replace function public.trg_founder_auto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(new.email) = any (public.founder_emails()) then
    insert into public.founders (user_id, title) values (new.id, 'Kurucu Üye') on conflict (user_id) do nothing;
  end if;
  return null;
end $$;
revoke execute on function public.trg_founder_auto() from public, anon, authenticated;
drop trigger if exists founder_auto_trg on public.profiles;
create trigger founder_auto_trg after insert on public.profiles
  for each row execute function public.trg_founder_auto();

-- 4) Gönderide en fazla 10 fotoğraf
alter table public.posts drop constraint if exists posts_images_max;
alter table public.posts add constraint posts_images_max check (cardinality(image_paths) <= 10);
