-- =====================================================================
--  EK 12 — Güvenlik: doğrulama kodu ve giriş deneme sınırları
--  Supabase > SQL Editor > New query > bu dosyanın TAMAMINI yapıştır > Run
--  Tekrar çalıştırmak güvenlidir. Bu tablolara YALNIZCA sunucu (Netlify fonksiyonları, service_role) erişir;
--  tarayıcıdan okunamaz/yazılamaz. E-posta ve IP adresleri düz değil, gizli anahtarla özetlenmiş hâlde tutulur.
--
--  1) Doğrulama kodu: 5 yanlış denemeden sonra kod geçersiz olur; başarılı işlemden sonra tek kullanımlıktır.
--  2) Giriş: aynı e-posta için 15 dakikada 5, aynı IP için 15 dakikada 30 başarısız denemeden sonra bekleme.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Doğrulama kodu denemeleri (jeton özeti başına)
-- ---------------------------------------------------------------------
create table if not exists public.otp_attempts (
  token_hash text primary key check (char_length(token_hash) between 16 and 128),
  fails      integer not null default 0,
  used       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists otp_attempts_created_idx on public.otp_attempts (created_at);
alter table public.otp_attempts enable row level security;   -- politika yok: istemci erişemez
revoke all on public.otp_attempts from public, anon, authenticated;

-- Doğrulamadan ÖNCE çağrılır: deneme hakkını atomik olarak ayırır.
-- Dönüş: 'ok' (denenebilir) | 'locked' (5 yanlış deneme dolmuş) | 'used' (kod zaten kullanılmış)
create or replace function public.otp_try(p_hash text, p_max integer default 5)
returns text language plpgsql security definer set search_path = public as $$
declare r public.otp_attempts%rowtype;
begin
  -- Eski kayıtları temizle (kodlar 2 dakika geçerli; 1 gün yeterince geniş)
  delete from public.otp_attempts where created_at < now() - interval '1 day';
  insert into public.otp_attempts (token_hash, fails) values (p_hash, 1)
  on conflict (token_hash) do update set fails = public.otp_attempts.fails + 1
  returning * into r;
  if r.used then return 'used'; end if;
  if r.fails > p_max then return 'locked'; end if;
  return 'ok';
end $$;

-- Kod DOĞRU çıkarsa: ayrılan deneme geri verilir (yanlış sayılmaz).
create or replace function public.otp_success(p_hash text)
returns void language sql security definer set search_path = public as $$
  update public.otp_attempts set fails = greatest(fails - 1, 0) where token_hash = p_hash;
$$;

-- İşlem tamamlanınca (kayıt / giriş / parola sıfırlama / hesap silme): kod bir daha kullanılamaz.
create or replace function public.otp_consume(p_hash text)
returns void language sql security definer set search_path = public as $$
  insert into public.otp_attempts (token_hash, fails, used) values (p_hash, 0, true)
  on conflict (token_hash) do update set used = true;
$$;

-- ---------------------------------------------------------------------
-- 2) Giriş denemeleri
-- ---------------------------------------------------------------------
create table if not exists public.login_attempts (
  id         bigint generated always as identity primary key,
  key_hash   text not null check (char_length(key_hash) between 16 and 128),
  kind       text not null check (kind in ('email', 'ip')),
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_key_idx on public.login_attempts (key_hash, created_at desc);
alter table public.login_attempts enable row level security;   -- politika yok: istemci erişemez
revoke all on public.login_attempts from public, anon, authenticated;

-- Giriş denenebilir mi? Dönüş: beklenmesi gereken saniye (0 = denenebilir).
create or replace function public.login_wait(p_email_hash text, p_ip_hash text,
  p_email_max integer default 5, p_ip_max integer default 30, p_window_min integer default 15)
returns integer language plpgsql security definer set search_path = public as $$
declare
  win interval := make_interval(mins => p_window_min);
  e_cnt int; i_cnt int; t timestamptz; wait_s int := 0;
begin
  delete from public.login_attempts where created_at < now() - interval '1 day';
  select count(*), min(created_at) into e_cnt, t from (
    select created_at from public.login_attempts
    where key_hash = p_email_hash and kind = 'email' and created_at > now() - win
    order by created_at desc limit p_email_max) x;
  if e_cnt >= p_email_max then
    wait_s := greatest(wait_s, ceil(extract(epoch from (t + win - now())))::int);
  end if;
  if p_ip_hash is not null then
    select count(*), min(created_at) into i_cnt, t from (
      select created_at from public.login_attempts
      where key_hash = p_ip_hash and kind = 'ip' and created_at > now() - win
      order by created_at desc limit p_ip_max) y;
    if i_cnt >= p_ip_max then
      wait_s := greatest(wait_s, ceil(extract(epoch from (t + win - now())))::int);
    end if;
  end if;
  return greatest(wait_s, 0);
end $$;

-- Giriş sonucunu kaydet: başarısızsa deneme yazılır; başarılıysa o e-postanın sayacı sıfırlanır.
create or replace function public.login_record(p_email_hash text, p_ip_hash text, p_ok boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_ok then
    delete from public.login_attempts where key_hash = p_email_hash and kind = 'email';
  else
    insert into public.login_attempts (key_hash, kind) values (p_email_hash, 'email');
    if p_ip_hash is not null then
      insert into public.login_attempts (key_hash, kind) values (p_ip_hash, 'ip');
    end if;
  end if;
end $$;

-- Yalnızca sunucu (service_role) çağırabilir
revoke execute on function public.otp_try(text, integer) from public, anon, authenticated;
revoke execute on function public.otp_success(text) from public, anon, authenticated;
revoke execute on function public.otp_consume(text) from public, anon, authenticated;
revoke execute on function public.login_wait(text, text, integer, integer, integer) from public, anon, authenticated;
revoke execute on function public.login_record(text, text, boolean) from public, anon, authenticated;
grant execute on function public.otp_try(text, integer) to service_role;
grant execute on function public.otp_success(text) to service_role;
grant execute on function public.otp_consume(text) to service_role;
grant execute on function public.login_wait(text, text, integer, integer, integer) to service_role;
grant execute on function public.login_record(text, text, boolean) to service_role;
grant select, insert, update, delete on public.otp_attempts, public.login_attempts to service_role;

-- Bitti.
