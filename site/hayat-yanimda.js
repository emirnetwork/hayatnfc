/* =============================================================
   Hayat Yanımda — HayatNFC acil durum yönlendirme asistanı
   Kendi stilini ve penceresini kendisi ekler. Bilgi tabanı: bilgi_tabani.json
   (Pi sunucusu ve Supabase Edge Function ile AYNI dosya).
   Cevap kaynağı, sırayla:
     1) Raspberry Pi sunucusu (/api/saglik cevap veriyorsa; yerel ağ, internetsiz)
     2) Supabase Edge Function (window.HY_EDGE; Gemini, anahtar sunucuda gizli)
     3) Tarayıcı içi arama (hy-motor.js; sunucusuz, internetsiz)
   Kullanım: index.html içinde </body> etiketinden hemen önce
     <script src="hy-motor.js"></script>
     <script src="hayat-yanimda.js"></script>
   Not: Tıbbi tavsiye yerine geçmez; acil durumda 112 aranmalıdır.
   ============================================================= */
(function () {
  'use strict';

  /* ---------- 1) BİLGİ TABANI (bilgi_tabani.json) ---------- */
  let motor = null;                       // HYMotor.olustur(...) sonucu
  const KB_HAZIR = fetch(window.HY_KB_URL || 'bilgi_tabani.json')
    .then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))
    .then(d => { motor = window.HYMotor.olustur(d); return motor; })
    .catch(e => { console.warn('[Hayat Yanımda] Bilgi tabanı yüklenemedi:', e); return null; });

  /* ---------- Arayüz dili (site TR/EN düğmesine bağlı) ---------- */
  const DIL = () => (document.documentElement.lang === 'en' ? 'en' : 'tr');
  const ARAYUZ = {
    tr: { fabSub: 'Acil Yönlendirme', sub: 'Acil Yönlendirme & Gençlik Rehberi', ph: 'Durumunu yaz (örn. alerji, deprem)', send: 'Gönder',
          open: 'Hayat Yanımda asistanını aç', close: 'Kapat', msg: 'Mesaj', typing: 'yazıyor…', uzun: 'Gemini düşünüyor, birkaç saniye daha sürebilir…',
          note: 'Genel ilk yardım yönlendirmesidir, tıbbi tavsiye yerine geçmez.', maybe: 'Bunlardan biri olabilir mi?',
          gemini: 'Gemini + yerel yapay zekâ', local: 'Yerel yapay zekâ · internetsiz çalışır', server: 'Yerel sunucu · internetsiz çalışır', edge: 'Gemini · çevrimiçi', tarayici: 'Tarayıcı içi · internetsiz çalışır',
          modGemini: '✨ Gemini · kaynak: ', modGenel: '✨ Gemini · genel öneri (bilgi tabanı dışı)', modKritik: '⚠️ Hayati durum · onaylı adımlar', modYerel: '📴 Yerel yapay zekâ · internetsiz', modTarayici: '📴 Tarayıcı içi arama · sunucusuz' },
    en: { fabSub: 'Emergency guidance', sub: 'Emergency guidance & youth guide', ph: 'Describe the situation (in Turkish for now)', send: 'Send',
          open: 'Open the Hayat Yanımda assistant', close: 'Close', msg: 'Message', typing: 'typing…', uzun: 'Gemini is thinking, this may take a few more seconds…',
          note: 'General first-aid guidance; not medical advice.', maybe: 'Could it be one of these?',
          gemini: 'Gemini + local AI', local: 'Local AI · works offline', server: 'Local server · works offline', edge: 'Gemini · online', tarayici: 'In-browser · works offline',
          modGemini: '✨ Gemini · source: ', modGenel: '✨ Gemini · general advice (outside the knowledge base)', modKritik: '⚠️ Life-threatening · approved steps', modYerel: '📴 Local AI · offline', modTarayici: '📴 In-browser search · no server' }
  };
  const A = k => ARAYUZ[DIL()][k];
  const KARSILAMA_EN = 'Hi, I am <b>Hayat Yanımda</b>. Describe your emergency or pick a topic below and I will guide you step by step. <i>Guidance is currently given in Turkish.</i><br><i>If life is in danger, call 112 first.</i>';
  const KARSILAMA = 'Merhaba, ben <b>Hayat Yanımda</b>. Acil durumunu bir kelimeyle yaz veya aşağıdan seç; sana adım adım yol göstereyim.<br><i>Hayati tehlike varsa önce 112\'yi ara.</i>';
  const YUKLENEMEDI = 'Bilgi tabanı şu an yüklenemedi. Hayati tehlike varsa hemen <b>112</b>\'yi ara.';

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
    // 1) Site Raspberry Pi'den açıldıysa (/api/saglik cevap veriyorsa) Pi sunucusu kullanılır.
    //    Başka bir adres için: <script>window.HY_API='http://192.168.4.1:8000'</script>
    // 2) Değilse ve window.HY_EDGE verilmişse Supabase Edge Function (Gemini) kullanılır.
    // 3) İkisi de yoksa / cevap vermezse tarayıcı içi arama (hy-motor.js).
    const API = (window.HY_API || '').replace(/\/$/, '');
    const EDGE = (window.HY_EDGE || '').replace(/\/$/, '');
    let hedef = null, apiTuru = null;        // hedef: { url, tur: 'pi' | 'edge' }
    const altBaslik = panel.querySelector('.hy-head small');
    const saglikKontrol = (url, ms) => fetch(url, { signal: AbortSignal.timeout(ms) })
      .then(r => r.ok ? r.json() : Promise.reject());
    saglikKontrol(API + '/api/saglik', 2000)
      .then(d => { hedef = { url: API + '/api/chat', tur: 'pi' }; apiTuru = d.gemini ? 'gemini' : (d.embedding ? 'local' : 'server'); })
      .catch(() => EDGE ? saglikKontrol(EDGE, 4000).then(d => {
        if (d.gemini) { hedef = { url: EDGE, tur: 'edge' }; apiTuru = 'edge'; }
      }) : null)
      .catch(() => {})
      .finally(() => { if (!hedef) apiTuru = 'tarayici'; dilUygula(); });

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
      return d.mod === 'tarayici' ? A('modTarayici') : A('modYerel');
    }
    // Konuşma hafızası: son 8 mesaj sunucuya gönderilir (takip sorularını anlamak için)
    const gecmis = [];
    function hafizayaEkle(rol, metin) {
      gecmis.push({ rol, metin: String(metin).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500) });
      if (gecmis.length > 8) gecmis.splice(0, gecmis.length - 8);
    }
    // Sunucu (Pi / Edge) cevabı veya tarayıcı içi cevap -> HTML
    function cevaptanHTML(d, yaz) {
      if (d.bulundu) return cevapHTML(d.baslik, d.adimlar, modEtiketi(d));
      setTimeout(() => (d.oneriler || []).forEach(o => {
        const c = document.createElement('button'); c.type = 'button'; c.className = 'hy-chip'; c.style.margin = '4px 4px 0 0';
        c.textContent = o; c.addEventListener('click', () => sor(o)); yaz.appendChild(c);
      }), 0);
      return d.mesaj + (d.oneriler && d.oneriler.length ? '<br><span class="hy-note">' + A('maybe') + '</span>' : '');
    }
    async function cevapla(metin) {
      const yaz = mesaj('<span class="hy-typing">' + A('typing') + '</span>', 'bot');
      const onceki = [...gecmis].reverse().find(m => m.rol === 'kullanici');
      let d = null;
      if (hedef) {
        // Gemini uzun sürerse kullanıcıya beklediğimizi söyle (yerel aramaya yalnızca Gemini yoksa geçilir)
        const uzun = setTimeout(() => { const s = yaz.querySelector('.hy-typing'); if (s) s.textContent = A('uzun'); }, 6000);
        try {
          const r = await fetch(hedef.url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mesaj: metin, gecmis: gecmis.slice() }), signal: AbortSignal.timeout(140000) });   // Gemini yavaş da olsa beklenir
          if (r.ok) d = await r.json();
        } catch (e) { d = null; }
        clearTimeout(uzun);
      }
      if (!d) {                               // sunucu yok / cevap vermedi: tarayıcı içi arama
        const m = motor || await KB_HAZIR;
        if (m) d = m.cevapla(metin, onceki ? onceki.metin : '');
        else await new Promise(r => setTimeout(r, 350));
      }
      if (d) {
        hafizayaEkle('kullanici', metin);
        hafizayaEkle('asistan', d.bulundu ? d.baslik + ': ' + (d.adimlar || []).join(' ') : (d.mesaj || ''));
      }
      yaz.innerHTML = d ? cevaptanHTML(d, yaz) : YUKLENEMEDI;
      msgs.scrollTop = msgs.scrollHeight;
    }
    function sor(metin) { if (!metin.trim()) return; mesaj(metin, 'user'); cevapla(metin); }

    // Hızlı konu düğmeleri: bilgi tabanında "etiket" alanı olan kayıtlar
    let konular = [];
    function cipleriCiz() {
      chips.innerHTML = '';
      konular.forEach(k => {
        const c = document.createElement('button'); c.type = 'button'; c.className = 'hy-chip';
        c.textContent = DIL() === 'en' && k.etiket_en ? k.etiket_en : k.etiket;
        c.addEventListener('click', () => sor(k.etiket)); chips.appendChild(c);
      });
    }
    KB_HAZIR.then(m => { if (m) { konular = m.KB.filter(k => k.etiket); cipleriCiz(); } });

    function dilUygula() {
      fab.setAttribute('aria-label', A('open'));
      fab.querySelector('.hy-fab-sub').textContent = A('fabSub');
      altBaslik.textContent = apiTuru ? A(apiTuru) : A('sub');
      input.placeholder = A('ph'); input.setAttribute('aria-label', A('msg'));
      form.querySelector('button').textContent = A('send');
      panel.querySelector('.hy-close').setAttribute('aria-label', A('close'));
      cipleriCiz();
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
