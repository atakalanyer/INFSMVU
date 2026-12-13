-- =====================================================================
--  ek-30 · Kulüp temsilciliği OTOMATİK onay (yönetici onayı gerekmez)
--  Supabase > SQL Editor'da çalıştır. Tekrar çalıştırmak güvenlidir.
--  Önce ek-26 çalışmış olmalı.
--  Kayıtta "Kulüp Temsilcisi" seçen kişi, kayıt biter bitmez temsilci olur ve kulübü açılır.
--  Fonksiyonu yalnızca sunucu (service_role) çağırabilir; tarayıcıdan çağrılamaz.
-- =====================================================================
create or replace function public.fsm_temsilci_otomatik(p_user uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare
  b public.fsm_temsilci_basvurulari%rowtype;
  v_claims text;
  v_sub text;
  v_kulup uuid;
begin
  select * into b from public.fsm_temsilci_basvurulari where user_id = p_user and durum = 'bekliyor' order by created_at desc limit 1 for update;
  if not found then raise exception 'Başvuru bulunamadı.'; end if;
  if exists (select 1 from public.clubs where owner_id = b.user_id) then raise exception 'Bu kişinin zaten bir kulübü var.'; end if;
  if exists (select 1 from public.clubs where lower(name) = lower(b.kulup_adi)) then raise exception 'Bu isimde bir kulüp zaten kayıtlı.'; end if;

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
    insert into public.clubs (owner_id, name, verified) values (b.user_id, b.kulup_adi, true) returning id into v_kulup;
  exception when others then
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
    perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
    raise;
  end;
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);

  update public.fsm_temsilci_basvurulari
     set durum = 'onaylandi', karar_notu = 'Otomatik onay', karar_at = now()
   where id = b.id;
  return json_build_object('ok', true, 'kulup', v_kulup);
end $$;
revoke all on function public.fsm_temsilci_otomatik(uuid) from public, anon, authenticated;
grant execute on function public.fsm_temsilci_otomatik(uuid) to service_role;
