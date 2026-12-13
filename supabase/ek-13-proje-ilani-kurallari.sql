-- =====================================================================
--  EK 13 — Proje ilanı kuralları (hocanın isteği) + proje ilanlarında içerik filtresi
--  Supabase > SQL Editor > New query > bu dosyanın TAMAMINI yapıştır > Run
--  ÖNCE schema.sql ve ek-1 ... ek-12 çalıştırılmış olmalı (is_inappropriate ek-4'te). Tekrar çalıştırmak güvenlidir.
--
--  Yeni kurallar (yeni ilanlarda ve düzenlemede geçerli):
--   • Proje başlığı      : boş olamaz, en fazla 160 karakter (eski "en az 5" sınırı kaldırıldı)
--   • Kısa açıklama      : boş olamaz, en fazla 500 karakter
--   • Ayrıntılı açıklama : en az 40, en fazla 6000 karakter (eskiden arayüzde en az 80'di)
--   • Başlık, açıklamalar, amaç ve aranan roller küfür / +18 filtresinden geçer.
--  Mevcut ilanlar bozulmaz: kurallar yalnızca yeni ilanda ve metni düzenlenen ilanda denetlenir.
-- =====================================================================

-- 1) Eski uzunluk kısıtlarını (adı ne olursa olsun) kaldır
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.projects'::regclass and contype = 'c'
      and conname not in ('projects_title_ok', 'projects_summary_ok', 'projects_description_ok')
      and (pg_get_constraintdef(oid) ilike '%char_length(title)%'
        or pg_get_constraintdef(oid) ilike '%char_length(summary)%'
        or pg_get_constraintdef(oid) ilike '%char_length(description)%')
  loop
    execute format('alter table public.projects drop constraint %I', c.conname);
  end loop;
end $$;

-- 2) Yeni kısıtlar
alter table public.projects drop constraint if exists projects_title_ok;
alter table public.projects add constraint projects_title_ok
  check (char_length(btrim(title)) between 1 and 160) not valid;
alter table public.projects drop constraint if exists projects_summary_ok;
alter table public.projects add constraint projects_summary_ok
  check (char_length(btrim(summary)) between 1 and 500) not valid;
alter table public.projects drop constraint if exists projects_description_ok;
alter table public.projects add constraint projects_description_ok
  check (char_length(description) <= 6000) not valid;
-- "En az 40" kuralı CHECK değil tetikleyicide: eski ilanlar (ör. beğeni sayacı güncellenirken) hata vermesin.

-- 3) Anlaşılır Türkçe hata mesajları + içerik filtresi (kısıtlardan önce çalışır)
create or replace function public.projects_content_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  -- Düzenlemede yalnızca metin değiştiyse denetle (sayaç / durum / öne çıkarma güncellemeleri etkilenmesin)
  if tg_op = 'UPDATE' and new.title is not distinct from old.title and new.summary is not distinct from old.summary
     and new.description is not distinct from old.description and new.goal is not distinct from old.goal
     and new.looking_for is not distinct from old.looking_for then
    return new;
  end if;

  new.title := btrim(coalesce(new.title, ''));
  new.summary := btrim(coalesce(new.summary, ''));
  new.description := btrim(coalesce(new.description, ''));
  if new.goal is not null then new.goal := nullif(btrim(new.goal), ''); end if;

  if new.title = '' then raise exception 'Proje başlığı boş bırakılamaz.'; end if;
  if char_length(new.title) > 160 then raise exception 'Proje başlığı en fazla 160 karakter olabilir.'; end if;
  if new.summary = '' then raise exception 'Kısa açıklama boş bırakılamaz.'; end if;
  if char_length(new.summary) > 500 then raise exception 'Kısa açıklama en fazla 500 karakter olabilir.'; end if;
  if char_length(new.description) < 40 then raise exception 'Ayrıntılı açıklama en az 40 karakter olmalı.'; end if;
  if char_length(new.description) > 6000 then raise exception 'Ayrıntılı açıklama en fazla 6000 karakter olabilir.'; end if;

  if auth.uid() is not null then
    if public.is_inappropriate(concat_ws(' ', new.title, new.summary, new.description, new.goal)) then
      raise exception 'İlanında uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.';
    end if;
    if jsonb_typeof(new.looking_for) = 'array' then
      for r in select * from jsonb_array_elements(new.looking_for) loop
        if public.is_inappropriate(coalesce(r->>'role', '')) then
          raise exception 'Aranan rollerde uygunsuz ifadeler var.';
        end if;
      end loop;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.projects_content_guard() from public, anon, authenticated;
drop trigger if exists projects_content_guard_trg on public.projects;
create trigger projects_content_guard_trg before insert or update on public.projects
  for each row execute function public.projects_content_guard();

-- Bitti. Sayfayı yenilemen yeterli.
