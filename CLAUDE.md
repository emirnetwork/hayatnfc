# HayatNFC · Claude için proje bağlamı

Bu dosyayı Claude Code depoda her oturumun başında kendiliğinden okur. claude.ai sohbetinde çalışan biri bu dosyayı
projesinin bilgi bölümüne ekleyebilir. Proje değiştikçe bu dosyayı da aynı PR'da güncelleyin.

## Nasıl çalışmalısın
- Ekiple **Türkçe** konuş. Sade anlat, mimari anlatırken şema kullan.
- Kod adları, yorumlar, commit mesajları ve arayüz metinleri Türkçedir; bu düzeni koru.
- `main`'e doğrudan push yapma: dal aç, küçük bir PR gönder. `main`'e giren her değişiklik otomatik olarak canlı siteye çıkar.
- İşe başlamadan önce `main`'in güncel hâlini çek; aynı depoda üç kişi çalışıyor.
- Canlı Supabase'de SQL çalıştırmak, Edge Function yüklemek veya veri silmek için önce kullanıcıdan açık onay al.

## Proje nedir
Afette bilinci kapalı kişinin kan grubu, alerji gibi bilgilerine NFC etiketle hızla ulaşmayı sağlayan öğrenci prototipi.
- **HayatNFC:** NFC etiket + web sitesi. Kişi profilini doldurur ve etiketini bağlar, görevli etiketi okutur.
- **Hayat Yanımda:** sitedeki ilk yardım asistanı. İnternetli (Gemini) ve internetsiz çalışır.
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
| `site/bilgi_tabani.json` | **Tek** ilk yardım bilgi tabanı; site, Pi ve Edge Function bunu okur |
| `saha-cihazi/server.py` | FastAPI sunucusu: siteyi `../site`'tan yayınlar, `/api/chat`, `/api/yerel/*` |
| `saha-cihazi/yerel_veri.py` | Supabase → SQLite eşitleme ve çevrimdışı etiket okuma |
| `supabase/00…09*.sql` | Şema, `supabase/KURULUM.md`'deki sırayla çalıştırılır (`06` yalnızca test projesinde, en son) |
| `supabase/functions/hayat-yanimda/index.ts` | Gemini'yi çağıran Edge Function |

Ayrıntı: `README.md`, `supabase/KURULUM.md`, `saha-cihazi/KURULUM.md`, `docs/ETIKET_TASIMA.md`.

## Sistem nasıl çalışır
**Etiket**
```
Etiket: site adresi + ?tag=<rastgele kod>
   ├─ giriş yapmamış kişi → etiket_herkese_acik() → yalnızca kişinin açık rızayla seçtikleri; rıza yoksa hiçbir bilgi
   ├─ görevli/yönetici    → etiket_oku()          → tam profil
   └─ internet yok (Pi)   → PIN + yerel SQLite kopyası
```
Veritabanı kodun kendisini değil SHA-256 hash'ini saklar. Okumalar `access_audit` tablosuna yazılır.
Rıza herkes için kapalı başlar; ad (maskeli), doğum tarihi ve kan grubu ayrı ayrı seçilir. "Herkes" işaretli bilgiler de rızaya bağlıdır.

**Yeni etiket bağlama**
```
Yönetici etiketi yazar → etiket_uret() → aktivasyon kodu (bir kez görünür, kutudaki karta yazılır)
Kişi etiketi okutur → hesap ve profil → etiket_bagla(kod, aktivasyon) → etiket bağlanır
```
Listede olmayan etiket bağlanamaz; 5 yanlış denemede etiket 15 dakika kilitlenir. Önceden bağlı etiketler aynen çalışır.

**Asistan**
```
Soru → hayati durum kuralı ("nefes almıyor") → EVET: onaylı sabit adımlar, yapay zekâya sorulmaz
          └─ HAYIR → Pi sunucusu varsa o, yoksa Edge Function (Gemini)
                        └─ Gemini'ye hiç ulaşılamazsa → yerel arama
```

**Veritabanı:** `participant_profiles`, `profile_items`, `nfc_tags`, `staff_roles` (`responder`, `admin`), `access_audit`,
`uretilen_etiketler`.
Hepsinde RLS açık. Site yalnızca ilk ikisine, kişinin kendi satırları için doğrudan erişir; kalanına RPC fonksiyonlarıyla ulaşır.

## Verilmiş kararlar (ekip konuşmadan değiştirme)
- Yerel cevap **yalnızca** Gemini'ye hiç ulaşılamadığında verilir. Gemini yavaşsa beklenir.
- Hayati durum ifadeleri hiçbir zaman Gemini'ye gitmez.
- Bilgi tabanı tek dosyadır, kopyası oluşturulmaz.
- Eski `poaqua.github.io` adresi için yönlendirme yapılmayacak; eski etiketler sitedeki taşıma aracıyla yeniden yazılacak.
- Prototip gerçek kişi verisiyle değil, sentetik veriyle denenir.

## Kırılması kolay noktalar
- Etiketlerin içinde `ETIKET_ADRESI` (`site/app.js`) yazılıdır. Depo adı, kullanıcı adı veya bu değer değişirse yazılmış etiketler bozulur.
- Hayati durum kuralı **üç yerde** aynıdır: `server.py`, `hy-motor.js`, `index.ts`. Birini değiştirirsen üçünü de değiştir.
- Yerel eşleştirme mantığı `server.py` ile `hy-motor.js` arasında, Gemini sistem talimatı `server.py` ile `index.ts` arasında eşlenir.
- Yeni arayüz metninin İngilizcesini de `app.js`'teki `EN` / `MSG` sözlüklerine ekle.
- Kullanıcıdan veya modelden gelen metni HTML'e koymadan önce kaçışla (`esc`, `kacis`).
- Web NFC yalnızca Android Chrome'da ve HTTPS'te çalışır. Pi `http` ile açıldığı için orada kod elle girilir.
- `supabase/` altındaki dosyaları değiştirmek canlıyı değiştirmez; SQL ve Edge Function ayrıca yüklenir.
- `03_cevrimdisi_kayit_turleri.sql`, `04`'ten sonra tek başına yeniden çalıştırılmamalı: kayıt türü kısıtını eski listeye döndürür. Çalıştırıldıysa `04`, `05`, `07` ve `08` de yeniden çalıştırılır.
- `04` veya `05` yeniden çalıştırılırsa ardından `08`, `01` yeniden çalıştırılırsa ardından `09` da çalıştırılır; yoksa rıza ve aktivasyon kodu kontrolleri eski hâline döner.

## Güvenlik
- Depo herkese açık. `.env`, `GEMINI_API_KEY`, `SUPABASE_SERVICE_KEY`, saha PIN'i veya gerçek kişi verisi commit'e, PR'a ya da sohbete yazılmaz.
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
```
Otomatik test veya CI kontrolü yok; etkilenen ekranı tarayıcıda da dene. Veritabanı denemeleri için kendi ücretsiz Supabase
projeni açıp `00`–`09`'u KURULUM.md'deki sırayla çalıştır ve `app.js`'teki adres ile anahtarı yalnızca yerelde değiştir, commit'leme.

## Açık konular (23 Aralık 2026)
- Proje dosyası erişimin yalnızca sağlık ekibi ve AFAD'a açık olduğunu söylüyor; kod ise kişi açık rıza verirse seçtiği bilgileri herkese gösteriyor. Ekip kararı gerekiyor.
- `index.html` iki ikon dosyasına (`docs/icon.png`, `src/icon.png`) bağlanıyor ama bu dosyalar `site/` içinde yok.
- Etiketlere GitHub adresi yerine kendi alan adımızı yazmak öneriliyor, henüz yapılmadı.
- Saha cihazının fiziksel tasarımı ve GPS takibi yapılmadı.
