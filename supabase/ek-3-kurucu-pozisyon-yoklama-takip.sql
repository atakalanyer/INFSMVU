-- =====================================================================
--  EK 3 — Kurucu üyeler, kulüp pozisyonları, bildirim türleri (duyuru, hatırlatma, e-posta),
--         QR yoklama, takip sistemi, mesajda dosya/fotoğraf
--  Supabase > SQL Editor (Database sekmesi) > New query > yapıştır > Run
--  schema.sql, ek-1 ve ek-2 çalıştırıldıktan SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) KURUCU ÜYELER  (yalnızca SQL ile eklenir; kimse siteden kendini ekleyemez)
-- ---------------------------------------------------------------------
create table if not exists public.founders (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  title      text not null default 'Kurucu Üye',
  created_at timestamptz not null default now()
);
alter table public.founders enable row level security;
drop policy if exists founders_select on public.founders;
create policy founders_select on public.founders for select to authenticated using (true);

-- ---------------------------------------------------------------------
-- 2) E-POSTA BİLDİRİM TERCİHİ (satır yoksa = açık)
-- ---------------------------------------------------------------------
create table if not exists public.notification_prefs (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  email_on   boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;
drop policy if exists np_select on public.notification_prefs;
create policy np_select on public.notification_prefs for select to authenticated using (user_id = auth.uid());
drop policy if exists np_insert on public.notification_prefs;
create policy np_insert on public.notification_prefs for insert to authenticated with check (user_id = auth.uid());
drop policy if exists np_update on public.notification_prefs;
create policy np_update on public.notification_prefs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Günlük e-posta sayacı (Gmail günlük sınırını korumak için sunucu bakar)
create table if not exists public.email_log (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists email_log_idx on public.email_log (created_at desc);
alter table public.email_log enable row level security;   -- politika yok: yalnızca sunucu

-- Bildirim satırı eklenince e-posta fonksiyonunu çağırır (hata verirse bildirimi ASLA engellemez)
create or replace function public.email_after_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  if new.type not in ('club_join','club_result','application','application_result','contact','message') then
    return null;
  end if;
  if exists (select 1 from public.notification_prefs where user_id = new.user_id and not email_on) then return null; end if;
  select value into u from public.app_settings where key = 'email_url';
  select value into s from public.app_settings where key = 'push_secret';
  if u is null or u = '' or s is null or s = '' then return null; end if;
  begin
    execute 'select net.http_post(url := $1, headers := $2, body := $3)'
      using u,
            jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s),
            jsonb_build_object('user_id', new.user_id, 'type', new.type, 'title', new.title, 'body', new.body, 'link', new.link);
  exception when others then
    null;
  end;
  return null;
end $$;
drop trigger if exists email_after_notification_trg on public.notifications;
create trigger email_after_notification_trg after insert on public.notifications
  for each row execute function public.email_after_notification();

-- ---------------------------------------------------------------------
-- 3) KULÜP POZİSYON İLANLARI ("Sosyal medya sorumlusu aranıyor")
-- ---------------------------------------------------------------------
create table if not exists public.club_positions (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references public.clubs(id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 80),
  description text check (char_length(description) <= 600),
  is_open     boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists club_positions_club_idx on public.club_positions (club_id, is_open);
alter table public.club_positions enable row level security;
drop policy if exists cp_select on public.club_positions;
create policy cp_select on public.club_positions for select to authenticated using (true);
drop policy if exists cp_insert on public.club_positions;
create policy cp_insert on public.club_positions for insert to authenticated with check (public.is_club_owner(club_id));
drop policy if exists cp_update on public.club_positions;
create policy cp_update on public.club_positions for update to authenticated
  using (public.is_club_owner(club_id)) with check (public.is_club_owner(club_id));
drop policy if exists cp_delete on public.club_positions;
create policy cp_delete on public.club_positions for delete to authenticated using (public.is_club_owner(club_id));

alter table public.club_members add column if not exists position_id uuid references public.club_positions(id) on delete set null;
alter table public.club_members add column if not exists position_title text;

-- Üyelik başvurusu bildirimi: pozisyon varsa gösterir
create or replace function public.trg_notify_club_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.clubs%rowtype; n text;
begin
  select * into c from public.clubs where id = new.club_id;
  if tg_op = 'INSERT' then
    select name into n from public.profiles where id = new.user_id;
    perform public.notify(c.owner_id, new.user_id, 'club_join',
      n || ' kulübüne başvurdu' || coalesce(' (' || nullif(new.position_title, '') || ')', ''),
      coalesce(nullif(new.message, ''), c.name), '/kulup-paneli');
  elsif new.status <> old.status and new.status in ('approved','rejected') then
    perform public.notify(new.user_id, c.owner_id, 'club_result',
      case when new.status = 'approved' then c.name || ' üyeliğin onaylandı 🎉' else c.name || ' üyelik başvurun sonuçlandı' end,
      null, '/kulup/' || c.id);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- 4) KULÜP DUYURUSU -> ONAYLI ÜYELERE BİLDİRİM
-- ---------------------------------------------------------------------
create or replace function public.trg_notify_announcement() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.clubs%rowtype; m record;
begin
  select * into c from public.clubs where id = new.club_id;
  for m in select user_id from public.club_members where club_id = new.club_id and status = 'approved' loop
    perform public.notify(m.user_id, new.author_id, 'club_announcement', c.name || ': ' || new.title, new.body, '/kulup/' || c.id);
  end loop;
  return null;
end $$;
drop trigger if exists notify_announcement_trg on public.announcements;
create trigger notify_announcement_trg after insert on public.announcements
  for each row execute function public.trg_notify_announcement();

-- ---------------------------------------------------------------------
-- 5) ETKİNLİK HATIRLATMASI (24 saat ve 1 saat önce) — pg_cron her 10 dakikada çağırır
-- ---------------------------------------------------------------------
create table if not exists public.event_reminders_sent (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  kind     text not null,
  primary key (event_id, user_id, kind)
);
alter table public.event_reminders_sent enable row level security;   -- politika yok

create or replace function public.send_event_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; kind text; sent integer := 0; ins integer;
begin
  for r in
    select e.id as event_id, e.title, e.campus, e.location, e.time_start, g.user_id,
           ((e.event_date::text || ' ' || case when e.time_start ~ '^[0-2]?[0-9]:[0-5][0-9]$' then e.time_start else '09:00' end)::timestamp
             at time zone 'Europe/Istanbul') as starts_at
    from public.events e
    join public.event_registrations g on g.event_id = e.id
    where e.event_date between (now() at time zone 'Europe/Istanbul')::date
                           and ((now() at time zone 'Europe/Istanbul')::date + 2)
  loop
    kind := null;
    if r.starts_at between now() + interval '23 hours' and now() + interval '25 hours' then kind := '24h';
    elsif r.starts_at between now() + interval '40 minutes' and now() + interval '80 minutes' then kind := '1h';
    end if;
    continue when kind is null;
    insert into public.event_reminders_sent (event_id, user_id, kind) values (r.event_id, r.user_id, kind)
      on conflict do nothing;
    get diagnostics ins = row_count;
    if ins = 1 then
      perform public.notify(r.user_id, null, 'event_reminder',
        case when kind = '24h' then 'Yarın: ' else '1 saat sonra: ' end || r.title,
        concat_ws(' · ', nullif(r.time_start, ''), nullif(r.campus, ''), nullif(r.location, '')), '/etkinlikler');
      sent := sent + 1;
    end if;
  end loop;
  return sent;
end $$;

do $$
begin
  perform cron.schedule('etkinlik-hatirlatma', '*/10 * * * *', 'select public.send_event_reminders()');
exception when others then
  raise notice 'pg_cron etkinleştirilmemiş: Database > Extensions > pg_cron açıp bu bloğu tekrar çalıştırın.';
end $$;

-- ---------------------------------------------------------------------
-- 6) QR YOKLAMA
-- ---------------------------------------------------------------------
create table if not exists public.event_checkin_codes (
  event_id uuid primary key references public.events(id) on delete cascade,
  code     text not null
);
alter table public.event_checkin_codes enable row level security;
drop policy if exists ecc_owner on public.event_checkin_codes;
create policy ecc_owner on public.event_checkin_codes for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()));

create or replace function public.trg_event_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.event_checkin_codes (event_id, code)
  values (new.id, substr(md5(random()::text || clock_timestamp()::text || new.id::text), 1, 12))
  on conflict do nothing;
  return null;
end $$;
drop trigger if exists event_code_trg on public.events;
create trigger event_code_trg after insert on public.events
  for each row execute function public.trg_event_code();
insert into public.event_checkin_codes (event_id, code)
  select id, substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 12) from public.events
  on conflict do nothing;

create table if not exists public.event_checkins (
  event_id   uuid not null references public.events(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_checkins_user_idx on public.event_checkins (user_id);
alter table public.event_checkins enable row level security;
drop policy if exists eck_select on public.event_checkins;
create policy eck_select on public.event_checkins for select to authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()));

create or replace function public.event_checkin(p_event uuid, p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; ok boolean;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into e from public.events where id = p_event;
  if not found then raise exception 'Etkinlik bulunamadı.'; end if;
  select exists (select 1 from public.event_checkin_codes where event_id = p_event and code = p_code) into ok;
  if not ok then raise exception 'Yoklama kodu geçersiz.'; end if;
  if e.event_date <> (now() at time zone 'Europe/Istanbul')::date then
    raise exception 'Yoklama yalnızca etkinlik günü alınabilir.';
  end if;
  insert into public.event_checkins (event_id, user_id) values (p_event, auth.uid()) on conflict do nothing;
  return json_build_object('title', e.title, 'date', e.event_date, 'campus', e.campus);
end $$;
grant execute on function public.event_checkin(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 7) TAKİP SİSTEMİ
-- ---------------------------------------------------------------------
create table if not exists public.follows (
  follower_id  uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_following_idx on public.follows (following_id);
alter table public.follows enable row level security;
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows for select to authenticated using (true);
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated with check (follower_id = auth.uid());
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows for delete to authenticated using (follower_id = auth.uid());

create or replace function public.trg_notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select name into n from public.profiles where id = new.follower_id;
  if not exists (select 1 from public.notifications
                  where user_id = new.following_id and actor_id = new.follower_id and type = 'follow'
                    and created_at > now() - interval '1 day') then
    perform public.notify(new.following_id, new.follower_id, 'follow', n || ' seni takip etmeye başladı', null, '/profil/' || new.follower_id);
  end if;
  return null;
end $$;
drop trigger if exists notify_follow_trg on public.follows;
create trigger notify_follow_trg after insert on public.follows
  for each row execute function public.trg_notify_follow();

-- ---------------------------------------------------------------------
-- 8) MESAJDA DOSYA / FOTOĞRAF
-- ---------------------------------------------------------------------
alter table public.messages add column if not exists attachment_path text;
alter table public.messages add column if not exists attachment_name text;
alter table public.messages add column if not exists attachment_type text;

create or replace function public.is_conv_member(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations where id = c and auth.uid() in (user_a, user_b));
$$;
grant execute on function public.is_conv_member(uuid) to authenticated;

-- Klasör adı (konuşma kimliği) geçersizse hata vermek yerine false döner
create or replace function public.is_conv_member_txt(t text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return public.is_conv_member(cast(t as uuid));
exception when others then
  return false;
end $$;
grant execute on function public.is_conv_member_txt(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('msgfiles', 'msgfiles', false, 5242880,
   cast('{image/jpeg,image/png,image/webp,application/pdf}' as text array))
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "msg_write" on storage.objects;
create policy "msg_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'msgfiles' and public.is_conv_member_txt(split_part(name, '/', 1)));
drop policy if exists "msg_read" on storage.objects;
create policy "msg_read" on storage.objects for select to authenticated
  using (bucket_id = 'msgfiles' and public.is_conv_member_txt(split_part(name, '/', 1)));

-- ---------------------------------------------------------------------
-- 9) CANLI GÜNCELLEME (takip ve bildirimler zaten dinleniyor)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.club_positions; exception when duplicate_object then null; end;
  end if;
end $$;
