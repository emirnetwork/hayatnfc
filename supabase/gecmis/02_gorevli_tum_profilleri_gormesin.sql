-- =====================================================================
-- HayatNFC · Görevli artık TÜM profilleri listeleyemesin
-- 01_etiket_eslestirme.sql'den SONRA çalıştırın.
--
-- Eski sürümde görevli paneli participant_profiles tablosundaki herkesi
-- listeliyordu. Artık görevli yalnızca etiket_oku() ile, okuttuğu kişiyi görür.
-- Bu dosya:
--   1) participant_profiles üzerinde staff_roles'a bakan SELECT/ALL
--      politikalarını bulup kaldırır (adlarını "NOTICE" olarak yazar),
--   2) kullanıcının yalnızca kendi profilini görüp düzenleyebildiği
--      politikaları (yoksa) oluşturur.
-- =====================================================================

do $$
declare r record;
begin
  for r in select policyname from pg_policies
            where schemaname = 'public' and tablename = 'participant_profiles'
              and cmd in ('SELECT', 'ALL')
              and (coalesce(qual, '') ilike '%staff%' or coalesce(qual, '') ilike '%authorized%'
                   or coalesce(qual, '') = 'true')
  loop
    raise notice 'Kaldırılan politika: %', r.policyname;
    execute format('drop policy %I on public.participant_profiles', r.policyname);
  end loop;
end $$;

alter table public.participant_profiles enable row level security;

drop policy if exists "hayatnfc_kendi_profilini_gorur"    on public.participant_profiles;
drop policy if exists "hayatnfc_kendi_profilini_ekler"    on public.participant_profiles;
drop policy if exists "hayatnfc_kendi_profilini_gunceller" on public.participant_profiles;

create policy "hayatnfc_kendi_profilini_gorur" on public.participant_profiles
  for select to authenticated using (id = auth.uid());
create policy "hayatnfc_kendi_profilini_ekler" on public.participant_profiles
  for insert to authenticated with check (id = auth.uid());
create policy "hayatnfc_kendi_profilini_gunceller" on public.participant_profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Kontrol: kalan politikalar
select policyname, cmd, qual from pg_policies
 where schemaname = 'public' and tablename = 'participant_profiles'
 order by policyname;
