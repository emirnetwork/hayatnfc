-- =====================================================================
-- HayatNFC · 12) Canlı projeyi tek kurulum dosyasıyla eşitle
-- YALNIZCA canlı projede, bir kez çalıştırılır (29.12.2026).
--
-- Canlı tablolar ilk başta panelden elle kurulduğu için 00_tablolar.sql'in
-- bazı parçaları canlıda hiç oluşmamıştı. Bu dosya o eksikleri tamamlar:
--   1) Erişim kaydı olan bir kişi silinebilsin: access_audit'teki iki
--      bağlantı "kişi silinince boş bırak" (on delete set null) olur.
--      Bugün bir kullanıcıyı Authentication → Users'tan silmek bu yüzden
--      hata veriyor.
--   2) Ad en fazla 120 karakter, doğum yılı 1900–2100 kontrolü.
--   3) Profil güncellenince updated_at kendiliğinden yenilensin.
--   4) Erişim kayıtlarını tarihe göre hızlı sıralayan index.
-- Tekrar çalıştırılabilir; veri silmez.
-- =====================================================================

alter table public.access_audit drop constraint if exists access_audit_participant_id_fkey;
alter table public.access_audit add constraint access_audit_participant_id_fkey
  foreign key (participant_id) references public.participant_profiles(id) on delete set null;
alter table public.access_audit drop constraint if exists access_audit_staff_user_id_fkey;
alter table public.access_audit add constraint access_audit_staff_user_id_fkey
  foreign key (staff_user_id) references auth.users(id) on delete set null;

alter table public.participant_profiles drop constraint if exists participant_profiles_full_name_check;
alter table public.participant_profiles add constraint participant_profiles_full_name_check
  check (full_name is null or char_length(full_name) <= 120);
alter table public.participant_profiles drop constraint if exists participant_profiles_birth_year_check;
alter table public.participant_profiles add constraint participant_profiles_birth_year_check
  check (birth_year is null or birth_year between 1900 and 2100);

create or replace function public.hayatnfc_guncellendi()
returns trigger language plpgsql
set search_path = pg_catalog, public
as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists hayatnfc_profil_guncellendi on public.participant_profiles;
create trigger hayatnfc_profil_guncellendi before update on public.participant_profiles
  for each row execute function public.hayatnfc_guncellendi();

create index if not exists access_audit_zaman_idx on public.access_audit (accessed_at desc);
