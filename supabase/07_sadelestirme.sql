-- =====================================================================
-- HayatNFC · Supabase sadeleştirme ve sıkılaştırma
-- 00–05'ten SONRA çalıştırın. Tekrar çalıştırılabilir.
--
-- Bu dosya uygulamanın davranışını DEĞİŞTİRMEZ; yalnızca:
--   1) Kullanılmayan eski tabloları siler (participants, authorized_staff).
--      İkisi de boştur ve ne site ne saha cihazı bunları kullanır.
--   2) participant_profiles üzerindeki ikinci (İngilizce adlı) politika
--      kopyalarını siler. Aynı işi yapan hayatnfc_... politikaları kalır.
--   3) Tablolara doğrudan erişim izinlerini daraltır. Site bu tablolara
--      yalnızca fonksiyonlar (rpc) üzerinden ulaşır; saha cihazı service
--      anahtarı kullandığı için etkilenmez.
--   4) Politikalarda auth.uid() yerine (select auth.uid()) kullanır
--      (Supabase performans önerisi).
--   5) access_audit için iki eksik index ekler.
-- =====================================================================

-- 1) Kullanılmayan eski tablolar
drop table if exists public.participants;
drop table if exists public.authorized_staff;

-- 2) Yinelenen politikalar
drop policy if exists "participant reads own profile"   on public.participant_profiles;
drop policy if exists "participant inserts own profile" on public.participant_profiles;
drop policy if exists "participant updates own profile" on public.participant_profiles;

-- nfc_tags, access_audit ve staff_roles'a site doğrudan erişmez (01'de
-- erişim kapatıldı; rol kontrolü gorevli_mi()/yonetici_mi() ile yapılır).
-- Bu tablolardaki politikalar artık işe yaramıyor.
drop policy if exists "participant reads own tag"   on public.nfc_tags;
drop policy if exists "authorized staff reads tags" on public.nfc_tags;
drop policy if exists "staff can write audit rows"  on public.access_audit;
drop policy if exists "staff can read audit rows"   on public.access_audit;
drop policy if exists "users can read own role"     on public.staff_roles;

-- 3) İzinler
revoke all on public.participant_profiles from anon;
revoke all on public.participant_profiles from authenticated;
grant select, insert, update on public.participant_profiles to authenticated;

revoke all on public.profile_items from anon;
revoke all on public.profile_items from authenticated;
grant select, insert, update, delete on public.profile_items to authenticated;

revoke all on public.staff_roles, public.nfc_tags, public.access_audit from anon, authenticated;

-- 4) Politikaları (select auth.uid()) ile yeniden kur
drop policy if exists "hayatnfc_kendi_profilini_gorur"     on public.participant_profiles;
drop policy if exists "hayatnfc_kendi_profilini_ekler"     on public.participant_profiles;
drop policy if exists "hayatnfc_kendi_profilini_gunceller" on public.participant_profiles;
create policy "hayatnfc_kendi_profilini_gorur" on public.participant_profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "hayatnfc_kendi_profilini_ekler" on public.participant_profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "hayatnfc_kendi_profilini_gunceller" on public.participant_profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists hayatnfc_kendi_ogelerini_yonetir on public.profile_items;
create policy hayatnfc_kendi_ogelerini_yonetir on public.profile_items
  for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- 5) Eksik indexler
create index if not exists access_audit_participant_id_idx on public.access_audit (participant_id);
create index if not exists access_audit_staff_user_id_idx  on public.access_audit (staff_user_id);

-- Kontrol: kalan politikalar (yalnızca hayatnfc_... görünmeli)
select tablename, policyname, cmd from pg_policies
 where schemaname = 'public' order by tablename, policyname;
