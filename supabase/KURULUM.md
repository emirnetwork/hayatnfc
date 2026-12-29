# Supabase kurulumu: etiket–profil eşleştirme

Supabase panelinde **SQL Editor → New query** açın. Dosyaları sırayla yapıştırıp **Run** ile çalıştırın.

| Sıra | Dosya | Ne yapar |
|---|---|---|
| 0 | `00_tablolar.sql` | Temel tabloları kurar (profil, etiket, rol, erişim kaydı). Tablolar zaten varsa dokunmaz; yeni bir Supabase projesi için gerekli |
| 1 | `01_etiket_eslestirme.sql` | Etiket bağlama, okuma, iptal ve erişim kaydı fonksiyonlarını kurar; tablolara doğrudan erişimi kapatır |
| 2 | `02_gorevli_tum_profilleri_gormesin.sql` | Görevlinin herkesin profilini listelemesini sağlayan eski politikaları kaldırır |
| 3 | `03_cevrimdisi_kayit_turleri.sql` | Saha cihazının çevrimdışı okuma kayıtlarına izin verir (bkz. bölüm 4) |
| 4 | `04_profil_ogeleri.sql` | Kategorili bilgiler, görünürlük ve erişim yöntemi (bkz. bölüm 5) |
| 5 | `05_dogum_tarihi_ve_acik_kimlik.sql` | Doğum tarihi ve maskeli herkese açık kimlik (bkz. bölüm 6) |
| 6 | `07_sadelestirme.sql` | Kullanılmayan eski tabloları ve yinelenen politikaları siler, izinleri daraltır |
| 7 | `08_acik_riza.sql` | Herkese açık bilgileri isteğe bağlı ve açık rızaya bağlı yapar (bkz. bölüm 6) |
| 8 | `09_etiket_listesi.sql` | Yalnızca sizin ürettiğiniz etiketlerin, aktivasyon koduyla bağlanmasını sağlar (bkz. bölüm 8) |
| 9 | `10_erisim_etiket_id.sql` | Erişim kayıtlarına hangi etiketin okutulduğunu ekler (bkz. bölüm 9) |
| 10 | `11_profil_fotografi.sql` | Hesaplara profil fotoğrafı ekler (bkz. bölüm 10) |
| 11 | `06_sentetik_veri.sql` | **Yalnızca test projesinde:** 10 kişilik uydurma veri ve `sentetik_etiket_01` … `10` etiketleri |

Hepsi tekrar çalıştırılabilir; yalnızca 04 veya 05'i yeniden çalıştırırsanız ardından 08'i, 01'i yeniden çalıştırırsanız ardından 09'u da yeniden çalıştırın. 01, 04, 05, 08 veya 09'dan sonra en son 10'u da yeniden çalıştırın. Sonuç ekranında:
- 0. dosyanın sonunda 4 tablo adı listelenmeli.
- 1. dosyanın sonunda 7 fonksiyon adı listelenmeli.
- 2. dosyanın sonunda yalnızca `hayatnfc_kendi_profilini_...` politikaları kalmalı.
- `08_acik_riza.sql` sonunda `acik` ile başlayan 5 sütun listelenmeli.
- `09_etiket_listesi.sql` sonunda 2 fonksiyon listelenmeli.
- `10_erisim_etiket_id.sql` sonunda `token_hash` sütunu listelenmeli.
- `11_profil_fotografi.sql` sonunda 4 politika listelenmeli.
- `06_sentetik_veri.sql` sonunda 10 sentetik kişi listelenmeli.

Ekipte herkes kendi ücretsiz Supabase projesini açıp bu dosyaları tablodaki sırayla çalıştırarak aynı test ortamını kurabilir.
Sentetik bir etiketi denemek için: `https://emirnetwork.github.io/hayatnfc/?tag=sentetik_etiket_04`

## Görevli ve yönetici atama
Görevli olacak kişi önce sitede normal hesap açıp e-postasını doğrulamalı. Sonra SQL Editor'de:

```sql
-- Görevli (etiket okutup profili görebilir)
insert into public.staff_roles (user_id, role)
select id, 'responder' from auth.users where email = 'gorevli@ornek.com'
on conflict (user_id) do update set role = excluded.role;

-- Yönetici (ayrıca erişim kayıtlarını görür)
insert into public.staff_roles (user_id, role)
select id, 'admin' from auth.users where email = 'yonetici@ornek.com'
on conflict (user_id) do update set role = excluded.role;
```

## Site adresi
Site `https://emirnetwork.github.io/hayatnfc/` adresinde yayınlanıyor. E-posta doğrulama bağlantısının bu adrese dönmesi için
**Authentication → URL Configuration** bölümünde **Site URL**'yi bu adres yapın ve **Redirect URLs**'e `https://emirnetwork.github.io/hayatnfc/**` ekleyin.

## Nasıl çalışır?
1. **Kullanıcı** profilini kaydeder, sonra **Sağlık Profilim → Etiketim** bölümünden etiketini okutup ya da kodunu yazıp, kutudaki aktivasyon koduyla bağlar. Yeni etiketi önce okutup sonra hesap açan kişide site etiketi 24 saat hatırlar.
2. **Görevli** giriş yapıp etiketi okutur ve yalnızca o kişinin acil profilini görür. Toplu profil listesi yoktur.
3. Her okuma, bağlama ve iptal `access_audit` tablosuna yazılır; kayıtları yalnızca **yönetici** görür.
4. Veritabanında etiket kodunun kendisi değil, SHA-256 hash'i saklanır.
5. Etiket kaybolursa kullanıcı **Etiketimi iptal et** ile onu geçersiz kılar.

## 4) Çevrimdışı (internetsiz) saha modu

1. SQL Editor'da `03_cevrimdisi_kayit_turleri.sql` dosyasını çalıştırın. Bu dosya çevrimdışı okuma kayıtlarına izin verir ve eski `access_audit_action_check` hatasını da düzeltir.
2. Sanal makinede (veya Pi'de) `saha-cihazi/.env` dosyasına şunları ekleyin (örnek için `.env.ornek` dosyasına bakın):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`: service_role / secret anahtar. **Yalnızca bu cihazda durmalı. GitHub'a, app.js'e veya sohbete asla koymayın.**
   - `HY_SAHA_PIN`: en az 6 karakter.
3. `sudo systemctl restart hayat-yanimda`
4. Siteyi cihazın adresinden açın (`http://<cihaz-ip>:8000`). NFC sayfasında "Saha cihazı" bölümünden PIN girip **Şimdi eşitle** deyin.
5. İnternet kesilince etiket kodu girildiğinde site PIN ister ve profili yerel kopyadan gösterir. İnternet gelince kayıtlar kendiliğinden buluta gönderilir (her 5 dakikada bir).

Not: Cihaz sitesi `http` ile açıldığı için Web NFC orada çalışmaz. Çevrimdışı modda etiket kodunu elle girin.

## 5) Kategorili bilgiler, görünürlük ve erişim yöntemi

SQL Editor'da `04_profil_ogeleri.sql` dosyasını çalıştırın (03'ten sonra). Bu dosya:
- `profile_items` tablosunu kurar: kişi istediği kadar bilgi ekler, her bilgiye kategori ve görünürlük (herkes / görevli) seçer.
- Eski alerji / ilaç / not alanlarını bu listeye taşır (tekrar çalıştırınca çoğalmaz).
- Etiketi okutan herkesin, giriş yapmadan yalnızca "herkes" bilgilerini görmesini sağlar (ad ve kan grubu gösterilmez).
- Erişim kayıtlarına okumanın nasıl yapıldığını ekler (NFC, etiket bağlantısı, elle kod, saha cihazı).

Site ikonu `site/icon.png` (tarayıcı sekmesi) ve `site/apple-touch-icon.png` (iPhone ana ekranı) dosyalarındadır.

## 6) Doğum tarihi ve herkese açık kimlik

SQL Editor'da `05_dogum_tarihi_ve_acik_kimlik.sql` dosyasını çalıştırın (04'ten sonra), ardından `08_acik_riza.sql` dosyasını.

Kişi açık rıza vermedikçe etiketi okutan, görevli olmayan biri hiçbir bilgi görmez. **Profili düzenle → Herkese açık bilgiler**
bölümünde rıza verirse ad + soyadın ilk harfi (ör. "Ayşe Y****"), doğum tarihi ve kan grubunu ayrı ayrı seçer;
"herkes" işaretli sağlık bilgileri de ancak rıza varsa görünür. Kontrol ve maskeleme veritabanında yapılır.
Görevli okuması bundan etkilenmez.

**Canlıya alma sırası:** önce `08_acik_riza.sql`, sonra yeni site dosyaları. 08 çalışınca mevcut kullanıcılar dahil
herkesin herkese açık görünümü kapanır; isteyen kişi profilini düzenleyip yeniden açar.

## 7) Hayat Yanımda AI asistanı
Asistan artık Supabase kullanmaz; cevaplar tarayıcıda veya saha cihazında bulunur. Eski `hayat-yanimda` fonksiyonu
ve `GEMINI_API_KEY` sırrı yüklüyse yeni site yayına alındıktan sonra Dashboard'dan silin ve anahtarı Google tarafında iptal edin.

## 8) Etiket üretme ve aktivasyon kodu

SQL Editor'da `09_etiket_listesi.sql` dosyasını çalıştırın (08'den sonra), ardından yeni site dosyalarını yayınlayın.

1. Yönetici **Etiket oku → Yeni etiket hazırla → Boş etikete yaz** der. Etiket listeye eklenir ve ekranda bir
   aktivasyon kodu çıkar (ör. `K7M4-9QXP`). Kod bir daha gösterilmez; veritabanında yalnızca hash'i durur.
2. Kod bir karta yazılıp kapalı kutunun içine konur. Etiketin üzerine yazılmaz.
3. Alıcı etiketi okutur, hesabını açar ve bu kodla bağlar. 5 yanlış denemede etiket 15 dakika kilitlenir.

- Zaten bir hesaba bağlı etiketler için bir şey yapmak gerekmez.
- Yazılmış ama bağlanmamış etiketleri yönetici aynı bölümdeki **Yazılmış etiketi okut ve ekle** ile listeye ekler.
- Aktivasyon kartı kaybolursa aynı işlem yeni bir kod üretir, eskisi geçersiz olur.
- Kişi başka bir etikete geçerse eski etiketi yeniden bağlamak için yine aktivasyon kodu gerekir.

## 9) Erişim kayıtlarında etiket ID'si

SQL Editor'da `10_erisim_etiket_id.sql` dosyasını çalıştırın (09'dan sonra). Erişim kayıtları tablosuna **Etiket ID** sütunu gelir (ör. `3F9A-12C7`).

- ID, etiket kodunun hash'inden üretilir. Aynı ID etiket okutulunca ekranda da yazar, böylece kayıt ile eldeki etiket eşleştirilebilir.
- Etiket kodunun kendisi yine saklanmaz ve ID'den bulunamaz.
- Dosya çalıştırılmadan önceki kayıtlarda bu sütun boş (`—`) kalır.

## 10) Profil fotoğrafı

SQL Editor'da `11_profil_fotografi.sql` dosyasını çalıştırın (10'dan sonra), ardından yeni site dosyalarını yayınlayın.

- Fotoğraf tarayıcıda en fazla 512 piksellik JPEG'e küçültülür; konum gibi ek bilgiler silinir. Sunucu JPEG dışını ve 512 KB üstünü reddeder.
- Dosya, Storage'daki gizli `profil-fotograflari` kovasında `<kişi kimliği>/<rastgele ad>.jpg` olarak durur. Veritabanında yalnızca bu yol saklanır.
- Başlangıçta yalnızca görevli görür: etiketi okuttuktan sonraki 10 dakika içinde. "Herkes" seçilirse ayrıca açık rıza gerekir.
- Rıza geri alınınca veya fotoğraf silinince erişim hemen kapanır.
- Saha cihazı (çevrimdışı mod) fotoğrafları kopyalamaz.
- Bir hesabı silmeden önce Storage'daki klasörünü de silin; dosyalar hesapla birlikte kendiliğinden silinmez.

**Kendi sunucusuna taşırken:** kovadaki klasörleri olduğu gibi kopyalayın, `foto_yolu` değerleri değişmez. Dosyayı verecek
sunucu, izin için `hayatnfc_foto_gorebilir(yol)` fonksiyonunu çağırabilir; `storage.` ile başlayan politikalar yalnızca Supabase içindir.

## 11) Google ile giriş
Sitedeki **Google ile devam et** düğmesi, Supabase'de Google girişi açılana kadar gizlidir; açılınca kendiliğinden görünür. SQL gerekmez.

1. [Google Auth Platform](https://console.cloud.google.com/auth/overview)'da proje açın, **Get started** ile uygulama adını ve e-postayı girin, kitleyi (**Audience**) **External** seçin.
2. **Clients → Create client → Web application**:
   - Authorized JavaScript origins: `https://emirnetwork.github.io`
   - Authorized redirect URIs: `https://gcvzucqqdwdqlqaooaqy.supabase.co/auth/v1/callback`
3. **Audience → Publish app** deyin.
4. Supabase'de **Authentication → Sign In / Providers → Google**'ı açıp Client ID ve Client Secret'ı girin, kaydedin.

Client Secret yalnızca Supabase'e girilir; depoya veya sohbete yazmayın.
İlk kez gelen kişi boş profil formuna yönlenir; açık rıza başlangıçta kapalıdır.
Aynı doğrulanmış e-postayla açılmış bir hesap varsa Supabase ikisini birleştirir.
