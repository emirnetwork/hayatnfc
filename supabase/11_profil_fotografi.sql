-- =====================================================================
-- HayatNFC · Profil fotoğrafı
-- 08 ve 10'dan SONRA çalıştırın. Tekrar çalıştırmak güvenlidir.
-- Diğer dosyaların fonksiyonlarını değiştirmez; onlar yeniden çalışınca bozulmaz.
--
--   * Fotoğraf Supabase Storage'daki gizli "profil-fotograflari" kovasında durur.
--     Veritabanında yalnızca dosya yolu saklanır (adres değil), böylece dosyalar
--     başka bir sunucuya taşınınca kayıtlar aynen çalışır.
--   * Dosya yolu: <kişinin kimliği>/<rastgele ad>.jpg
--   * Kim görür?
--       kişinin kendisi → her zaman
--       görevli         → kişinin etiketini okuttuktan sonraki 10 dakika
--       herkes          → yalnızca açık rıza varsa VE fotoğraf "Herkes" seçildiyse
--     Rıza geri alınınca ya da fotoğraf silinince dosya o anda kapanır.
--   * Hiç kimse başkalarının fotoğraflarını listeleyemez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Sütunlar
-- ---------------------------------------------------------------------
alter table public.participant_profiles
  add column if not exists foto_yolu text,
  add column if not exists acik_foto boolean not null default false;

-- Kişi yalnızca kendi klasöründeki bir dosyayı gösterebilir
alter table public.participant_profiles drop constraint if exists participant_profiles_foto_yolu_check;
alter table public.participant_profiles add constraint participant_profiles_foto_yolu_check
  check (foto_yolu is null or foto_yolu ~ ('^' || id::text || '/[A-Za-z0-9-]{8,64}\.jpg$'));

-- ---------------------------------------------------------------------
-- 2) Kova: gizli, yalnızca JPEG, dosya başına en fazla 512 KB
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profil-fotograflari', 'profil-fotograflari', false, 524288, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------
-- 3) Yardımcılar (dosya politikaları kullanır)
-- ---------------------------------------------------------------------
-- Oturumdaki (veya giriş yapmamış) kişi bu dosyayı görebilir mi?
create or replace function public.hayatnfc_foto_gorebilir(p_yol text)
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from participant_profiles p
     where p.foto_yolu = p_yol
       and ((p.acik_riza and p.acik_foto)
            or (gorevli_mi() and exists (
                  select 1 from access_audit a
                   where a.participant_id = p.id and a.staff_user_id = auth.uid()
                     and a.action = 'etiket_okundu' and a.accessed_at > now() - interval '10 minutes'))))
$$;
revoke all on function public.hayatnfc_foto_gorebilir(text) from public;
grant execute on function public.hayatnfc_foto_gorebilir(text) to anon, authenticated;

-- Bir hesap en fazla 3 dosya tutabilir (yenisi yüklenirken eskisi henüz silinmemiş olabilir)
create or replace function public.hayatnfc_foto_yer_var()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select count(*) < 3 from storage.objects
   where bucket_id = 'profil-fotograflari' and name like auth.uid()::text || '/%'
$$;
revoke all on function public.hayatnfc_foto_yer_var() from public, anon;
grant execute on function public.hayatnfc_foto_yer_var() to authenticated;

create index if not exists participant_profiles_foto_yolu_idx
  on public.participant_profiles (foto_yolu) where foto_yolu is not null;

-- ---------------------------------------------------------------------
-- 4) Dosya politikaları
-- ---------------------------------------------------------------------
drop policy if exists hayatnfc_foto_kendi_gorur on storage.objects;
create policy hayatnfc_foto_kendi_gorur on storage.objects
  for select to authenticated
  using (bucket_id = 'profil-fotograflari' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Yalnızca tek dosya indirme; listeleme ve kalıcı bağlantı üretme kapalı
drop policy if exists hayatnfc_foto_izinli_gorur on storage.objects;
create policy hayatnfc_foto_izinli_gorur on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'profil-fotograflari'
         and storage.operation() in ('storage.object.get_authenticated', 'object.get_authenticated')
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

-- ---------------------------------------------------------------------
-- 5) Etiketi okutan kişi için fotoğrafın yolu ve görünürlüğü (görmesine izin yoksa null)
--    Görevli önce etiket_oku() çağırmış olmalıdır; dosya izni o kayda bakar.
-- ---------------------------------------------------------------------
drop function if exists public.etiket_fotografi(text, text);
create or replace function public.etiket_fotografi(p_token text, p_kaynak text default null)
returns json language plpgsql security definer
set search_path = pg_catalog, public
as $$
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
    values (null, p.id, 'herkese_acik_okundu', hayatnfc_kaynak(p_kaynak), etiket_hash(p_token));
  end if;
  return json_build_object('yol', p.foto_yolu, 'gorunurluk', case when p.acik_foto then 'herkes' else 'gorevli' end);
end $$;
revoke all on function public.etiket_fotografi(text, text) from public;
grant execute on function public.etiket_fotografi(text, text) to anon, authenticated;

-- Kontrol: dört politika listelenmeli
select policyname, cmd from pg_policies
 where schemaname = 'storage' and tablename = 'objects' and policyname like 'hayatnfc_foto%'
 order by policyname;
