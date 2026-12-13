-- =====================================================================
--  EK 2 — Bildirimler (mesaj + push), yönetim paneli, ekip sohbeti, vitrin, giriş kayıtları
--  Supabase > SQL Editor (Database sekmesi) > New query > yapıştır > Run
--  schema.sql ve ek-1 çalıştırıldıktan SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) YÖNETİCİ ALANI
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists is_admin boolean not null default false;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
grant execute on function public.is_admin() to authenticated;

-- Rol / e-posta / yönetici alanı kullanıcı tarafından değiştirilemez
create or replace function public.profiles_guard() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    if new.id <> old.id or new.role <> old.role or new.email <> old.email or new.is_admin <> old.is_admin then
      raise exception 'Rol, e-posta ve yönetici alanı değiştirilemez.';
    end if;
  end if;
  return new;
end $$;

-- Kulüp "onaylı" işaretini yalnızca yönetici değiştirebilir
create or replace function public.clubs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if not exists (select 1 from public.profiles where id = auth.uid() and role = 'club_rep') then
      raise exception 'Yalnızca kulüp temsilcileri kulüp oluşturabilir.';
    end if;
    if tg_op = 'UPDATE' and (new.verified <> old.verified or new.owner_id <> old.owner_id) then
      raise exception 'Bu alan değiştirilemez.';
    end if;
    if tg_op = 'INSERT' then new.verified := false; end if;
  end if;
  return new;
end $$;

-- Geri bildirim onayı: yönetici onaylayabilir
create or replace function public.site_feedback_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and tg_op = 'INSERT' then
    new.approved := false;
    if exists (select 1 from public.site_feedback
                where user_id = auth.uid() and created_at > now() - interval '10 minutes') then
      raise exception 'Çok sık gönderiyorsun. Lütfen birkaç dakika sonra tekrar dene.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists site_feedback_guard_trg on public.site_feedback;
create trigger site_feedback_guard_trg before insert on public.site_feedback
  for each row execute function public.site_feedback_guard();

-- Şikâyetlere "çözüldü" bilgisi
alter table public.reports add column if not exists resolved_at timestamptz;
alter table public.reports add column if not exists resolved_by uuid references public.profiles(id) on delete set null;

-- Yönetici yetkileri (RLS politikaları)
drop policy if exists adm_reports_select on public.reports;
create policy adm_reports_select on public.reports for select to authenticated using (public.is_admin());
drop policy if exists adm_reports_update on public.reports;
create policy adm_reports_update on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists adm_reports_delete on public.reports;
create policy adm_reports_delete on public.reports for delete to authenticated using (public.is_admin());

drop policy if exists adm_clubs_update on public.clubs;
create policy adm_clubs_update on public.clubs for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists adm_clubs_delete on public.clubs;
create policy adm_clubs_delete on public.clubs for delete to authenticated using (public.is_admin());

drop policy if exists adm_projects_update on public.projects;
create policy adm_projects_update on public.projects for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists adm_projects_delete on public.projects;
create policy adm_projects_delete on public.projects for delete to authenticated using (public.is_admin());

drop policy if exists adm_comments_delete on public.project_comments;
create policy adm_comments_delete on public.project_comments for delete to authenticated using (public.is_admin());
drop policy if exists adm_ann_delete on public.announcements;
create policy adm_ann_delete on public.announcements for delete to authenticated using (public.is_admin());
drop policy if exists adm_events_delete on public.events;
create policy adm_events_delete on public.events for delete to authenticated using (public.is_admin());

drop policy if exists adm_feedback_select on public.site_feedback;
create policy adm_feedback_select on public.site_feedback for select to authenticated using (public.is_admin());
drop policy if exists adm_feedback_update on public.site_feedback;
create policy adm_feedback_update on public.site_feedback for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists adm_feedback_delete on public.site_feedback;
create policy adm_feedback_delete on public.site_feedback for delete to authenticated using (public.is_admin());

-- Proje kartında "öne çıkan" işareti (yalnızca yönetici) ve sayaç koruması
alter table public.projects add column if not exists featured boolean not null default false;
create or replace function public.projects_guard() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and pg_trigger_depth() = 1 and tg_op = 'UPDATE' and not public.is_admin()
     and (new.like_count <> old.like_count or new.comment_count <> old.comment_count
          or new.owner_id <> old.owner_id or new.featured <> old.featured) then
    raise exception 'Bu alan değiştirilemez.';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 2) GİRİŞ KAYITLARI (yalnızca sunucu yazar, yalnızca yönetici okur)
-- ---------------------------------------------------------------------
create table if not exists public.giris_kayitlari (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles(id) on delete cascade,
  email      text,
  created_at timestamptz not null default now(),
  user_agent text
);
create index if not exists giris_kayitlari_idx on public.giris_kayitlari (created_at desc);
alter table public.giris_kayitlari enable row level security;
drop policy if exists gk_select on public.giris_kayitlari;
create policy gk_select on public.giris_kayitlari for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- 3) YÖNETİM ÖZETİ (yalnızca yönetici çağırabilir)
-- ---------------------------------------------------------------------
create or replace function public.admin_stats() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Yetkisiz.'; end if;
  return json_build_object(
    'users', (select count(*) from public.profiles),
    'students', (select count(*) from public.profiles where role = 'student'),
    'club_reps', (select count(*) from public.profiles where role = 'club_rep'),
    'projects', (select count(*) from public.projects),
    'clubs', (select count(*) from public.clubs),
    'clubs_unverified', (select count(*) from public.clubs where not verified),
    'events', (select count(*) from public.events),
    'messages', (select count(*) from public.messages),
    'comments', (select count(*) from public.project_comments),
    'feedback', (select count(*) from public.site_feedback),
    'feedback_pending', (select count(*) from public.site_feedback where allow_public and not approved),
    'reports_open', (select count(*) from public.reports where resolved_at is null),
    'logins_7d', (select count(*) from public.giris_kayitlari where created_at > now() - interval '7 days'),
    'signups', (select coalesce(json_agg(json_build_object('day', d::date, 'n',
                  (select count(*) from public.profiles p where p.created_at::date = d::date)) order by d), '[]'::json)
                from generate_series(now() - interval '13 days', now(), interval '1 day') d)
  );
end $$;
grant execute on function public.admin_stats() to authenticated;

-- ---------------------------------------------------------------------
-- 4) BİLDİRİM AYARLARI + WEB PUSH ABONELİKLERİ
-- ---------------------------------------------------------------------
create table if not exists public.app_settings (
  key   text primary key,
  value text
);
alter table public.app_settings enable row level security;   -- politika yok: yalnızca sunucu/SQL erişir

create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subs_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists ps_own_select on public.push_subscriptions;
create policy ps_own_select on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
drop policy if exists ps_own_insert on public.push_subscriptions;
create policy ps_own_insert on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
drop policy if exists ps_own_update on public.push_subscriptions;
create policy ps_own_update on public.push_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists ps_own_delete on public.push_subscriptions;
create policy ps_own_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- Bildirim satırı eklenince (varsa) push gönderen Netlify fonksiyonunu çağırır.
-- Hata verirse bildirim eklemeyi ASLA engellemez.
create or replace function public.push_after_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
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
drop trigger if exists push_after_notification_trg on public.notifications;
create trigger push_after_notification_trg after insert on public.notifications
  for each row execute function public.push_after_notification();

-- ---------------------------------------------------------------------
-- 5) MESAJ BİLDİRİMİ ("X sana mesaj gönderdi") — aynı kişiden 10 dk içinde tekrar bildirim üretmez
-- ---------------------------------------------------------------------
create or replace function public.trg_notify_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.conversations%rowtype; target uuid; n text;
begin
  select * into c from public.conversations where id = new.conversation_id;
  target := case when c.user_a = new.sender_id then c.user_b else c.user_a end;
  if exists (select 1 from public.notifications
              where user_id = target and actor_id = new.sender_id and type = 'message'
                and read_at is null and created_at > now() - interval '10 minutes') then
    return null;
  end if;
  select name into n from public.profiles where id = new.sender_id;
  perform public.notify(target, new.sender_id, 'message', n || ' sana mesaj gönderdi', new.body, '/mesajlar/' || new.sender_id);
  return null;
end $$;
drop trigger if exists notify_message_trg on public.messages;
create trigger notify_message_trg after insert on public.messages
  for each row execute function public.trg_notify_message();

-- ---------------------------------------------------------------------
-- 6) EKİP SOHBETİ (proje ekibinin grup sohbeti)
-- ---------------------------------------------------------------------
create or replace function public.is_team_member(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.project_team where project_id = p and user_id = auth.uid());
$$;
grant execute on function public.is_team_member(uuid) to authenticated;

create table if not exists public.project_chat_messages (
  id         bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists pcm_proj_idx on public.project_chat_messages (project_id, id desc);
alter table public.project_chat_messages enable row level security;
drop policy if exists pcm_select on public.project_chat_messages;
create policy pcm_select on public.project_chat_messages for select to authenticated
  using (public.is_team_member(project_id));
drop policy if exists pcm_insert on public.project_chat_messages;
create policy pcm_insert on public.project_chat_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_team_member(project_id));
drop policy if exists pcm_delete on public.project_chat_messages;
create policy pcm_delete on public.project_chat_messages for delete to authenticated
  using (user_id = auth.uid());

create or replace function public.trg_notify_team_chat() returns trigger
language plpgsql security definer set search_path = public as $$
declare t record; n text; ptitle text; lnk text;
begin
  select name into n from public.profiles where id = new.user_id;
  select title into ptitle from public.projects where id = new.project_id;
  lnk := '/proje/' || new.project_id || '?sohbet=1';
  for t in select user_id from public.project_team where project_id = new.project_id and user_id <> new.user_id loop
    if not exists (select 1 from public.notifications
                    where user_id = t.user_id and type = 'team_chat' and link = lnk
                      and read_at is null and created_at > now() - interval '10 minutes') then
      perform public.notify(t.user_id, new.user_id, 'team_chat', n || ' ekip sohbetine yazdı', ptitle || ': ' || new.body, lnk);
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists notify_team_chat_trg on public.project_chat_messages;
create trigger notify_team_chat_trg after insert on public.project_chat_messages
  for each row execute function public.trg_notify_team_chat();

-- ---------------------------------------------------------------------
-- 7) VİTRİN: HAFTANIN PROJESİ
--    Öncelik: yöneticinin "öne çıkardığı" proje; yoksa son 7 günde en çok beğeni alan; yoksa en çok beğenilen.
-- ---------------------------------------------------------------------
create or replace function public.weekly_project_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select id from public.projects where featured order by created_at desc limit 1),
    (select l.project_id from public.project_likes l
       where l.created_at > now() - interval '7 days'
       group by l.project_id order by count(*) desc, max(l.created_at) desc limit 1),
    (select id from public.projects order by like_count desc, created_at desc limit 1)
  );
$$;
grant execute on function public.weekly_project_id() to authenticated;

-- ---------------------------------------------------------------------
-- 8) CANLI GÜNCELLEME
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.project_chat_messages; exception when duplicate_object then null; end;
  end if;
end $$;
