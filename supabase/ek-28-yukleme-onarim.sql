-- =====================================================================
--  ek-28 · Paylaşım / dosya yükleme ONARIMI (tekrar çalıştırılabilir)
--  Gönderi, proje ve hikâye fotoğraf/videoları 'posts' kovasına yüklenir.
--  Kova ya da izinler eksik/bozuksa "Dosya yüklenemedi" hatası çıkar; bu dosya hepsini yeniden kurar.
--  Supabase → SQL Editor'a yapıştır → Run. Veri SİLMEZ.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('posts', 'posts', true, 26214400,
   cast('{image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime}' as text array))
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "posts_read" on storage.objects;
create policy "posts_read" on storage.objects for select using (bucket_id = 'posts');
drop policy if exists "posts_write_own" on storage.objects;
create policy "posts_write_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'posts' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "posts_delete_own" on storage.objects;
create policy "posts_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'posts' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));

-- Kontrol: kova var mı, kaç izin tanımlı? (Sonuçta posts satırı ve 3 politika görünmeli)
select b.id as kova, b.public as herkese_acik, b.file_size_limit as sinir,
       (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'posts_%') as izin_sayisi
from storage.buckets b where b.id = 'posts';
