# Hayat Yanımda AI — Raspberry Pi 5 Offline Kurulum

`saha-cihazi/` klasörü Pi'yi internetsiz çalışan bir "acil durum istasyonu"na çevirir:
Pi kendi Wi-Fi ağını yayınlar, telefonlar bu ağa bağlanıp HayatYanımda sitesini ve
Hayat Yanımda AI asistanını internet olmadan kullanır.

## 0. VirtualBox + Ubuntu Server ile kurulum (hızlı yol)

### a) Ağ ayarı (VirtualBox → Makine → Ayarlar → Ağ)
- **Köprü Bağdaştırıcısı (Bridged):** Sanal makine evdeki Wi-Fi'den kendi IP'sini alır. Aynı ağdaki telefon da siteye girebilir. Önerilen ayar bu.
- **NAT kullanıyorsanız:** Ağ → Gelişmiş → Port Yönlendirme ile iki kural ekleyin: `2222 → 22` (SSH) ve `8000 → 8000` (site). Siteyi bilgisayarınızda `http://localhost:8000` adresinden açarsınız.

### b) Repoyu sanal makineye alma
Sunucu siteyi yandaki `site/` klasöründen yayınlar; bu yüzden repoyu bütün olarak alın:
```bash
sudo apt install -y git
git clone https://github.com/emirnetwork/hayatnfc.git
```
İnternet yoksa repoyu GitHub'dan zip olarak indirip `scp` ile kopyalayın
(NAT kullanıyorsanız `scp -P 2222 dosya.zip kullanici@127.0.0.1:~`), sonra `unzip` ile açın.

### c) Ubuntu'da kurulum ve çalıştırma
```bash
cd hayatnfc/saha-cihazi
bash kur.sh          # bir kez, internet gerekir (~10-20 dk)
bash calistir.sh     # sunucuyu başlatır, internet gerekmez
```
`kur.sh` sonunda test sonuçlarını yazdırır. Bu çıktıyı ekip içinde kontrol edin.

### d) İnternetsiz demo
Sunucu çalışırken bilgisayarın internetini kapatın; site ve asistan çalışmaya devam eder.
Telefonla bağlanacaksanız telefon ve bilgisayar aynı Wi-Fi'de olmalı. Hackathon Wi-Fi'ı cihazların birbirini görmesini engelliyor olabilir; o zaman telefonun hotspot'una bağlanın veya demoyu bilgisayarın tarayıcısından yapın.

---

## Klasördeki dosyalar
| Dosya | Görevi |
|---|---|
| `server.py` | Yerel sunucu: siteyi yayınlar ve `/api/chat` ile soruları cevaplar |
| `../site/bilgi_tabani.json` | İlk yardım kayıtları ve kaynakları. Pi ve canlı site aynı dosyayı kullanır; yeni konu buraya eklenir |
| `../site/` | HayatYanımda sitesi + `hayat-yanimda.js` (chatbot) + `hy-motor.js` (tarayıcı içi arama) |
| `test_sorular.py` | Eşleştirme kalitesini test eder |
| `requirements.txt` | Gerekli Python paketleri |
| `kur.sh` / `calistir.sh` | Tek komutla kurulum / sunucuyu başlatma |

## Nasıl çalışır?
1. **Hayati durum kuralı:** "nefes almıyor", "kalbi durdu" gibi ifadeler yapay zekâya sorulmadan doğrudan kalp masajı yönlendirmesine gider.
2. **Anlam eşleştirme (yapay zekâ):** Çok dilli bir embedding modeli, soruyu bilgi tabanındaki örnek sorularla anlamca karşılaştırır.
3. **Yazım ve anahtar kelime eşleştirme:** Yazım hatalarını ve Türkçe ekleri tolere eder.
4. En iyi eşleşen **doğrulanmış cevap olduğu gibi** gösterilir. Model metin üretmediği için uydurma cevap veremez. Eşleşme zayıfsa "anlayamadım, 112'yi ara" der.

## 1. Kurulum (Pi internete bağlıyken, bir kez)
Raspberry Pi OS **64-bit** önerilir.

```bash
cd ~
git clone https://github.com/emirnetwork/hayatnfc.git   # veya repoyu USB ile kopyalayın
cd hayatnfc/saha-cihazi
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt        # torch dahil ~10-20 dk sürebilir
```

Modeli bir kez indirip test edin (internet gerekir, ~470 MB):
```bash
python3 test_sorular.py
```
İlk satırda `Embedding modeli: AÇIK` görmelisiniz.

## 2. Sunucuyu çalıştırma
```bash
source venv/bin/activate
HF_HUB_OFFLINE=1 uvicorn server:app --host 0.0.0.0 --port 8000
```
`HF_HUB_OFFLINE=1`, modelin internete bakmadan diskten yüklenmesini sağlar.
Aynı ağdaki bir telefondan `http://<pi-ip-adresi>:8000/?asistan=1` adresini açın.
Pi'nin IP'sini `hostname -I` komutuyla öğrenebilirsiniz.

## 3. Pi'yi Wi-Fi erişim noktası yapma (internetsiz demo)
```bash
sudo nmcli device wifi hotspot ifname wlan0 ssid HayatNFC password hayatnfc2053
```
Telefonu **HayatNFC** ağına bağlayın ve `http://10.42.0.1:8000/?asistan=1` adresini açın.
Sohbet penceresinin üstünde "Yerel yapay zekâ · internetsiz çalışır" yazmalı.

## 4. Pi açılınca otomatik başlatma (isteğe bağlı)
`/etc/systemd/system/hayat-yanimda.service` dosyası oluşturun (kullanıcı adınız `pi` değilse düzeltin):
```ini
[Unit]
Description=Hayat Yanimda offline asistan
After=network.target

[Service]
User=pi
WorkingDirectory=/home/pi/hayatnfc/saha-cihazi
Environment=HF_HUB_OFFLINE=1
ExecStart=/home/pi/hayatnfc/saha-cihazi/venv/bin/uvicorn server:app --host 0.0.0.0 --port 8000
Restart=always

[Install]
WantedBy=multi-user.target
```
```bash
sudo systemctl enable --now hayat-yanimda
```

## Ayarlar
| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `HY_ESIK` | `0.42` | Bu puanın altındaki eşleşmeler reddedilir. Alakasız sorular cevaplanıyorsa artırın |
| `HY_EMBED` | `1` | `0` yapılırsa yapay zekâ modeli yüklenmez, sadece yazım eşleştirme çalışır |
| `HY_MODEL` | `paraphrase-multilingual-MiniLM-L12-v2` | Embedding modeli |

## Bilgi tabanına konu ekleme
`../site/bilgi_tabani.json` içine aynı yapıda bir kayıt ekleyin (`etiket` alanı verirseniz konu asistanın altında hızlı düğme olarak da görünür):
- `ornek_sorular`: İnsanların yazabileceği farklı cümleler. Ne kadar çeşitli olursa o kadar iyi.
- `anahtar`: Türkçe karaktersiz kelime kökleri (ör. `bayil`, `deprem`).
- `adimlar`: Cevap adımları.

Sunucuyu yeniden başlatın ve `python3 test_sorular.py` ile kontrol edin.

**Önemli:** Cevaplar genel ilk yardım ilkelerine göre yazıldı. Gerçek kullanımdan önce bir sağlık profesyoneline kontrol ettirin.

## Bakanlık metnini aynen göstermek
Kayıtlardaki `adimlar` kaynaktan kısa özettir. Kitabın metni izinsiz çoğaltılamaz; Sağlık Bakanlığı Acil Sağlık
Hizmetleri Genel Müdürlüğü'nden **yazılı izin** alınca metni `kaynak_aktar.py` ile aktarın. Asistan o konuda özet yerine
bu metni aynen gösterir. Hangi satırların alınacağını `eslesme.json` belirler (ornek: `kaynak_aktar.py` başı).
```bash
pip install pypdf
python3 kaynak_aktar.py kitap.pdf eslesme.json --ad "İlk Yardım Eğitim Kitabı (2026)" --url https://... --izin "yazı tarihi ve sayısı"
```
Aktardıktan sonra metni kitapla satır satır karşılaştırın ve bir sağlık profesyoneline onaylatın.
