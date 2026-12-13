-- =====================================================================
--  EK 11 — Akışta "Günün sorusu" (tek tıkla mini anket)
--  Supabase > SQL Editor > New query > bu dosyanın TAMAMINI yapıştır > Run
--  ÖNCE schema.sql ve ek-1 ... ek-10 çalıştırılmış olmalı. Tekrar çalıştırmak güvenlidir.
--
--  Nasıl çalışır?
--   • Her gün (İstanbul saatiyle) aşağıdaki listeden sırayla bir soru otomatik seçilir.
--   • Yönetici isterse o günün sorusunu kendisi yazabilir (daily_questions tablosuna satır ekleyerek).
--   • Herkes bir kez oy verir, oy değiştirilemez. Sonuçlar oy verdikten sonra görünür; kimin ne dediği gizlidir.
-- =====================================================================

create table if not exists public.daily_questions (
  id         uuid primary key default gen_random_uuid(),
  day        date not null unique,
  q          text not null check (char_length(q) between 5 and 200),
  options    jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 4),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.daily_answers (
  question_id uuid not null references public.daily_questions(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  option_idx  smallint not null check (option_idx between 0 and 3),
  created_at  timestamptz not null default now(),
  primary key (question_id, user_id)
);

-- Yönetici soru yazarsa içerik filtresi
create or replace function public.daily_questions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare o text;
begin
  -- Günlük otomatik soru (daily_question fonksiyonu içinden) denetimden geçmez
  if auth.uid() is null or current_setting('app.dq_auto', true) = '1' then return new; end if;
  if not public.is_admin() then raise exception 'Yalnızca yönetici soru ekleyebilir.'; end if;
  if public.is_inappropriate(new.q) then raise exception 'Soruda uygunsuz ifadeler var.'; end if;
  for o in select jsonb_array_elements_text(new.options) loop
    if length(btrim(o)) < 1 or length(o) > 60 then raise exception 'Seçenekler 1–60 karakter olmalı.'; end if;
    if public.is_inappropriate(o) then raise exception 'Seçenekte uygunsuz ifadeler var.'; end if;
  end loop;
  new.created_by := auth.uid();
  return new;
end $$;
revoke execute on function public.daily_questions_guard() from public, anon, authenticated;
drop trigger if exists daily_questions_guard_trg on public.daily_questions;
create trigger daily_questions_guard_trg before insert or update on public.daily_questions
  for each row execute function public.daily_questions_guard();

alter table public.daily_questions enable row level security;
alter table public.daily_answers enable row level security;

drop policy if exists dq_select on public.daily_questions;
create policy dq_select on public.daily_questions for select to authenticated using (true);
drop policy if exists dq_admin_insert on public.daily_questions;
create policy dq_admin_insert on public.daily_questions for insert to authenticated with check (public.is_admin());
drop policy if exists dq_admin_update on public.daily_questions;
create policy dq_admin_update on public.daily_questions for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists dq_admin_delete on public.daily_questions;
create policy dq_admin_delete on public.daily_questions for delete to authenticated using (public.is_admin());

drop policy if exists da_select_own on public.daily_answers;
create policy da_select_own on public.daily_answers for select to authenticated using (user_id = auth.uid());
drop policy if exists da_insert_own on public.daily_answers;
create policy da_insert_own on public.daily_answers for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.daily_questions q
                where q.id = question_id and option_idx < jsonb_array_length(q.options))
  );
revoke update, delete on public.daily_answers from authenticated;
grant select, insert on public.daily_answers to authenticated;
grant select on public.daily_questions to authenticated;

-- Bugünün sorusu (yoksa listeden seçilip oluşturulur) + oy sayıları (yalnızca oy verdiysen) + senin oyun.
create or replace function public.daily_question()
returns table(id uuid, q text, options jsonb, counts integer[], mine smallint, total integer)
language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Europe/Istanbul')::date;
  pool jsonb := '[
    {"q":"Finallere en çok nerede çalışırsın?","o":["Kütüphane","Kafede","Evde / yurtta","Kampüste boş sınıfta"]},
    {"q":"Kampüste en sevdiğin mola?","o":["Çay + simit","Kahve","Yürüyüş","Arkadaşlarla sohbet"]},
    {"q":"Bu dönem en çok hangi beceriyi geliştirmek istiyorsun?","o":["Yazılım","Tasarım","Yabancı dil","Sunum / iletişim"]},
    {"q":"Bir kulüp etkinliğinde seni en çok ne çeker?","o":["Konuşmacı","Atölye","Gezi","Yarışma"]},
    {"q":"Ders notlarını nasıl tutarsın?","o":["Kâğıt-kalem","Tablet","Bilgisayar","Fotoğraf çekerim"]},
    {"q":"Hangi kampüste daha çok vakit geçiriyorsun?","o":["Haliç","Topkapı","Üsküdar","Diğer"]},
    {"q":"Grup projelerinde genelde hangi roldesin?","o":["Lider","Planlayıcı","Uygulayıcı","Sunucu"]},
    {"q":"Sabah dersi mi, öğleden sonra mı?","o":["Sabahçıyım","Öğleden sonra","Fark etmez"]},
    {"q":"Bu hafta kendine ne kadar zaman ayırdın?","o":["Bolca","Biraz","Hiç fırsat olmadı"]},
    {"q":"Okul dışında en çok ne okursun?","o":["Roman","Tarih","Bilim / teknoloji","Şiir"]},
    {"q":"Hackathona katılmak ister misin?","o":["Evet, takımım hazır","Evet, takım arıyorum","Önce izlemek isterim","Bana göre değil"]},
    {"q":"Staj ya da gönüllülük için en uygun dönem?","o":["Yaz","Kış arası","Dönem içinde yarı zamanlı"]},
    {"q":"Kampüse nasıl geliyorsun?","o":["Toplu taşıma","Yürüyerek","Servis / araç","Bisiklet / scooter"]},
    {"q":"En verimli çalışma yöntemin?","o":["Pomodoro","Uzun odak","Grup çalışması","Son gece :)"]},
    {"q":"Yeni bir kulüp kurulsa hangisi olsun?","o":["Girişimcilik","Fotoğrafçılık","Satranç","Doğa sporları"]},
    {"q":"Bu dönem kaç etkinliğe katıldın?","o":["Hiç","1–2","3–5","5+"]},
    {"q":"Teknolojiyle aran nasıl?","o":["Sürekli yenisini denerim","İhtiyaç kadar","Eski usul severim"]},
    {"q":"İstanbul’da en sevdiğin semt?","o":["Fatih","Üsküdar","Beyoğlu","Kadıköy"]},
    {"q":"Sınav haftası moralin nasıl?","o":["Hazırım 💪","Fena değil","Biraz stresliyim","Yardım! 😅"]},
    {"q":"Mezun olunca ilk hedefin?","o":["İş hayatı","Yüksek lisans","Kendi girişimim","Henüz bilmiyorum"]}
  ]'::jsonb;
  pick jsonb;
  qrow public.daily_questions%rowtype;
begin
  if auth.uid() is null then return; end if;
  select * into qrow from public.daily_questions where day = d;
  if qrow.id is null then
    pick := pool -> ((extract(doy from d)::int) % jsonb_array_length(pool));
    perform set_config('app.dq_auto', '1', true);
    insert into public.daily_questions (day, q, options)
    values (d, pick->>'q', pick->'o')
    on conflict (day) do nothing;
    perform set_config('app.dq_auto', '0', true);
    select * into qrow from public.daily_questions where day = d;
  end if;
  return query
    select qrow.id, qrow.q, qrow.options,
      case when exists (select 1 from public.daily_answers a where a.question_id = qrow.id and a.user_id = auth.uid())
        then array(
          select (select count(*) from public.daily_answers a where a.question_id = qrow.id and a.option_idx = i)::int
          from generate_series(0, jsonb_array_length(qrow.options) - 1) i order by i)
        else null end,
      (select a.option_idx from public.daily_answers a where a.question_id = qrow.id and a.user_id = auth.uid()),
      (select count(*)::int from public.daily_answers a where a.question_id = qrow.id);
end $$;
revoke execute on function public.daily_question() from public, anon;
grant execute on function public.daily_question() to authenticated;

-- Bitti. Sayfayı yenilemen yeterli.
