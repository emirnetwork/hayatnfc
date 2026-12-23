-- =====================================================================
-- HayatNFC · Doğum tarihi + herkese açık kimlik bilgileri
-- 04'ten SONRA çalıştırın. Tekrar çalıştırmak güvenlidir.
--
--   * participant_profiles.birth_date (gün.ay.yıl) eklenir.
--   * Etiketi okutan HERKES şunları görür:
--       ad + soyadın yalnızca ilk harfi (ör. "Ayşe Y****"), doğum tarihi, kan grubu
--       ve kişinin "herkes" olarak işaretlediği bilgiler.
--     Tam soyad yalnızca görevliye gider; maskeleme veritabanında yapılır,
--     yani tam soyad herkese açık cevapta hiç yer almaz.
-- DİKKAT: 08_acik_riza.sql daha önce çalıştırıldıysa, bu dosyadan sonra onu YENİDEN çalıştırın.
-- =====================================================================

alter table public.participant_profiles add column if not exists birth_date date;
alter table public.participant_profiles drop constraint if exists participant_profiles_birth_date_check;
alter table public.participant_profiles add constraint participant_profiles_birth_date_check
  check (birth_date is null or birth_date between date '1900-01-01' and date '2100-01-01') not valid;

-- "Ayşe Nur Yılmaz" → "Ayşe Nur Y****"  ·  tek kelimelik ad olduğu gibi kalır
create or replace function public.hayatnfc_maskeli_ad(p text)
returns text language plpgsql immutable
set search_path = pg_catalog, public
as $$
declare
  k text[] := regexp_split_to_array(btrim(coalesce(p, '')), '\s+');
  n int := coalesce(array_length(k, 1), 0);
begin
  if n = 0 or k[1] = '' then return null; end if;
  if n = 1 then return k[1]; end if;
  return array_to_string(k[1:n-1], ' ') || ' ' || left(k[n], 1) || repeat('*', greatest(char_length(k[n]) - 1, 0));
end $$;

-- Görevli okuması: doğum tarihi de dönsün
create or replace function public.etiket_oku(p_token text, p_kaynak text default null)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_pid uuid;
  v_profil json;
begin
  if not gorevli_mi() then
    raise exception 'Bu işlem için görevli yetkisi gerekir.';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Geçersiz etiket kodu.';
  end if;

  select participant_id into v_pid
    from nfc_tags where token_hash = etiket_hash(p_token) and is_active;

  if v_pid is null then
    insert into access_audit (staff_user_id, participant_id, action, kaynak)
    values (auth.uid(), null, 'etiket_bulunamadi', hayatnfc_kaynak(p_kaynak));
    return json_build_object('bulundu', false);
  end if;

  select json_build_object('full_name', full_name, 'birth_year', birth_year, 'birth_date', birth_date,
                           'blood_type', blood_type, 'updated_at', updated_at)
    into v_profil
    from participant_profiles where id = v_pid;

  insert into access_audit (staff_user_id, participant_id, action, kaynak)
  values (auth.uid(), v_pid, 'etiket_okundu', hayatnfc_kaynak(p_kaynak));

  return json_build_object('bulundu', true, 'profil', v_profil,
                           'ogeler', hayatnfc_ogeler(v_pid, false));
end $$;
revoke all on function public.etiket_oku(text, text) from public, anon;
grant execute on function public.etiket_oku(text, text) to authenticated;

-- Herkese açık okuma: maskeli ad + doğum tarihi + kan grubu + "herkes" bilgileri
create or replace function public.etiket_herkese_acik(p_token text, p_kaynak text default null)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_pid uuid;
  v_profil json;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Geçersiz etiket kodu.';
  end if;
  select participant_id into v_pid
    from nfc_tags where token_hash = etiket_hash(p_token) and is_active;
  if v_pid is null then
    return json_build_object('bulundu', false);
  end if;

  select json_build_object('full_name', hayatnfc_maskeli_ad(full_name), 'birth_date', birth_date,
                           'birth_year', case when birth_date is null then birth_year end,
                           'blood_type', blood_type)
    into v_profil
    from participant_profiles where id = v_pid;

  insert into access_audit (staff_user_id, participant_id, action, kaynak)
  values (null, v_pid, 'herkese_acik_okundu', hayatnfc_kaynak(p_kaynak));

  return json_build_object('bulundu', true, 'profil', v_profil, 'ogeler', hayatnfc_ogeler(v_pid, true));
end $$;
revoke all on function public.etiket_herkese_acik(text, text) from public;
grant execute on function public.etiket_herkese_acik(text, text) to anon, authenticated;
