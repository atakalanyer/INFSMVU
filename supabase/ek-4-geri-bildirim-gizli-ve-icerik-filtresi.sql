-- =====================================================================
--  EK 4 — Geri bildirim YALNIZCA YÖNETİCİYE görünür + içerik (küfür / +18) filtresi
--  Supabase > SQL Editor > New query > yapıştır > Run
--  Önce schema.sql, ek-1, ek-2, ek-3 çalıştırılmış olmalı. Tekrar çalıştırmak güvenlidir.
--
--  Bu dosya ne yapar?
--   1) public.is_inappropriate(metin): küfür / müstehcen / "+18" ifadelerini yakalar (gönderi ve yorumlar da bunu kullanacak).
--   2) Geri bildirimleri (puan, yorum, görsel) yalnızca is_admin = true olan hesap görebilir. Diğer kullanıcılar
--      yalnızca gönderebilir; kendi gönderdiğini bile okuyamaz, ortak puan/duvar yoktur.
--   3) Geri bildirime en fazla 3 görsel (her biri en fazla 3 MB, JPG/PNG/WebP) eklenebilir; görseller ÖZEL depoda
--      saklanır, yalnızca yönetici görür.
--   4) Yeni geri bildirim gelince yöneticiye uygulama içi bildirim (varsa push / e-posta) gider.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) İçerik filtresi
-- ---------------------------------------------------------------------
create or replace function public.is_inappropriate(txt text) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  t text;          -- harfleri sadeleştirilmiş, tekrarları kısaltılmış metin
  compact text;    -- yalnızca harf/rakam (s.i.k.t.i.r gibi ayırıcılı yazımlar için)
begin
  if txt is null or btrim(txt) = '' then return false; end if;
  t := lower(translate(txt, 'İIıĞğÜüŞşÖöÇç', 'iiigguussoocc'));
  t := lower(t);
  t := regexp_replace(t, '(.)\1{2,}', '\1\1', 'g');
  compact := regexp_replace(t, '[^a-z0-9]', '', 'g');

  -- "+18" / "18+" işaretleri
  if t ~ '(\+\s*18|18\s*\+)' then return true; end if;

  -- Tek başına geçince engellenen kelimeler (sözcük sınırı ile)
  if t ~ '\m(amk|aq|amq|sikik|sikim|sikis|sikeyim|sikerim|sikti|sikmek|yarak|yarrak|amina|aminakoyim|amcik|ibne|gavat|kahpe|surtuk|porno|porn|xxx|nsfw|fuck|fucking|bitch|pussy|whore|slut|asshole|nigger|nigga)\M' then
    return true;
  end if;

  -- Uzun kökler: bitişik / ayırıcılı yazılsa da yakalanır
  if compact ~ '(orospu|orosbu|siktir|yarrak|amcik|pezevenk|pornografi|gotveren|gotunu|fuck|nigger)' then
    return true;
  end if;

  return false;
end $$;
grant execute on function public.is_inappropriate(text) to authenticated;

-- ---------------------------------------------------------------------
-- 2) Geri bildirim tablosu: görseller + okundu bilgisi
-- ---------------------------------------------------------------------
alter table public.site_feedback add column if not exists image_paths text[] not null default '{}';
alter table public.site_feedback add column if not exists read_at timestamptz;

alter table public.site_feedback drop constraint if exists site_feedback_images_max;
alter table public.site_feedback add constraint site_feedback_images_max check (cardinality(image_paths) <= 3);

-- Gönderim denetimi: puan, uygunsuz içerik, görsel yolları, sıklık
create or replace function public.site_feedback_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if auth.uid() is not null then
    new.approved := false;
    new.read_at := null;
    if new.message is not null and public.is_inappropriate(new.message) then
      raise exception 'Mesajında uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
    end if;
    if new.image_paths is not null then
      foreach p in array new.image_paths loop
        if split_part(p, '/', 1) <> auth.uid()::text then
          raise exception 'Geçersiz görsel yolu.';
        end if;
      end loop;
    end if;
    if exists (select 1 from public.site_feedback
                where user_id = auth.uid() and created_at > now() - interval '10 minutes') then
      raise exception 'Çok sık gönderiyorsun. Lütfen birkaç dakika sonra tekrar dene.';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.site_feedback_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) Görünürlük: yalnızca yönetici okur
-- ---------------------------------------------------------------------
drop policy if exists sf_select on public.site_feedback;   -- eski: kendi + onaylı herkese açık
drop policy if exists sf_delete on public.site_feedback;   -- kullanıcı artık görmediği kaydı silemez
-- sf_insert (kendi adına gönderme) kalır; adm_feedback_select/update/delete (ek-2) kalır.

-- Özet yalnızca yönetici için
create or replace function public.feedback_summary() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then return null; end if;
  return json_build_object(
    'count', (select count(*) from public.site_feedback),
    'average', (select coalesce(round(avg(rating)::numeric, 1), 0) from public.site_feedback),
    'r1', (select count(*) from public.site_feedback where rating = 1),
    'r2', (select count(*) from public.site_feedback where rating = 2),
    'r3', (select count(*) from public.site_feedback where rating = 3),
    'r4', (select count(*) from public.site_feedback where rating = 4),
    'r5', (select count(*) from public.site_feedback where rating = 5)
  );
end $$;
grant execute on function public.feedback_summary() to authenticated;

-- Yönetici özetinde "okunmamış geri bildirim" sayısı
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
    'feedback_pending', (select count(*) from public.site_feedback where read_at is null),
    'reports_open', (select count(*) from public.reports where resolved_at is null),
    'logins_7d', (select count(*) from public.giris_kayitlari where created_at > now() - interval '7 days'),
    'signups', (select coalesce(json_agg(json_build_object('day', d::date, 'n',
                  (select count(*) from public.profiles p where p.created_at::date = d::date)) order by d), '[]'::json)
                from generate_series(now() - interval '13 days', now(), interval '1 day') d)
  );
end $$;
grant execute on function public.admin_stats() to authenticated;

-- ---------------------------------------------------------------------
-- 4) Yeni geri bildirimde yöneticilere bildirim
-- ---------------------------------------------------------------------
create or replace function public.trg_notify_feedback() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record; n text; extra text := '';
begin
  select name into n from public.profiles where id = new.user_id;
  if cardinality(new.image_paths) > 0 then extra := ' · ' || cardinality(new.image_paths) || ' görsel'; end if;
  for a in select id from public.profiles where is_admin loop
    perform public.notify(a.id, new.user_id, 'feedback',
      'Yeni geri bildirim: ' || new.rating || '★ · ' || coalesce(n, 'Öğrenci') || extra,
      coalesce(new.message, '(yorum yazılmadı)'), '/yonetim?sekme=geri');
  end loop;
  return null;
end $$;
drop trigger if exists notify_feedback_trg on public.site_feedback;
create trigger notify_feedback_trg after insert on public.site_feedback
  for each row execute function public.trg_notify_feedback();
revoke execute on function public.trg_notify_feedback() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) Özel depo: geri bildirim görselleri (yalnızca yönetici okur)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('feedback', 'feedback', false, 3145728, cast('{image/jpeg,image/png,image/webp}' as text array))
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fb_write_own" on storage.objects;
create policy "fb_write_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'feedback' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "fb_read_admin" on storage.objects;
create policy "fb_read_admin" on storage.objects for select to authenticated
  using (bucket_id = 'feedback' and public.is_admin());
drop policy if exists "fb_delete_admin" on storage.objects;
create policy "fb_delete_admin" on storage.objects for delete to authenticated
  using (bucket_id = 'feedback' and public.is_admin());
