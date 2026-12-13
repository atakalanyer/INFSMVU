-- =====================================================================
-- ek-35: Mobil (iOS/Android) anlık bildirim jetonları
-- Önkoşul: ek-2 ve ek-10 (push_subscriptions, push_after_notification, app_settings push_url/push_secret).
-- Web tarafı DEĞİŞMEZ: web aboneliği (push_subscriptions) aynen çalışır; bu dosya yalnızca mobil jeton tablosunu
-- ekler ve bildirim tetikleyicisinin "abonelik var mı" kontrolünü mobil jetonlarını da sayacak şekilde genişletir.
-- Supabase SQL Editor'de bir kez çalıştırın. Güvenle tekrar çalıştırılabilir.
-- =====================================================================

create table if not exists public.device_push_tokens (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  token      text not null unique check (token ~ '^(Expo|Exponent)PushToken\[.+\]$'),
  platform   text not null check (platform in ('ios','android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists device_push_tokens_user_idx on public.device_push_tokens (user_id);
alter table public.device_push_tokens enable row level security;

drop policy if exists dpt_own_select on public.device_push_tokens;
create policy dpt_own_select on public.device_push_tokens for select to authenticated using (user_id = auth.uid());
drop policy if exists dpt_own_insert on public.device_push_tokens;
create policy dpt_own_insert on public.device_push_tokens for insert to authenticated with check (user_id = auth.uid());
drop policy if exists dpt_own_update on public.device_push_tokens;
create policy dpt_own_update on public.device_push_tokens for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists dpt_own_delete on public.device_push_tokens;
create policy dpt_own_delete on public.device_push_tokens for delete to authenticated using (user_id = auth.uid());

-- Aynı cihaz başka bir hesapla giriş yaptığında jeton yeni hesaba devredilir (RLS'yi aşmak için SECURITY DEFINER).
create or replace function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  insert into public.device_push_tokens (user_id, token, platform) values (auth.uid(), p_token, p_platform)
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
end $$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- ek-10'daki tetikleyici: web aboneliği YA DA mobil jeton varsa sunucuya haber verir (diğer mantık aynı).
create or replace function public.push_after_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  if exists (select 1 from public.notification_prefs where user_id = new.user_id and not push_on) then return null; end if;
  select value into u from public.app_settings where key = 'push_url';
  select value into s from public.app_settings where key = 'push_secret';
  if u is null or u = '' or s is null or s = '' then return null; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = new.user_id)
     and not exists (select 1 from public.device_push_tokens where user_id = new.user_id) then return null; end if;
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
revoke execute on function public.push_after_notification() from public, anon, authenticated;
