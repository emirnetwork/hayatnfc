-- =====================================================================
-- HayatNFC · Üretilen etiketler listesi ve aktivasyon kodu
-- 00–05, 07 ve 08'den SONRA çalıştırın. Tekrar çalıştırmak güvenlidir.
-- 01'i sonradan yeniden çalıştırırsanız bu dosyayı da YENİDEN çalıştırın;
-- 01, aktivasyon kodu istemeyen eski etiket_bagla(text) fonksiyonunu geri getirir.
--
--   * Yalnızca yöneticinin ürettiği (listeye eklediği) etiketler bir hesaba bağlanabilir.
--   * İlk bağlamada kutudaki karttan okunan aktivasyon kodu istenir. Kod etikette
--     yazmaz; bu yüzden etiketi önceden okutan biri onu kendi hesabına bağlayamaz.
--   * Etiket kodu da aktivasyon kodu da açık hâliyle saklanmaz, yalnızca hash'leri durur.
--   * 5 yanlış denemede o etiket 15 dakika kilitlenir.
--   * Hâlihazırda bir hesaba bağlı etiketler aynen çalışır; listeye eklenmeleri gerekmez.
-- =====================================================================

create table if not exists public.uretilen_etiketler (
  token_hash      text primary key,
  aktivasyon_hash text not null,
  hatali_deneme   int  not null default 0,
  kilit_bitis     timestamptz,
  ureten          uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists uretilen_etiketler_ureten_idx on public.uretilen_etiketler (ureten);

-- Doğrudan erişim kapalı, yalnızca aşağıdaki fonksiyonlar
alter table public.uretilen_etiketler enable row level security;
revoke all on public.uretilen_etiketler from anon, authenticated;

-- Aktivasyon kodunun hash'i. Etikete bağlıdır: aynı kod başka etikette işe yaramaz.
-- Küçük harf, boşluk ve tire farkı önemsizdir.
create or replace function public.hayatnfc_aktivasyon_hash(p_token_hash text, p_kod text)
returns text language sql immutable
set search_path = pg_catalog, public
as $$
  select etiket_hash(p_token_hash || ':' || regexp_replace(upper(coalesce(p_kod, '')), '[^A-Z0-9]', '', 'g'))
$$;
revoke all on function public.hayatnfc_aktivasyon_hash(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1) Yönetici: etiketi listeye ekle → aktivasyon kodu
--    Kod yalnızca bu cevapta görünür. Bağlanmamış bir etiket yeniden eklenirse
--    yeni kod üretilir ve eskisi geçersiz olur (kart kaybolduysa).
-- ---------------------------------------------------------------------
create or replace function public.etiket_uret(p_token text)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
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
end $$;
revoke all on function public.etiket_uret(text) from public, anon;
grant execute on function public.etiket_uret(text) to authenticated;

-- ---------------------------------------------------------------------
-- 2) Kullanıcı: etiketi kendi profiline bağla
--    Sitenin tanıması gereken hatalar HINT alanında kısa bir adla döner.
--    Yanlış kod hata DEĞİL cevap olarak döner: hata verilseydi deneme sayacı geri alınırdı.
-- ---------------------------------------------------------------------
drop function if exists public.etiket_bagla(text);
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

  insert into access_audit (staff_user_id, participant_id, action)
  values (null, v_uid, 'etiket_baglandi');

  return json_build_object('durum', 'baglandi');
end $$;
revoke all on function public.etiket_bagla(text, text) from public, anon;
grant execute on function public.etiket_bagla(text, text) to authenticated;

-- Kontrol: iki satır listelenmeli (etiket_bagla yalnızca bir kez)
select proname, pg_get_function_identity_arguments(oid) as parametreler from pg_proc
 where pronamespace = 'public'::regnamespace and proname in ('etiket_bagla', 'etiket_uret')
 order by proname;
