-- =====================================================================
--  EK 1 — Geri bildirim / değerlendirme (puan + yorum + öneri)
--  Supabase > SQL Editor (Database sekmesinde) > New query > yapıştır > Run
--  Ana şema (schema.sql) çalıştırıldıktan SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- =====================================================================
create table if not exists public.site_feedback (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  rating       integer not null check (rating between 1 and 5),
  category     text not null default 'oneri' check (category in ('oneri','hata','tesekkur','diger')),
  message      text check (message is null or char_length(message) between 3 and 1500),
  allow_public boolean not null default false,
  approved     boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists site_feedback_created_idx on public.site_feedback (created_at desc);
create index if not exists site_feedback_user_idx on public.site_feedback (user_id, created_at desc);

-- Onay yalnızca yönetici (SQL Editor / Table Editor) tarafından verilir; kullanıcı en sık 10 dakikada bir gönderebilir
create or replace function public.site_feedback_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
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

alter table public.site_feedback enable row level security;

drop policy if exists sf_select on public.site_feedback;
create policy sf_select on public.site_feedback for select to authenticated
  using (user_id = auth.uid() or (approved and allow_public));
drop policy if exists sf_insert on public.site_feedback;
create policy sf_insert on public.site_feedback for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists sf_delete on public.site_feedback;
create policy sf_delete on public.site_feedback for delete to authenticated
  using (user_id = auth.uid());

-- Özet: ortalama puan, toplam değerlendirme, puan dağılımı (herkese açık, kişisel veri yok)
create or replace function public.feedback_summary() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'count', (select count(*) from public.site_feedback),
    'average', (select coalesce(round(avg(rating)::numeric, 1), 0) from public.site_feedback),
    'r1', (select count(*) from public.site_feedback where rating = 1),
    'r2', (select count(*) from public.site_feedback where rating = 2),
    'r3', (select count(*) from public.site_feedback where rating = 3),
    'r4', (select count(*) from public.site_feedback where rating = 4),
    'r5', (select count(*) from public.site_feedback where rating = 5)
  );
$$;
grant execute on function public.feedback_summary() to authenticated;
