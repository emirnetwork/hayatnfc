# HayatNFC · Hayat Yanımda

**İklim krizi ve afetlere dayanıklı 2053 gençliği için NFC acil sağlık kimliği ve internetsiz çalışan yapay zekâ destekli acil durum asistanı.**

Yapay Zekâ ile Sürdürülebilir Gelecek Hackathonu · Karabük Üniversitesi · Aralık 2026
Ekip: Emir Yılmaz · Kenan Ünal · Arda Kadir Bayar

---

## Problem
Deprem, sel ve yangın gibi afetlerde internet ve mobil şebeke kesilebilir. Kişi bilincini kaybettiğinde veya panik hâlindeyken kan grubu, alerji ve kronik hastalık bilgisi müdahale ekibine ulaşamaz.

## Çözüm
- **HayatNFC:** Bileklik, kart, anahtarlık veya etikete yerleştirilen pilsiz NFC çip ve QR kod. Görevli telefonuyla okutur, uygulama gerekmez.
- **Hayat Yanımda:** Acil anda adım adım yönlendirme veren yapay zekâ asistanı. İnternet varken de yokken de çalışır.

## Hayat Yanımda nasıl çalışır?

```
Kullanıcı sorusu
      │
      ├─ Hayati durum mu? ("nefes almıyor", "kalbi durdu")
      │      └─ EVET → Onaylı sabit adımlar (yapay zekâya sorulmaz)
      │
      ├─ Yerel model bilgi tabanından en ilgili kayıtları bulur (RAG – getirme)
      │
      ├─ İnternet var mı?
      │      ├─ EVET → Gemini, YALNIZCA bu kayıtlara dayanarak cevap yazar
      │      └─ HAYIR → Doğrulanmış cevap olduğu gibi gösterilir
      │
      └─ Eşleşme yoksa → "Anlayamadım, hayati tehlike varsa 112'yi ara"
```

| Katman | Teknoloji | Görevi |
|---|---|---|
| Hayati durum kuralı | Düzenli ifadeler | Kritik durumları yapay zekâdan önce yakalar |
| Anlam eşleştirme | `paraphrase-multilingual-MiniLM-L12-v2` | Soruyu anlamca bilgi tabanıyla karşılaştırır (internetsiz) |
| Yazım eşleştirme | TF-IDF (karakter n-gram) + Türkçe kelime kökleri | Yazım hatalarını ve ekleri tolere eder |
| Çevrimiçi üretim | Gemini API + RAG | Cevabı kullanıcının durumuna göre sadeleştirir |
| Bilgi tabanı | [`site/bilgi_tabani.json`](site/bilgi_tabani.json) | 18 acil durum konusu, doğrulanmış adımlar. Pi, site ve Edge Function aynı dosyayı kullanır |

**Halüsinasyon önlemleri:** Gemini yalnızca verilen kaynaklarla cevap verir; kaynak dışı soruları reddeder; model çıktısı HTML olarak çalıştırılmaz; her cevabın altında kaynağı görünür.

## Klasör yapısı
Ne kurmak istiyorsanız yalnızca o klasöre bakmanız yeterli:

| Klasör | Ne var? | Kurulum |
|---|---|---|
| [`site/`](site/) | HayatNFC web sitesi ve Hayat Yanımda sohbet arayüzü. GitHub Pages'te yayınlanır; `main`'e her push'ta otomatik güncellenir | Kurulum gerekmez |
| [`saha-cihazi/`](saha-cihazi/) | Raspberry Pi / Ubuntu sunucusu: siteyi internetsiz yayınlar, yerel yapay zekâ (RAG) ve çevrimdışı veritabanı | [`saha-cihazi/KURULUM.md`](saha-cihazi/KURULUM.md) |
| [`supabase/`](supabase/) | Veritabanı SQL dosyaları (00–07) ve Gemini'yi çağıran Edge Function | [`supabase/KURULUM.md`](supabase/KURULUM.md) |
| [`docs/`](docs/) | Ek rehberler (ör. eski etiketleri yeni adrese taşıma) | |

```
site/
├── index.html, app.js, style.css   # HayatNFC sitesi
├── bilgi_tabani.json                # TEK bilgi tabanı (site, saha cihazı ve Edge Function ortak kullanır)
├── hayat-yanimda.js                 # sohbet arayüzü
└── hy-motor.js                      # tarayıcı içi arama (sunucusuz yedek)
saha-cihazi/
├── server.py, yerel_veri.py         # FastAPI sunucusu + Supabase→SQLite yerel kopya
├── kur.sh / calistir.sh / servis_kur.sh
├── test_sorular.py, gemini_test.py
└── .env.ornek                       # ayar şablonu (anahtarlar .env'ye yazılır, GitHub'a girmez)
supabase/
├── 00_tablolar.sql … 07_sadelestirme.sql
└── functions/hayat-yanimda/index.ts
```
Saha cihazı siteyi yandaki `site/` klasöründen yayınlar; bu yüzden cihaza repoyu bütün olarak kopyalayın.

## Canlı sitede (GitHub Pages) asistan nasıl çalışır?
GitHub Pages yalnızca statik dosya yayınlar, Python çalıştıramaz. Bu yüzden asistan cevap kaynağını sırayla dener:

1. **Raspberry Pi sunucusu**: Site Pi'den açıldıysa (`/api/saglik` cevap veriyorsa) her şey yerel ağda, internetsiz çalışır.
2. **Supabase Edge Function `hayat-yanimda`**: Canlı sitede Gemini buradan çağrılır. Gemini anahtarı yalnızca Supabase sırlarında durur.
   Kod: [`supabase/functions/hayat-yanimda/index.ts`](supabase/functions/hayat-yanimda/index.ts), kurulum: [`supabase/KURULUM.md`](supabase/KURULUM.md).
3. **Tarayıcı içi arama** (`hy-motor.js`): İkisine de ulaşılamazsa, Pi'deki TF-IDF + anahtar kelime eşleştirmesinin
   JavaScript karşılığı tarayıcıda çalışır. Sunucu ve internet gerektirmez (embedding modeli yalnızca Pi'de).

## Hızlı başlangıç (Ubuntu / Raspberry Pi OS)
```bash
git clone https://github.com/emirnetwork/hayatnfc-hackathon.git
cd hayatnfc-hackathon/saha-cihazi
bash kur.sh                  # bir kez, internet gerekir
cp .env.ornek .env && nano .env   # isteğe bağlı: Gemini anahtarı
bash calistir.sh             # http://<ip>:8000/?asistan=1
```
Ayrıntılar için [`saha-cihazi/KURULUM.md`](saha-cihazi/KURULUM.md).

## Test sonuçları
- Yerel mod: 17/17 test sorusu doğru konuya eşleşti; alakasız sorular reddedildi.
- Çevrimiçi mod: Gemini cevapları doğru kaynağa dayandı; hayati durum ve kapsam dışı sorular Gemini'ye gönderilmedi.

## Sürdürülebilirlik
- **Çevresel:** Pilsiz pasif çip (şarj ve pil atığı yok), düşük enerjili yerel sunucu (Raspberry Pi 5).
- **Sosyal:** Uygulama gerekmez, QR yedeği ile her telefonda çalışır, gençlere özel Türkçe rehber.
- **BM Sürdürülebilir Kalkınma Amaçları:** SKA 3 (Sağlık), SKA 11.5 (Afet kayıplarını azaltma), SKA 13.1 (İklim kaynaklı afetlere dayanıklılık), SKA 9 ve SKA 17.

## Önemli not
Bu bir öğrenci prototipidir. İlk yardım içerikleri genel ilkelere göre hazırlanmıştır ve tıbbi tavsiye yerine geçmez. Gerçek kullanımdan önce sağlık profesyonellerince doğrulanmalıdır. **Acil durumda 112'yi arayın.**
