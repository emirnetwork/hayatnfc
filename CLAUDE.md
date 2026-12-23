# HayatNFC · Claude için proje bağlamı

Bu dosyayı Claude Code depoda her oturumun başında kendiliğinden okur. claude.ai sohbetinde çalışan biri bu dosyayı
projesinin bilgi bölümüne ekleyebilir. Proje değiştikçe bu dosyayı da aynı PR'da güncelleyin.

## Nasıl çalışmalısın
- Ekiple **Türkçe** konuş. Sade anlat, mimari anlatırken şema kullan.
- Kod adları, yorumlar, commit mesajları ve arayüz metinleri Türkçedir; bu düzeni koru.
- `main`'e doğrudan push yapma: dal aç, küçük bir PR gönder. `main`'e giren her değişiklik otomatik olarak canlı siteye çıkar.
- İşe başlamadan önce `main`'in güncel hâlini çek; aynı depoda üç kişi çalışıyor.
- Canlı Supabase'de SQL çalıştırmak, fonksiyon yüklemek veya veri silmek için önce kullanıcıdan açık onay al.

## Proje nedir
Afette bilinci kapalı kişinin kan grubu, alerji gibi bilgilerine NFC etiketle hızla ulaşmayı sağlayan öğrenci prototipi.
- **HayatNFC:** NFC etiket + web sitesi. Kişi profilini doldurur ve etiketini bağlar, görevli etiketi okutur.
- **Hayat Yanımda:** sitedeki ilk yardım asistanı. Kaynaklı kayıtları gösterir, metin üretmez; dış yapay zekâ kullanmaz.
- **Saha cihazı:** siteyi, asistanı ve verinin yerel kopyasını internetsiz sunan Raspberry Pi 5 / Ubuntu sunucusu.

Ekip: Emir Yılmaz, Kenan Ünal (takım kaptanı), Arda Kadir Bayar. Gençlik 2053 Hackathonu'nda 2. oldu (13 Aralık 2026);
TÜBİTAK 2209 başvurusu planlanıyor.

- Canlı site: https://emirnetwork.github.io/hayatnfc/
- Depo: https://github.com/emirnetwork/hayatnfc (**herkese açık**; eski adı `hayatnfc-hackathon`)

## Depo haritası
| Yer | İçerik |
|---|---|
| `site/` | Derleme adımı olmayan düz HTML/CSS/JS. GitHub Pages yalnızca bu klasörü yayınlar |
| `site/app.js` | Ekranlar, TR/EN dil, Supabase hesabı ve profil, NFC okuma/yazma |
| `site/hayat-yanimda.js` | Asistanın sohbet arayüzü ve cevap kaynağını seçen kod |
| `site/hy-motor.js` | Tarayıcı içi arama (sunucusuz yedek) |
| `site/bilgi_tabani.json` | **Tek** ilk yardım bilgi tabanı; site ve Pi bunu okur. Hayati durum desenleri de içindedir |
| `saha-cihazi/server.py` | FastAPI sunucusu: siteyi `../site`'tan yayınlar, `/api/chat`, `/api/yerel/*` |
| `saha-cihazi/yerel_veri.py` | Supabase → SQLite eşitleme ve çevrimdışı etiket okuma |
| `supabase/00…07*.sql` | Şema, sırayla çalıştırılır |
| `saha-cihazi/kaynak_aktar.py` | Yazılı izin alınınca Bakanlık metnini bilgi tabanına aynen aktarır |

Ayrıntı: `README.md`, `supabase/KURULUM.md`, `saha-cihazi/KURULUM.md`, `docs/ETIKET_TASIMA.md`.

## Sistem nasıl çalışır
**Etiket**
```
Etiket: site adresi + ?tag=<rastgele kod>
   ├─ giriş yapmamış kişi → etiket_herkese_acik() → maskeli ad, doğum tarihi, kan grubu, "herkes" bilgileri
   ├─ görevli/yönetici    → etiket_oku()          → tam profil
   └─ internet yok (Pi)   → PIN + yerel SQLite kopyası
```
Veritabanı kodun kendisini değil SHA-256 hash'ini saklar. Okumalar `access_audit` tablosuna yazılır.

**Asistan**
```
Soru → hayati durum kuralı ("nefes almıyor") → EVET: o durumun sabit adımları
          └─ HAYIR → Pi sunucusu varsa o, yoksa tarayıcı içi arama konuyu bulur
                        └─ konunun kaydı, kaynağıyla birlikte olduğu gibi gösterilir
```

**Veritabanı:** `participant_profiles`, `profile_items`, `nfc_tags`, `staff_roles` (`responder`, `admin`), `access_audit`.
Hepsinde RLS açık. Site yalnızca ilk ikisine, kişinin kendi satırları için doğrudan erişir; kalanına RPC fonksiyonlarıyla ulaşır.

## Verilmiş kararlar (ekip konuşmadan değiştirme)
- Asistan Gemini veya başka bir dış yapay zekâ kullanmaz; model yalnızca konuyu seçer (Kenan, 23 Aralık 2026).
- Sağlık içeriğinin kaynağı Sağlık Bakanlığı, afet içeriğinin kaynağı AFAD'dır (Kenan, 23 Aralık 2026).
- Bilgi tabanı tek dosyadır, kopyası oluşturulmaz.
- Eski `poaqua.github.io` adresi için yönlendirme yapılmayacak; eski etiketler sitedeki taşıma aracıyla yeniden yazılacak.
- Prototip gerçek kişi verisiyle değil, sentetik veriyle denenir.

## Kırılması kolay noktalar
- Etiketlerin içinde `ETIKET_ADRESI` (`site/app.js`) yazılıdır. Depo adı, kullanıcı adı veya bu değer değişirse yazılmış etiketler bozulur.
- Hayati durum desenleri `bilgi_tabani.json` içindeki `kritik_kurallar`'dadır; Python ve JavaScript'te aynı çalışan düzenli ifadeler kullan.
- Yerel eşleştirme mantığı `server.py` ile `hy-motor.js` arasında eşlenir; değişiklikten sonra iki testi de çalıştır.
- Yeni arayüz metninin İngilizcesini de `app.js`'teki `EN` / `MSG` sözlüklerine ekle.
- Kullanıcıdan veya modelden gelen metni HTML'e koymadan önce kaçışla (`esc`, `kacis`).
- Web NFC yalnızca Android Chrome'da ve HTTPS'te çalışır. Pi `http` ile açıldığı için orada kod elle girilir.
- `supabase/` altındaki dosyaları değiştirmek canlıyı değiştirmez; SQL ayrıca çalıştırılır.
- `03_cevrimdisi_kayit_turleri.sql`, `04`'ten sonra tek başına yeniden çalıştırılmamalı: kayıt türü kısıtını eski listeye döndürür. Çalıştırıldıysa `04`, `05` ve `07` de yeniden çalıştırılır.

## Güvenlik
- Depo herkese açık. `.env`, `SUPABASE_SERVICE_KEY`, saha PIN'i veya gerçek kişi verisi commit'e, PR'a ya da sohbete yazılmaz.
- `app.js`'teki `sb_publishable_…` anahtarı tarayıcı içindir, açık olması normaldir. Korumayı RLS sağlar; RLS'yi kapatma.
- Yeni tablo eklersen RLS aç; yeni fonksiyonda `search_path` belirle ve yetkileri `revoke`/`grant` ile daralt.
- `06_sentetik_veri.sql` canlı projede çalıştırılmaz; etiket kodları herkese açıktır.
- İlk yardım içeriğini kaynaksız değiştirme. İçerik gerçek kullanımdan önce sağlık profesyonelince doğrulanmalıdır.

## Çalıştırma ve kontrol
```bash
# Site (DİKKAT: canlı Supabase'e bağlanır)
cd site && python3 -m http.server 8080        # http://localhost:8080

# JavaScript söz dizimi (depo kökünden)
node --check site/app.js && node --check site/hy-motor.js && node --check site/hayat-yanimda.js

# Saha cihazı (Ubuntu / Raspberry Pi OS)
cd saha-cihazi && bash kur.sh && bash calistir.sh   # http://<ip>:8000
python3 test_sorular.py                             # venv açıkken eşleştirme testi
node test_tarayici.js                               # aynı sorular, sitedeki motor
```
Otomatik test veya CI kontrolü yok; etkilenen ekranı tarayıcıda da dene. Veritabanı denemeleri için kendi ücretsiz Supabase
projeni açıp `00`–`07`'yi çalıştır ve `app.js`'teki adres ile anahtarı yalnızca yerelde değiştir, commit'leme.

## Açık konular (23 Aralık 2026)
- Proje dosyası erişimin yalnızca sağlık ekibi ve AFAD'a açık olduğunu söylüyor; kod ise herkese kısmi bilgi gösteriyor. Ekip kararı gerekiyor.
- `index.html` iki ikon dosyasına (`docs/icon.png`, `src/icon.png`) bağlanıyor ama bu dosyalar `site/` içinde yok.
- Etiketlere GitHub adresi yerine kendi alan adımızı yazmak öneriliyor, henüz yapılmadı.
- Saha cihazının fiziksel tasarımı ve GPS takibi yapılmadı.
