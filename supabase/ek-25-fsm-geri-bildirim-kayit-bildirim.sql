-- =====================================================================
--  ek-25 — GERİ BİLDİRİM 2.0 (anonimlik, yanıt, araştırma izni, e-posta durumu) · YALNIZ @stu KAYIT · BİLDİRİM TEKİLLEŞTİRME
--  ek-21 → ek-22 → ek-24'ten SONRA çalıştırın.  Supabase > SQL Editor > tamamını yapıştır > Run.  TEKRAR ÇALIŞTIRILABİLİR.
--  Hiçbir tabloyu silmez; eski site_feedback tablosu ve kayıtları olduğu gibi kalır (yönetim panelinde "eski" olarak görünür).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) BİLDİRİMLER: aynı olay tekrarlanınca çift bildirim üretme
--    (beğen-geri al-beğen, takip et-bırak-et, art arda mesajlar). Okunmamış aynı bildirim varsa onu günceller.
-- ---------------------------------------------------------------------
create or replace function public.notify(target uuid, actor uuid, ntype text, ntitle text, nbody text, nlink text)
returns void language plpgsql security definer set search_path = public as $$
declare existing uuid; pencere interval;
begin
  if target is null or target = actor then return; end if;
  if actor is not null and public.is_blocked_between(target, actor) then return; end if;
  -- Kişi bu türü kapattıysa bildirim üretme (güvenlik/yönetim bildirimleri kapatılamaz)
  if ntype not in ('feedback', 'contact', 'gb_yanit') and exists (
       select 1 from public.notification_prefs where user_id = target and ntype = any (muted_types)) then
    return;
  end if;
  pencere := case when ntype in ('message', 'team_chat') then interval '2 minutes' else interval '12 hours' end;
  select id into existing from public.notifications
   where user_id = target and type = ntype and actor_id is not distinct from actor and link is not distinct from nlink
     and read_at is null and created_at > now() - pencere
   order by created_at desc limit 1;
  if existing is not null then
    update public.notifications set title = ntitle, body = left(nbody, 160), created_at = now() where id = existing;
    return;
  end if;
  insert into public.notifications (user_id, actor_id, type, title, body, link)
  values (target, actor, ntype, ntitle, left(nbody, 160), nlink);
end $$;
revoke execute on function public.notify(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.notify(uuid, uuid, text, text, text, text) to service_role;

-- Kullanıcı yalnızca kendi bildirimini okundu yapabilir (var olan politikalar korunur; yoksa eklenir)
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'notifications' and cmd = 'UPDATE') then
    execute 'create policy fsm_notif_update_own on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2) YENİ HESAPLAR YALNIZCA @stu.fsm.edu.tr
--    Var olan hesaplar (eskiden @fsm.edu.tr ile açılmış olanlar dahil) ETKİLENMEZ: yalnızca yeni profil eklenirken denetlenir.
--    Kurucu e-postaları ve app_settings 'kayit_ek_izinli' (virgülle ayrılmış adresler) istisnadır.
-- ---------------------------------------------------------------------
create or replace function public.fsm_kayit_eposta_bekci() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare e text;
begin
  select lower(u.email) into e from auth.users u where u.id = new.id;
  e := coalesce(e, lower(new.email));
  if e ~ '^[a-z0-9]+([._-][a-z0-9]+)*@stu\.fsm\.edu\.tr$' then return new; end if;
  if e = any (public.founder_emails()) then return new; end if;
  if exists (select 1 from public.app_settings where key = 'kayit_ek_izinli'
              and e = any (string_to_array(replace(lower(value), ' ', ''), ','))) then return new; end if;
  raise exception 'Yeni hesaplar yalnızca okul e-postasıyla (@stu.fsm.edu.tr) açılabilir.';
end $$;
drop trigger if exists fsm_kayit_eposta_trg on public.profiles;
create trigger fsm_kayit_eposta_trg before insert on public.profiles
  for each row execute function public.fsm_kayit_eposta_bekci();
revoke execute on function public.fsm_kayit_eposta_bekci() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) GERİ BİLDİRİM 2.0
--    Anonim (varsayılan): kimlik (user_id, ad, e-posta) KAYDEDİLMEZ. Hız sınırı için yalnızca GÜNLÜK DEĞİŞEN gizli tuzla
--    alınmış geri döndürülemez özet tutulur; tuz 2 gün sonra silinir → sonradan kimseyle (veritabanı yöneticisi dahil)
--    eşleştirilemez. Adını paylaşırsa: ad + bölüm/fakülte saklanır, isterse yanıt alır.
-- ---------------------------------------------------------------------
create table if not exists public.fsm_gb_tuz (
  gun  date primary key,
  tuz  text not null
);
alter table public.fsm_gb_tuz enable row level security;      -- politika yok: yalnız tanımlayıcı (definer) fonksiyonlar
revoke all on public.fsm_gb_tuz from anon, authenticated;

create table if not exists public.fsm_geri_bildirim (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  kategori        text not null default 'oneri' check (kategori in ('oneri', 'hata', 'tesekkur', 'diger')),
  puan            integer not null check (puan between 1 and 5),
  mesaj           text check (mesaj is null or char_length(mesaj) between 3 and 2000),
  adimi_paylas    boolean not null default false,
  user_id         uuid references public.profiles(id) on delete set null,
  ad              text check (ad is null or char_length(ad) <= 120),
  bolum           text check (bolum is null or char_length(bolum) <= 160),
  yanit_istiyor   boolean not null default false,
  arastirma_izni  boolean not null default false,
  kimlik_ozet     text,
  gorseller       text[] not null default '{}' check (cardinality(gorseller) <= 3),
  durum           text not null default 'yeni' check (durum in ('yeni', 'okundu', 'cozuldu')),
  yanit           text check (yanit is null or char_length(yanit) <= 1500),
  yanit_at        timestamptz,
  yanitlayan      uuid references public.profiles(id) on delete set null,
  eposta_durum    text not null default 'bekliyor' check (eposta_durum in ('bekliyor', 'gonderildi', 'gonderilemedi', 'ozette')),
  eposta_deneme   integer not null default 0,
  -- Anonimse kimlik alanları BOŞ olmak zorunda (uygulama hatasına karşı veritabanı güvencesi)
  constraint fsm_gb_anonim_chk check (adimi_paylas or (user_id is null and ad is null and bolum is null and not yanit_istiyor))
);
create index if not exists fsm_gb_created_idx on public.fsm_geri_bildirim (created_at desc);
create index if not exists fsm_gb_ozet_idx on public.fsm_geri_bildirim (kimlik_ozet, created_at) where kimlik_ozet is not null;
create index if not exists fsm_gb_eposta_idx on public.fsm_geri_bildirim (eposta_durum) where eposta_durum <> 'gonderildi';

alter table public.fsm_geri_bildirim enable row level security;
drop policy if exists fsm_gb_admin_sec on public.fsm_geri_bildirim;
drop policy if exists fsm_gb_admin_guncelle on public.fsm_geri_bildirim;
drop policy if exists fsm_gb_admin_sil on public.fsm_geri_bildirim;
drop policy if exists fsm_gb_kendi_sec on public.fsm_geri_bildirim;
create policy fsm_gb_admin_sec on public.fsm_geri_bildirim for select to authenticated using (public.is_admin());
create policy fsm_gb_admin_guncelle on public.fsm_geri_bildirim for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy fsm_gb_admin_sil on public.fsm_geri_bildirim for delete to authenticated using (public.is_admin());
-- Öğrenci yalnızca ADINI PAYLAŞARAK gönderdiği kendi kaydını (ve yanıtını) görür; başkasınınkini asla.
create policy fsm_gb_kendi_sec on public.fsm_geri_bildirim for select to authenticated using (user_id = auth.uid());
revoke all on public.fsm_geri_bildirim from anon;
revoke insert on public.fsm_geri_bildirim from authenticated;      -- ekleme yalnız fonksiyonla
grant select, update, delete on public.fsm_geri_bildirim to authenticated;

-- Yönetici yalnızca durum alanlarını değiştirebilir (gönderilen içerik ve anonimlik değiştirilemez)
create or replace function public.fsm_gb_bekci() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and (new.mesaj is distinct from old.mesaj or new.puan <> old.puan or new.kategori <> old.kategori
      or new.adimi_paylas <> old.adimi_paylas or new.user_id is distinct from old.user_id or new.ad is distinct from old.ad
      or new.bolum is distinct from old.bolum or new.arastirma_izni <> old.arastirma_izni or new.gorseller <> old.gorseller
      or (new.kimlik_ozet is distinct from old.kimlik_ozet and new.kimlik_ozet is not null) or new.created_at <> old.created_at) then
    raise exception 'Gönderilen geri bildirimin içeriği değiştirilemez.';
  end if;
  return new;
end $$;
drop trigger if exists fsm_gb_bekci_trg on public.fsm_geri_bildirim;
create trigger fsm_gb_bekci_trg before update on public.fsm_geri_bildirim for each row execute function public.fsm_gb_bekci();

/** Günlük değişen tuzla özet (yalnız hız sınırı için). Eski tuzlar ve 2 günden eski özetler silinir. */
create or replace function public.fsm_gb_ozet(p_uid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  delete from public.fsm_gb_tuz where gun < current_date - 1;
  update public.fsm_geri_bildirim set kimlik_ozet = null where kimlik_ozet is not null and created_at < now() - interval '2 days';
  select tuz into t from public.fsm_gb_tuz where gun = current_date;
  if t is null then
    insert into public.fsm_gb_tuz (gun, tuz) values (current_date, gen_random_uuid()::text || gen_random_uuid()::text)
      on conflict (gun) do nothing;
    select tuz into t from public.fsm_gb_tuz where gun = current_date;
  end if;
  return encode(sha256(convert_to(p_uid::text || ':' || t, 'UTF8')), 'hex');
end $$;
revoke execute on function public.fsm_gb_ozet(uuid) from public, anon, authenticated;

/** Ortak ekleme (doğrudan çağrılamaz): denetim, hız sınırı (günde 5), uygunsuz içerik filtresi, yönetici bildirimi. */
create or replace function public.fsm_gb_ekle_ic(
  p_uid uuid, p_kategori text, p_puan integer, p_mesaj text, p_adimi_paylas boolean, p_yanit_istiyor boolean,
  p_arastirma boolean, p_gorseller text[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  oz text; n integer; v_ad text; v_dep text; v_fak text; yeni uuid; g text; a record; msg text := nullif(btrim(coalesce(p_mesaj, '')), '');
  paylas boolean := coalesce(p_adimi_paylas, false);
begin
  if p_uid is null then raise exception 'Oturum gerekli.'; end if;
  if p_kategori not in ('oneri', 'hata', 'tesekkur', 'diger') then raise exception 'Geçersiz kategori.'; end if;
  if p_puan is null or p_puan not between 1 and 5 then raise exception 'Lütfen 1-5 arası puan ver.'; end if;
  if msg is not null and char_length(msg) < 3 then raise exception 'Mesaj en az 3 karakter olmalı.'; end if;
  if msg is not null and char_length(msg) > 2000 then raise exception 'Mesaj en fazla 2000 karakter olabilir.'; end if;
  if msg is not null and public.is_inappropriate(msg) then raise exception 'Mesajında uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.'; end if;
  if cardinality(coalesce(p_gorseller, '{}')) > 3 then raise exception 'En fazla 3 görsel eklenebilir.'; end if;
  foreach g in array coalesce(p_gorseller, '{}') loop
    if not (g ~ '^anonim/[0-9a-f-]{36}\.(jpg|png|webp)$' or (paylas and g ~ ('^' || p_uid::text || '/[A-Za-z0-9._-]{1,80}\.(jpg|png|webp)$'))) then
      raise exception 'Geçersiz görsel yolu.';
    end if;
  end loop;
  oz := public.fsm_gb_ozet(p_uid);
  select count(*) into n from public.fsm_geri_bildirim where kimlik_ozet = oz and created_at > now() - interval '24 hours';
  if n >= 5 then raise exception 'Bugün en fazla 5 geri bildirim gönderebilirsin. Teşekkürler, yarın yine yazabilirsin.'; end if;
  if paylas then select name, department, faculty into v_ad, v_dep, v_fak from public.profiles where id = p_uid; end if;
  insert into public.fsm_geri_bildirim (kategori, puan, mesaj, adimi_paylas, user_id, ad, bolum, yanit_istiyor, arastirma_izni, kimlik_ozet, gorseller)
  values (p_kategori, p_puan, msg, paylas,
          case when paylas then p_uid end,
          case when paylas then left(v_ad, 120) end,
          case when paylas then left(nullif(concat_ws(' · ', v_dep, v_fak), ''), 160) end,
          paylas and coalesce(p_yanit_istiyor, false),
          coalesce(p_arastirma, false), oz, coalesce(p_gorseller, '{}'))
  returning id into yeni;
  -- Uygulama içi yönetici bildirimi (anonimse kimlik bilgisi YOK, actor da yok)
  for a in select id from public.profiles where is_admin loop
    perform public.notify(a.id, case when paylas then p_uid end, 'feedback',
      'Yeni geri bildirim: ' || p_puan || '★ · ' || case when paylas then coalesce(v_ad, 'Öğrenci') else 'Anonim' end,
      coalesce(msg, '(yorum yazılmadı)'), '/yonetim?sekme=geri');
  end loop;
  return yeni;
end $$;
revoke execute on function public.fsm_gb_ekle_ic(uuid, text, integer, text, boolean, boolean, boolean, text[]) from public, anon, authenticated;

/** Öğrenci doğrudan (sunucu fonksiyonu yoksa yedek yol). Anonim gönderide görsel kabul edilmez: depolama, yükleyenin kimliğini tutar. */
create or replace function public.fsm_gb_gonder(
  p_kategori text, p_puan integer, p_mesaj text, p_adimi_paylas boolean default false, p_yanit_istiyor boolean default false,
  p_arastirma boolean default false, p_gorseller text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(p_adimi_paylas, false) and cardinality(coalesce(p_gorseller, '{}')) > 0 then
    raise exception 'Anonim gönderide görseller yalnızca sunucu üzerinden eklenebilir.';
  end if;
  return public.fsm_gb_ekle_ic(auth.uid(), p_kategori, p_puan, p_mesaj, p_adimi_paylas, p_yanit_istiyor, p_arastirma, p_gorseller);
end $$;
revoke execute on function public.fsm_gb_gonder(text, integer, text, boolean, boolean, boolean, text[]) from public, anon;
grant execute on function public.fsm_gb_gonder(text, integer, text, boolean, boolean, boolean, text[]) to authenticated;

/** Netlify fonksiyonu (service_role) çağırır: kullanıcı oturumu sunucuda doğrulanır, anonim görseller sahipsiz yüklenir. */
create or replace function public.fsm_gb_sunucu_ekle(
  p_uid uuid, p_kategori text, p_puan integer, p_mesaj text, p_adimi_paylas boolean, p_yanit_istiyor boolean,
  p_arastirma boolean, p_gorseller text[]
) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  return public.fsm_gb_ekle_ic(p_uid, p_kategori, p_puan, p_mesaj, p_adimi_paylas, p_yanit_istiyor, p_arastirma, p_gorseller);
end $$;
revoke execute on function public.fsm_gb_sunucu_ekle(uuid, text, integer, text, boolean, boolean, boolean, text[]) from public, anon, authenticated;
grant execute on function public.fsm_gb_sunucu_ekle(uuid, text, integer, text, boolean, boolean, boolean, text[]) to service_role;

/** Yönetici yanıtı: öğrenci adını paylaşıp yanıt istediyse uygulama içi bildirim alır. */
create or replace function public.fsm_gb_yanitla(p_id uuid, p_yanit text) returns json
language plpgsql security definer set search_path = public as $$
declare r public.fsm_geri_bildirim; y text := nullif(btrim(coalesce(p_yanit, '')), '');
begin
  if not public.is_admin() then raise exception 'Bu işlem için yetkin yok.'; end if;
  if y is null or char_length(y) > 1500 then raise exception 'Yanıt 1-1500 karakter olmalı.'; end if;
  if public.is_inappropriate(y) then raise exception 'Yanıtta uygunsuz ifade var.'; end if;
  update public.fsm_geri_bildirim set yanit = y, yanit_at = now(), yanitlayan = auth.uid(),
         durum = case when durum = 'yeni' then 'okundu' else durum end
   where id = p_id returning * into r;
  if not found then raise exception 'Kayıt bulunamadı.'; end if;
  if r.user_id is not null and r.yanit_istiyor then
    perform public.notify(r.user_id, null, 'gb_yanit', 'Geri bildirimine yanıt geldi', y, '/geri-bildirim?yanit=' || r.id::text);
    return json_build_object('ok', true, 'bildirildi', true);
  end if;
  return json_build_object('ok', true, 'bildirildi', false);
end $$;
revoke execute on function public.fsm_gb_yanitla(uuid, text) from public, anon;
grant execute on function public.fsm_gb_yanitla(uuid, text) to authenticated;

/** Herkese açık özet (kişisel veri yok): eski + yeni geri bildirimlerin ortalaması. */
create or replace function public.fsm_gb_ozet_istatistik() returns json
language sql stable security definer set search_path = public as $$
  with t as (select puan from public.fsm_geri_bildirim union all select rating from public.site_feedback)
  select json_build_object('count', (select count(*) from t), 'average', (select coalesce(round(avg(puan)::numeric, 1), 0) from t));
$$;
grant execute on function public.fsm_gb_ozet_istatistik() to authenticated;

insert into public.fsm_moduller (ad, surum) values ('geri_bildirim_v2', 25)
  on conflict (ad) do update set surum = excluded.surum, updated_at = now();
