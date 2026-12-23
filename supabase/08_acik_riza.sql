-- =====================================================================
-- HayatNFC · Herkese açık bilgiler isteğe bağlı ve açık rızaya bağlı
-- 00–05 ve 07'den SONRA çalıştırın. Tekrar çalıştırmak güvenlidir.
-- 04 veya 05'i sonradan yeniden çalıştırırsanız bu dosyayı da YENİDEN çalıştırın;
-- o dosyalar etiket_herkese_acik() fonksiyonunu rızaya bakmayan eski hâline döndürür.
--
--   * Kişi açık rıza vermedikçe etiketi okutan, görevli olmayan kişiler HİÇBİR bilgi görmez.
--   * Rıza verince de ad, doğum tarihi ve kan grubu ayrı ayrı seçilir;
--     seçilmeyen alan herkese açık cevapta hiç yer almaz.
--   * Bilgi listesindeki "herkes" işaretli kayıtlar da ancak rıza varsa görünür.
--   * Mevcut kullanıcılar dahil herkes için başlangıç değeri: kapalı.
--   * Görevli okuması (etiket_oku) ve saha cihazı DEĞİŞMEZ.
-- =====================================================================

alter table public.participant_profiles
  add column if not exists acik_riza        boolean not null default false,
  add column if not exists acik_riza_tarihi timestamptz,
  add column if not exists acik_ad          boolean not null default false,
  add column if not exists acik_dogum       boolean not null default false,
  add column if not exists acik_kan         boolean not null default false;

-- Rıza zamanını istemci değil veritabanı yazar; rıza geri alınınca silinir.
create or replace function public.hayatnfc_riza_zamani()
returns trigger language plpgsql
set search_path = pg_catalog, public
as $$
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

drop trigger if exists hayatnfc_riza_zamani on public.participant_profiles;
create trigger hayatnfc_riza_zamani before insert or update on public.participant_profiles
  for each row execute function public.hayatnfc_riza_zamani();

-- Herkese açık okuma: yalnızca rıza verilen ve seçilen alanlar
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
    insert into access_audit (staff_user_id, participant_id, action, kaynak)
    values (null, v_pid, 'herkese_acik_okundu', hayatnfc_kaynak(p_kaynak));
  end if;

  return json_build_object('bulundu', true, 'profil', nullif(v_profil, '{}'::jsonb), 'ogeler', v_ogeler);
end $$;
revoke all on function public.etiket_herkese_acik(text, text) from public;
grant execute on function public.etiket_herkese_acik(text, text) to anon, authenticated;

-- Kontrol: beş sütun listelenmeli
select column_name, column_default from information_schema.columns
 where table_schema = 'public' and table_name = 'participant_profiles' and column_name like 'acik%'
 order by column_name;
