-- =====================================================================
--  FSMVÜ Proje Ağı — Supabase şeması (tek seferde çalıştırılır)
--  Supabase paneli > SQL Editor > New query > bu dosyanın tamamını yapıştır > Run
--  Tekrar çalıştırmak güvenlidir (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) PROFİLLER
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null unique,
  name        text not null check (char_length(name) between 2 and 80),
  role        text not null default 'student' check (role in ('student','club_rep','academic')),
  faculty     text,
  department  text,
  year        text,
  headline    text check (char_length(headline) <= 140),
  bio         text check (char_length(bio) <= 1200),
  avatar_url  text,
  cover_url   text,
  skills      text array not null default '{}',
  interests   text array not null default '{}',
  github      text,
  linkedin    text,
  phone       text check (phone is null or char_length(phone) <= 20),
  created_at  timestamptz not null default now()
);
create index if not exists profiles_name_idx on public.profiles (lower(name));
create index if not exists profiles_role_idx on public.profiles (role);

-- Rol / e-posta yalnızca sunucu (service role) tarafından değiştirilebilir.
create or replace function public.profiles_guard() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    if new.id <> old.id or new.role <> old.role or new.email <> old.email then
      raise exception 'Rol ve e-posta değiştirilemez.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_trg on public.profiles;
create trigger profiles_guard_trg before update on public.profiles
  for each row execute function public.profiles_guard();

-- ---------------------------------------------------------------------
-- 2) KULÜPLER
-- ---------------------------------------------------------------------
create table if not exists public.clubs (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null unique references public.profiles(id) on delete cascade,
  name          text not null unique check (char_length(name) between 3 and 80),
  tagline       text check (char_length(tagline) <= 140),
  description   text check (char_length(description) <= 3000),
  category      text,
  logo_url      text,
  cover_url     text,
  instagram     text,
  website       text,
  contact_email text,
  verified      boolean not null default false,
  created_at    timestamptz not null default now()
);

create table if not exists public.club_members (
  club_id    uuid not null references public.clubs(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  message    text check (char_length(message) <= 600),
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index if not exists club_members_user_idx on public.club_members (user_id);

create or replace function public.is_club_owner(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.clubs where id = c and owner_id = auth.uid());
$$;

-- Sadece kulüp temsilcisi kulüp açabilir
create or replace function public.clubs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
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
drop trigger if exists clubs_guard_trg on public.clubs;
create trigger clubs_guard_trg before insert or update on public.clubs
  for each row execute function public.clubs_guard();

create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  club_id    uuid not null references public.clubs(id) on delete cascade,
  author_id  uuid not null references public.profiles(id) on delete cascade,
  title      text not null check (char_length(title) between 3 and 140),
  body       text not null check (char_length(body) between 5 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists announcements_created_idx on public.announcements (created_at desc);

-- ---------------------------------------------------------------------
-- 3) ETKİNLİKLER
-- ---------------------------------------------------------------------
create table if not exists public.events (
  id               uuid primary key default gen_random_uuid(),
  club_id          uuid not null references public.clubs(id) on delete cascade,
  owner_id         uuid not null references public.profiles(id) on delete cascade,
  title            text not null check (char_length(title) between 3 and 160),
  category         text,
  campus           text,
  location         text,
  event_date       date not null,
  time_start       text,
  time_end         text,
  spots            integer not null default 0 check (spots >= 0),
  description      text check (char_length(description) <= 5000),
  image_url        text,
  registered_count integer not null default 0,
  created_at       timestamptz not null default now()
);
create index if not exists events_date_idx on public.events (event_date);

create table if not exists public.event_registrations (
  event_id   uuid not null references public.events(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_reg_user_idx on public.event_registrations (user_id);

create or replace function public.event_reg_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into e from public.events where id = new.event_id for update;
    if e.spots > 0 and e.registered_count >= e.spots then
      raise exception 'Bu etkinliğin kontenjanı doldu.';
    end if;
    update public.events set registered_count = registered_count + 1 where id = new.event_id;
    return new;
  else
    update public.events set registered_count = greatest(registered_count - 1, 0) where id = old.event_id;
    return old;
  end if;
end $$;
drop trigger if exists event_reg_guard_trg on public.event_registrations;
create trigger event_reg_guard_trg before insert or delete on public.event_registrations
  for each row execute function public.event_reg_guard();

-- registered_count istemciden değiştirilemez
create or replace function public.events_guard() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and tg_op = 'UPDATE' and new.registered_count <> old.registered_count
     and pg_trigger_depth() = 1 then
    raise exception 'Katılımcı sayısı değiştirilemez.';
  end if;
  return new;
end $$;
drop trigger if exists events_guard_trg on public.events;
create trigger events_guard_trg before update on public.events
  for each row execute function public.events_guard();

-- ---------------------------------------------------------------------
-- 4) PROJELER
-- ---------------------------------------------------------------------
create table if not exists public.projects (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  title         text not null check (char_length(title) between 5 and 160),
  summary       text not null check (char_length(summary) <= 500),
  description   text not null check (char_length(description) <= 6000),
  goal          text check (char_length(goal) <= 800),
  type          text not null,
  status        text not null default 'Takım Arıyor',
  department    text,
  image_url     text,
  accent        text array not null default '{}',
  tags          text array not null default '{}',
  technologies  text array not null default '{}',
  looking_for   jsonb not null default '[]'::jsonb,
  deliverables  text array not null default '{}',
  like_count    integer not null default 0,
  comment_count integer not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists projects_created_idx on public.projects (created_at desc);
create index if not exists projects_owner_idx on public.projects (owner_id);

create table if not exists public.project_team (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role       text,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table if not exists public.project_likes (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create table if not exists public.project_saves (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index if not exists project_likes_user_idx on public.project_likes (user_id);
create index if not exists project_saves_user_idx on public.project_saves (user_id);

create table if not exists public.project_comments (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists project_comments_proj_idx on public.project_comments (project_id, created_at);

create or replace function public.project_counters() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'project_likes' then
    if tg_op = 'INSERT' then
      update public.projects set like_count = like_count + 1 where id = new.project_id;
    else
      update public.projects set like_count = greatest(like_count - 1, 0) where id = old.project_id;
    end if;
  elsif tg_table_name = 'project_comments' then
    if tg_op = 'INSERT' then
      update public.projects set comment_count = comment_count + 1 where id = new.project_id;
    else
      update public.projects set comment_count = greatest(comment_count - 1, 0) where id = old.project_id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists project_likes_cnt on public.project_likes;
create trigger project_likes_cnt after insert or delete on public.project_likes
  for each row execute function public.project_counters();
drop trigger if exists project_comments_cnt on public.project_comments;
create trigger project_comments_cnt after insert or delete on public.project_comments
  for each row execute function public.project_counters();

create or replace function public.projects_guard() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and pg_trigger_depth() = 1 and tg_op = 'UPDATE'
     and (new.like_count <> old.like_count or new.comment_count <> old.comment_count or new.owner_id <> old.owner_id) then
    raise exception 'Bu alan değiştirilemez.';
  end if;
  return new;
end $$;
drop trigger if exists projects_guard_trg on public.projects;
create trigger projects_guard_trg before update on public.projects
  for each row execute function public.projects_guard();

-- Proje sahibi otomatik olarak ekibe eklenir
create or replace function public.project_owner_team() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.project_team (project_id, user_id, role)
  values (new.id, new.owner_id, 'Proje Sahibi') on conflict do nothing;
  return new;
end $$;
drop trigger if exists project_owner_team_trg on public.projects;
create trigger project_owner_team_trg after insert on public.projects
  for each row execute function public.project_owner_team();

-- ---------------------------------------------------------------------
-- 5) BAŞVURULAR (takıma katıl / iletişim) — CV yolu dahil
-- ---------------------------------------------------------------------
create table if not exists public.project_applications (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  kind         text not null default 'join' check (kind in ('join','contact')),
  role         text,
  message      text not null check (char_length(message) between 10 and 1200),
  cv_path      text,
  status       text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at   timestamptz not null default now()
);
create index if not exists applications_project_idx on public.project_applications (project_id, created_at desc);
create index if not exists applications_applicant_idx on public.project_applications (applicant_id);

create or replace function public.application_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if tg_op = 'INSERT' then
    select owner_id into owner from public.projects where id = new.project_id;
    if owner = new.applicant_id then raise exception 'Kendi projenize başvuramazsınız.'; end if;
    if new.cv_path is not null and split_part(new.cv_path, '/', 1) <> new.applicant_id::text then
      raise exception 'Geçersiz CV yolu.';
    end if;
    new.status := 'pending';
    return new;
  else
    if auth.uid() is not null and (new.message <> old.message or new.cv_path is distinct from old.cv_path
       or new.applicant_id <> old.applicant_id or new.project_id <> old.project_id) then
      raise exception 'Başvuru içeriği değiştirilemez.';
    end if;
    if new.status = 'accepted' and old.status <> 'accepted' and new.kind = 'join' then
      insert into public.project_team (project_id, user_id, role)
      values (new.project_id, new.applicant_id, coalesce(nullif(new.role, ''), 'Takım Üyesi'))
      on conflict do nothing;
    end if;
    return new;
  end if;
end $$;
drop trigger if exists application_guard_trg on public.project_applications;
create trigger application_guard_trg before insert or update on public.project_applications
  for each row execute function public.application_guard();

-- Aynı projeye birden fazla "takıma katıl" başvurusu olmasın
create unique index if not exists applications_one_join
  on public.project_applications (project_id, applicant_id) where kind = 'join';

-- ---------------------------------------------------------------------
-- 6) MESAJLAŞMA
-- ---------------------------------------------------------------------
create table if not exists public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  user_a               uuid not null references public.profiles(id) on delete cascade,
  user_b               uuid not null references public.profiles(id) on delete cascade,
  last_message_at      timestamptz not null default now(),
  last_message_preview text,
  last_sender_id       uuid,
  created_at           timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index if not exists conv_a_idx on public.conversations (user_a, last_message_at desc);
create index if not exists conv_b_idx on public.conversations (user_b, last_message_at desc);

create table if not exists public.messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  body            text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at      timestamptz not null default now(),
  read_at         timestamptz
);
create index if not exists messages_conv_idx on public.messages (conversation_id, id desc);
create index if not exists messages_unread_idx on public.messages (conversation_id) where read_at is null;

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create or replace function public.in_conversation(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations
                 where id = c and (user_a = auth.uid() or user_b = auth.uid()));
$$;

create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_blocks
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

create or replace function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.conversations
     set last_message_at = new.created_at,
         last_message_preview = left(new.body, 120),
         last_sender_id = new.sender_id
   where id = new.conversation_id;
  return new;
end $$;
drop trigger if exists messages_after_insert_trg on public.messages;
create trigger messages_after_insert_trg after insert on public.messages
  for each row execute function public.messages_after_insert();

-- Engelli kullanıcılar arasında mesaj atılamaz
create or replace function public.messages_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.conversations%rowtype;
begin
  select * into c from public.conversations where id = new.conversation_id;
  if auth.uid() is not null and public.is_blocked_between(c.user_a, c.user_b) then
    raise exception 'Bu kullanıcıyla mesajlaşamazsınız.';
  end if;
  return new;
end $$;
drop trigger if exists messages_guard_trg on public.messages;
create trigger messages_guard_trg before insert on public.messages
  for each row execute function public.messages_guard();

-- Sohbet aç / getir
create or replace function public.start_conversation(other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); a uuid; b uuid; cid uuid;
begin
  if me is null then raise exception 'Giriş gerekli.'; end if;
  if other = me then raise exception 'Kendinize mesaj gönderemezsiniz.'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'Kullanıcı bulunamadı.'; end if;
  if public.is_blocked_between(me, other) then raise exception 'Bu kullanıcıyla mesajlaşamazsınız.'; end if;
  a := least(me, other); b := greatest(me, other);
  select id into cid from public.conversations where user_a = a and user_b = b;
  if cid is null then
    insert into public.conversations (user_a, user_b) values (a, b)
    on conflict (user_a, user_b) do nothing;
    select id into cid from public.conversations where user_a = a and user_b = b;
  end if;
  return cid;
end $$;

-- Sohbetteki karşı tarafın mesajlarını okundu yap
create or replace function public.mark_read(conv uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.in_conversation(conv) then return; end if;
  update public.messages set read_at = now()
   where conversation_id = conv and sender_id <> auth.uid() and read_at is null;
end $$;

-- Gelen kutusu: sohbetler + karşı taraf + okunmamış sayısı
create or replace function public.inbox()
returns table (
  conversation_id uuid, other_id uuid, other_name text, other_avatar text, other_role text,
  last_message_at timestamptz, last_message_preview text, last_sender_id uuid, unread bigint
) language sql stable security definer set search_path = public as $$
  select c.id,
         p.id, p.name, p.avatar_url, p.role,
         c.last_message_at, c.last_message_preview, c.last_sender_id,
         (select count(*) from public.messages m
           where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.read_at is null)
    from public.conversations c
    join public.profiles p on p.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
   where (c.user_a = auth.uid() or c.user_b = auth.uid())
     and c.last_message_preview is not null
   order by c.last_message_at desc;
$$;

create or replace function public.unread_total() returns bigint
language sql stable security definer set search_path = public as $$
  select count(*) from public.messages m
    join public.conversations c on c.id = m.conversation_id
   where (c.user_a = auth.uid() or c.user_b = auth.uid())
     and m.sender_id <> auth.uid() and m.read_at is null;
$$;

-- ---------------------------------------------------------------------
-- 7) BİLDİRİMLER (tetikleyicilerle otomatik üretilir)
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  actor_id   uuid references public.profiles(id) on delete set null,
  type       text not null,
  title      text not null,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create or replace function public.notify(target uuid, actor uuid, ntype text, ntitle text, nbody text, nlink text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if target is null or target = actor then return; end if;
  insert into public.notifications (user_id, actor_id, type, title, body, link)
  values (target, actor, ntype, ntitle, left(nbody, 160), nlink);
end $$;

create or replace function public.trg_notify_like() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.projects%rowtype; n text;
begin
  select * into p from public.projects where id = new.project_id;
  select name into n from public.profiles where id = new.user_id;
  perform public.notify(p.owner_id, new.user_id, 'like', n || ' projeni beğendi', p.title, '/proje/' || p.id);
  return null;
end $$;
drop trigger if exists notify_like_trg on public.project_likes;
create trigger notify_like_trg after insert on public.project_likes
  for each row execute function public.trg_notify_like();

create or replace function public.trg_notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.projects%rowtype; n text;
begin
  select * into p from public.projects where id = new.project_id;
  select name into n from public.profiles where id = new.user_id;
  perform public.notify(p.owner_id, new.user_id, 'comment', n || ' projene yorum yaptı', new.body, '/proje/' || p.id);
  return null;
end $$;
drop trigger if exists notify_comment_trg on public.project_comments;
create trigger notify_comment_trg after insert on public.project_comments
  for each row execute function public.trg_notify_comment();

create or replace function public.trg_notify_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.projects%rowtype; n text;
begin
  select * into p from public.projects where id = new.project_id;
  select name into n from public.profiles where id = new.applicant_id;
  perform public.notify(p.owner_id, new.applicant_id,
    case when new.kind = 'join' then 'application' else 'contact' end,
    n || case when new.kind = 'join' then ' takımına başvurdu' else ' sana mesaj gönderdi' end,
    p.title || ': ' || new.message, '/proje/' || p.id);
  return null;
end $$;
drop trigger if exists notify_application_trg on public.project_applications;
create trigger notify_application_trg after insert on public.project_applications
  for each row execute function public.trg_notify_application();

create or replace function public.trg_notify_application_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.projects%rowtype;
begin
  if new.status <> old.status and new.status in ('accepted','rejected') then
    select * into p from public.projects where id = new.project_id;
    perform public.notify(new.applicant_id, p.owner_id,
      'application_result',
      case when new.status = 'accepted' then 'Başvurun kabul edildi 🎉' else 'Başvurun değerlendirildi' end,
      p.title, '/proje/' || p.id);
  end if;
  return null;
end $$;
drop trigger if exists notify_application_status_trg on public.project_applications;
create trigger notify_application_status_trg after update on public.project_applications
  for each row execute function public.trg_notify_application_status();

create or replace function public.trg_notify_club_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.clubs%rowtype; n text;
begin
  select * into c from public.clubs where id = new.club_id;
  if tg_op = 'INSERT' then
    select name into n from public.profiles where id = new.user_id;
    perform public.notify(c.owner_id, new.user_id, 'club_join', n || ' kulübüne üyelik başvurusu yaptı', c.name, '/kulup-paneli');
  elsif new.status <> old.status and new.status in ('approved','rejected') then
    perform public.notify(new.user_id, c.owner_id, 'club_result',
      case when new.status = 'approved' then c.name || ' üyeliğin onaylandı 🎉' else c.name || ' üyelik başvurun sonuçlandı' end,
      null, '/kulup/' || c.id);
  end if;
  return null;
end $$;
drop trigger if exists notify_club_member_trg on public.club_members;
create trigger notify_club_member_trg after insert or update on public.club_members
  for each row execute function public.trg_notify_club_member();

-- ---------------------------------------------------------------------
-- 8) ŞİKÂYET (moderasyon)
-- ---------------------------------------------------------------------
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('project','comment','user','message','event','announcement')),
  target_id   text not null,
  reason      text not null check (char_length(reason) between 3 and 500),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 9) HERKESE AÇIK İSTATİSTİKLER (giriş ekranı için, kişisel veri yok)
-- ---------------------------------------------------------------------
create or replace function public.public_stats() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'students',   (select count(*) from public.profiles where role in ('student','club_rep')),
    'academics',  (select count(*) from public.profiles where role = 'academic'),
    'members',    (select count(*) from public.profiles),
    'projects',   (select count(*) from public.projects),
    'recruiting', (select count(*) from public.projects where status = 'Takım Arıyor'),
    'clubs',      (select count(*) from public.clubs),
    'events',     (select count(*) from public.events),
    'upcoming',   (select count(*) from public.events where event_date >= current_date),
    'participants', (select count(*) from public.event_registrations),
    'campuses',   (select count(distinct campus) from public.events where campus is not null and campus <> '')
  );
$$;
grant execute on function public.public_stats() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 10) SATIR DÜZEYİ GÜVENLİK (RLS)
-- ---------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.clubs                enable row level security;
alter table public.club_members         enable row level security;
alter table public.announcements        enable row level security;
alter table public.events               enable row level security;
alter table public.event_registrations  enable row level security;
alter table public.projects             enable row level security;
alter table public.project_team         enable row level security;
alter table public.project_likes        enable row level security;
alter table public.project_saves        enable row level security;
alter table public.project_comments     enable row level security;
alter table public.project_applications enable row level security;
alter table public.conversations        enable row level security;
alter table public.messages             enable row level security;
alter table public.user_blocks          enable row level security;
alter table public.notifications        enable row level security;
alter table public.reports              enable row level security;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (true);
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- clubs
drop policy if exists clubs_select on public.clubs;
create policy clubs_select on public.clubs for select to authenticated using (true);
drop policy if exists clubs_insert on public.clubs;
create policy clubs_insert on public.clubs for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists clubs_update on public.clubs;
create policy clubs_update on public.clubs for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists clubs_delete on public.clubs;
create policy clubs_delete on public.clubs for delete to authenticated using (owner_id = auth.uid());

-- club_members
drop policy if exists cm_select on public.club_members;
create policy cm_select on public.club_members for select to authenticated
  using (status = 'approved' or user_id = auth.uid() or public.is_club_owner(club_id));
drop policy if exists cm_insert on public.club_members;
create policy cm_insert on public.club_members for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and not public.is_club_owner(club_id));
drop policy if exists cm_update on public.club_members;
create policy cm_update on public.club_members for update to authenticated
  using (public.is_club_owner(club_id)) with check (public.is_club_owner(club_id));
drop policy if exists cm_delete on public.club_members;
create policy cm_delete on public.club_members for delete to authenticated
  using (user_id = auth.uid() or public.is_club_owner(club_id));

-- announcements
drop policy if exists ann_select on public.announcements;
create policy ann_select on public.announcements for select to authenticated using (true);
drop policy if exists ann_insert on public.announcements;
create policy ann_insert on public.announcements for insert to authenticated
  with check (author_id = auth.uid() and public.is_club_owner(club_id));
drop policy if exists ann_delete on public.announcements;
create policy ann_delete on public.announcements for delete to authenticated
  using (public.is_club_owner(club_id));

-- events
drop policy if exists ev_select on public.events;
create policy ev_select on public.events for select to authenticated using (true);
drop policy if exists ev_insert on public.events;
create policy ev_insert on public.events for insert to authenticated
  with check (owner_id = auth.uid() and public.is_club_owner(club_id));
drop policy if exists ev_update on public.events;
create policy ev_update on public.events for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists ev_delete on public.events;
create policy ev_delete on public.events for delete to authenticated using (owner_id = auth.uid());

-- event_registrations
drop policy if exists er_select on public.event_registrations;
create policy er_select on public.event_registrations for select to authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid()));
drop policy if exists er_insert on public.event_registrations;
create policy er_insert on public.event_registrations for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists er_delete on public.event_registrations;
create policy er_delete on public.event_registrations for delete to authenticated using (user_id = auth.uid());

-- projects
drop policy if exists pr_select on public.projects;
create policy pr_select on public.projects for select to authenticated using (true);
drop policy if exists pr_insert on public.projects;
create policy pr_insert on public.projects for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists pr_update on public.projects;
create policy pr_update on public.projects for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists pr_delete on public.projects;
create policy pr_delete on public.projects for delete to authenticated using (owner_id = auth.uid());

-- project_team
drop policy if exists pt_select on public.project_team;
create policy pt_select on public.project_team for select to authenticated using (true);
drop policy if exists pt_delete on public.project_team;
create policy pt_delete on public.project_team for delete to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()) and user_id <> auth.uid());

-- likes / saves
drop policy if exists pl_select on public.project_likes;
create policy pl_select on public.project_likes for select to authenticated using (user_id = auth.uid());
drop policy if exists pl_insert on public.project_likes;
create policy pl_insert on public.project_likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists pl_delete on public.project_likes;
create policy pl_delete on public.project_likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists ps_select on public.project_saves;
create policy ps_select on public.project_saves for select to authenticated using (user_id = auth.uid());
drop policy if exists ps_insert on public.project_saves;
create policy ps_insert on public.project_saves for insert to authenticated with check (user_id = auth.uid());
drop policy if exists ps_delete on public.project_saves;
create policy ps_delete on public.project_saves for delete to authenticated using (user_id = auth.uid());

-- comments
drop policy if exists pc_select on public.project_comments;
create policy pc_select on public.project_comments for select to authenticated using (true);
drop policy if exists pc_insert on public.project_comments;
create policy pc_insert on public.project_comments for insert to authenticated with check (user_id = auth.uid());
drop policy if exists pc_delete on public.project_comments;
create policy pc_delete on public.project_comments for delete to authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()));

-- applications
drop policy if exists pa_select on public.project_applications;
create policy pa_select on public.project_applications for select to authenticated
  using (applicant_id = auth.uid()
         or exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()));
drop policy if exists pa_insert on public.project_applications;
create policy pa_insert on public.project_applications for insert to authenticated
  with check (applicant_id = auth.uid());
drop policy if exists pa_update on public.project_applications;
create policy pa_update on public.project_applications for update to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()));

-- conversations / messages (yalnız katılımcılar)
drop policy if exists conv_select on public.conversations;
create policy conv_select on public.conversations for select to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

drop policy if exists msg_select on public.messages;
create policy msg_select on public.messages for select to authenticated using (public.in_conversation(conversation_id));
drop policy if exists msg_insert on public.messages;
create policy msg_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.in_conversation(conversation_id));

-- blocks
drop policy if exists ub_select on public.user_blocks;
create policy ub_select on public.user_blocks for select to authenticated using (blocker_id = auth.uid());
drop policy if exists ub_insert on public.user_blocks;
create policy ub_insert on public.user_blocks for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists ub_delete on public.user_blocks;
create policy ub_delete on public.user_blocks for delete to authenticated using (blocker_id = auth.uid());

-- notifications
drop policy if exists nt_select on public.notifications;
create policy nt_select on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists nt_update on public.notifications;
create policy nt_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists nt_delete on public.notifications;
create policy nt_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- reports (yalnız ekleme)
drop policy if exists rp_insert on public.reports;
create policy rp_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());

-- RPC yetkileri
revoke all on function public.start_conversation(uuid) from public;
revoke all on function public.mark_read(uuid) from public;
revoke all on function public.inbox() from public;
revoke all on function public.unread_total() from public;
grant execute on function public.start_conversation(uuid) to authenticated;
grant execute on function public.mark_read(uuid) to authenticated;
grant execute on function public.inbox() to authenticated;
grant execute on function public.unread_total() to authenticated;

-- ---------------------------------------------------------------------
-- 11) DEPOLAMA (fotoğraflar ve CV'ler)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152,  cast('{image/jpeg,image/png,image/webp}' as text array)),
  ('covers',  'covers',  true, 4194304,  cast('{image/jpeg,image/png,image/webp}' as text array)),
  ('media',   'media',   true, 4194304,  cast('{image/jpeg,image/png,image/webp}' as text array)),
  ('cvs',     'cvs',     false, 5242880, cast('{application/pdf}' as text array))
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Herkese açık klasörler: herkes okur; yalnızca kendi klasörüne (kullanıcı_id/...) yazar
drop policy if exists "pub_read" on storage.objects;
create policy "pub_read" on storage.objects for select
  using (bucket_id in ('avatars','covers','media'));
drop policy if exists "pub_write_own" on storage.objects;
create policy "pub_write_own" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars','covers','media') and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "pub_update_own" on storage.objects;
create policy "pub_update_own" on storage.objects for update to authenticated
  using (bucket_id in ('avatars','covers','media') and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "pub_delete_own" on storage.objects;
create policy "pub_delete_own" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars','covers','media') and split_part(name, '/', 1) = auth.uid()::text);

-- CV'ler özel: yükleyen ve başvurulan projenin sahibi okuyabilir
drop policy if exists "cv_write_own" on storage.objects;
create policy "cv_write_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'cvs' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "cv_read" on storage.objects;
create policy "cv_read" on storage.objects for select to authenticated
  using (bucket_id = 'cvs' and (
    split_part(name, '/', 1) = auth.uid()::text
    or exists (
      select 1 from public.project_applications a
      join public.projects p on p.id = a.project_id
      where a.cv_path = name and p.owner_id = auth.uid()
    )));
drop policy if exists "cv_delete_own" on storage.objects;
create policy "cv_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'cvs' and split_part(name, '/', 1) = auth.uid()::text);

-- ---------------------------------------------------------------------
-- 12) CANLI GÜNCELLEME (Realtime)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.conversations; exception when duplicate_object then null; end;
  end if;
end $$;
