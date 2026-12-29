-- =====================================================================
-- HayatNFC · 13) Erişim kayıtlarında gizli ID (etiket kodunun kendisi)
-- 00–12'den SONRA canlı projede çalıştırılır. Tekrar çalıştırmak güvenlidir.
--
--   * Yönetici, erişim kayıtlarında Etiket ID'nin yanında etiketin uzun kodunu da görür.
--   * DİKKAT: Kod artık veritabanında açık hâliyle durur (etiket_kodlari). Bu tabloyu
--     ele geçiren biri, etikete dokunmadan "Herkes" işaretli bilgileri okuyabilir.
--     Tablo bu yüzden doğrudan erişime kapalıdır; yalnızca yönetici listesi okur.
--   * Kod, etiket okutulunca veya bağlanınca kaydedilir. Daha önce okutulmuş etiketin
--     kodu, etiket yeniden okutulunca Etiket ID'si olan eski kayıtlarında da görünür.
--   * Vazgeçmek için: delete from public.etiket_kodlari;  (okuma ve bağlama etkilenmez)
-- =====================================================================

create table if not exists public.etiket_kodlari (
  token_hash text primary key,
  kod        text not null,
  created_at timestamptz not null default now()
);
alter table public.etiket_kodlari enable row level security;
revoke all on public.etiket_kodlari from anon, authenticated;

-- Kodu saklar, erişim kaydına yazılacak hash'i döndürür
create or replace function public.hayatnfc_kod_kaydet(p_token text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_hash text := etiket_hash(p_token);
begin
  insert into etiket_kodlari (token_hash, kod) values (v_hash, p_token)
  on conflict (token_hash) do nothing;
  return v_hash;
end $$;
revoke all on function public.hayatnfc_kod_kaydet(text) from public, anon, authenticated;

create or replace function public.etiket_oku(p_token text, p_kaynak text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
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
    values (auth.uid(), null, 'etiket_bulunamadi', hayatnfc_kaynak(p_kaynak), hayatnfc_kod_kaydet(p_token));
    return json_build_object('bulundu', false);
  end if;

  select json_build_object('full_name', full_name, 'birth_year', birth_year, 'birth_date', birth_date,
                           'blood_type', blood_type, 'updated_at', updated_at)
    into v_profil
    from participant_profiles where id = v_pid;

  insert into access_audit (staff_user_id, participant_id, action, kaynak, token_hash)
  values (auth.uid(), v_pid, 'etiket_okundu', hayatnfc_kaynak(p_kaynak), hayatnfc_kod_kaydet(p_token));

  return json_build_object('bulundu', true, 'profil', v_profil,
                           'ogeler', hayatnfc_ogeler(v_pid, false));
end $_$;
revoke all on function public.etiket_oku(text, text) from public, anon, authenticated;
grant execute on function public.etiket_oku(text, text) to authenticated;

create or replace function public.etiket_herkese_acik(p_token text, p_kaynak text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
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
    values (null, v_pid, 'herkese_acik_okundu', hayatnfc_kaynak(p_kaynak), hayatnfc_kod_kaydet(p_token));
  end if;

  return json_build_object('bulundu', true, 'profil', nullif(v_profil, '{}'::jsonb), 'ogeler', v_ogeler);
end $_$;
revoke all on function public.etiket_herkese_acik(text, text) from public, anon, authenticated;
grant execute on function public.etiket_herkese_acik(text, text) to anon, authenticated;

create or replace function public.etiket_fotografi(p_token text, p_kaynak text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
declare
  p participant_profiles%rowtype;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Geçersiz etiket kodu.';
  end if;
  select pp.* into p
    from nfc_tags n join participant_profiles pp on pp.id = n.participant_id
   where n.token_hash = etiket_hash(p_token) and n.is_active;
  if p.foto_yolu is null or not hayatnfc_foto_gorebilir(p.foto_yolu) then
    return null;
  end if;

  -- Fotoğraftan başka herkese açık bilgi yoksa etiket_herkese_acik() kayıt yazmaz; burada yazılır
  if not gorevli_mi() and not (p.acik_ad or p.acik_dogum or p.acik_kan)
     and not exists (select 1 from profile_items where owner_id = p.id and gorunurluk = 'herkes') then
    insert into access_audit (staff_user_id, participant_id, action, kaynak, token_hash)
    values (null, p.id, 'herkese_acik_okundu', hayatnfc_kaynak(p_kaynak), hayatnfc_kod_kaydet(p_token));
  end if;
  return json_build_object('yol', p.foto_yolu, 'gorunurluk', case when p.acik_foto then 'herkes' else 'gorevli' end);
end $_$;
revoke all on function public.etiket_fotografi(text, text) from public, anon, authenticated;
grant execute on function public.etiket_fotografi(text, text) to anon, authenticated;

create or replace function public.etiket_bagla(p_token text, p_aktivasyon text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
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
  values (null, v_uid, 'etiket_baglandi', hayatnfc_kod_kaydet(p_token));

  return json_build_object('durum', 'baglandi');
end $_$;
revoke all on function public.etiket_bagla(text, text) from public, anon, authenticated;
grant execute on function public.etiket_bagla(text, text) to authenticated;

drop function if exists public.erisim_kayitlari(int);
create or replace function public.erisim_kayitlari(p_limit integer DEFAULT 30) RETURNS TABLE(zaman timestamp with time zone, islem text, gorevli text, kisi text, kaynak text, etiket text, kod text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not yonetici_mi() then
    raise exception 'Bu işlem için yönetici yetkisi gerekir.';
  end if;
  return query
    select a.accessed_at, a.action,
           coalesce(u.email, '—')::text,
           coalesce(p.full_name, '—')::text,
           a.kaynak,
           hayatnfc_etiket_id(a.token_hash),
           k.kod
      from access_audit a
      left join auth.users u on u.id = a.staff_user_id
      left join participant_profiles p on p.id = a.participant_id
      left join etiket_kodlari k on k.token_hash = a.token_hash
     order by a.accessed_at desc
     limit least(greatest(p_limit, 1), 200);
end $$;
revoke all on function public.erisim_kayitlari(int) from public, anon, authenticated;
grant execute on function public.erisim_kayitlari(int) to authenticated;
