# Etiketleri yeni adrese taşıma (poaqua → emirnetwork)

GitHub kullanıcı adı `poaqua`'dan `emirnetwork`'e değişti. Site artık
**https://emirnetwork.github.io/hayatnfc-hackathon/** adresinde.

## Sorun
Daha önce yazılmış her etiketin içinde şu biçimde bir bağlantı var:

```
https://poaqua.github.io/hayatnfc-hackathon/?tag=<etiket kodu>
```

GitHub, kullanıcı adı değişince eski `*.github.io` adresini yeniye yönlendirmez; bu bağlantılar artık açılmaz.
Ayrıca eski kullanıcı adı başkası tarafından alınabilir. Alan kişi `poaqua.github.io` üzerinde kendi sayfasını
yayınlarsa, eski etiketleri okutanlar onun sitesine gider ve etiket kodları o siteye ulaşır.

## Önemli: veritabanında hiçbir şey değişmez
Veritabanı bağlantıyı değil, yalnızca **etiket kodunun hash'ini** saklar. Etiketi yeni adresle ama **aynı kodla**
yeniden yazarsanız etiket aynı kişiye bağlı kalır. Kullanıcının yeniden bağlama yapmasına gerek yoktur.

## 1) Eski etiketleri yeniden yazmak (önerilen)
Android telefonda **Chrome** ile yeni siteyi açın:

1. `https://emirnetwork.github.io/hayatnfc-hackathon/#nfc`
2. **Eski etiketi yeni adrese taşı → Etiketi okut ve güncelle**
3. Etiketi telefonun arkasına yaklaştırın ve sabit tutun.

Site etiketteki kodu okur, aynı kodu yeni adresle etikete geri yazar. Etiket zaten yeni adresteyse dokunmaz.
Bu işlem için giriş yapmak gerekmez.

**Etiket kilitliyse** (salt okunur yapıldıysa) yeniden yazılamaz. O zaman yeni boş bir etikete
"Yeni etiket hazırla" ile yazın, kişi **Hesabım → Etiketim** bölümünden yeni etiketi bağlasın; eski etiket
kendiliğinden geçersiz olur (her kişinin tek aktif etiketi vardır).

iPhone'da Web NFC olmadığı için yazma yapılamaz; Android bir telefon gerekir.

## 2) Eski adresi korumak (geçiş dönemi için önerilen)
Tüm etiketler toplanıp yeniden yazılana kadar eski bağlantılar da çalışsın istiyorsanız:

1. `poaqua` kullanıcı adı hâlâ boştaysa **yeni bir GitHub hesabı** olarak `poaqua` adını hemen alın.
   Bu, adın başkasının eline geçmesini de engeller.
2. O hesapta `hayatnfc-hackathon` adlı bir depo açın, içine
   [`docs/poaqua-yonlendirme/index.html`](poaqua-yonlendirme/index.html) dosyasını `index.html` olarak koyun.
3. Depo ayarlarında **Pages → Deploy from a branch → main / (root)** seçin.

Bu sayfa gelen kişiyi, etiket kodunu koruyarak yeni adrese yönlendirir.

## 3) Bir daha yaşanmaması için
Etiketlere GitHub kullanıcı adına bağlı bir adres yerine **kendi alan adınızı** yazın
(ör. `https://hayatnfc.com.tr/?tag=...`). Alan adı GitHub Pages'e bağlanır; hesap adı ya da barındırma
yeri değişse bile etiketler aynı kalır. Bunu yaptıktan sonra `hayat-yanimda/site/app.js` içindeki
`ETIKET_ADRESI` değerini güncelleyin.
