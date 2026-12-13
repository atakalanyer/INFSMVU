-- =====================================================================
--  ek-29 · "permission denied for function setting_int" ONARIMI (tekrar çalıştırılabilir)
--  Hikâye/gönderi paylaşırken veritabanı setting_int fonksiyonunu çağırıyor,
--  ama giriş yapmış kullanıcıların bu fonksiyonu çalıştırma yetkisi yok.
--  Bu dosya o adlı tüm fonksiyonlara yetki verir. Veri SİLMEZ.
-- =====================================================================
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as fn, n.nspname as sch
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.proname in ('setting_int', 'setting_text', 'setting_bool', 'setting_num', 'setting_get', 'get_setting')
      and n.nspname not in ('pg_catalog', 'information_schema')
  loop
    execute format('grant usage on schema %I to anon, authenticated, service_role', r.sch);
    execute format('grant execute on function %s to anon, authenticated, service_role', r.fn);
    raise notice 'Yetki verildi: %', r.fn;
  end loop;
end $$;

-- Kontrol: hangi şemada, kimin yetkisiyle çalışıyor?
select n.nspname as sema, p.proname as ad, pg_get_function_identity_arguments(p.oid) as parametre,
       p.prosecdef as security_definer,
       has_function_privilege('authenticated', p.oid, 'execute') as giris_yapan_calistirabilir
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where p.proname like 'setting%' and n.nspname not in ('pg_catalog', 'information_schema');
