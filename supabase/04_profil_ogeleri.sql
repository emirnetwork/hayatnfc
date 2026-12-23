-- =====================================================================
-- HayatNFC · Kategorili sağlık bilgileri + görünürlük + erişim yöntemi
-- 01, 02 ve 03'ten SONRA çalıştırın. Tekrar çalıştırmak güvenlidir.
--
--   * profile_items: kişi istediği kadar bilgi ekler. Her bilginin bir
--     kategorisi ve görünürlüğü vardır:
--       herkes  → etiketi okutan herkes görür (giriş gerekmez)
--       gorevli → yalnızca yetkili görevli görür
--   * access_audit.kaynak: okumanın nasıl yapıldığı (nfc / baglanti / elle / saha)
--   * Eski allergies / medications / health_notes alanları bilgi listesine taşınır.
-- DİKKAT: 08_acik_riza.sql daha önce çalıştırıldıysa, bu dosyadan sonra onu YENİDEN çalıştırın.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Tablo
-- ---------------------------------------------------------------------
create table if not exists public.profile_items (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.participant_profiles(id) on delete cascade,
  kategori    text not null check (kategori in ('alerji','ilac','kronik','iletisim','cihaz','not','diger')),
  baslik      text check (baslik is null or char_length(baslik) <= 60),
  deger       text not null check (char_length(deger) between 1 and 500),
  gorunurluk  text not null default 'gorevli' check (gorunurluk in ('herkes','gorevli')),
  sira        int  not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists profile_items_owner_idx on public.profile_items (owner_id, sira);

alter table public.profile_items enable row level security;
revoke all on public.profile_items from anon;
grant select, insert, update, delete on public.profile_items to authenticated;

drop policy if exists hayatnfc_kendi_ogelerini_yonetir on public.profile_items;
create policy hayatnfc_kendi_ogelerini_yonetir on public.profile_items
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------
-- 2) Erişim kaydı: yöntem sütunu + yeni işlem türü
-- ---------------------------------------------------------------------
alter table public.access_audit add column if not exists kaynak text;
alter table public.access_audit alter column staff_user_id drop not null;
alter table public.access_audit drop constraint if exists access_audit_action_check;
alter table public.access_audit add constraint access_audit_action_check
  check (action in ('etiket_okundu', 'etiket_bulunamadi', 'etiket_baglandi', 'etiket_iptal',
                    'cevrimdisi_okundu', 'cevrimdisi_bulunamadi', 'herkese_acik_okundu'))
  not valid;

-- ---------------------------------------------------------------------
-- 3) Eski metin alanlarını bilgi listesine taşı (yalnızca listesi boş olanlar)
-- ---------------------------------------------------------------------
insert into public.profile_items (owner_id, kategori, deger, gorunurluk, sira)
select p.id, x.kategori, left(btrim(x.deger), 500), 'gorevli', x.sira
  from public.participant_profiles p
  cross join lateral (values ('alerji', p.allergies, 1), ('ilac', p.medications, 2), ('not', p.health_notes, 3))
       as x(kategori, deger, sira)
 where x.deger is not null and btrim(x.deger) <> ''
   and not exists (select 1 from public.profile_items i where i.owner_id = p.id);

-- ---------------------------------------------------------------------
-- 4) Yardımcılar
-- ---------------------------------------------------------------------
create or replace function public.hayatnfc_kaynak(p text)
returns text language sql immutable
set search_path = pg_catalog, public
as $$ select case when p in ('nfc','baglanti','elle','saha') then p else null end $$;

create or replace function public.hayatnfc_ogeler(p_pid uuid, p_sadece_herkes boolean)
returns json language sql stable security definer
set search_path = pg_catalog, public
as $$
  select coalesce(json_agg(json_build_object('kategori', kategori, 'baslik', baslik,
                                             'deger', deger, 'gorunurluk', gorunurluk)
                           order by sira, created_at), '[]'::json)
    from public.profile_items
   where owner_id = p_pid and (not p_sadece_herkes or gorunurluk = 'herkes')
$$;
revoke all on function public.hayatnfc_ogeler(uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) Görevli okuması: tüm bilgiler + yöntem kaydı
-- ---------------------------------------------------------------------
drop function if exists public.etiket_oku(text);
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

  select json_build_object('full_name', full_name, 'birth_year', birth_year,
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

-- ---------------------------------------------------------------------
-- 6) Herkese açık okuma: giriş gerekmez, yalnızca "herkes" bilgileri
--    (ad, kan grubu, doğum yılı DÖNMEZ)
-- ---------------------------------------------------------------------
create or replace function public.etiket_herkese_acik(p_token text, p_kaynak text default null)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_pid uuid;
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
  v_ogeler := hayatnfc_ogeler(v_pid, true);
  if json_array_length(v_ogeler) > 0 then
    insert into access_audit (staff_user_id, participant_id, action, kaynak)
    values (null, v_pid, 'herkese_acik_okundu', hayatnfc_kaynak(p_kaynak));
  end if;
  return json_build_object('bulundu', true, 'ogeler', v_ogeler);
end $$;
revoke all on function public.etiket_herkese_acik(text, text) from public;
grant execute on function public.etiket_herkese_acik(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7) Kullanıcı: bilgi listesini tek seferde kaydet (eskiler silinir, yeniler yazılır)
-- ---------------------------------------------------------------------
create or replace function public.profil_ogelerini_kaydet(p_ogeler jsonb)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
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
revoke all on function public.profil_ogelerini_kaydet(jsonb) from public, anon;
grant execute on function public.profil_ogelerini_kaydet(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 8) Yönetici: erişim kayıtları (yöntem sütunuyla)
-- ---------------------------------------------------------------------
drop function if exists public.erisim_kayitlari(int);
create or replace function public.erisim_kayitlari(p_limit int default 30)
returns table (zaman timestamptz, islem text, gorevli text, kisi text, kaynak text)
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
           a.kaynak
      from access_audit a
      left join auth.users u on u.id = a.staff_user_id
      left join participant_profiles p on p.id = a.participant_id
     order by a.accessed_at desc
     limit least(greatest(p_limit, 1), 200);
end $$;
revoke all on function public.erisim_kayitlari(int) from public, anon;
grant execute on function public.erisim_kayitlari(int) to authenticated;
