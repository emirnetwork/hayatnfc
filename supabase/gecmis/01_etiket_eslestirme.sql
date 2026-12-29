-- =====================================================================
-- HayatNFC · Etiket–profil eşleştirme ve erişim kaydı
-- Supabase → SQL Editor'de BİR KEZ çalıştırın. Tekrar çalıştırmak güvenlidir.
--
-- Mantık:
--   * Etikette yalnızca rastgele bir kod var. Veritabanı kodun kendisini değil,
--     SHA-256 hash'ini (nfc_tags.token_hash) saklar.
--   * Kullanıcı kendi etiketini kendi profiline bağlar  → etiket_bagla()
--   * Görevli etiketi okutur, yalnızca O kişinin profilini görür → etiket_oku()
--     Her okuma access_audit tablosuna yazılır.
--   * Tablolara doğrudan değil, yalnızca bu fonksiyonlar üzerinden erişilir.
-- DİKKAT: 09_etiket_listesi.sql daha önce çalıştırıldıysa, bu dosyadan sonra onu YENİDEN çalıştırın.
-- =====================================================================

-- Yardımcı: etiket kodunun hash'i (PostgreSQL'in yerleşik sha256 fonksiyonu)
create or replace function public.etiket_hash(p_token text)
returns text language sql immutable
set search_path = pg_catalog, public
as $$ select encode(sha256(convert_to(p_token, 'UTF8')), 'hex') $$;

-- Yardımcı: oturumdaki kişi görevli mi? (responder veya admin)
create or replace function public.gorevli_mi()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$ select exists (select 1 from public.staff_roles
                     where user_id = auth.uid() and role in ('responder', 'admin')) $$;

-- Yardımcı: oturumdaki kişi yönetici mi?
create or replace function public.yonetici_mi()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$ select exists (select 1 from public.staff_roles
                     where user_id = auth.uid() and role = 'admin') $$;

-- ---------------------------------------------------------------------
-- 1) Kullanıcı: etiketi kendi profiline bağla
--    Bir kişinin tek aktif etiketi olur; yeni etiket eskisinin yerini alır.
-- ---------------------------------------------------------------------
create or replace function public.etiket_bagla(p_token text)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid  uuid := auth.uid();
  v_hash text;
  v_sahip uuid;
begin
  if v_uid is null then
    raise exception 'Önce giriş yapmalısın.';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Geçersiz etiket kodu.';
  end if;
  if not exists (select 1 from participant_profiles where id = v_uid) then
    raise exception 'Önce sağlık profilini kaydetmelisin.';
  end if;

  v_hash := etiket_hash(p_token);
  select participant_id into v_sahip from nfc_tags where token_hash = v_hash;

  if v_sahip is not null and v_sahip <> v_uid then
    raise exception 'Bu etiket başka bir kişiye bağlı.';
  end if;

  -- Sahipsiz kalmış aynı etiket kaydı varsa temizle
  delete from nfc_tags where token_hash = v_hash and participant_id is null;

  insert into nfc_tags (participant_id, token_hash, is_active)
  values (v_uid, v_hash, true)
  on conflict (participant_id)
  do update set token_hash = excluded.token_hash, is_active = true, created_at = now();

  insert into access_audit (staff_user_id, participant_id, action)
  values (null, v_uid, 'etiket_baglandi');

  return json_build_object('durum', 'baglandi');
end $$;

-- ---------------------------------------------------------------------
-- 2) Kullanıcı: kendi etiketinin durumu
-- ---------------------------------------------------------------------
create or replace function public.etiket_durumum()
returns json language sql stable security definer
set search_path = pg_catalog, public
as $$
  select coalesce(
    (select json_build_object('bagli', true, 'aktif', is_active, 'tarih', created_at)
       from nfc_tags where participant_id = auth.uid()),
    json_build_object('bagli', false))
$$;

-- ---------------------------------------------------------------------
-- 3) Kullanıcı: etiketi iptal et (kaybolursa)
-- ---------------------------------------------------------------------
create or replace function public.etiket_iptal()
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null then raise exception 'Önce giriş yapmalısın.'; end if;
  update nfc_tags set is_active = false where participant_id = auth.uid();
  insert into access_audit (staff_user_id, participant_id, action)
  values (null, auth.uid(), 'etiket_iptal');
  return json_build_object('durum', 'iptal');
end $$;

-- ---------------------------------------------------------------------
-- 4) Görevli: etiketi okut → yalnızca o kişinin profili
--    Her deneme (bulunsun bulunmasın) erişim kaydına yazılır.
-- ---------------------------------------------------------------------
create or replace function public.etiket_oku(p_token text)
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
    insert into access_audit (staff_user_id, participant_id, action)
    values (auth.uid(), null, 'etiket_bulunamadi');
    return json_build_object('bulundu', false);
  end if;

  select json_build_object(
           'full_name', full_name, 'birth_year', birth_year, 'blood_type', blood_type,
           'allergies', allergies, 'medications', medications, 'health_notes', health_notes,
           'updated_at', updated_at)
    into v_profil
    from participant_profiles where id = v_pid;

  insert into access_audit (staff_user_id, participant_id, action)
  values (auth.uid(), v_pid, 'etiket_okundu');

  return json_build_object('bulundu', true, 'profil', v_profil);
end $$;

-- ---------------------------------------------------------------------
-- 5) Yönetici: son erişim kayıtları (isimlerle)
-- ---------------------------------------------------------------------
create or replace function public.erisim_kayitlari(p_limit int default 30)
returns table (zaman timestamptz, islem text, gorevli text, kisi text)
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
begin
  if not yonetici_mi() then
    raise exception 'Bu işlem için yönetici yetkisi gerekir.';
  end if;
  return query
    select a.accessed_at, a.action,
           coalesce(u.email, '—')::text,
           coalesce(p.full_name, '—')::text
      from access_audit a
      left join auth.users u on u.id = a.staff_user_id
      left join participant_profiles p on p.id = a.participant_id
     order by a.accessed_at desc
     limit least(greatest(p_limit, 1), 200);
end $$;

-- ---------------------------------------------------------------------
-- Gerekli kısıtlar ve varsayılanlar (yoksa eklenir)
-- ---------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'nfc_tags'
                 and indexdef ilike '%unique%(participant_id)%') then
    create unique index nfc_tags_participant_id_key on public.nfc_tags (participant_id);
  end if;
  if not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'nfc_tags'
                 and indexdef ilike '%unique%(token_hash)%') then
    create unique index nfc_tags_token_hash_key on public.nfc_tags (token_hash);
  end if;
end $$;
alter table public.nfc_tags      alter column id set default gen_random_uuid();
alter table public.nfc_tags      alter column is_active set default true;
alter table public.nfc_tags      alter column created_at set default now();
alter table public.access_audit  alter column accessed_at set default now();

-- ---------------------------------------------------------------------
-- Yetkiler: tablolara doğrudan erişim kapalı, yalnızca fonksiyonlar
-- ---------------------------------------------------------------------
alter table public.nfc_tags     enable row level security;
alter table public.access_audit enable row level security;
revoke all on public.nfc_tags, public.access_audit from anon, authenticated;

revoke all on function public.etiket_bagla(text), public.etiket_durumum(), public.etiket_iptal(),
                       public.etiket_oku(text), public.erisim_kayitlari(int),
                       public.gorevli_mi(), public.yonetici_mi()
  from public, anon;
grant execute on function public.etiket_bagla(text), public.etiket_durumum(), public.etiket_iptal(),
                          public.etiket_oku(text), public.erisim_kayitlari(int),
                          public.gorevli_mi(), public.yonetici_mi()
  to authenticated;

-- Kontrol: fonksiyonlar oluştu mu?
select proname from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('etiket_bagla','etiket_durumum','etiket_iptal','etiket_oku','erisim_kayitlari','gorevli_mi','yonetici_mi')
 order by proname;
