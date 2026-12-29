-- =====================================================================
-- HayatYanımda / HayatNFC · Supabase kurulumu (tek dosya)
--
-- Yeni ve boş bir Supabase projesinde SQL Editor → New query içine
-- bu dosyanın tamamını yapıştırıp Run deyin. Başka dosya gerekmez.
--
-- Bu dosya, eski 00–13 numaralı dosyaların sırayla çalıştırılmasıyla
-- oluşan son durumun aynısını kurar (29.12.2026). Eski dosyalar
-- supabase/gecmis/ klasöründe geçmiş için duruyor; yeni kurulumda çalıştırmayın.
--
-- Tek seferliktir: dolu bir projede tekrar çalıştırmayın, "zaten var"
-- hatası verir ve hiçbir şeyi değiştirmeden geri alır.
--
-- Test verisi isterseniz ardından sentetik_veri.sql dosyasını çalıştırın.
-- =====================================================================

begin;

set check_function_bodies = false;
set search_path = public, extensions;


-- =====================================================================
-- 1) Tablolar
-- =====================================================================

CREATE TABLE public.access_audit (
    id bigint NOT NULL,
    staff_user_id uuid,
    participant_id uuid,
    action text NOT NULL,
    accessed_at timestamp with time zone DEFAULT now() NOT NULL,
    kaynak text,
    token_hash text
);

CREATE TABLE public.etiket_kodlari (
    token_hash text NOT NULL,
    kod text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT etiket_kodlari_pkey PRIMARY KEY (token_hash)
);

CREATE TABLE public.nfc_tags (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    participant_id uuid,
    token_hash text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.participant_profiles (
    id uuid NOT NULL,
    full_name text NOT NULL,
    birth_year integer,
    blood_type text DEFAULT 'Bilinmiyor'::text NOT NULL,
    allergies text,
    medications text,
    health_notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    birth_date date,
    acik_riza boolean DEFAULT false NOT NULL,
    acik_riza_tarihi timestamp with time zone,
    acik_ad boolean DEFAULT false NOT NULL,
    acik_dogum boolean DEFAULT false NOT NULL,
    acik_kan boolean DEFAULT false NOT NULL,
    foto_yolu text,
    acik_foto boolean DEFAULT false NOT NULL,
    CONSTRAINT participant_profiles_birth_year_check CHECK (((birth_year IS NULL) OR ((birth_year >= 1900) AND (birth_year <= 2100)))),
    CONSTRAINT participant_profiles_foto_yolu_check CHECK (((foto_yolu IS NULL) OR (foto_yolu ~ (('^'::text || (id)::text) || '/[A-Za-z0-9-]{8,64}\.jpg$'::text)))),
    CONSTRAINT participant_profiles_full_name_check CHECK (((full_name IS NULL) OR (char_length(full_name) <= 120)))
);

CREATE TABLE public.profile_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    kategori text NOT NULL,
    baslik text,
    deger text NOT NULL,
    gorunurluk text DEFAULT 'gorevli'::text NOT NULL,
    sira integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_items_baslik_check CHECK (((baslik IS NULL) OR (char_length(baslik) <= 60))),
    CONSTRAINT profile_items_deger_check CHECK (((char_length(deger) >= 1) AND (char_length(deger) <= 500))),
    CONSTRAINT profile_items_gorunurluk_check CHECK ((gorunurluk = ANY (ARRAY['herkes'::text, 'gorevli'::text]))),
    CONSTRAINT profile_items_kategori_check CHECK ((kategori = ANY (ARRAY['alerji'::text, 'ilac'::text, 'kronik'::text, 'iletisim'::text, 'cihaz'::text, 'not'::text, 'diger'::text])))
);

CREATE TABLE public.staff_roles (
    user_id uuid NOT NULL,
    role text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT staff_roles_role_check CHECK ((role = ANY (ARRAY['responder'::text, 'admin'::text])))
);

CREATE TABLE public.uretilen_etiketler (
    token_hash text NOT NULL,
    aktivasyon_hash text NOT NULL,
    hatali_deneme integer DEFAULT 0 NOT NULL,
    kilit_bitis timestamp with time zone,
    ureten uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.access_audit ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.access_audit_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


-- =====================================================================
-- 2) Anahtarlar, kontroller ve indexler
-- =====================================================================

ALTER TABLE ONLY public.access_audit
    ADD CONSTRAINT access_audit_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.nfc_tags
    ADD CONSTRAINT nfc_tags_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.participant_profiles
    ADD CONSTRAINT participant_profiles_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.profile_items
    ADD CONSTRAINT profile_items_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.staff_roles
    ADD CONSTRAINT staff_roles_pkey PRIMARY KEY (user_id);
ALTER TABLE ONLY public.uretilen_etiketler
    ADD CONSTRAINT uretilen_etiketler_pkey PRIMARY KEY (token_hash);
ALTER TABLE public.access_audit
    ADD CONSTRAINT access_audit_action_check CHECK ((action = ANY (ARRAY['etiket_okundu'::text, 'etiket_bulunamadi'::text, 'etiket_baglandi'::text, 'etiket_iptal'::text, 'cevrimdisi_okundu'::text, 'cevrimdisi_bulunamadi'::text, 'herkese_acik_okundu'::text]))) NOT VALID;
ALTER TABLE public.participant_profiles
    ADD CONSTRAINT participant_profiles_birth_date_check CHECK (((birth_date IS NULL) OR ((birth_date >= '1900-01-01'::date) AND (birth_date <= '2100-01-01'::date)))) NOT VALID;
ALTER TABLE ONLY public.access_audit
    ADD CONSTRAINT access_audit_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES public.participant_profiles(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.access_audit
    ADD CONSTRAINT access_audit_staff_user_id_fkey FOREIGN KEY (staff_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.nfc_tags
    ADD CONSTRAINT nfc_tags_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES public.participant_profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.participant_profiles
    ADD CONSTRAINT participant_profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.profile_items
    ADD CONSTRAINT profile_items_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.participant_profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.staff_roles
    ADD CONSTRAINT staff_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.uretilen_etiketler
    ADD CONSTRAINT uretilen_etiketler_ureten_fkey FOREIGN KEY (ureten) REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX access_audit_participant_id_idx ON public.access_audit USING btree (participant_id);
CREATE INDEX access_audit_staff_user_id_idx ON public.access_audit USING btree (staff_user_id);
CREATE INDEX access_audit_zaman_idx ON public.access_audit USING btree (accessed_at DESC);
CREATE UNIQUE INDEX nfc_tags_participant_id_key ON public.nfc_tags USING btree (participant_id);
CREATE UNIQUE INDEX nfc_tags_token_hash_key ON public.nfc_tags USING btree (token_hash);
CREATE INDEX participant_profiles_foto_yolu_idx ON public.participant_profiles USING btree (foto_yolu) WHERE (foto_yolu IS NOT NULL);
CREATE INDEX profile_items_owner_idx ON public.profile_items USING btree (owner_id, sira);
CREATE INDEX uretilen_etiketler_ureten_idx ON public.uretilen_etiketler USING btree (ureten);

-- =====================================================================
-- 3) Fonksiyonlar
-- Site tablolara yalnızca bu fonksiyonlarla ulaşır.
-- =====================================================================

CREATE FUNCTION public.etiket_hash(p_token text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$ select encode(sha256(convert_to(p_token, 'UTF8')), 'hex') $$;

CREATE FUNCTION public.hayatnfc_aktivasyon_hash(p_token_hash text, p_kod text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select etiket_hash(p_token_hash || ':' || regexp_replace(upper(coalesce(p_kod, '')), '[^A-Z0-9]', '', 'g'))
$$;

CREATE FUNCTION public.hayatnfc_etiket_id(p_token_hash text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$ select upper(left(p_token_hash, 4) || '-' || substr(p_token_hash, 5, 4)) $$;

CREATE FUNCTION public.hayatnfc_kod_kaydet(p_token text) RETURNS text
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

CREATE FUNCTION public.hayatnfc_foto_gorebilir(p_yol text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select exists (
    select 1 from participant_profiles p
     where p.foto_yolu = p_yol
       and ((p.acik_riza and p.acik_foto)
            or (gorevli_mi() and exists (
                  select 1 from access_audit a
                   where a.participant_id = p.id and a.staff_user_id = auth.uid()
                     and a.action = 'etiket_okundu' and a.accessed_at > now() - interval '10 minutes'))))
$$;

CREATE FUNCTION public.hayatnfc_foto_yer_var() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select count(*) < 3 from storage.objects
   where bucket_id = 'profil-fotograflari' and name like auth.uid()::text || '/%'
$$;

CREATE FUNCTION public.hayatnfc_guncellendi() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$ begin new.updated_at := now(); return new; end $$;

CREATE FUNCTION public.hayatnfc_kaynak(p text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$ select case when p in ('nfc','baglanti','elle','saha') then p else null end $$;

CREATE FUNCTION public.hayatnfc_maskeli_ad(p text) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  k text[] := regexp_split_to_array(btrim(coalesce(p, '')), '\s+');
  n int := coalesce(array_length(k, 1), 0);
begin
  if n = 0 or k[1] = '' then return null; end if;
  if n = 1 then return k[1]; end if;
  return array_to_string(k[1:n-1], ' ') || ' ' || left(k[n], 1) || repeat('*', greatest(char_length(k[n]) - 1, 0));
end $$;

CREATE FUNCTION public.hayatnfc_ogeler(p_pid uuid, p_sadece_herkes boolean) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select coalesce(json_agg(json_build_object('kategori', kategori, 'baslik', baslik,
                                             'deger', deger, 'gorunurluk', gorunurluk)
                           order by sira, created_at), '[]'::json)
    from public.profile_items
   where owner_id = p_pid and (not p_sadece_herkes or gorunurluk = 'herkes')
$$;

CREATE FUNCTION public.hayatnfc_riza_zamani() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not new.acik_riza then
    new.acik_riza_tarihi := null;
  elsif tg_op = 'INSERT' then
    new.acik_riza_tarihi := now();
  elsif not old.acik_riza then
    new.acik_riza_tarihi := now();
  else
    new.acik_riza_tarihi := old.acik_riza_tarihi;
  end if;
  return new;
end $$;

CREATE FUNCTION public.erisim_kayitlari(p_limit integer DEFAULT 30) RETURNS TABLE(zaman timestamp with time zone, islem text, gorevli text, kisi text, kaynak text, etiket text, kod text)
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

CREATE FUNCTION public.etiket_bagla(p_token text, p_aktivasyon text DEFAULT NULL::text) RETURNS json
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

CREATE FUNCTION public.etiket_durumum() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select coalesce(
    (select json_build_object('bagli', true, 'aktif', is_active, 'tarih', created_at)
       from nfc_tags where participant_id = auth.uid()),
    json_build_object('bagli', false))
$$;

CREATE FUNCTION public.etiket_fotografi(p_token text, p_kaynak text DEFAULT NULL::text) RETURNS json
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

CREATE FUNCTION public.etiket_herkese_acik(p_token text, p_kaynak text DEFAULT NULL::text) RETURNS json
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

CREATE FUNCTION public.etiket_iptal() RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if auth.uid() is null then raise exception 'Önce giriş yapmalısın.'; end if;
  update nfc_tags set is_active = false where participant_id = auth.uid();
  insert into access_audit (staff_user_id, participant_id, action, token_hash)
  values (null, auth.uid(), 'etiket_iptal',
          (select token_hash from nfc_tags where participant_id = auth.uid()));
  return json_build_object('durum', 'iptal');
end $$;

CREATE FUNCTION public.etiket_oku(p_token text, p_kaynak text DEFAULT NULL::text) RETURNS json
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

CREATE FUNCTION public.etiket_uret(p_token text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
declare
  -- Karışan karakterler (0/O, 1/I) yok
  c_harf constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_hash text;
  v_rast bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_kod  text := '';
  i      int;
begin
  if not yonetici_mi() then
    raise exception 'Bu işlem için yönetici yetkisi gerekir.';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Geçersiz etiket kodu.';
  end if;
  v_hash := etiket_hash(p_token);
  if exists (select 1 from nfc_tags where token_hash = v_hash and participant_id is not null) then
    raise exception 'Bu etiket zaten bir hesaba bağlı; yeni aktivasyon kodu gerekmez.';
  end if;

  -- uuid'nin 6. ve 8. baytları sürüm bilgisi taşır; yalnızca tamamen rastgele baytlar kullanılır
  foreach i in array array[0, 1, 2, 3, 4, 5, 7, 9] loop
    v_kod := v_kod || substr(c_harf, get_byte(v_rast, i) % 32 + 1, 1);
  end loop;

  insert into uretilen_etiketler (token_hash, aktivasyon_hash, ureten)
  values (v_hash, hayatnfc_aktivasyon_hash(v_hash, v_kod), auth.uid())
  on conflict (token_hash) do update
    set aktivasyon_hash = excluded.aktivasyon_hash, ureten = excluded.ureten,
        hatali_deneme = 0, kilit_bitis = null, created_at = now();

  return json_build_object('aktivasyon', left(v_kod, 4) || '-' || right(v_kod, 4));
end $_$;

CREATE FUNCTION public.gorevli_mi() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$ select exists (select 1 from public.staff_roles
                     where user_id = auth.uid() and role in ('responder', 'admin')) $$;

CREATE FUNCTION public.profil_ogelerini_kaydet(p_ogeler jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_uid uuid := auth.uid();
  v_say int;
begin
  if v_uid is null then raise exception 'Önce giriş yapmalısın.'; end if;
  if not exists (select 1 from participant_profiles where id = v_uid) then
    raise exception 'Önce sağlık profilini kaydetmelisin.';
  end if;
  if p_ogeler is null or jsonb_typeof(p_ogeler) <> 'array' then
    raise exception 'Geçersiz bilgi listesi.';
  end if;
  v_say := jsonb_array_length(p_ogeler);
  if v_say > 50 then raise exception 'En fazla 50 bilgi eklenebilir.'; end if;

  delete from profile_items where owner_id = v_uid;
  insert into profile_items (owner_id, kategori, baslik, deger, gorunurluk, sira)
  select v_uid, o->>'kategori',
         nullif(btrim(coalesce(o->>'baslik', '')), ''),
         btrim(o->>'deger'),
         coalesce(o->>'gorunurluk', 'gorevli'),
         (ord - 1)::int
    from jsonb_array_elements(p_ogeler) with ordinality as t(o, ord)
   where btrim(coalesce(o->>'deger', '')) <> '';

  return json_build_object('kaydedilen', (select count(*) from profile_items where owner_id = v_uid));
end $$;

CREATE FUNCTION public.yonetici_mi() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$ select exists (select 1 from public.staff_roles
                     where user_id = auth.uid() and role = 'admin') $$;


SET default_tablespace = '';

SET default_table_access_method = heap;


-- =====================================================================
-- 4) Tetikleyiciler
-- =====================================================================

CREATE TRIGGER hayatnfc_profil_guncellendi BEFORE UPDATE ON public.participant_profiles FOR EACH ROW EXECUTE FUNCTION public.hayatnfc_guncellendi();
CREATE TRIGGER hayatnfc_riza_zamani BEFORE INSERT OR UPDATE ON public.participant_profiles FOR EACH ROW EXECUTE FUNCTION public.hayatnfc_riza_zamani();

-- =====================================================================
-- 5) Satır güvenliği (RLS) ve politikalar
-- nfc_tags, access_audit, staff_roles, uretilen_etiketler ve etiket_kodlari bilerek politikasızdır: onlara yalnızca fonksiyonlar erişir.
-- =====================================================================

ALTER TABLE public.access_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etiket_kodlari ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfc_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uretilen_etiketler ENABLE ROW LEVEL SECURITY;

CREATE POLICY hayatnfc_kendi_ogelerini_yonetir ON public.profile_items TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY hayatnfc_kendi_profilini_ekler ON public.participant_profiles FOR INSERT TO authenticated WITH CHECK ((id = ( SELECT auth.uid() AS uid)));

CREATE POLICY hayatnfc_kendi_profilini_gorur ON public.participant_profiles FOR SELECT TO authenticated USING ((id = ( SELECT auth.uid() AS uid)));

CREATE POLICY hayatnfc_kendi_profilini_gunceller ON public.participant_profiles FOR UPDATE TO authenticated USING ((id = ( SELECT auth.uid() AS uid))) WITH CHECK ((id = ( SELECT auth.uid() AS uid)));


-- =====================================================================
-- 6) İzinler
-- Supabase yeni nesnelere varsayılan olarak anon/authenticated izni verir; önce hepsi kapatılır, sonra yalnızca gerekenler açılır.
-- =====================================================================

revoke all on public.access_audit, public.etiket_kodlari, public.nfc_tags, public.participant_profiles, public.profile_items, public.staff_roles, public.uretilen_etiketler from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

REVOKE ALL ON FUNCTION public.erisim_kayitlari(p_limit integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.erisim_kayitlari(p_limit integer) TO authenticated;
GRANT ALL ON FUNCTION public.erisim_kayitlari(p_limit integer) TO service_role;
REVOKE ALL ON FUNCTION public.etiket_bagla(p_token text, p_aktivasyon text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.etiket_bagla(p_token text, p_aktivasyon text) TO authenticated;
GRANT ALL ON FUNCTION public.etiket_bagla(p_token text, p_aktivasyon text) TO service_role;
REVOKE ALL ON FUNCTION public.etiket_durumum() FROM PUBLIC;
GRANT ALL ON FUNCTION public.etiket_durumum() TO authenticated;
GRANT ALL ON FUNCTION public.etiket_durumum() TO service_role;
REVOKE ALL ON FUNCTION public.etiket_fotografi(p_token text, p_kaynak text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.etiket_fotografi(p_token text, p_kaynak text) TO anon;
GRANT ALL ON FUNCTION public.etiket_fotografi(p_token text, p_kaynak text) TO authenticated;
GRANT ALL ON FUNCTION public.etiket_fotografi(p_token text, p_kaynak text) TO service_role;
GRANT ALL ON FUNCTION public.etiket_hash(p_token text) TO anon;
GRANT ALL ON FUNCTION public.etiket_hash(p_token text) TO authenticated;
GRANT ALL ON FUNCTION public.etiket_hash(p_token text) TO service_role;
REVOKE ALL ON FUNCTION public.etiket_herkese_acik(p_token text, p_kaynak text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.etiket_herkese_acik(p_token text, p_kaynak text) TO anon;
GRANT ALL ON FUNCTION public.etiket_herkese_acik(p_token text, p_kaynak text) TO authenticated;
GRANT ALL ON FUNCTION public.etiket_herkese_acik(p_token text, p_kaynak text) TO service_role;
REVOKE ALL ON FUNCTION public.etiket_iptal() FROM PUBLIC;
GRANT ALL ON FUNCTION public.etiket_iptal() TO authenticated;
GRANT ALL ON FUNCTION public.etiket_iptal() TO service_role;
REVOKE ALL ON FUNCTION public.etiket_oku(p_token text, p_kaynak text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.etiket_oku(p_token text, p_kaynak text) TO authenticated;
GRANT ALL ON FUNCTION public.etiket_oku(p_token text, p_kaynak text) TO service_role;
REVOKE ALL ON FUNCTION public.etiket_uret(p_token text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.etiket_uret(p_token text) TO authenticated;
GRANT ALL ON FUNCTION public.etiket_uret(p_token text) TO service_role;
REVOKE ALL ON FUNCTION public.gorevli_mi() FROM PUBLIC;
GRANT ALL ON FUNCTION public.gorevli_mi() TO authenticated;
GRANT ALL ON FUNCTION public.gorevli_mi() TO service_role;
REVOKE ALL ON FUNCTION public.hayatnfc_aktivasyon_hash(p_token_hash text, p_kod text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.hayatnfc_aktivasyon_hash(p_token_hash text, p_kod text) TO service_role;
REVOKE ALL ON FUNCTION public.hayatnfc_etiket_id(p_token_hash text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.hayatnfc_etiket_id(p_token_hash text) TO service_role;
REVOKE ALL ON FUNCTION public.hayatnfc_kod_kaydet(p_token text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.hayatnfc_kod_kaydet(p_token text) TO service_role;
REVOKE ALL ON FUNCTION public.hayatnfc_foto_gorebilir(p_yol text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.hayatnfc_foto_gorebilir(p_yol text) TO anon;
GRANT ALL ON FUNCTION public.hayatnfc_foto_gorebilir(p_yol text) TO authenticated;
GRANT ALL ON FUNCTION public.hayatnfc_foto_gorebilir(p_yol text) TO service_role;
REVOKE ALL ON FUNCTION public.hayatnfc_foto_yer_var() FROM PUBLIC;
GRANT ALL ON FUNCTION public.hayatnfc_foto_yer_var() TO authenticated;
GRANT ALL ON FUNCTION public.hayatnfc_foto_yer_var() TO service_role;
GRANT ALL ON FUNCTION public.hayatnfc_guncellendi() TO anon;
GRANT ALL ON FUNCTION public.hayatnfc_guncellendi() TO authenticated;
GRANT ALL ON FUNCTION public.hayatnfc_guncellendi() TO service_role;
GRANT ALL ON FUNCTION public.hayatnfc_kaynak(p text) TO anon;
GRANT ALL ON FUNCTION public.hayatnfc_kaynak(p text) TO authenticated;
GRANT ALL ON FUNCTION public.hayatnfc_kaynak(p text) TO service_role;
GRANT ALL ON FUNCTION public.hayatnfc_maskeli_ad(p text) TO anon;
GRANT ALL ON FUNCTION public.hayatnfc_maskeli_ad(p text) TO authenticated;
GRANT ALL ON FUNCTION public.hayatnfc_maskeli_ad(p text) TO service_role;
REVOKE ALL ON FUNCTION public.hayatnfc_ogeler(p_pid uuid, p_sadece_herkes boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.hayatnfc_ogeler(p_pid uuid, p_sadece_herkes boolean) TO service_role;
GRANT ALL ON FUNCTION public.hayatnfc_riza_zamani() TO anon;
GRANT ALL ON FUNCTION public.hayatnfc_riza_zamani() TO authenticated;
GRANT ALL ON FUNCTION public.hayatnfc_riza_zamani() TO service_role;
REVOKE ALL ON FUNCTION public.profil_ogelerini_kaydet(p_ogeler jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.profil_ogelerini_kaydet(p_ogeler jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.profil_ogelerini_kaydet(p_ogeler jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.yonetici_mi() FROM PUBLIC;
GRANT ALL ON FUNCTION public.yonetici_mi() TO authenticated;
GRANT ALL ON FUNCTION public.yonetici_mi() TO service_role;
GRANT ALL ON TABLE public.access_audit TO service_role;
GRANT ALL ON SEQUENCE public.access_audit_id_seq TO anon;
GRANT ALL ON SEQUENCE public.access_audit_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.access_audit_id_seq TO service_role;
GRANT ALL ON TABLE public.etiket_kodlari TO service_role;
GRANT ALL ON TABLE public.nfc_tags TO service_role;
GRANT ALL ON TABLE public.participant_profiles TO service_role;
GRANT SELECT,INSERT,UPDATE ON TABLE public.participant_profiles TO authenticated;
GRANT ALL ON TABLE public.profile_items TO service_role;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.profile_items TO authenticated;
GRANT ALL ON TABLE public.staff_roles TO service_role;
GRANT ALL ON TABLE public.uretilen_etiketler TO service_role;

-- =====================================================================
-- 7) Profil fotoğrafı dosya alanı (Storage)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profil-fotograflari', 'profil-fotograflari', false, 524288, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists hayatnfc_foto_kendi_gorur on storage.objects;
create policy hayatnfc_foto_kendi_gorur on storage.objects
  for select to authenticated
  using (bucket_id = 'profil-fotograflari' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Yalnızca tek dosya indirme; listeleme ve kalıcı bağlantı üretme kapalı
drop policy if exists hayatnfc_foto_izinli_gorur on storage.objects;
create policy hayatnfc_foto_izinli_gorur on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'profil-fotograflari'
         and storage.operation() in ('storage.object.get_authenticated', 'object.get_authenticated',
                                     'storage.object.get_authenticated_info', 'object.get_authenticated_info')
         and public.hayatnfc_foto_gorebilir(name));

drop policy if exists hayatnfc_foto_kendi_yukler on storage.objects;
create policy hayatnfc_foto_kendi_yukler on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profil-fotograflari'
              and name ~ ('^' || (select auth.uid())::text || '/[A-Za-z0-9-]{8,64}\.jpg$')
              and (select public.hayatnfc_foto_yer_var()));

drop policy if exists hayatnfc_foto_kendi_siler on storage.objects;
create policy hayatnfc_foto_kendi_siler on storage.objects
  for delete to authenticated
  using (bucket_id = 'profil-fotograflari' and (storage.foldername(name))[1] = (select auth.uid())::text);



commit;
