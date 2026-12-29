-- =====================================================================
-- HayatNFC · Erişim kayıtlarında etiket ID'si
-- 00–05, 07, 08 ve 09'dan SONRA çalıştırın. Tekrar çalıştırmak güvenlidir.
-- 01, 04, 05, 08 veya 09'u sonradan yeniden çalıştırırsanız bu dosyayı da YENİDEN çalıştırın;
-- o dosyalar aşağıdaki fonksiyonları etiketi kaydetmeyen eski hâline döndürür.
--
--   * Her okuma, bağlama ve iptal kaydına hangi etiketle yapıldığı eklenir.
--   * Etiket kodunun kendisi yine saklanmaz: kayıtta SHA-256 hash'i durur, yönetici
--     ondan üretilen kısa ID'yi görür (ör. 3F9A-12C7). ID'den etiket kodu bulunamaz.
--   * Bir profile bağlı olmayan etiketlerin de ID'si görünür.
--   * Bu dosyadan önceki kayıtlarda etiket bilgisi yoktur; boş kalır.
--   * Kimin neyi görebildiği DEĞİŞMEZ.
-- =====================================================================

alter table public.access_audit add column if not exists token_hash text;

-- Kısa etiket ID'si: hash'in ilk 8 karakteri (sitedeki etiketKimligi() ile aynı)
create or replace function public.hayatnfc_etiket_id(p_token_hash text)
returns text language sql immutable
set search_path = pg_catalog, public
as $$ select upper(left(p_token_hash, 4) || '-' || substr(p_token_hash, 5, 4)) $$;
revoke all on function public.hayatnfc_etiket_id(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1) Görevli okuması
-- ---------------------------------------------------------------------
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
    insert into access_audit (staff_user_id, participant_id, action, kaynak, token_hash)
    values (auth.uid(), null, 'etiket_bulunamadi', hayatnfc_kaynak(p_kaynak), etiket_hash(p_token));
    return json_build_object('bulundu', false);
  end if;

  select json_build_object('full_name', full_name, 'birth_year', birth_year, 'birth_date', birth_date,
                           'blood_type', blood_type, 'updated_at', updated_at)
    into v_profil
    from participant_profiles where id = v_pid;

  insert into access_audit (staff_user_id, participant_id, action, kaynak, token_hash)
  values (auth.uid(), v_pid, 'etiket_okundu', hayatnfc_kaynak(p_kaynak), etiket_hash(p_token));

  return json_build_object('bulundu', true, 'profil', v_profil,
                           'ogeler', hayatnfc_ogeler(v_pid, false));
end $$;
revoke all on function public.etiket_oku(text, text) from public, anon;
grant execute on function public.etiket_oku(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 2) Herkese açık okuma
-- ---------------------------------------------------------------------
create or replace function public.etiket_herkese_acik(p_token text, p_kaynak text default null)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_pid    uuid;
  p        participant_profiles%rowtype;
  v_profil jsonb := '{}'::jsonb;
  v_ogeler json;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Geçersiz etiket kodu.';
  end if;
  select participant_id into v_pid
    from nfc_tags where token_hash = etiket_hash(p_token) and is_active;
  if v_pid is null then
    return json_build_object('bulundu', false);
  end if;

  select * into p from participant_profiles where id = v_pid;
  if not coalesce(p.acik_riza, false) then
    return json_build_object('bulundu', true, 'profil', null, 'ogeler', '[]'::json);
  end if;

  if p.acik_ad then
    v_profil := v_profil || jsonb_build_object('full_name', hayatnfc_maskeli_ad(p.full_name));
  end if;
  if p.acik_dogum then
    v_profil := v_profil || jsonb_build_object('birth_date', p.birth_date,
                  'birth_year', case when p.birth_date is null then p.birth_year end);
  end if;
  if p.acik_kan then
    v_profil := v_profil || jsonb_build_object('blood_type', p.blood_type);
  end if;
  v_ogeler := hayatnfc_ogeler(v_pid, true);

  -- Gerçekten bir bilgi gösterildiyse erişim kaydına yaz
  if v_profil <> '{}'::jsonb or json_array_length(v_ogeler) > 0 then
    insert into access_audit (staff_user_id, participant_id, action, kaynak, token_hash)
    values (null, v_pid, 'herkese_acik_okundu', hayatnfc_kaynak(p_kaynak), etiket_hash(p_token));
  end if;

  return json_build_object('bulundu', true, 'profil', nullif(v_profil, '{}'::jsonb), 'ogeler', v_ogeler);
end $$;
revoke all on function public.etiket_herkese_acik(text, text) from public;
grant execute on function public.etiket_herkese_acik(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) Kullanıcı: etiketi bağla
-- ---------------------------------------------------------------------
create or replace function public.etiket_bagla(p_token text, p_aktivasyon text default null)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  c_deneme constant int := 5;
  v_uid   uuid := auth.uid();
  v_hash  text;
  v_sahip uuid;
  e       uretilen_etiketler%rowtype;
begin
  if v_uid is null then
    raise exception 'Önce giriş yapmalısın.';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Geçersiz etiket kodu.';
  end if;
  if not exists (select 1 from participant_profiles where id = v_uid) then
    raise exception 'Önce sağlık profilini kaydetmelisin.' using hint = 'profil_gerekli';
  end if;

  v_hash := etiket_hash(p_token);
  -- Satırı kilitle: iki kişi aynı anda denerse sırayla işlenir
  select * into e from uretilen_etiketler where token_hash = v_hash for update;
  select participant_id into v_sahip from nfc_tags where token_hash = v_hash;

  if v_sahip is not null and v_sahip <> v_uid then
    raise exception 'Bu etiket başka bir kişiye bağlı.';
  end if;

  -- Kişinin kendi etiketi değilse (ilk bağlama) aktivasyon kodu gerekir
  if v_sahip is null then
    if e.token_hash is null then
      raise exception 'Bu etiket HayatNFC etiket listesinde yok.' using hint = 'tanimsiz';
    end if;
    if e.kilit_bitis > now() then
      raise exception 'Çok fazla yanlış deneme yapıldı.' using hint = 'kilitli',
        detail = ceil(extract(epoch from e.kilit_bitis - now()) / 60)::int::text;
    end if;
    if btrim(coalesce(p_aktivasyon, '')) = '' then
      raise exception 'Aktivasyon kodu gerekli.' using hint = 'kod_gerekli';
    end if;
    if hayatnfc_aktivasyon_hash(v_hash, p_aktivasyon) <> e.aktivasyon_hash then
      if e.hatali_deneme + 1 >= c_deneme then
        update uretilen_etiketler set hatali_deneme = 0, kilit_bitis = now() + interval '15 minutes'
         where token_hash = v_hash;
      else
        update uretilen_etiketler set hatali_deneme = e.hatali_deneme + 1, kilit_bitis = null
         where token_hash = v_hash;
      end if;
      return json_build_object('durum', 'kod_hatali', 'kalan', c_deneme - e.hatali_deneme - 1);
    end if;
    update uretilen_etiketler set hatali_deneme = 0, kilit_bitis = null where token_hash = v_hash;
  end if;

  -- Sahipsiz kalmış aynı etiket kaydı varsa temizle
  delete from nfc_tags where token_hash = v_hash and participant_id is null;

  insert into nfc_tags (participant_id, token_hash, is_active)
  values (v_uid, v_hash, true)
  on conflict (participant_id)
  do update set token_hash = excluded.token_hash, is_active = true, created_at = now();

  insert into access_audit (staff_user_id, participant_id, action, token_hash)
  values (null, v_uid, 'etiket_baglandi', v_hash);

  return json_build_object('durum', 'baglandi');
end $$;
revoke all on function public.etiket_bagla(text, text) from public, anon;
grant execute on function public.etiket_bagla(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) Kullanıcı: etiketi iptal et
-- ---------------------------------------------------------------------
create or replace function public.etiket_iptal()
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null then raise exception 'Önce giriş yapmalısın.'; end if;
  update nfc_tags set is_active = false where participant_id = auth.uid();
  insert into access_audit (staff_user_id, participant_id, action, token_hash)
  values (null, auth.uid(), 'etiket_iptal',
          (select token_hash from nfc_tags where participant_id = auth.uid()));
  return json_build_object('durum', 'iptal');
end $$;
revoke all on function public.etiket_iptal() from public, anon;
grant execute on function public.etiket_iptal() to authenticated;

-- ---------------------------------------------------------------------
-- 5) Yönetici: erişim kayıtları (etiket ID'siyle)
-- ---------------------------------------------------------------------
drop function if exists public.erisim_kayitlari(int);
create or replace function public.erisim_kayitlari(p_limit int default 30)
returns table (zaman timestamptz, islem text, gorevli text, kisi text, kaynak text, etiket text)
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
           coalesce(p.full_name, '—')::text,
           a.kaynak,
           hayatnfc_etiket_id(a.token_hash)
      from access_audit a
      left join auth.users u on u.id = a.staff_user_id
      left join participant_profiles p on p.id = a.participant_id
     order by a.accessed_at desc
     limit least(greatest(p_limit, 1), 200);
end $$;
revoke all on function public.erisim_kayitlari(int) from public, anon;
grant execute on function public.erisim_kayitlari(int) to authenticated;

-- Kontrol: bir satır listelenmeli (token_hash)
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'access_audit' and column_name = 'token_hash';
