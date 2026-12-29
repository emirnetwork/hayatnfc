# HayatYanımda

**İklim krizi ve afetlere dayanıklı 2053 gençliği için NFC acil sağlık kimliği ve internetsiz çalışan yapay zekâ destekli acil durum asistanı.**

Yapay Zekâ ile Sürdürülebilir Gelecek Hackathonu · Karabük Üniversitesi · Aralık 2026
Ekip: Emir Yılmaz · Kenan Ünal · Arda Kadir Bayar

---

## Problem
Deprem, sel ve yangın gibi afetlerde internet ve mobil şebeke kesilebilir. Kişi bilincini kaybettiğinde veya panik hâlindeyken kan grubu, alerji ve kronik hastalık bilgisi müdahale ekibine ulaşamaz.

## Çözüm
- **HayatYanımda:** Bileklik, kart, anahtarlık veya etikete yerleştirilen pilsiz NFC çip. Görevli telefonuyla okutur, uygulama gerekmez.
- **Hayat Yanımda AI:** Acil anda adım adım yönlendirme veren yapay zekâ asistanı. İnternet varken de yokken de çalışır.

## Hayat Yanımda AI nasıl çalışır?

```
Kullanıcı sorusu
      │
      ├─ Hayati durum mu? ("nefes almıyor", "kalbi durdu")
      │      └─ EVET → Onaylı sabit adımlar (yapay zekâya sorulmaz)
      │
      ├─ Yerel model sorunun hangi konu olduğunu bulur (metin üretmez)
      │      └─ O konunun kaydı olduğu gibi, kaynağıyla birlikte gösterilir
      │
      └─ Eşleşme yoksa → "Anlayamadım, hayati tehlike varsa 112'yi ara"
```

| Katman | Teknoloji | Görevi |
|---|---|---|
| Hayati durum kuralı | Düzenli ifadeler | Kritik durumları yapay zekâdan önce yakalar |
| Anlam eşleştirme | `paraphrase-multilingual-MiniLM-L12-v2` | Soruyu anlamca bilgi tabanıyla karşılaştırır (internetsiz) |
| Yazım eşleştirme | TF-IDF (karakter n-gram) + Türkçe kelime kökleri | Yazım hatalarını ve ekleri tolere eder |
| Bilgi tabanı | [`site/bilgi_tabani.json`](site/bilgi_tabani.json) | Konular, adımlar, kaynaklar ve hayati durum desenleri. Pi ve site aynı dosyayı kullanır |

**Halüsinasyon önlemleri:** Model cevap yazmaz, yalnızca konu seçer; kayıtta olmayan bir şey söyleyemez. Yanlış konuyu seçme ihtimali kalır, bunu `test_sorular.json` ölçer. Her cevabın altında kaynağı görünür. Sorular dışarıya gönderilmez.

## Klasör yapısı
Ne kurmak istiyorsanız yalnızca o klasöre bakmanız yeterli:

| Klasör | Ne var? | Kurulum |
|---|---|---|
| [`site/`](site/) | HayatYanımda web sitesi ve Hayat Yanımda AI sohbet arayüzü. GitHub Pages'te yayınlanır; `main`'e her push'ta otomatik güncellenir | Kurulum gerekmez |
| [`saha-cihazi/`](saha-cihazi/) | Raspberry Pi / Ubuntu sunucusu: siteyi internetsiz yayınlar, yerel yapay zekâ (RAG) ve çevrimdışı veritabanı | [`saha-cihazi/KURULUM.md`](saha-cihazi/KURULUM.md) |
| [`supabase/`](supabase/) | Veritabanı SQL dosyaları (kurulum.sql) | [`supabase/KURULUM.md`](supabase/KURULUM.md) |
| [`docs/`](docs/) | Ek rehberler (ör. eski etiketleri yeni adrese taşıma) | |

```
site/
├── index.html, app.js, style.css   # HayatYanımda sitesi
├── bilgi_tabani.json                # TEK bilgi tabanı (site ve saha cihazı ortak kullanır)
├── hayat-yanimda.js                 # sohbet arayüzü
└── hy-motor.js                      # tarayıcı içi arama (sunucusuz yedek)
saha-cihazi/
├── server.py, yerel_veri.py         # FastAPI sunucusu + Supabase→SQLite yerel kopya
├── kur.sh / calistir.sh / servis_kur.sh
├── test_sorular.json / .py, test_tarayici.js, kaynak_aktar.py
└── .env.ornek                       # ayar şablonu (anahtarlar .env'ye yazılır, GitHub'a girmez)
supabase/
├── kurulum.sql                      # yeni projede tek dosyayla tüm kurulum
├── sentetik_veri.sql                # yalnızca test projesi için uydurma veri
└── gecmis/                          # canlı projenin adım adım geçmişi (00–13)
```
Saha cihazı siteyi yandaki `site/` klasöründen yayınlar; bu yüzden cihaza repoyu bütün olarak kopyalayın.

## Canlı sitede (GitHub Pages) asistan nasıl çalışır?
GitHub Pages yalnızca statik dosya yayınlar, Python çalıştıramaz. Bu yüzden asistan cevap kaynağını sırayla dener:

1. **Raspberry Pi sunucusu**: Site Pi'den açıldıysa (`/api/saglik` cevap veriyorsa) her şey yerel ağda, internetsiz çalışır.
2. **Tarayıcı içi arama** (`hy-motor.js`): Canlı sitede cevapları bu verir. Pi'deki TF-IDF + anahtar kelime eşleştirmesinin
   JavaScript karşılığıdır; sunucu gerektirmez, soru telefondan çıkmaz (embedding modeli yalnızca Pi'de).

## Hızlı başlangıç (Ubuntu / Raspberry Pi OS)
```bash
git clone https://github.com/emirnetwork/hayatnfc.git
cd hayatnfc/saha-cihazi
bash kur.sh                  # bir kez, internet gerekir
cp .env.ornek .env && nano .env   # isteğe bağlı: çevrimdışı veritabanı
bash calistir.sh             # http://<ip>:8000/?asistan=1
```
Ayrıntılar için [`saha-cihazi/KURULUM.md`](saha-cihazi/KURULUM.md).

## Test sonuçları
- `python3 test_sorular.py` (Pi) ve `node test_tarayici.js` (site) aynı soru listesini dener.

## Sürdürülebilirlik
- **Çevresel:** Pilsiz pasif çip (şarj ve pil atığı yok), düşük enerjili yerel sunucu (Raspberry Pi 5).
- **Sosyal:** Uygulama gerekmez, etiketteki bağlantı telefonun tarayıcısında açılır, gençlere özel Türkçe rehber.
- **BM Sürdürülebilir Kalkınma Amaçları:** SKA 3 (Sağlık), SKA 11.5 (Afet kayıplarını azaltma), SKA 13.1 (İklim kaynaklı afetlere dayanıklılık), SKA 9 ve SKA 17.

## Önemli not
Bu bir öğrenci prototipidir. İlk yardım içerikleri genel ilkelere göre hazırlanmıştır ve tıbbi tavsiye yerine geçmez. Gerçek kullanımdan önce sağlık profesyonellerince doğrulanmalıdır. **Acil durumda 112'yi arayın.**
