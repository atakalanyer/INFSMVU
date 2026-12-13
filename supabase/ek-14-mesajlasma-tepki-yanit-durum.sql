-- =====================================================================
--  EK 14 — Mesajlaşma: hızlı tepkiler, yanıtlama, mesajı geri alma, çevrimiçi / son görülme
--  Supabase > SQL Editor > New query > bu dosyanın TAMAMINI yapıştır > Run
--  ÖNCE schema.sql ve ek-1 ... ek-13 çalıştırılmış olmalı. Tekrar çalıştırmak güvenlidir.
--
--  Site bu dosya çalıştırılmadan da bozulmadan çalışır; bu özellikler o zaman görünmez.
--   • message_reactions : mesaja tek emoji tepki (❤️ 😂 😮 😢 👍 🔥 🙏 👏). Kişi başı mesaj başına 1 tepki.
--   • messages.reply_to : bir mesaja yanıt (yalnızca AYNI sohbetteki bir mesaja).
--   • unsend_message()  : kendi mesajını herkes için geri al (metin silinir, ek kaldırılır).
--   • user_activity     : "Çevrimiçi" / "Son görülme". Yalnızca sohbet ettiğin kişiler görür;
--                         kişi gizlerse kimse göremez ve o da başkalarınınkini göremez (karşılıklı).
--  Güvenlik: her tabloda RLS; tüm işlevler SECURITY DEFINER + auth.uid() denetimi; engelli kişiler tepki veremez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) YARDIMCI: mesajın sohbeti
-- ---------------------------------------------------------------------
create or replace function public.message_conversation(mid bigint) returns uuid
language sql stable security definer set search_path = public as $$
  select conversation_id from public.messages where id = mid;
$$;
revoke all on function public.message_conversation(bigint) from public, anon;
grant execute on function public.message_conversation(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 2) YANITLAMA + GERİ ALMA alanları
-- ---------------------------------------------------------------------
alter table public.messages add column if not exists reply_to bigint;
alter table public.messages add column if not exists deleted_at timestamptz;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'messages_reply_to_fkey' and conrelid = 'public.messages'::regclass) then
    alter table public.messages add constraint messages_reply_to_fkey
      foreign key (reply_to) references public.messages(id) on delete set null;
  end if;
end $$;

-- Yanıtlanan mesaj aynı sohbette olmalı; geri alınmış mesaja yanıt verilemez.
create or replace function public.messages_reply_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reply_to is not null then
    if not exists (select 1 from public.messages m
                    where m.id = new.reply_to and m.conversation_id = new.conversation_id and m.deleted_at is null) then
      new.reply_to := null;
    end if;
  end if;
  -- İstemci yeni mesajı "silinmiş" olarak gönderemez
  new.deleted_at := null;
  return new;
end $$;
drop trigger if exists messages_reply_guard_trg on public.messages;
create trigger messages_reply_guard_trg before insert on public.messages
  for each row execute function public.messages_reply_guard();

-- Kendi mesajını geri al (herkes için). Metin "Bu mesaj geri alındı" olur, ek ve tepkiler kaldırılır.
create or replace function public.unsend_message(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare m public.messages%rowtype; last_id bigint;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli.'; end if;
  select * into m from public.messages where id = mid;
  if not found or m.sender_id <> auth.uid() then raise exception 'Bu mesajı geri alamazsınız.'; end if;
  if m.deleted_at is not null then return; end if;
  update public.messages
     set body = 'Bu mesaj geri alındı', deleted_at = now(),
         attachment_path = null, attachment_name = null, attachment_type = null
   where id = mid;
  delete from public.message_reactions where message_id = mid;
  -- Bildirimde mesaj metni kalmasın
  update public.notifications set body = null
   where type = 'message' and actor_id = m.sender_id and body = m.body
     and created_at between m.created_at - interval '1 minute' and m.created_at + interval '1 minute';
  -- Sohbet listesindeki önizleme bu mesajsa güncelle
  select max(id) into last_id from public.messages where conversation_id = m.conversation_id;
  if last_id = mid then
    update public.conversations set last_message_preview = 'Bu mesaj geri alındı' where id = m.conversation_id;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3) TEPKİLER
-- ---------------------------------------------------------------------
create table if not exists public.message_reactions (
  message_id bigint not null references public.messages(id) on delete cascade,
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  emoji      text   not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'message_reactions_emoji_ok') then
    alter table public.message_reactions add constraint message_reactions_emoji_ok
      check (emoji in ('❤️', '😂', '😮', '😢', '👍', '🔥', '🙏', '👏'));
  end if;
end $$;
create index if not exists message_reactions_msg_idx on public.message_reactions (message_id);

-- Tepki yalnızca sohbetin üyesi tarafından, geri alınmamış mesaja ve engel yokken verilebilir
create or replace function public.message_reactions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.conversations%rowtype; m public.messages%rowtype;
begin
  select * into m from public.messages where id = new.message_id;
  if not found or m.deleted_at is not null then raise exception 'Bu mesaja tepki verilemez.'; end if;
  select * into c from public.conversations where id = m.conversation_id;
  if auth.uid() is not null and public.is_blocked_between(c.user_a, c.user_b) then
    raise exception 'Bu kullanıcıyla mesajlaşamazsınız.';
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists message_reactions_guard_trg on public.message_reactions;
create trigger message_reactions_guard_trg before insert or update on public.message_reactions
  for each row execute function public.message_reactions_guard();

alter table public.message_reactions enable row level security;
drop policy if exists mr_select on public.message_reactions;
create policy mr_select on public.message_reactions for select to authenticated
  using (public.in_conversation(public.message_conversation(message_id)));
drop policy if exists mr_insert on public.message_reactions;
create policy mr_insert on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.in_conversation(public.message_conversation(message_id)));
drop policy if exists mr_update on public.message_reactions;
create policy mr_update on public.message_reactions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.in_conversation(public.message_conversation(message_id)));
drop policy if exists mr_delete on public.message_reactions;
create policy mr_delete on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());
revoke all on public.message_reactions from anon;
grant select, insert, update, delete on public.message_reactions to authenticated;

-- ---------------------------------------------------------------------
-- 4) ÇEVRİMİÇİ / SON GÖRÜLME (karşılıklı gizlilik)
-- ---------------------------------------------------------------------
create table if not exists public.user_activity (
  user_id      uuid primary key references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  show_status  boolean not null default true
);
alter table public.user_activity enable row level security;
-- Tabloya doğrudan erişim yok; yalnızca aşağıdaki işlevlerle.
drop policy if exists ua_self on public.user_activity;
create policy ua_self on public.user_activity for select to authenticated using (user_id = auth.uid());
revoke all on public.user_activity from anon;
revoke insert, update, delete on public.user_activity from authenticated;
grant select on public.user_activity to authenticated;

-- Uygulama açıkken birkaç dakikada bir çağrılır (aynı dakikada tekrar yazmaz)
create or replace function public.touch_seen() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.user_activity (user_id, last_seen_at) values (auth.uid(), now())
  on conflict (user_id) do update set last_seen_at = now()
    where public.user_activity.last_seen_at < now() - interval '50 seconds';
end $$;

-- Durum görünürlüğü (Ayarlar). false: kimse senin durumunu göremez, sen de başkalarınınkini göremezsin.
create or replace function public.set_show_status(v boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Giriş gerekli.'; end if;
  insert into public.user_activity (user_id, show_status) values (auth.uid(), coalesce(v, true))
  on conflict (user_id) do update set show_status = coalesce(v, true);
end $$;

-- Sohbet ettiğin kişilerin son görülme zamanı (en fazla 50 kişi)
create or replace function public.seen_status(ids uuid[])
returns table (user_id uuid, last_seen_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.user_id, a.last_seen_at
    from public.user_activity a
   where a.user_id = any (ids[1:50])
     and a.user_id <> auth.uid()
     and a.show_status
     and coalesce((select me.show_status from public.user_activity me where me.user_id = auth.uid()), true)
     and exists (select 1 from public.conversations c
                  where (c.user_a = auth.uid() and c.user_b = a.user_id)
                     or (c.user_b = auth.uid() and c.user_a = a.user_id))
     and not public.is_blocked_between(auth.uid(), a.user_id);
$$;

revoke all on function public.unsend_message(bigint) from public, anon;
revoke all on function public.touch_seen() from public, anon;
revoke all on function public.set_show_status(boolean) from public, anon;
revoke all on function public.seen_status(uuid[]) from public, anon;
grant execute on function public.unsend_message(bigint) to authenticated;
grant execute on function public.touch_seen() to authenticated;
grant execute on function public.set_show_status(boolean) to authenticated;
grant execute on function public.seen_status(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- 5) Geri alınan mesajın dosyası: gönderen kendi yüklediği dosyayı silebilir
-- ---------------------------------------------------------------------
do $$
begin
  execute 'drop policy if exists "msg_delete_own" on storage.objects';
  execute $p$create policy "msg_delete_own" on storage.objects for delete to authenticated
    using (bucket_id = 'msgfiles' and owner_id = auth.uid()::text and public.is_conv_member_txt(split_part(name, '/', 1)))$p$;
exception when others then
  raise notice 'msgfiles silme kuralı eklenemedi (önemli değil): %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------
-- 6) CANLI GÜNCELLEME
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.message_reactions; exception when duplicate_object then null; end;
  end if;
end $$;
