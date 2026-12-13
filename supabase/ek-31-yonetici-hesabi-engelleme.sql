-- =====================================================================
--  ek-31 · Ortak yönetici hesabı (infsmvu@gmail.com) + kişi engelleme kaydı
--  Supabase > SQL Editor'da çalıştır. Tekrar çalıştırmak güvenlidir.
--  ÖNCE: Authentication > Users bölümünde infsmvu@gmail.com hesabı oluşturulmuş olmalı.
-- =====================================================================

-- 1) Gmail adresi, okul e-postası şartından muaf tutulur (profil eklenebilsin)
insert into public.app_settings (key, value) values ('kayit_ek_izinli', 'infsmvu@gmail.com')
on conflict (key) do update
  set value = case
    when position('infsmvu@gmail.com' in lower(coalesce(public.app_settings.value, ''))) > 0 then public.app_settings.value
    when coalesce(public.app_settings.value, '') = '' then 'infsmvu@gmail.com'
    else public.app_settings.value || ',infsmvu@gmail.com' end;

-- 2) Yönetici profili
insert into public.profiles (id, email, name, role, is_admin, headline)
select u.id, lower(u.email), 'FSMVÜ Yönetim', 'student', true, 'Site yönetimi'
from auth.users u where lower(u.email) = 'infsmvu@gmail.com'
on conflict (id) do update set is_admin = true, name = 'FSMVÜ Yönetim';

-- 3) Engellenen kişiler (yalnızca yönetici okur; yazma sunucu fonksiyonundan)
create table if not exists public.fsm_engelli (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  sebep      text,
  engelleyen uuid,
  created_at timestamptz not null default now()
);
alter table public.fsm_engelli enable row level security;
revoke all on public.fsm_engelli from anon, authenticated;
grant select on public.fsm_engelli to authenticated;
drop policy if exists fsm_engelli_select on public.fsm_engelli;
create policy fsm_engelli_select on public.fsm_engelli for select to authenticated using (public.is_admin());

-- Kontrol: yönetici hesabı hazır mı?
select id, email, name, is_admin from public.profiles where lower(email) = 'infsmvu@gmail.com';
