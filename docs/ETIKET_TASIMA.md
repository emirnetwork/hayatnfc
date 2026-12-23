# Etiketleri yeni adrese taşıma

Site adresi iki kez değişti:
1. GitHub kullanıcı adı `poaqua` → `emirnetwork` oldu.
2. Repo adı `hayatnfc-hackathon` → `hayatnfc` oldu.

Site artık **https://emirnetwork.github.io/hayatnfc/** adresinde.

## Sorun
Daha önce yazılmış her etiketin içinde şu biçimde bir bağlantı var:

```
https://poaqua.github.io/hayatnfc-hackathon/?tag=<etiket kodu>
https://emirnetwork.github.io/hayatnfc-hackathon/?tag=<etiket kodu>
```

GitHub, kullanıcı adı veya repo adı değişince eski `*.github.io` adresini yeniye yönlendirmez; bu bağlantılar artık açılmaz.
Ayrıca eski kullanıcı adı başkası tarafından alınabilir. Alan kişi `poaqua.github.io` üzerinde kendi sayfasını
yayınlarsa, eski etiketleri okutanlar onun sitesine gider ve etiket kodları o siteye ulaşır.
Bu yüzden eski etiketleri en kısa sürede aşağıdaki yöntemle yeniden yazın.

## Önemli: veritabanında hiçbir şey değişmez
Veritabanı bağlantıyı değil, yalnızca **etiket kodunun hash'ini** saklar. Etiketi yeni adresle ama **aynı kodla**
yeniden yazarsanız etiket aynı kişiye bağlı kalır. Kullanıcının yeniden bağlama yapmasına gerek yoktur.

## 1) Eski etiketleri yeniden yazmak (önerilen)
Android telefonda **Chrome** ile yeni siteyi açın:

1. `https://emirnetwork.github.io/hayatnfc/#nfc`
2. **Eski etiketi yeni adrese taşı → Etiketi okut ve güncelle**
3. Etiketi telefonun arkasına yaklaştırın ve sabit tutun.

Site etiketteki kodu (hangi eski adreste olursa olsun) okur, aynı kodu yeni adresle etikete geri yazar. Etiket zaten yeni adresteyse dokunmaz.
Bu işlem için giriş yapmak gerekmez.

**Etiket kilitliyse** (salt okunur yapıldıysa) yeniden yazılamaz. O zaman yeni boş bir etikete
"Yeni etiket hazırla" ile yazın, kişi **Hesabım → Etiketim** bölümünden yeni etiketi, ekranda çıkan aktivasyon koduyla bağlasın; eski etiket
kendiliğinden geçersiz olur (her kişinin tek aktif etiketi vardır).

iPhone'da Web NFC olmadığı için yazma yapılamaz; Android bir telefon gerekir.

## 2) Bir daha yaşanmaması için
Etiketlere GitHub kullanıcı adına bağlı bir adres yerine **kendi alan adınızı** yazın
(ör. `https://hayatnfc.com.tr/?tag=...`). Alan adı GitHub Pages'e bağlanır; hesap adı ya da barındırma
yeri değişse bile etiketler aynı kalır. Bunu yaptıktan sonra `site/app.js` içindeki
`ETIKET_ADRESI` değerini güncelleyin.
