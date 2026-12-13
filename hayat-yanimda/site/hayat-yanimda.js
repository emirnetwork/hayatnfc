/* =============================================================
   Hayat Yanımda — HayatNFC acil durum yönlendirme asistanı
   Tek dosya: kendi stilini ve penceresini kendisi ekler.
   Sunucu / API / internet gerektirmez; tamamen tarayıcıda çalışır.
   Kullanım: index.html içinde </body> etiketinden hemen önce
     <script src="hayat-yanimda.js"></script>
   Not: Tıbbi tavsiye yerine geçmez; acil durumda 112 aranmalıdır.
   ============================================================= */
(function () {
  'use strict';

  /* ---------- 1) BİLGİ TABANI ----------
     Her konu: anahtar kelimeler + başlık + adımlar.
     Yeni konu eklemek için bu listeye bir nesne eklemen yeterli. */
  const KONULAR = [
    {
      id: 'deprem', etiket: 'Deprem',
      kelimeler: ['deprem', 'sarsinti', 'sallaniyor', 'enkaz', 'gocuk', 'afet', 'yikildi'],
      baslik: 'Deprem / Afet Kişiselleştirilmiş Yönlendirme',
      adimlar: [
        'Sarsıntı sırasında <b>Çök-Kapan-Tutun</b> pozisyonu al; cam, dolap ve ağır eşyalardan uzaklaş.',
        'Sarsıntı bitene kadar yerinde kal. Asansör ve merdiven kullanma.',
        'HayatNFC bilekliğini, anahtarlığını veya çanta etiketini görünür tut; ilk müdahale ekibi kritik sağlık bilgine saniyeler içinde ulaşabilir.',
        'Enkaz altındaysan: ağzını bir bezle kapat, gereksiz hareket etme, boruya/duvara vurarak veya düdükle ses ver. Sürekli bağırma, enerjini koru.',
        'Mümkünse <b>112</b>\'yi ara veya ses/düdük ile yerini bildir. Sonra afet toplanma alanına git.'
      ]
    },
    {
      id: 'alerji', etiket: 'Alerji',
      kelimeler: ['alerji', 'alerjik', 'anafilaksi', 'kasinti', 'kurdesen', 'sisme', 'arı', 'ari', 'polen', 'penisilin', 'adrenalin', 'epipen'],
      baslik: 'Ciddi Alerjik Reaksiyon Yönlendirmesi',
      adimlar: [
        'Nefes darlığı, dil/dudak şişmesi, yaygın kurdeşen veya baş dönmesi varsa <b>hemen 112</b>\'yi ara.',
        'Kişinin adrenalin oto-enjektörü varsa kullanmasına yardım et (uyluğun dış yan yüzüne).',
        'Alerjiye yol açan şeyden (yiyecek, arı, ilaç) uzaklaştır.',
        'Nefes almakta zorlanıyorsa oturt; baygınlık hissi varsa sırtüstü yatırıp bacaklarını kaldır.',
        'Belirtiler geçse bile kişinin sağlık ekibince değerlendirilmesi gerekir. HayatNFC etiketi alerji bilgisini ekibe gösterir.'
      ]
    },
    {
      id: 'bayilma', etiket: 'Bayılma',
      kelimeler: ['bayildi', 'bayilma', 'bayiliyor', 'bilinc', 'bilincsiz', 'kendinde degil', 'yere dustu', 'tepki vermiyor'],
      baslik: 'Bayılma / Bilinç Kaybı Yönlendirmesi',
      adimlar: [
        'Kişiyi güvenli bir yere sırtüstü yatır; ortam tehlikeliyse önce kendini koru.',
        'Nefes alıp almadığını kontrol et. <b>Nefes almıyorsa hemen 112</b>\'yi ara; görevli seni adım adım yönlendirir.',
        'Nefes alıyorsa bacaklarını 20–30 cm kaldır, sıkı giysilerini gevşet.',
        '1 dakika içinde kendine gelmezse <b>112</b>\'yi ara ve kişiyi yan yatır (derlenme pozisyonu).',
        'Tam kendine gelene kadar yiyecek veya içecek verme. HayatNFC etiketi kronik hastalık bilgisini gösterebilir.'
      ]
    },
    {
      id: 'kanama', etiket: 'Kanama',
      kelimeler: ['kanama', 'kaniyor', 'kan', 'yara', 'kesik', 'yaralandi'],
      baslik: 'Kanama Kontrolü Yönlendirmesi',
      adimlar: [
        'Varsa eldiven tak veya araya temiz bir bez koy.',
        'Yaranın üzerine temiz bezle <b>doğrudan ve sıkıca bastır</b>.',
        'Bez ıslanırsa kaldırma; üstüne yenisini ekleyip bastırmaya devam et.',
        'Kanama yoğunsa veya durmuyorsa <b>112</b>\'yi ara.',
        'Kişiyi sıcak tut ve yanında kal. Kan grubu bilgisi HayatNFC profilinde yer alır.'
      ]
    },
    {
      id: 'yangin', etiket: 'Yangın',
      kelimeler: ['yangin', 'duman', 'ates', 'yaniyor', 'yanik'],
      baslik: 'Yangın Yönlendirmesi',
      adimlar: [
        'Binayı terk et ve <b>112</b>\'yi ara. Asansör kullanma.',
        'Duman varsa eğilerek veya emekleyerek ilerle; ağzını ıslak bir bezle kapat.',
        'Kapıyı açmadan önce elinin tersiyle kontrol et; sıcaksa açma, başka çıkış ara.',
        'Giysin tutuşursa: <b>dur, yere yat, yuvarlan</b>.',
        'Yanıkları 10–20 dakika ılık akan suyla soğut; buz veya diş macunu sürme.'
      ]
    },
    {
      id: 'internet', etiket: 'İnternet Yok',
      kelimeler: ['internet', 'sebeke', 'baglanti', 'cekmiyor', 'kesinti', 'wifi', 'hat yok', 'offline'],
      baslik: 'İnternet / Şebeke Kesintisi Yönlendirmesi',
      adimlar: [
        'Acil çağrı için <b>112</b>\'yi yine de dene; acil aramalar başka operatörün şebekesi üzerinden de bağlanabilir.',
        'Arama geçmiyorsa kısa SMS gönder; SMS kesintide daha kolay iletilebilir.',
        'Şarjı koru: ekran parlaklığını azalt, gereksiz uygulamaları kapat.',
        'HayatNFC etiketin üzerindeki QR kod ve NFC çip, görevliye kimlik ve acil bilgine ulaşmanın yoludur; etiketi görünür tut.',
        'Önceden belirlenen afet toplanma alanına git.'
      ]
    },
    {
      id: 'nasil', etiket: 'Nasıl çalışır?',
      kelimeler: ['nasil', 'hayatnfc', 'nfc', 'qr', 'etiket', 'bileklik', 'kart', 'profil', 'kayit'],
      baslik: 'HayatNFC Nasıl Çalışır?',
      adimlar: [
        '<b>Hesap / Giriş</b> bölümünden hesap aç ve <b>Sağlık Profilim</b> ekranında bilgilerini kaydet.',
        'Bileklik, kart, anahtarlık veya çanta etiketini her gün yanında taşı.',
        'Acil durumda görevli telefonunu etikete dokundurur veya QR kodu tarar.',
        'Tam profil yalnızca yetkili görevli hesabına açılır; etiketin kendisi sağlık verisi taşımaz.'
      ]
    }
  ];

  /* ---------- Arayüz dili (site TR/EN düğmesine bağlı) ---------- */
  const DIL = () => (document.documentElement.lang === 'en' ? 'en' : 'tr');
  const ARAYUZ = {
    tr: { fabSub: 'Acil Yönlendirme', sub: 'Acil Yönlendirme & Gençlik Rehberi', ph: 'Durumunu yaz (örn. alerji, deprem)', send: 'Gönder',
          open: 'Hayat Yanımda asistanını aç', close: 'Kapat', msg: 'Mesaj', typing: 'yazıyor…',
          note: 'Genel ilk yardım yönlendirmesidir, tıbbi tavsiye yerine geçmez.', maybe: 'Bunlardan biri olabilir mi?',
          gemini: 'Gemini + yerel yapay zekâ', local: 'Yerel yapay zekâ · internetsiz çalışır', server: 'Yerel sunucu · internetsiz çalışır',
          modGemini: '✨ Gemini · kaynak: ', modGenel: '✨ Gemini · genel öneri (bilgi tabanı dışı)', modKritik: '⚠️ Hayati durum · onaylı adımlar', modYerel: '📴 Yerel yapay zekâ · internetsiz' },
    en: { fabSub: 'Emergency guidance', sub: 'Emergency guidance & youth guide', ph: 'Describe the situation (in Turkish for now)', send: 'Send',
          open: 'Open the Hayat Yanımda assistant', close: 'Close', msg: 'Message', typing: 'typing…',
          note: 'General first-aid guidance; not medical advice.', maybe: 'Could it be one of these?',
          gemini: 'Gemini + local AI', local: 'Local AI · works offline', server: 'Local server · works offline',
          modGemini: '✨ Gemini · source: ', modGenel: '✨ Gemini · general advice (outside the knowledge base)', modKritik: '⚠️ Life-threatening · approved steps', modYerel: '📴 Local AI · offline' }
  };
  const A = k => ARAYUZ[DIL()][k];
  const KARSILAMA_EN = 'Hi, I am <b>Hayat Yanımda</b>. Describe your emergency or pick a topic below and I will guide you step by step. <i>Guidance is currently given in Turkish.</i><br><i>If life is in danger, call 112 first.</i>';
  const KARSILAMA = 'Merhaba, ben <b>Hayat Yanımda</b>. Acil durumunu bir kelimeyle yaz veya aşağıdan seç; sana adım adım yol göstereyim.<br><i>Hayati tehlike varsa önce 112\'yi ara.</i>';
  const ANLAMADIM = 'Bunu tam anlayamadım. Şu kelimelerden birini dener misin: <b>deprem, alerji, bayılma, kanama, yangın, internet yok</b>. Hayati tehlike varsa hemen <b>112</b>\'yi ara.';

  /* ---------- 2) ANAHTAR KELİME ANALİZİ ---------- */
  // Türkçe karakterleri sadeleştir: "Bayıldı" -> "bayildi"
  function sadelestir(s) {
    return s.toLocaleLowerCase('tr-TR')
      .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/i̇/g, 'i')
      .replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
      .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // En çok anahtar kelime eşleşen konuyu bul
  function konuBul(metin) {
    const m = ' ' + sadelestir(metin) + ' ';
    let enIyi = null, puan = 0;
    for (const k of KONULAR) {
      let p = 0;
      for (const kel of k.kelimeler) {
        const kk = sadelestir(kel);
        if (m.includes(' ' + kk) ) p += kk.length > 3 ? 2 : 1;   // kelime başı eşleşmesi
      }
      if (p > puan) { puan = p; enIyi = k; }
    }
    return enIyi;
  }

  /* ---------- 3) STİL ---------- */
  const css = `
  .hy-fab{position:fixed;right:22px;bottom:22px;z-index:9998;display:flex;align-items:center;gap:12px;border:0;cursor:pointer;
    background:#c42b2b;color:#fff;border-radius:999px;padding:9px 22px 9px 9px;box-shadow:0 12px 30px rgba(196,43,43,.35);font:inherit}
  .hy-fab .hy-plus{width:40px;height:40px;border-radius:50%;background:#fff;border:3px solid #c42b2b;box-shadow:0 0 0 2px #fff;display:grid;place-items:center;color:#c42b2b;flex:none;box-sizing:border-box}
  .hy-fab .hy-plus svg{width:20px;height:20px;display:block}
  .hy-fab b{display:block;font-size:15px;text-align:left}.hy-fab small{display:block;font-size:11.5px;opacity:.85;text-align:left}
  .hy-panel{position:fixed;right:22px;bottom:92px;z-index:9999;width:min(370px,calc(100vw - 24px));height:min(560px,calc(100vh - 120px));
    background:#fff;border-radius:22px;box-shadow:0 30px 70px rgba(19,32,43,.25);display:none;flex-direction:column;overflow:hidden;font-family:'DM Sans',system-ui,sans-serif;color:#13202b}
  .hy-panel.open{display:flex}
  .hy-head{background:#13202b;color:#fff;padding:14px 16px;display:flex;align-items:center;gap:12px;border-bottom:3px solid #c42b2b}
  .hy-head .hy-ic{width:38px;height:38px;border-radius:10px;background:#c42b2b;display:grid;place-items:center;color:#fff;flex:none}
  .hy-head .hy-ic svg{width:20px;height:20px;display:block}
  .hy-head b{font-family:'Manrope',system-ui,sans-serif;font-size:16px;display:block}
  .hy-head small{font-size:12px;opacity:.85}.hy-head small::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:#33c46b;margin-right:6px}
  .hy-close{margin-left:auto;background:none;border:0;color:#fff;font-size:22px;cursor:pointer;line-height:1}
  .hy-msgs{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;background:#fbfaf7}
  .hy-bot,.hy-user{max-width:86%;padding:11px 14px;border-radius:16px;font-size:14px;line-height:1.5}
  .hy-bot{background:#fff;border:1px solid #e2dccf;align-self:flex-start;border-bottom-left-radius:6px}
  .hy-user{background:#c42b2b;color:#fff;align-self:flex-end;border-bottom-right-radius:6px;font-weight:600}
  .hy-bot ol{margin:6px 0 0;padding-left:20px}.hy-bot li{margin:3px 0}
  .hy-bot .hy-t{font-weight:700;display:block}
  .hy-note{font-size:11.5px;color:#6b7682;margin-top:6px;display:block}
  .hy-chips{display:flex;gap:6px;overflow-x:auto;padding:10px 12px;border-top:1px solid #eee;background:#fff;scrollbar-width:thin}
  .hy-chip{flex:none;border:1px solid #f0c9c4;background:#fbe9e7;color:#c42b2b;border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit}
  .hy-form{display:flex;gap:8px;padding:10px 12px 14px;background:#fff}
  .hy-form input{flex:1;border:1px solid #e2dccf;border-radius:999px;padding:10px 14px;font:inherit;font-size:14px;outline:none;min-width:0}
  .hy-form input:focus{border-color:#c42b2b}
  .hy-form button{border:0;background:#c42b2b;color:#fff;border-radius:999px;padding:0 18px;font-weight:700;cursor:pointer;font-family:inherit}
  .hy-typing{color:#6b7682;font-style:italic}
  .hy-mod{display:inline-block;margin-top:8px;font-size:11.5px;font-weight:600;color:#0e6d66;background:#e2f1ee;border-radius:999px;padding:3px 10px}
  @media (max-width:480px){.hy-panel{right:12px;bottom:84px}.hy-fab{right:12px;bottom:12px}}`;

  /* ---------- 4) PENCERE ---------- */
  function ekle() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    const fab = document.createElement('button');
    fab.className = 'hy-fab'; fab.type = 'button';
    fab.innerHTML = '<span class="hy-plus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" fill="none"/></svg></span><span><b>Hayat Yanımda</b><small class="hy-fab-sub"></small></span>';

    const panel = document.createElement('section');
    panel.className = 'hy-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Hayat Yanımda');
    panel.innerHTML = `
      <div class="hy-head"><div class="hy-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" fill="none"/></svg></div>
        <div><b>Hayat Yanımda</b><small class="hy-sub"></small></div>
        <button class="hy-close" type="button" aria-label="Kapat">×</button></div>
      <div class="hy-msgs" aria-live="polite"></div>
      <div class="hy-chips"></div>
      <form class="hy-form"><input type="text" maxlength="200">
        <button type="submit"></button></form>`;

    document.body.appendChild(panel); document.body.appendChild(fab);

    const msgs = panel.querySelector('.hy-msgs');
    const chips = panel.querySelector('.hy-chips');
    const form = panel.querySelector('.hy-form');
    const input = form.querySelector('input');

    function mesaj(html, kim) {
      const d = document.createElement('div');
      d.className = kim === 'user' ? 'hy-user' : 'hy-bot';
      if (kim === 'user') d.textContent = html; else d.innerHTML = html;   // kullanıcı metni HTML olarak işlenmez (XSS koruması)
      msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d;
    }
    // ---- Yapay zekâ bağlantısı ----
    // Site Raspberry Pi'den açıldıysa (/api/saglik cevap veriyorsa) yerel yapay zekâ kullanılır.
    // Başka bir adres için: <script>window.HY_API='http://192.168.4.1:8000'</script>
    const API = (window.HY_API || '').replace(/\/$/, '');
    let apiVar = false, apiTuru = null;
    const altBaslik = panel.querySelector('.hy-head small');
    fetch(API + '/api/saglik', { signal: AbortSignal.timeout(2000) })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => { apiVar = true; apiTuru = d.gemini ? 'gemini' : (d.embedding ? 'local' : 'server'); dilUygula(); })
      .catch(() => { apiVar = false; });

    function cevapHTML(baslik, adimlar, etiket) {
      return `<span class="hy-t">${baslik}:</span><ol>${adimlar.map(a => `<li>${a}</li>`).join('')}</ol>
        ${etiket ? `<span class="hy-mod">${etiket}</span>` : ''}
        <span class="hy-note">${A('note')}</span>`;
    }
    function modEtiketi(d) {
      const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      if (d.yontem === 'gemini_genel') return A('modGenel');
      if (d.mod === 'cevrimici') return A('modGemini') + (d.kaynaklar || []).map(esc).join(', ');
      if (d.yontem === 'kritik_kural') return A('modKritik');
      return A('modYerel');
    }
    function yerelCevap(metin) {           // yedek: tarayıcı içi anahtar kelime sistemi
      const k = konuBul(metin);
      return k ? cevapHTML(k.baslik, k.adimlar) : ANLAMADIM;
    }
    // Konuşma hafızası: son 8 mesaj sunucuya gönderilir (takip sorularını anlamak için)
    const gecmis = [];
    function hafizayaEkle(rol, metin) {
      gecmis.push({ rol, metin: String(metin).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500) });
      if (gecmis.length > 8) gecmis.splice(0, gecmis.length - 8);
    }
    async function cevapla(metin) {
      const yaz = mesaj('<span class="hy-typing">' + A('typing') + '</span>', 'bot');
      let html = null;
      if (apiVar) {
        try {
          const r = await fetch(API + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mesaj: metin, gecmis: gecmis.slice() }), signal: AbortSignal.timeout(25000) });
          const d = await r.json();
          hafizayaEkle('kullanici', metin);
          hafizayaEkle('asistan', d.bulundu ? d.baslik + ': ' + (d.adimlar || []).join(' ') : (d.mesaj || ''));
          if (d.bulundu) html = cevapHTML(d.baslik, d.adimlar, modEtiketi(d));
          else {
            html = d.mesaj + (d.oneriler && d.oneriler.length ? '<br><span class="hy-note">' + A('maybe') + '</span>' : '');
            setTimeout(() => (d.oneriler || []).forEach(o => {
              const c = document.createElement('button'); c.type = 'button'; c.className = 'hy-chip'; c.style.margin = '4px 4px 0 0';
              c.textContent = o; c.addEventListener('click', () => sor(o)); yaz.appendChild(c);
            }), 0);
          }
        } catch (e) { html = null; }
      }
      if (html === null) { await new Promise(r => setTimeout(r, 350)); html = yerelCevap(metin); }
      yaz.innerHTML = html;
      msgs.scrollTop = msgs.scrollHeight;
    }
    function sor(metin) { if (!metin.trim()) return; mesaj(metin, 'user'); cevapla(metin); }

    KONULAR.forEach(k => {
      const c = document.createElement('button'); c.type = 'button'; c.className = 'hy-chip'; c.textContent = k.etiket;
      c.addEventListener('click', () => sor(k.etiket)); chips.appendChild(c);
    });

    function dilUygula() {
      fab.setAttribute('aria-label', A('open'));
      fab.querySelector('.hy-fab-sub').textContent = A('fabSub');
      altBaslik.textContent = apiTuru ? A(apiTuru) : A('sub');
      input.placeholder = A('ph'); input.setAttribute('aria-label', A('msg'));
      form.querySelector('button').textContent = A('send');
      panel.querySelector('.hy-close').setAttribute('aria-label', A('close'));
    }
    dilUygula();
    document.addEventListener('hayatnfc:lang', dilUygula);

    let ilk = true;
    function ac() { panel.classList.add('open'); if (ilk) { mesaj(DIL() === 'en' ? KARSILAMA_EN : KARSILAMA, 'bot'); ilk = false; } input.focus(); }
    function kapat() { panel.classList.remove('open'); fab.focus(); }
    fab.addEventListener('click', () => panel.classList.contains('open') ? kapat() : ac());
    panel.querySelector('.hy-close').addEventListener('click', kapat);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('open')) kapat(); });
    form.addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; sor(v); });

    // Dışarıdan açmak için: HayatYanimda.ac()  /  ?asistan=1 ile sayfa açılınca otomatik açılır
    window.HayatYanimda = { ac, kapat, sor };
    if (new URLSearchParams(location.search).get('asistan')) ac();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ekle); else ekle();
})();
