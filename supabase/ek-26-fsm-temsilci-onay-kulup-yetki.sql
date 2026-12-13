-- =====================================================================
--  ek-26 · Kulüp temsilciliği YÖNETİCİ ONAYLI + kulüp adına paylaşım yetkisi
--  Supabase > SQL Editor'da çalıştır. Tekrar çalıştırmak güvenlidir.
--  Sıra: ek-21 → ek-22 → ek-24 → ek-25 → ek-26
--
--  Ne yapar?
--   1) fsm_temsilci_basvurulari: kayıtta "Kulüp Temsilcisi" seçen kişi ÖĞRENCİ olarak açılır,
--      başvurusu burada bekler. Rolü yalnızca yönetici onaylayınca alır (fsm_temsilci_karar).
--   2) fsm_temsilci_karar(id, onay, not): yalnız yönetici. Onayda profil rolü club_rep olur ve
--      kulüp (onaylı) açılır; retde başvuru kapanır. Kişiye bildirim gider.
--   3) fsm_kulup_yetkili(kulup): kulübün s ve kurucu hesapları ETKİLENMEZ.
--  Hiçbir tablo silinmez / türü değişmez; profiles_guard ve clubs_guard'a DOKUNULMAZ.
-- =====================================================================

-- 1) Başvuru tablosu -------------------------------------ahibi VE rolü club_rep olan kişi. Duyuru, etkinlik ve
--      pozisyon ekleme politikaları buna bağlandı (öğrenci kulüp adına hiçbir şey paylaşamaz).
--  Mevcut onaylı temsilciler, kulüpler, yönetici---------------
create table if not exists public.fsm_temsilci_basvurulari (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kulup_adi   text not null check (char_length(kulup_adi) between 3 and 80),
  durum       text not null default 'bekliyor' check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
  karar_notu  text check (karar_notu is null or char_length(karar_notu) <= 400),
  karar_veren uuid references public.profiles(id) on delete set null,
  karar_at    timestamptz,
  created_at  timestamptz not null default now()
);
-- Kişi başına tek BEKLEYEN başvuru
create unique index if not exists fsm_temsilci_bekleyen_tek
  on public.fsm_temsilci_basvurulari (user_id) where durum = 'bekliyor';
create index if not exists fsm_temsilci_durum_idx on public.fsm_temsilci_basvurulari (durum, created_at desc);

alter table public.fsm_temsilci_basvurulari enable row level security;
-- Doğrudan yazma YOK (kayıt sunucu anahtarıyla, karar RPC ile). Okuma: kendi başvurun ya da yönetici.
revoke insert, update, delete on public.fsm_temsilci_basvurulari from anon, authenticated;
grant select on public.fsm_temsilci_basvurulari to authenticated;
drop policy if exists fsm_tb_select on public.fsm_temsilci_basvurulari;
create policy fsm_tb_select on public.fsm_temsilci_basvurulari for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- 2) Yönetici kararı ----------------------------------------------------
-- Not: profiles_guard, oturum sahibi (auth.uid()) varken rol değişimini engeller. Bu fonksiyon
-- yalnız YÖNETİCİYE açıktır; rol güncellemesi sırasında JWT bilgisini işlem içinde (set_config ...,
-- true) geçici olarak boşaltır, hemen geri yükler. Böylece koruma tetikleyicileri değiştirilmez.
create or replace function public.fsm_temsilci_karar(p_id uuid, p_onay boolean, p_not text default null)
returns json
language plpgsql security definer set search_path = public as $$
declare
  b public.fsm_temsilci_basvurulari%rowtype;
  v_admin uuid := auth.uid();
  v_claims text;
  v_sub text;
  v_kulup uuid;
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'Bu işlem için yönetici yetkisi gerekir.';
  end if;
  select * into b from public.fsm_temsilci_basvurulari where id = p_id for update;
  if not found then raise exception 'Başvuru bulunamadı.'; end if;
  if b.durum <> 'bekliyor' then raise exception 'Bu başvuru zaten sonuçlandırılmış.'; end if;

  if not p_onay then
    update public.fsm_temsilci_basvurulari
       set durum = 'reddedildi', karar_notu = nullif(left(coalesce(p_not, ''), 400), ''), karar_veren = v_admin, karar_at = now()
     where id = p_id;
    begin
      perform public.notify(b.user_id, v_admin, 'system', 'Kulüp temsilciliği başvurun sonuçlandı',
        coalesce(nullif(left(coalesce(p_not, ''), 200), ''), 'Başvurun şimdilik onaylanmadı.'), '/kulupler');
    exception when others then null;
    end;
    return json_build_object('ok', true, 'durum', 'reddedildi');
  end if;

  if exists (select 1 from public.clubs where owner_id = b.user_id) then
    raise exception 'Bu kişinin zaten bir kulübü var.';
  end if;
  if exists (select 1 from public.clubs where lower(name) = lower(b.kulup_adi)) then
    raise exception 'Bu isimde bir kulüp zaten kayıtlı. Başvuruyu reddedip kişiden farklı bir ad isteyin.';
  end if;

  -- Rolü ver (koruma tetikleyicisi için JWT bilgisini işlem içinde geçici boşalt)
  v_claims := current_setting('request.jwt.claims', true);
  v_sub := current_setting('request.jwt.claim.sub', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    update public.profiles
       set role = 'club_rep',
           headline = coalesce(nullif(headline, ''), left(b.kulup_adi || ' Temsilcisi', 140))
     where id = b.user_id and role = 'student';
    if not found then raise exception 'Kişi öğrenci değil ya da bulunamadı.'; end if;
    insert into public.clubs (owner_id, name, verified) values (b.user_id, b.kulup_adi, true)
      returning id into v_kulup;
  exception when others then
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
    perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
    raise;
  end;
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);

  update public.fsm_temsilci_basvurulari
     set durum = 'onaylandi', karar_notu = nullif(left(coalesce(p_not, ''), 400), ''), karar_veren = v_admin, karar_at = now()
   where id = p_id;
  begin
    perform public.notify(b.user_id, v_admin, 'system', 'Kulüp temsilciliğin onaylandı 🎉',
      'Çıkış yapıp "Kulüp Temsilcisi" seçeneğiyle giriş yaptığında Kulübüm menüsü açılır.', '/kulup-paneli');
  exception when others then null;
  end;
  return json_build_object('ok', true, 'durum', 'onaylandi', 'kulup', v_kulup);
end $$;
revoke all on function public.fsm_temsilci_karar(uuid, boolean, text) from public, anon;
grant execute on function public.fsm_temsilci_karar(uuid, boolean, text) to authenticated;

-- Yönetici listesi (ad + başvuru); e-posta göstermez
create or replace function public.fsm_temsilci_basvuru_listesi()
returns table (id uuid, user_id uuid, ad text, bolum text, kulup_adi text, durum text, karar_notu text, created_at timestamptz, karar_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Bu işlem için yönetici yetkisi gerekir.'; end if;
  return query
    select b.id, b.user_id, p.name, p.department, b.kulup_adi, b.durum, b.karar_notu, b.created_at, b.karar_at
      from public.fsm_temsilci_basvurulari b join public.profiles p on p.id = b.user_id
     order by (b.durum = 'bekliyor') desc, b.created_at desc
     limit 200;
end $$;
revoke all on function public.fsm_temsilci_basvuru_listesi() from public, anon;
grant execute on function public.fsm_temsilci_basvuru_listesi() to authenticated;

-- 3) Kulüp adına paylaşım: sahibi + club_rep rolü ------------------------
create or replace function public.fsm_kulup_yetkili(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.clubs k join public.profiles p on p.id = k.owner_id
     where k.id = c and k.owner_id = auth.uid() and p.role = 'club_rep'
  );
$$;
grant execute on function public.fsm_kulup_yetkili(uuid) to authenticated;

drop policy if exists ann_insert on public.announcements;
create policy ann_insert on public.announcements for insert to authenticated
  with check (author_id = auth.uid() and public.fsm_kulup_yetkili(club_id));

drop policy if exists ev_insert on public.events;
create policy ev_insert on public.events for insert to authenticated
  with check (owner_id = auth.uid() and public.fsm_kulup_yetkili(club_id));

do $$ begin
  if to_regclass('public.club_positions') is not null then
    execute 'drop policy if exists cp_insert on public.club_positions';
    execute 'create policy cp_insert on public.club_positions for insert to authenticated with check (public.fsm_kulup_yetkili(club_id))';
  end if;
end $$;

-- Modül kaydı (ek-21 tablosu)
do $$ begin
  if to_regclass('public.fsm_moduller') is not null then
    insert into public.fsm_moduller (ad, surum) values ('temsilci-onay', 26)
      on conflict (ad) do update set surum = excluded.surum, updated_at = now();
  end if;
end $$;
