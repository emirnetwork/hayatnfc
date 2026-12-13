# Supabase kurulumu: etiket–profil eşleştirme

Supabase panelinde **SQL Editor → New query** açın. Dosyaları sırayla yapıştırıp **Run** ile çalıştırın.

| Sıra | Dosya | Ne yapar |
|---|---|---|
| 1 | `01_etiket_eslestirme.sql` | Etiket bağlama, okuma, iptal ve erişim kaydı fonksiyonlarını kurar; tablolara doğrudan erişimi kapatır |
| 2 | `02_gorevli_tum_profilleri_gormesin.sql` | Görevlinin herkesin profilini listelemesini sağlayan eski politikaları kaldırır |

İkisi de tekrar çalıştırılabilir. Sonuç ekranında:
- 1. dosyanın sonunda 7 fonksiyon adı listelenmeli.
- 2. dosyanın sonunda yalnızca `hayatnfc_kendi_profilini_...` politikaları kalmalı.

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
Site artık `https://poaqua.github.io/hayatnfc-hackathon/` adresinde yayınlanıyor. E-posta doğrulama bağlantısının bu adrese dönmesi için:
**Authentication → URL Configuration → Redirect URLs** bölümüne bu adresi ekleyin.

## Nasıl çalışır?
1. **Kullanıcı** profilini kaydeder, sonra **Sağlık Profilim → Etiketim** bölümünden etiketini okutup ya da kodunu yazıp bağlar.
2. **Görevli** giriş yapıp etiketi okutur ve yalnızca o kişinin acil profilini görür. Toplu profil listesi yoktur.
3. Her okuma, bağlama ve iptal `access_audit` tablosuna yazılır; kayıtları yalnızca **yönetici** görür.
4. Veritabanında etiket kodunun kendisi değil, SHA-256 hash'i saklanır.
5. Etiket kaybolursa kullanıcı **Etiketimi iptal et** ile onu geçersiz kılar.

## 4) Çevrimdışı (internetsiz) saha modu

1. SQL Editor'da `03_cevrimdisi_kayit_turleri.sql` dosyasını çalıştırın. Bu dosya çevrimdışı okuma kayıtlarına izin verir ve eski `access_audit_action_check` hatasını da düzeltir.
2. Sanal makinede (veya Pi'de) `hayat-yanimda/.env` dosyasına şunları ekleyin (örnek için `.env.ornek` dosyasına bakın):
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

Site ikonu için `hayat-yanimda/site/src/icon.png` dosyasını ekleyin.

## 6) Doğum tarihi ve herkese açık kimlik

SQL Editor'da `05_dogum_tarihi_ve_acik_kimlik.sql` dosyasını çalıştırın (04'ten sonra). Etiketi okutan herkes artık
ad + soyadın ilk harfi (ör. "Ayşe Y****"), doğum tarihi ve kan grubunu görür. Tam soyad yalnızca görevliye gider;
maskeleme veritabanında yapılır.
