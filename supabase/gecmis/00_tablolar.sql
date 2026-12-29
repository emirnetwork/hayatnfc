-- =====================================================================
-- HayatNFC · Temel tablolar
-- 01_etiket_eslestirme.sql'den ÖNCE çalıştırın. Tekrar çalıştırmak güvenlidir:
-- tablolar zaten varsa (ör. Supabase panelinde elle kurulduysa) dokunulmaz.
--
-- Bu dosya, yeni bir Supabase projesini sıfırdan kurabilmek için var. Böylece
-- ekipteki herkes kendi test veritabanını aynı şemayla açabilir.
-- Sonraki dosyalar (01–05) bu tablolara fonksiyon, sütun ve kısıt ekler.
-- =====================================================================

-- Kişinin sağlık profili. id = Supabase Auth kullanıcı kimliği.
create table if not exists public.participant_profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text check (full_name is null or char_length(full_name) <= 120),
  birth_year    int  check (birth_year is null or birth_year between 1900 and 2100),
  blood_type    text,
  allergies     text,          -- eski alan; 04'ten sonra bilgiler profile_items'ta
  medications   text,          -- eski alan
  health_notes  text,          -- eski alan
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- NFC etiketleri. Etiket kodunun kendisi değil, SHA-256 hash'i saklanır.
create table if not exists public.nfc_tags (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid references public.participant_profiles(id) on delete cascade,
  token_hash     text not null,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- Görevli ve yönetici rolleri
create table if not exists public.staff_roles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('responder', 'admin')),
  created_at timestamptz not null default now()
);

-- Erişim kaydı: her okuma, bağlama ve iptal buraya yazılır
create table if not exists public.access_audit (
  id             bigint generated always as identity primary key,
  staff_user_id  uuid references auth.users(id) on delete set null,
  participant_id uuid references public.participant_profiles(id) on delete set null,
  action         text not null,
  accessed_at    timestamptz not null default now()
);
create index if not exists access_audit_zaman_idx on public.access_audit (accessed_at desc);

-- updated_at her güncellemede kendiliğinden yenilensin
create or replace function public.hayatnfc_guncellendi()
returns trigger language plpgsql
set search_path = pg_catalog, public
as $$ begin new.updated_at := now(); return new; end $$;

drop trigger if exists hayatnfc_profil_guncellendi on public.participant_profiles;
create trigger hayatnfc_profil_guncellendi before update on public.participant_profiles
  for each row execute function public.hayatnfc_guncellendi();

-- Yetkiler
--   participant_profiles: kişi yalnızca kendi satırını görür/düzenler (politikalar 02'de)
--   staff_roles, nfc_tags, access_audit: doğrudan erişim kapalı, yalnızca fonksiyonlar (01)
alter table public.participant_profiles enable row level security;
alter table public.staff_roles          enable row level security;
alter table public.nfc_tags             enable row level security;
alter table public.access_audit         enable row level security;

revoke all on public.participant_profiles from anon;
grant select, insert, update on public.participant_profiles to authenticated;
revoke all on public.staff_roles from anon, authenticated;

-- Kontrol: dört tablo da listelenmeli
select table_name from information_schema.tables
 where table_schema = 'public'
   and table_name in ('participant_profiles', 'nfc_tags', 'staff_roles', 'access_audit')
 order by table_name;
