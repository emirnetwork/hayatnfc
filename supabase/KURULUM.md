# Supabase kurulumu

## Yeni bir proje kurmak (tek adım)
Supabase panelinde **SQL Editor → New query** açın, `kurulum.sql` dosyasının tamamını yapıştırıp **Run** deyin.
Tablolar, fonksiyonlar, güvenlik kuralları, izinler ve profil fotoğrafı alanı birlikte kurulur. Başka dosya gerekmez.

- Dosya yalnızca **boş** bir projede çalışır. Dolu projede "zaten var" hatası verir ve hiçbir şeyi değiştirmeden geri alır.
- Test verisi isterseniz ardından `sentetik_veri.sql` dosyasını çalıştırın. **Yalnızca test projesinde:** 10 kişilik uydurma veri ve `sentetik_etiket_01` … `10` etiketleri. Sonunda 10 sentetik kişi listelenmeli.
- Sentetik bir etiketi denemek için: `https://emirnetwork.github.io/hayatnfc/?tag=sentetik_etiket_04`

Ekipte herkes kendi ücretsiz Supabase projesini açıp bu iki dosyayla aynı test ortamını kurabilir.

## Canlı projede değişiklik yapmak
Canlı projeyi `kurulum.sql` ile **yeniden kurmayın**. Yeni bir değişiklik gerektiğinde:
1. Değişikliği `gecmis/` klasörüne sıradaki numarayla küçük bir dosya olarak ekleyin (ör. `15_....sql`) ve canlıda çalıştırın.
2. Aynı değişikliği `kurulum.sql` içine de işleyin, böylece yeni kurulumlar da aynı sonuca ulaşır.

`gecmis/` klasöründeki 00–14 dosyaları canlı projenin bugüne kadarki adımlarıdır; yeni kurulumda çalıştırmayın.
`kurulum.sql`, 00–11'in sırayla çalıştırılmasıyla oluşan sonucun aynısını kurar (29.12.2026'da yerel bir Supabase kopyasında karşılaştırıldı). 13 ve 14 de ayrıca işlendi.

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
4. Etiketler SHA-256 hash'leriyle eşleştirilir. Kodun kendisi yalnızca yöneticinin erişim kayıtları için ayrı bir tabloda durur (bkz. bölüm 9).
5. Etiket kaybolursa kullanıcı **Etiketimi iptal et** ile onu geçersiz kılar.

## 4) Çevrimdışı (internetsiz) saha modu

1. Çevrimdışı okuma kayıtlarının izni `kurulum.sql` içinde hazırdır.
2. Sanal makinede (veya Pi'de) `saha-cihazi/.env` dosyasına şunları ekleyin (örnek için `.env.ornek` dosyasına bakın):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`: service_role / secret anahtar. **Yalnızca bu cihazda durmalı. GitHub'a, app.js'e veya sohbete asla koymayın.**
   - `HY_SAHA_PIN`: en az 6 karakter.
3. `sudo systemctl restart hayat-yanimda`
4. Siteyi cihazın adresinden açın (`http://<cihaz-ip>:8000`). NFC sayfasında "Saha cihazı" bölümünden PIN girip **Şimdi eşitle** deyin.
5. İnternet kesilince etiket kodu girildiğinde site PIN ister ve profili yerel kopyadan gösterir. İnternet gelince kayıtlar kendiliğinden buluta gönderilir (her 5 dakikada bir).

Not: Cihaz sitesi `http` ile açıldığı için Web NFC orada çalışmaz. Çevrimdışı modda etiket kodunu elle girin.

## 5) Kategorili bilgiler, görünürlük ve erişim yöntemi

`kurulum.sql` bu bölüm için şunları kurar:
- `profile_items` tablosunu kurar: kişi istediği kadar bilgi ekler, her bilgiye kategori ve görünürlük (herkes / görevli) seçer.
- Eski alerji / ilaç / not alanlarını bu listeye taşır (tekrar çalıştırınca çoğalmaz).
- Etiketi okutan herkesin, giriş yapmadan yalnızca "herkes" bilgilerini görmesini sağlar (ad ve kan grubu gösterilmez).
- Erişim kayıtlarına okumanın nasıl yapıldığını ekler (NFC, etiket bağlantısı, elle kod, saha cihazı).

Site ikonu `site/icon.png` (tarayıcı sekmesi) ve `site/apple-touch-icon.png` (iPhone ana ekranı) dosyalarındadır.

## 6) Doğum tarihi ve herkese açık kimlik

Kişi açık rıza vermedikçe etiketi okutan, görevli olmayan biri hiçbir bilgi görmez. **Profili düzenle → Herkese açık bilgiler**
bölümünde rıza verirse ad + soyadın ilk harfi (ör. "Ayşe Y****"), doğum tarihi ve kan grubunu ayrı ayrı seçer;
"herkes" işaretli sağlık bilgileri de ancak rıza varsa görünür. Kontrol ve maskeleme veritabanında yapılır.
Görevli okuması bundan etkilenmez.


## 7) Hayat Yanımda AI asistanı
Asistan artık Supabase kullanmaz; cevaplar tarayıcıda veya saha cihazında bulunur. Eski `hayat-yanimda` fonksiyonu
ve `GEMINI_API_KEY` sırrı yüklüyse yeni site yayına alındıktan sonra Dashboard'dan silin ve anahtarı Google tarafında iptal edin.

## 8) Etiket üretme ve aktivasyon kodu

1. Yönetici **Etiket oku → Yeni etiket hazırla → Boş etikete yaz** der. Etiket listeye eklenir ve ekranda bir
   aktivasyon kodu çıkar (ör. `K7M4-9QXP`). Kod bir daha gösterilmez; veritabanında yalnızca hash'i durur.
2. Kod bir karta yazılıp kapalı kutunun içine konur. Etiketin üzerine yazılmaz.
3. Alıcı etiketi okutur, hesabını açar ve bu kodla bağlar. 5 yanlış denemede etiket 15 dakika kilitlenir.

- Zaten bir hesaba bağlı etiketler için bir şey yapmak gerekmez.
- Yazılmış ama bağlanmamış etiketleri yönetici aynı bölümdeki **Yazılmış etiketi okut ve ekle** ile listeye ekler.
- Aktivasyon kartı kaybolursa aynı işlem yeni bir kod üretir, eskisi geçersiz olur.
- Kişi başka bir etikete geçerse eski etiketi yeniden bağlamak için yine aktivasyon kodu gerekir.

## 9) Erişim kayıtlarında etiket ID'si

Erişim kayıtlarında iki sütun vardır: **Etiket ID** (kısa kimlik, ör. `3F9A-12C7`) ve **Gizli ID** (etiketin uzun kodu, yani bağlantıdaki `?tag=` değeri).

- ID, etiket kodunun hash'inden üretilir. Aynı ID etiket okutulunca ekranda da yazar, böylece kayıt ile eldeki etiket eşleştirilebilir.
- Etiket ID'den gizli ID bulunamaz. Gizli ID'yi etiket okutulunca yalnızca görevli, erişim kayıtlarında yalnızca yönetici görür.
- Gizli ID `etiket_kodlari` tablosunda açık hâliyle durur ve etiket okutulunca ya da bağlanınca kaydedilir. Bu tablo sızarsa kodu alan kişi, etikete dokunmadan "Herkes" işaretli bilgileri okuyabilir. Vazgeçerseniz `delete from public.etiket_kodlari;` yeterlidir, okuma ve bağlama etkilenmez.
- Çevrimdışı okumalarda gizli ID, etiket internet varken en az bir kez okutulduysa görünür.
- 29.12.2026'dan önceki eski kayıtlarda bu sütunlar boş (`—`) kalır.

## 10) Profil fotoğrafı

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
