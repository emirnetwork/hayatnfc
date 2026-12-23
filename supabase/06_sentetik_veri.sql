-- =====================================================================
-- HayatNFC · Sentetik test verisi (10 kişi)
-- 00–05, 07, 08 ve 09'dan SONRA, yalnızca TEST projesinde çalıştırın. Tekrar çalıştırmak güvenlidir.
--
-- Bu kişiler gerçek değildir; isimler ve sağlık bilgileri uydurmadır.
-- Etiket kodları bu dosyada açıkça yazılıdır (depo herkese açık), bu yüzden
-- gerçek veri tutan bir projede ÇALIŞTIRMAYIN. Silmek için en alttaki bloğa bakın.
--
-- Test bağlantısı örneği:
--   https://emirnetwork.github.io/hayatnfc/?tag=sentetik_etiket_01
-- Bu hesaplar giriş yapamaz (şifreleri yok); yalnızca etiket okutma testi içindir.
-- =====================================================================

-- Kişiler (geçici tablo, yalnızca bu çalıştırma boyunca var)
drop table if exists pg_temp.sentetik;   -- "does not exist" uyarısı normaldir
create temp table sentetik as
select no, ad, dogum, kan,
       ('00000000-0000-4000-8000-0000000000' || lpad(no::text, 2, '0'))::uuid as id,
       'sentetik_etiket_' || lpad(no::text, 2, '0') as etiket
  from (values
    ( 1, 'Ayşe Demirtaş',   date '1988-03-14', 'A Rh+'),
    ( 2, 'Mehmet Kaya',     date '1975-11-02', '0 Rh+'),
    ( 3, 'Zeynep Arslan',   date '2004-06-21', 'B Rh−'),
    ( 4, 'Ali Çelik',       date '1952-01-30', 'AB Rh+'),
    ( 5, 'Elif Şahin',      date '1999-09-09', '0 Rh−'),
    ( 6, 'Mustafa Yıldız',  date '1967-04-17', 'A Rh−'),
    ( 7, 'Fatma Öztürk',    date '1983-12-05', 'B Rh+'),
    ( 8, 'Emre Aydın',      date '2010-07-28', 'A Rh+'),
    ( 9, 'Hatice Koç',      date '1945-02-11', '0 Rh+'),
    (10, 'Burak Erdem',     date '1993-08-03', 'Bilinmiyor')
  ) as v(no, ad, dogum, kan);

-- Auth kullanıcıları (şifresiz, giriş yapamaz; profil tablosu auth.users'a bağlı olduğu için gerekli)
insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated',
       'sentetik' || lpad(no::text, 2, '0') || '@hayatnfc.invalid', now(), now()
  from sentetik
on conflict (id) do nothing;

-- Profiller
insert into public.participant_profiles (id, full_name, birth_date, birth_year, blood_type)
select id, ad, dogum, extract(year from dogum)::int, kan from sentetik
on conflict (id) do update
  set full_name = excluded.full_name, birth_date = excluded.birth_date,
      birth_year = excluded.birth_year, blood_type = excluded.blood_type;

-- Herkese açık görünüm (08): 1–8 her alana rıza vermiş, 9 yalnızca ad ve bilgilerine, 10 hiç vermemiş.
-- Böylece üç durum da denenebilir.
update public.participant_profiles p
   set acik_riza = s.no <= 9, acik_ad = s.no <= 9, acik_dogum = s.no <= 8, acik_kan = s.no <= 8
  from sentetik s where s.id = p.id;

-- Etiketler (kod → hash, 01'deki etiket_hash() ile)
insert into public.nfc_tags (participant_id, token_hash, is_active)
select id, public.etiket_hash(etiket), true from sentetik
on conflict (participant_id) do update set token_hash = excluded.token_hash, is_active = true;

-- Sağlık bilgileri (önce bu kişilerin eski bilgileri silinir)
delete from public.profile_items where owner_id in (select id from sentetik);

insert into public.profile_items (owner_id, kategori, baslik, deger, gorunurluk, sira)
select s.id, v.kategori, v.baslik, v.deger, v.gorunurluk, v.sira
  from (values
    ( 1, 'alerji',   null,             'Penisilin (ciddi reaksiyon)',            'herkes',  0),
    ( 1, 'iletisim', 'Eşi',            'Can Demirtaş · 0555 000 00 01',          'gorevli', 1),
    ( 2, 'kronik',   null,             'Tip 2 diyabet',                          'herkes',  0),
    ( 2, 'ilac',     null,             'Metformin, günde 2 kez',                 'gorevli', 1),
    ( 3, 'alerji',   null,             'Yer fıstığı (anafilaksi riski)',         'herkes',  0),
    ( 3, 'cihaz',    null,             'Yanında adrenalin oto-enjektörü taşır',  'herkes',  1),
    ( 4, 'kronik',   null,             'Kalp yetmezliği, kalp pili var',         'herkes',  0),
    ( 4, 'ilac',     null,             'Kan sulandırıcı (varfarin)',             'herkes',  1),
    ( 4, 'iletisim', 'Oğlu',           'Kemal Çelik · 0555 000 00 04',           'gorevli', 2),
    ( 5, 'kronik',   null,             'Astım',                                  'herkes',  0),
    ( 5, 'ilac',     null,             'Salbutamol inhaler',                     'gorevli', 1),
    ( 6, 'kronik',   null,             'Epilepsi',                               'herkes',  0),
    ( 6, 'alerji',   null,             'Aspirin',                                'gorevli', 1),
    ( 7, 'not',      null,             '6 aylık hamile',                         'herkes',  0),
    ( 7, 'alerji',   null,             'Lateks',                                 'herkes',  1),
    ( 8, 'kronik',   null,             'Tip 1 diyabet, insülin kullanır',        'herkes',  0),
    ( 8, 'iletisim', 'Annesi',         'Selin Aydın · 0555 000 00 08',           'herkes',  1),
    ( 9, 'kronik',   null,             'Alzheimer, kendini anlatamayabilir',     'herkes',  0),
    ( 9, 'cihaz',    null,             'İşitme cihazı kullanır',                 'gorevli', 1),
    (10, 'not',      null,             'Bilinen hastalık yok',                   'gorevli', 0)
  ) as v(no, kategori, baslik, deger, gorunurluk, sira)
  join sentetik s using (no);

-- Kontrol
select p.full_name, p.blood_type, count(i.*) as bilgi_sayisi
  from public.participant_profiles p
  left join public.profile_items i on i.owner_id = p.id
 where p.id in (select id from sentetik)
 group by p.full_name, p.blood_type order by p.full_name;

-- ---------------------------------------------------------------------
-- SİLMEK İÇİN (gerekince yorum işaretlerini kaldırıp çalıştırın):
-- delete from auth.users where id::text like '00000000-0000-4000-8000-0000000000%';
-- (profiller, etiketler ve bilgiler zincirleme silinir)
-- ---------------------------------------------------------------------
