/* =============================================================
   Hayat Yanımda — tarayıcı içi arama motoru
   server.py'deki yerel eşleştirmenin JavaScript karşılığı:
     * hayati durum kuralı (yapay zekâdan önce, sabit adımlar)
     * karakter n-gram TF-IDF (yazım hatası ve Türkçe ekleri tolere eder)
     * anahtar kelime kökleri ile puan artırma
     * "... demedim" düzeltmeleri ve kısa takip mesajları
   Sunucu, internet veya model indirmesi gerektirmez. Bilgi tabanı:
   bilgi_tabani.json (Pi ve site aynı dosyayı kullanır).
   Hem tarayıcıda (window.HYMotor) hem Node'da (require) çalışır.
   ============================================================= */
(function (kok) {
  'use strict';

  const ONERI_ESIK = 0.20;  // "bunlardan biri olabilir mi?" önerileri için en düşük puan
  const ESIK = 0.45;   // bunun altındaki eşleşmeler "anlayamadım" sayılır (server.py ile aynı)

  // Türkçe metin sadeleştirme: "Bayıldı!" -> "bayildi"
  const TR = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
  function sade(s) {
    s = String(s || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
    s = s.replace(/[çğıöşüâîû]/g, c => TR[c]);
    return s.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const DUZELTME = /[^,.;!?]*\b(demedim|dememistim|degil ki|degildi)\b/g;

  // scikit-learn TfidfVectorizer(analyzer="char_wb", ngram_range=(2,5)) ile aynı parçalama
  function ngramlar(metin) {
    const say = new Map();
    for (const kelime of metin.split(/\s+/).filter(Boolean)) {
      const w = ' ' + kelime + ' ';
      for (let n = 2; n <= 5; n++) {
        let ofs = 0;
        const ekle = g => say.set(g, (say.get(g) || 0) + 1);
        ekle(w.slice(0, n));
        while (ofs + n < w.length) { ofs++; ekle(w.slice(ofs, ofs + n)); }
        if (ofs === 0) break;
      }
    }
    return say;
  }

  function olustur(veri) {
    const KB = (veri && veri.kayitlar) || veri || [];
    const BY_ID = Object.fromEntries(KB.map(k => [k.id, k]));
    // Hayati durum desenleri bilgi_tabani.json içindedir; server.py aynı desenleri okur
    const KRITIK_KURALLAR = ((veri && veri.kritik_kurallar) || []).map(k => [new RegExp(k.desenler.join('|')), k.id]);
    // "selam", "teşekkürler": önceki soruyla birleştirilmez
    const SOHBET = new RegExp((veri && veri.sohbet_deseni) || '^$');
    const belgeler = [], sahip = [];
    KB.forEach((k, i) => {
      for (const t of [k.baslik, ...(k.ornek_sorular || [])]) { belgeler.push(ngramlar(sade(t))); sahip.push(i); }
    });
    // IDF (sklearn varsayılanı: smooth_idf=True) ve sublinear tf + L2 normalize
    const df = new Map();
    belgeler.forEach(b => b.forEach((_, g) => df.set(g, (df.get(g) || 0) + 1)));
    const N = belgeler.length;
    const idf = new Map();
    df.forEach((d, g) => idf.set(g, Math.log((1 + N) / (1 + d)) + 1));
    function vektor(say) {
      const v = new Map(); let t = 0;
      say.forEach((c, g) => { if (!idf.has(g)) return; const x = (1 + Math.log(c)) * idf.get(g); v.set(g, x); t += x * x; });
      t = Math.sqrt(t) || 1;
      v.forEach((x, g) => v.set(g, x / t));
      return v;
    }
    const VEK = belgeler.map(vektor);

    // Her kayıt için benzerlik puanı (anahtar kelimeyle 1'i aşabilir)
    function skorlar(soru) {
      const q = sade(soru), qv = vektor(ngramlar(q));
      const puan = new Array(KB.length).fill(0);
      VEK.forEach((dv, j) => {
        let s = 0;
        const [kucuk, buyuk] = qv.size < dv.size ? [qv, dv] : [dv, qv];
        kucuk.forEach((x, g) => { const y = buyuk.get(g); if (y) s += x * y; });
        if (s > puan[sahip[j]]) puan[sahip[j]] = s;
      });
      const qq = ' ' + q + ' ';
      KB.forEach((k, i) => {
        const n = (k.anahtar || []).filter(a => qq.includes(' ' + a)).length;
        if (n) puan[i] += Math.min(0.6, 0.25 + 0.15 * n);
      });
      return puan;
    }

    function kritikMi(soru) {
      const q = sade(soru);
      for (const [kural, id] of KRITIK_KURALLAR) if (kural.test(q) && BY_ID[id]) return BY_ID[id];
      return null;
    }

    function paketle(k, skor, yontem) {
      return { bulundu: true, mod: 'tarayici', id: k.id, baslik: k.baslik, 
               // Bakanlık metni yüklendiyse özet yerine o metin aynen gösterilir
               adimlar: k.resmi_metin && k.resmi_metin.length ? k.resmi_metin : k.adimlar,
               aynen: !!(k.resmi_metin && k.resmi_metin.length), kaynak: k.kaynak || null,
               kritik: !!k.kritik, skor: Math.round(Math.min(1, skor) * 1000) / 1000, yontem };
    }

    // server.py cevapla() ile aynı mantık. onceki: kullanıcının bir önceki mesajı
    function cevapla(soru, onceki) {
      const kr = kritikMi(soru);
      if (kr) return paketle(kr, 1, 'kritik_kural');
      const q = sade(soru);
      const temiz = q.replace(DUZELTME, ' ').trim() || q;
      let puan = skorlar(temiz);
      if (onceki && !SOHBET.test(q)) {
        const birlikte = skorlar(sade(onceki).replace(DUZELTME, ' ') + ' ' + temiz);
        if (Math.max(...birlikte) > Math.max(...puan) || Math.max(...puan) < ESIK)
          puan = puan.map((p, i) => Math.max(p * 0.9, birlikte[i]));
      }
      const sira = puan.map((p, i) => i).sort((a, b) => puan[b] - puan[a]);
      const en = sira[0];
      if (en === undefined || puan[en] < ESIK) {
        return { bulundu: false, mod: 'tarayici',
                 mesaj: 'Bunu tam anlayamadım. Durumu birkaç kelimeyle tekrar yazar mısın? Hayati tehlike varsa hemen <b>112</b>\'yi ara.',
                 oneriler: sira.slice(0, 3).filter(i => puan[i] >= ONERI_ESIK).map(i => KB[i].baslik), skor: Math.round((puan[en] || 0) * 1000) / 1000 };
      }
      return paketle(KB[en], puan[en], 'yazim_esleme');
    }

    return { KB, BY_ID, sade, skorlar, kritikMi, cevapla, paketle, ESIK };
  }

  const HYMotor = { olustur, sade, ESIK };
  if (typeof module !== 'undefined' && module.exports) module.exports = HYMotor; else kok.HYMotor = HYMotor;
})(typeof window !== 'undefined' ? window : globalThis);
