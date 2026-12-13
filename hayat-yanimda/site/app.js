/* =============================================================
   HayatNFC — uygulama kodu
   Bölümler:
     1) Arayüz: ekran geçişleri, menü, kaydırma, animasyon
     2) Örnek profil (demo) etkileşimi
     3) Dil desteği (TR / EN)
     4) Supabase: hesap, giriş, sağlık profili, görevli paneli
     5) NFC okuyucu
   Not: Supabase URL, publishable key, tablo adları ve şema DEĞİŞMEDİ.
   ============================================================= */

/* -------------------------------------------------------------
   1) ARAYÜZ
   ------------------------------------------------------------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const views     = $$('.view');
const topbar    = $('#topbar');
const mainNav   = $('#mainNav');
const menuBtn   = $('#menuToggle');

/** Durum mesajı yazar; hata ise kırmızı gösterir. */
function status(el, msg, error = false) {
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('error', !!error);
}

/** Mobil menüyü kapatır. */
function closeMenu() {
  mainNav.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', 'false');
}

/**
 * Bir ekranı (view) açar.
 * @param {string} id      section id'si (home, register, profile, responder, nfc)
 * @param {object} opts    { scroll: false } verilirse sayfa başına kaydırmaz
 */
function showView(id, opts = {}) {
  if (!document.getElementById(id)) id = 'home';
  views.forEach(v => v.classList.toggle('active', v.id === id));
  $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === id));
  closeMenu();
  if (opts.scroll !== false) window.scrollTo({ top: 0, behavior: 'smooth' });
  if (id === 'profile')   { loadProfile(); etiketDurumunuYukle(); }
  if (id === 'responder') refreshStaff();
  if (id === 'home')      observeReveals();
}

/** Ana sayfadaki bir bölüme kaydırır (gerekirse önce ana sayfayı açar). */
function scrollToSection(sectionId) {
  const onHome = $('#home').classList.contains('active');
  if (!onHome) showView('home', { scroll: false });
  closeMenu();
  // Ekran değiştiyse yerleşimin oturması için bir kare bekle
  requestAnimationFrame(() => {
    const target = document.getElementById(sectionId);
    if (!target) return;
    target.classList.add('in');               // animasyonu beklemeden görünür yap
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// Tıklama yönlendirmesi (tek dinleyici, tüm butonlar için)
document.addEventListener('click', e => {
  const viewBtn   = e.target.closest('[data-view]');
  const scrollBtn = e.target.closest('[data-scroll]');
  const homeLink  = e.target.closest('[data-view-link]');
  if (viewBtn)   { showView(viewBtn.dataset.view); return; }
  if (scrollBtn) { scrollToSection(scrollBtn.dataset.scroll); return; }
  if (homeLink)  { e.preventDefault(); showView('home'); }
});

// Eski sürümle uyumluluk: data-go niteliği hâlâ çalışır
$$('[data-go]').forEach(b => b.addEventListener('click', () => showView(b.dataset.go)));

// Mobil menü
menuBtn.addEventListener('click', () => {
  const open = mainNav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', String(open));
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

// Kaydırınca üst menüye gölge
window.addEventListener('scroll', () => topbar.classList.toggle('scrolled', window.scrollY > 8), { passive: true });

// Kaydırınca bölümlerin belirmesi
let revealObserver = null;
function observeReveals() {
  const items = $$('.reveal:not(.in)');
  if (!('IntersectionObserver' in window)) { items.forEach(i => i.classList.add('in')); return; }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  }
  items.forEach(i => revealObserver.observe(i));
}
observeReveals();

/* -------------------------------------------------------------
   2) ÖRNEK PROFİL (DEMO) — tamamen istemci tarafında, veritabanına dokunmaz
   ------------------------------------------------------------- */
const demoTabs    = $$('.demo-tab');
const sideItems   = $$('.side-item');
const lockOverlay = $('#lockOverlay');

function setLayer(layer) {
  demoTabs.forEach(t => {
    const on = t.dataset.layer === layer;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
  });
  $('#layerChip').hidden = layer !== 'chip';
  $('#layerFull').hidden = layer !== 'full';
  sideItems.forEach(s => s.classList.toggle('current', s.dataset.for === layer));
}
demoTabs.forEach(t => t.addEventListener('click', () => setLayer(t.dataset.layer)));
// Sol/sağ ok tuşlarıyla sekme değiştirme (erişilebilirlik)
$('.demo-tabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const next = demoTabs.find(t => !t.classList.contains('active'));
  setLayer(next.dataset.layer); next.focus();
});
$('#unlockDemo').addEventListener('click', () => lockOverlay.classList.add('unlocked'));
setLayer('chip');

/* -------------------------------------------------------------
   3) DİL DESTEĞİ (TR / EN)
   Türkçe metinler HTML'in içindedir (varsayılan). İngilizce karşılıklar
   aşağıdaki sözlüktedir. Yeni bir metin eklerken HTML'e data-i18n="anahtar"
   verip buraya İngilizcesini eklemen yeterli.
   Not: Formlar ve sunucu mesajları şimdilik yalnızca Türkçe.
   ------------------------------------------------------------- */
const EN = {
  'brand.sub':'Emergency health ID',
  'nav.how':'How it works','nav.trust':'Security','nav.demo':'Sample profile',
  'nav.account':'Account / Sign in','nav.profile':'My health profile','nav.responder':'Responder panel','nav.nfc':'Read tag',
  'hero.kicker':'EMERGENCY HEALTH ID · NFC + QR',
  'hero.title':'In an emergency, <em>every second</em> counts.',
  'hero.lead':'HayatNFC aims to get blood type, allergies, chronic conditions and emergency contacts to responders through a wristband, card or tag. No phone lock, battery or extra app required.',
  'hero.cta1':'View sample profile','hero.cta2':'How does it work?',
  'hero.t1':'No health data stored on the tag','hero.t2':'Full profile for authorised responders only','hero.t3':'Row-level data security (RLS)',
  'hero.read':'NFC read · 2 s','hero.allergyVal':'Penicillin',
  'facts.1a':'One tap','facts.1b':'Opens via NFC or QR','facts.2a':'No app','facts.2b':'The phone browser is enough',
  'facts.3a':'No charging','facts.3b':'Passive chip, no battery','facts.4a':'Two layers','facts.4b':'Basic info + authorised access',
  'problem.kicker':'THE PROBLEM','problem.title':'In an emergency, patients often cannot speak.',
  'problem.lead':'In a disaster, accident or sudden crisis, responders meet a stranger. Every decision made without knowing blood type, allergies and medication carries risk.',
  'problem.c1t':'Responders work blind','problem.c1p':'If the patient is unconscious or panicking, critical facts cannot be asked.',
  'problem.c2t':'The phone does not help','problem.c2p':'It may be locked, dead, broken or lost under rubble.',
  'problem.c3t':'Networks fail in disasters','problem.c3p':'In events like earthquakes, internet and mobile networks can be down for hours.',
  'how.kicker':'HOW IT WORKS','how.title':'Three steps from sign-up to response.',
  'how.s1t':'Create your profile','how.s1p':'Open an account with email, verify it and fill in your health profile on a separate screen. Your data is tied only to your own account.','how.s1cta':'Create account',
  'how.s2t':'Carry it every day','how.s2p':'Wristband, card or key tag. A passive NFC chip needs no battery and never runs out. The QR code works on any phone as a backup.',
  'how.s3t':'Responders scan','how.s3p':'The responder holds a phone to the tag. Basic emergency info appears fast; the full profile opens only for a verified responder.','how.s3cta':'See the example',
  'carry.kicker':'HOW TO CARRY','carry.title':'One chip, several ways to carry it.','carry.lead':'Every option has the same NFC chip and QR code. Each person picks what fits their daily life.',
  'carry.c1t':'Wristband','carry.c1p':'Waterproof silicone; in the shower, at sport, while sleeping.',
  'carry.c2t':'Wallet card','carry.c2p':'Credit-card size, next to your ID.',
  'carry.c3t':'Key tag','carry.c3p':'The one thing you never leave home without.',
  'carry.c4t':'Sticker','carry.c4p':'On a school bag, helmet or wheelchair.',
  'demo.kicker':'SAMPLE PROFILE · TRY IT','demo.title':'Readable with or without a network.',
  'demo.lead':'The profile below is entirely fictional. Switch between the two layers to see what a responder sees in each case.',
  'demo.tab1':'Layer 1 · From the chip','demo.tab1s':'Offline, basic info','demo.tab2':'Layer 2 · From the server','demo.tab2s':'Online, authorised responder',
  'demo.offline':'offline','demo.online':'online','demo.secure':'encrypted connection','demo.emergency':'EMERGENCY',
  'demo.blood':'Blood type','demo.allergy':'Allergy','demo.allergyVal':'Penicillin (anaphylaxis)','demo.cond':'Condition','demo.condVal':'Type 1 diabetes · Asthma',
  'demo.ice':'Emergency contact','demo.chipNote':'Plain, but enough for the first minutes. No internet needed.',
  'demo.emergencyProfile':'EMERGENCY PROFILE','demo.authorized':'Authorised access','demo.age':'Age','demo.sex':'Sex',
  'demo.allergies':'ALLERGIES','demo.conditions':'CHRONIC CONDITIONS','demo.meds':'REGULAR MEDICATION','demo.medsVal':'Insulin (basal + bolus) · Salbutamol inhaler',
  'demo.contacts':'EMERGENCY CONTACT','demo.mother':'mother','demo.audit':'This view is written to the access log (audit log).',
  'demo.locked':'The full profile opens only for a verified responder.','demo.unlock':'Verify as responder (demo)',
  'demo.s1t':'Read from the chip · no network','demo.s1p':'The most basic emergency details, chosen with the person’s explicit consent, are written to the chip and appear without internet when a phone taps the tag.',
  'demo.s2t':'Read from the server · authorisation required','demo.s2p':'The full profile is stored in Supabase. Only a responder account with the responder or admin role can see it.',
  'demo.disclaimer':'The person and data in this example are fictional and do not belong to a real person.',
  'status.roadmap':'Roadmap','status.active':'Live in prototype',
  'trust.kicker':'TRUST & PRIVACY','trust.title':'The right information, only to the right person.',
  'trust.lead':'Health data is among the most sensitive kinds of data. HayatNFC puts privacy at the centre of the design, alongside speed.',
  'trust.cmpA':'Health note on a phone','trust.a1':'Can be stuck behind the lock screen','trust.a2':'Unreachable if the battery dies','trust.a3':'No record of who looked',
  'trust.b1':'Wristband or card, always on you','trust.b2':'Passive chip, no battery or charging','trust.b3':'Every authorised view is logged',
  'trust.c1t':'Two-layer access','trust.c1p':'Basic emergency info and the full health profile are separate. Scanning a tag alone does not open the full profile.',
  'trust.c2t':'Responder verification','trust.c2p':'Responder roles are assigned only by an administrator. Users cannot give themselves a role.',
  'trust.c3t':'Row-level security','trust.c3p':'Thanks to Supabase RLS policies, each user can read and update only their own record.',
  'trust.c4t':'No data on the tag','trust.c4p':'The tag holds a random key, not health data. The database stores only a SHA-256 hash of that key.',
  'trust.c5t':'Access log','trust.c5p':'Responder views are designed to be written to the access_audit table.',
  'trust.c6t':'Explicit consent & KVKK','trust.c6p':'The data is only what the person saves themselves. Guardian consent, KVKK and a security review are required before real use.',
  'who.kicker':'WHO IT IS FOR','who.title':'For anyone whose condition must speak when they cannot.',
  'who.1':'Diabetes','who.2':'Severe allergies','who.3':'Epilepsy','who.4':'Heart conditions','who.5':'Blood thinner users','who.6':'Older adults','who.7':'Children and students','who.8':'People in disaster areas',
  'roles.kicker':'WHO DOES WHAT','roles.title':'Separate flows for users, responders and institutions.',
  'roles.r1tag':'USER','roles.r1t':'Manages their own profile','roles.r1a':'Opens and verifies an account by email','roles.r1b':'Saves and updates health info','roles.r1c':'Cannot see anyone else’s data','roles.r1cta':'Account / Sign in',
  'roles.r2tag':'RESPONDER','roles.r2t':'Reads in an emergency','roles.r2a':'Is authorised by an administrator','roles.r2b':'Scans the tag and sees the profile','roles.r2c':'Views are logged','roles.r2cta':'Responder panel',
  'roles.r3tag':'INSTITUTION / ADMIN','roles.r3t':'Controls authorisation','roles.r3a':'Assigns and removes responder roles','roles.r3b':'Reviews access logs','roles.r3c':'Scales with schools, municipalities and AFAD',
  'faq.kicker':'FAQ','faq.title':'Common questions.',
  'faq.q1':'Can someone who finds my tag see my health data?','faq.a1':'No. The full profile opens only with an authorised responder account. The tag alone shows no health data.',
  'faq.q2':'Does it work on iPhone?','faq.a2':'Yes. The link written to the tag opens directly in Safari on iPhone. Web NFC support on Android depends on the browser; the QR code works on both.',
  'faq.q3':'Does the wristband need a battery or charging?','faq.a3':'No. The NFC chip is passive and takes its power from the reading phone.',
  'faq.q4':'How do I update my information?','faq.a4':'Sign in, make the change on the My health profile screen and save. The same record is updated.',
  'faq.q5':'Can I enter my real data now?','faq.a5':'No. This version is a student prototype. Please use test data only.',
  'cta.title':'Create your profile, try the prototype.','cta.lead':'Open an account with test data, save a health profile and walk through the whole flow.',
  'cta.btn1':'Create account','cta.btn2':'Sample profile',
  'notice.title':'Important: this version is a prototype.','notice.body':'Use test data only. Authorisation, guardian consent, KVKK and security reviews must be completed before collecting real health data.',
  'footer.sub':'Student project prototype','footer.warn':'Do not rely on this prototype alone in real emergencies. In an emergency, call 112.'
};

function applyLang(lang) {
  $$('[data-i18n],[data-i18n-html]').forEach(el => {
    const html = el.hasAttribute('data-i18n-html');
    const key  = el.dataset.i18n || el.dataset.i18nHtml;
    if (el.dataset.tr === undefined) el.dataset.tr = html ? el.innerHTML : el.textContent; // orijinal TR'yi sakla
    const value = lang === 'en' && EN[key] ? EN[key] : el.dataset.tr;
    if (html) el.innerHTML = value; else el.textContent = value;   // innerHTML yalnızca kendi sözlüğümüzden
  });
  document.documentElement.lang = lang;
  $$('.lang-btn').forEach(b => { const on = b.dataset.lang === lang; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  try { localStorage.setItem('hayatnfc-lang', lang); } catch {}
}
$$('.lang-btn').forEach(b => b.addEventListener('click', () => applyLang(b.dataset.lang)));
try { if (localStorage.getItem('hayatnfc-lang') === 'en') applyLang('en'); } catch {}

/* -------------------------------------------------------------
   4) SUPABASE — hesap, giriş, sağlık profili, görevli paneli
   (İş mantığı önceki sürümle aynıdır.)
   ------------------------------------------------------------- */
const SUPABASE_URL = 'https://gcvzucqqdwdqlqaooaqy.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ug_reIhOvpfRIRk7YeYpvQ_xgcg2ve9';

// CDN yüklenemezse tanıtım sayfası yine çalışsın diye istemci korumalı oluşturulur
const supabaseClient = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) : null;
function requireClient() { if (!supabaseClient) throw new Error('Bağlantı kütüphanesi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.'); return supabaseClient; }

// Doğrulama e-postasındaki bağlantı, sitenin yayınlandığı adrese döner
const SITE_URL = location.origin + location.pathname;

const signupForm      = $('#signupForm');
const loginForm       = $('#participantLoginForm');
const profileForm     = $('#profileForm');
const signupStatus    = $('#signupStatus');
const loginStatus     = $('#participantLoginStatus');
const profileStatus   = $('#profileStatus');
const profileSaveBtn  = $('#saveProfileBtn');
const staffLoginForm  = $('#staffLoginForm');

async function currentUser() {
  const { data, error } = await requireClient().auth.getSession();
  if (error) throw error;
  return data.session?.user || null;
}
function field(name) { return profileForm.elements.namedItem(name); }

// Sağlık profilini yükle
async function loadProfile() {
  try {
    const user = await currentUser();
    $('#profileEmail').value = user?.email || '';
    if (!user) {
      $('#profileSubtitle').textContent = 'Devam etmek için önce hesap oluştur veya giriş yap.';
      status(profileStatus, 'Sağlık profilini görüntülemek için önce giriş yapmalısın.', true);
      return;
    }
    $('#profileSubtitle').textContent = 'Giriş açık. Bilgilerini kontrol edebilir ve güncelleyebilirsin.';
    const { data, error } = await supabaseClient.from('participant_profiles')
      .select('id,full_name,birth_year,blood_type,allergies,medications,health_notes')
      .eq('id', user.id).maybeSingle();
    if (error) throw error;
    if (data) {
      field('fullName').value   = data.full_name || '';
      field('birthYear').value  = data.birth_year ?? '';
      field('bloodType').value  = data.blood_type || 'Bilinmiyor';
      field('allergies').value  = data.allergies || '';
      field('medications').value= data.medications || '';
      field('notes').value      = data.health_notes || '';
      status(profileStatus, 'Kayıtlı profilin yüklendi. Değiştirip kaydettiğinde aynı kayıt güncellenir.');
    } else {
      field('fullName').value = user.user_metadata?.full_name || '';
      ['birthYear', 'allergies', 'medications', 'notes'].forEach(n => field(n).value = '');
      field('bloodType').value = 'Bilinmiyor';
      status(profileStatus, 'Henüz sağlık profilin yok. Bilgilerini doldurup kaydet.');
    }
  } catch (e) {
    status(profileStatus, 'Profil yüklenemedi: ' + e.message + ' | participant_profiles RLS SELECT politikasını kontrol edin.', true);
  }
}

// Hesap oluştur
signupForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = signupForm.querySelector('button[type="submit"]'); btn.disabled = true;
  const f = new FormData(signupForm);
  const email = String(f.get('email') || '').trim();
  const password = String(f.get('password') || '');
  try {
    if (password.length < 8) throw new Error('Parola en az 8 karakter olmalı.');
    const { data, error } = await requireClient().auth.signUp({ email, password, options: { emailRedirectTo: SITE_URL } });
    if (error) throw error;
    if (data.session) { status(signupStatus, 'Hesap oluşturuldu ve oturum açıldı. Şimdi sağlık profilini ayrı formda doldurabilirsin.'); showView('profile'); }
    else status(signupStatus, 'Kayıt isteğin alındı. Lütfen e-postandaki doğrulama bağlantısına tıkla. Ardından Giriş Yap bölümünden oturum aç.');
  } catch (err) { status(signupStatus, 'Hesap oluşturulamadı: ' + err.message, true); }
  finally { btn.disabled = false; }
});

// Katılımcı girişi
loginForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = loginForm.querySelector('button[type="submit"]'); btn.disabled = true;
  const f = new FormData(loginForm);
  try {
    const client = requireClient();
    const { data, error } = await client.auth.signInWithPassword({ email: String(f.get('email') || '').trim(), password: String(f.get('password') || '') });
    if (error) throw error;
    if (!data.user?.email_confirmed_at) { await client.auth.signOut(); throw new Error('Önce e-postanı doğrula, sonra yeniden giriş yap.'); }
    status(loginStatus, 'Giriş başarılı. Sağlık profilin açılıyor.');
    const bekleyen = sessionStorage.getItem('bekleyenEtiket');
    if (bekleyen) { sessionStorage.removeItem('bekleyenEtiket'); showView('nfc'); etiketiAc(bekleyen, 'BAĞLANTI'); }
    else showView('profile');
  } catch (err) { status(loginStatus, 'Giriş yapılamadı: ' + err.message, true); }
  finally { btn.disabled = false; }
});

// Sağlık profilini kaydet (insert/update)
profileForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = profileSaveBtn; btn.disabled = true;
  try {
    const user = await currentUser();
    if (!user) throw new Error('Önce Hesap / Giriş bölümünden giriş yap.');
    if (!profileForm.querySelector('input[type="checkbox"]').checked) throw new Error('Test verisi onay kutusunu işaretle.');
    const fullName = String(field('fullName').value || '').trim();
    if (!fullName) throw new Error('Ad soyad alanı gerekli.');
    const birthRaw = String(field('birthYear').value || '').trim();
    const row = {
      id: user.id,
      full_name: fullName,
      birth_year: birthRaw ? Number(birthRaw) : null,
      blood_type: String(field('bloodType').value || 'Bilinmiyor'),
      allergies: String(field('allergies').value || '').trim() || null,
      medications: String(field('medications').value || '').trim() || null,
      health_notes: String(field('notes').value || '').trim() || null
    };
    const { error } = await supabaseClient.from('participant_profiles').upsert(row, { onConflict: 'id' });
    if (error) throw error;
    status(profileStatus, 'Sağlık bilgilerin veritabanına kaydedildi. Sonraki girişinde bu form otomatik doldurulur.');
  } catch (err) {
    console.error(err);
    status(profileStatus, 'Kaydedilemedi: ' + err.message + ' | participant_profiles INSERT/UPDATE RLS politikalarını kontrol edin.', true);
  } finally { btn.disabled = false; }
});

// Profil ekranından çıkış
$('#profileLogoutBtn').addEventListener('click', async () => {
  if (supabaseClient) await supabaseClient.auth.signOut();
  profileForm.reset();
  showView('register');
  status(loginStatus, 'Oturum kapatıldı. Yeniden giriş yapabilirsin.');
});

// Görevli girişi — yalnızca staff_roles içinde yetkisi olan hesaplar listeler
staffLoginForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = staffLoginForm.querySelector('button[type="submit"]'); btn.disabled = true;
  const f = new FormData(staffLoginForm);
  try {
    const { error } = await requireClient().auth.signInWithPassword({ email: String(f.get('email') || '').trim(), password: String(f.get('password') || '') });
    if (error) throw error;
    await refreshStaff();
  } catch (err) { status($('#staffStatus'), 'Giriş başarısız: ' + err.message, true); }
  finally { btn.disabled = false; }
});

function showStaffLogin() { $('#dashboard').classList.add('hidden'); $('#loginBox').classList.remove('hidden'); }

async function refreshStaff() {
  const user = await currentUser().catch(() => null);
  if (!user) { showStaffLogin(); return; }
  const { data: gorevli } = await supabaseClient.rpc('gorevli_mi');
  if (!gorevli) {
    showStaffLogin();
    status($('#staffStatus'), 'Bu hesapta görevli yetkisi yok. Katılımcı hesabı görevli paneli için yeterli değildir.', true);
    return;
  }
  $('#loginBox').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  $('#staffWho').textContent = user.email + ' olarak giriş yapıldı. Etiketi okutarak yalnızca o kişinin acil profilini görürsün; her görüntüleme kayda geçer.';
  // Etiket okutulup giriş için buraya gelindiyse, etikete geri dön
  const bekleyen = sessionStorage.getItem('bekleyenEtiket');
  if (bekleyen) { sessionStorage.removeItem('bekleyenEtiket'); showView('nfc'); etiketiAc(bekleyen, 'BAĞLANTI'); return; }
  const { data: yonetici } = await supabaseClient.rpc('yonetici_mi');
  $('#auditBox').classList.toggle('hidden', !yonetici);
  if (yonetici) erisimKayitlariniYukle();
}

const ISLEM_ADI = { etiket_okundu: 'Profil görüntülendi', etiket_bulunamadi: 'Etiket bulunamadı', etiket_baglandi: 'Etiket bağlandı', etiket_iptal: 'Etiket iptal edildi', cevrimdisi_okundu: 'Profil görüntülendi (çevrimdışı, saha cihazı)', cevrimdisi_bulunamadi: 'Etiket bulunamadı (çevrimdışı)' };
async function erisimKayitlariniYukle() {
  const tb = $('#auditRows');
  const { data, error } = await supabaseClient.rpc('erisim_kayitlari', { p_limit: 30 });
  if (error) { tb.innerHTML = `<tr><td colspan="4">Kayıtlar alınamadı: ${esc(error.message)}</td></tr>`; return; }
  if (!data.length) { tb.innerHTML = '<tr><td colspan="4">Henüz kayıt yok.</td></tr>'; return; }
  tb.innerHTML = data.map(r => `<tr><td>${esc(new Date(r.zaman).toLocaleString('tr-TR'))}</td><td>${esc(ISLEM_ADI[r.islem] || r.islem)}</td><td>${esc(r.islem?.startsWith('cevrimdisi') && r.gorevli === '—' ? 'Saha cihazı (PIN)' : r.gorevli)}</td><td>${esc(r.kisi)}</td></tr>`).join('');
}
$('#auditRefreshBtn').addEventListener('click', erisimKayitlariniYukle);
$('#staffScanBtn').addEventListener('click', () => showView('nfc'));

$('#staffLogoutBtn').addEventListener('click', async () => {
  if (supabaseClient) await supabaseClient.auth.signOut();
  showStaffLogin();
});

function esc(v) { return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') status(profileStatus, 'Oturum kapalı. Sağlık profilini görmek için giriş yap.');
  });
}

/* -------------------------------------------------------------
   5) NFC OKUYUCU VE ETİKET YAZICI
   Etiket formatı: bir URL kaydı →  <ETIKET_ADRESI>?tag=<etiket kodu>
   Etiket kodu 22 karakterlik rastgele bir anahtardır; sağlık verisi içermez.
   iPhone bu bağlantıyı kendisi açar; Android'de Web NFC ile de okunur.
   ------------------------------------------------------------- */
// Etikete yazılacak KALICI site adresi (GitHub Pages). Etiket hangi adresten
// yazılırsa yazılsın her zaman buraya yönlenir. Site adresi değişirse burayı güncelleyin.
const ETIKET_ADRESI = 'https://poaqua.github.io/hayatnfc-hackathon/';
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
let nfcAbort = null;      // tarama durdurma kontrolü
let yaziliyor = false;    // yazma sırasında okumaları yok say

function yeniEtiketKodu() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Etiketten veya elle girilen metinden etiket kodunu çıkarır
function etiketKodunuCikar(metin) {
  const t = String(metin || '').trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    const k = u.searchParams.get('tag');
    if (k && TOKEN_RE.test(k)) return k;
  } catch {}
  return TOKEN_RE.test(t) ? t : null;
}

function kayitMetni(r) {
  try {
    if (r.recordType === 'url' || r.recordType === 'absolute-url') return new TextDecoder().decode(r.data);
    if (r.recordType === 'text') return new TextDecoder(r.encoding || 'utf-8').decode(r.data);
  } catch {}
  return null;
}

// Okunan etiketi ekranda gösterir. 2. adımda veritabanı eşleştirmesi buraya bağlanacak.
function etiketGoster({ kod, seri, icerik, kaynak }) {
  $('#tagResult').classList.remove('hidden');
  $('#tagSource').textContent = kaynak;
  $('#tagToken').textContent = kod || 'Bulunamadı';
  $('#tagSerial').textContent = seri || 'Okunamadı (iPhone veya elle giriş)';
  $('#tagContent').textContent = icerik || '–';
  const m = $('#tagMatch');
  $('#tagProfile').classList.add('hidden'); $('#tagActions').classList.add('hidden');
  window.sonEtiket = { kod, seri, icerik, kaynak };
  if (kod) { status(m, 'Etiket kodu geçerli. Veritabanında aranıyor…'); etiketiEslestir(kod); }
  else status(m, 'Bu etiket HayatNFC biçiminde değil. "Yeni etiket hazırla" ile etiketi yeniden yazabilirsin.', true);
}
function etiketiAc(metin, kaynak) {
  const kod = etiketKodunuCikar(metin);
  etiketGoster({ kod, seri: null, icerik: metin, kaynak });
}

// Okunan etiketi oturumdaki kişiye göre işler:
//   görevli → profili gösterir (kayda geçer) · kullanıcı → profiline bağlamayı önerir · oturum yok → giriş ister
// Ağ (internet) hatası mı? Öyleyse saha cihazının yerel kopyasına geçilir.
function agHatasi(err) {
  const t = String(err?.message || err || '');
  return /failed to fetch|networkerror|network request failed|load failed|fetch/i.test(t);
}
async function etiketiEslestir(kod) {
  try { await cevrimiciEslestir(kod); }
  catch (err) {
    if (agHatasi(err)) return yerelModaGec(kod);
    status($('#tagMatch'), 'Profil alınamadı: ' + err.message, true);
  }
}
async function cevrimiciEslestir(kod) {
  const m = $('#tagMatch'), box = $('#tagProfile'), act = $('#tagActions');
  if (!supabaseClient) return yerelModaGec(kod);
  const user = await currentUser().catch(() => null);
  act.innerHTML = '';
  if (!user) {
    status(m, 'Sağlık profilini görmek için yetkili görevli girişi gerekir. Etiketi bulan biri profili göremez.');
    act.innerHTML = '<button class="btn btn-primary" type="button" data-git="responder">Görevli girişi</button>' +
                    '<button class="btn btn-ghost" type="button" data-git="register">Bu benim etiketim, giriş yap</button>';
    act.classList.remove('hidden');
    sessionStorage.setItem('bekleyenEtiket', kod);
    return;
  }
  const { data: gorevli, error: gErr } = await supabaseClient.rpc('gorevli_mi');
  if (gErr) throw gErr;
  if (gorevli) {
    const { data, error } = await supabaseClient.rpc('etiket_oku', { p_token: kod });
    if (error) throw error;
    if (!data.bulundu) { status(m, 'Bu etiket hiçbir aktif profile bağlı değil (yeni, iptal edilmiş veya hiç bağlanmamış).', true); return; }
    profilKartiCiz(data.profil, `Bu görüntüleme ${esc(user.email)} adına erişim kaydına yazıldı · ${esc(new Date().toLocaleString('tr-TR'))}`);
    status(m, 'Profil bulundu.');
    return;
  }
  // Normal kullanıcı: etiketi kendi profiline bağlayabilir
  status(m, 'Görevli değilsin; başkalarının profilini göremezsin. Bu senin etiketinse profiline bağlayabilirsin.');
  act.innerHTML = '<button class="btn btn-primary" type="button" data-bagla="1">Bu etiketi profilime bağla</button>';
  act.classList.remove('hidden');
}

function profilKartiCiz(p, notHtml, rozet) {
  const box = $('#tagProfile');
  box.innerHTML = `
    ${rozet ? `<span class="tag yerel-rozet">${rozet}</span>` : ''}
    <h4>${esc(p.full_name)}<span class="blood">${esc(p.blood_type || 'Bilinmiyor')}</span></h4>
    <div class="record-details">
      <div class="detail"><small>Doğum yılı</small><span>${esc(p.birth_year ?? 'Belirtilmedi')}</span></div>
      <div class="detail"><small>Alerjiler</small><span>${esc(p.allergies || 'Belirtilmedi')}</span></div>
      <div class="detail"><small>Düzenli ilaçlar</small><span>${esc(p.medications || 'Belirtilmedi')}</span></div>
      <div class="detail"><small>Sağlık notları</small><span>${esc(p.health_notes || 'Belirtilmedi')}</span></div>
    </div>
    <p class="audit-note">${notHtml}</p>`;
  box.classList.remove('hidden');
}

/* ---------- Saha cihazı: çevrimdışı veritabanı modu ----------
   Site Raspberry Pi / sanal makineden açıldıysa ve internet yoksa,
   profil cihazdaki yerel kopyadan (son eşitleme) saha PIN'i ile okunur. */
let sahaPin = null;   // yalnızca bu sayfa açıkken bellekte tutulur
const tarihTR = t => t ? new Date(t).toLocaleString('tr-TR') : 'hiç';

async function yerelDurum() {
  try {
    const r = await fetch('/api/yerel/durum', { signal: AbortSignal.timeout(3000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function yerelModaGec(kod) {
  const m = $('#tagMatch'), act = $('#tagActions');
  const d = await yerelDurum();
  if (!d || !d.ayarli) {
    status(m, 'Veritabanına bağlanılamadı (internet yok olabilir). Elle kod girişi ve Hayat Yanımda asistanı yine çalışır.', true);
    return;
  }
  if (!d.son_esitleme) { status(m, 'İnternet yok ve saha cihazı henüz hiç eşitlenmemiş; yerel kopya boş.', true); return; }
  if (sahaPin) return yerelOku(kod);
  status(m, `İnternet yok. Saha cihazındaki yerel kopya kullanılacak (son eşitleme: ${tarihTR(d.son_esitleme)}, ${d.profil_sayisi} profil).`);
  act.innerHTML = `<form class="manual-tag" id="sahaPinForm">
      <input type="password" inputmode="numeric" autocomplete="off" required placeholder="Saha PIN'i" aria-label="Saha PIN'i">
      <button class="btn btn-primary" type="submit">Yerel kopyadan aç</button></form>`;
  act.classList.remove('hidden');
  $('#sahaPinForm').addEventListener('submit', e => {
    e.preventDefault(); sahaPin = e.target.querySelector('input').value; yerelOku(kod);
  });
}

async function yerelOku(kod) {
  const m = $('#tagMatch'), act = $('#tagActions');
  try {
    const r = await fetch('/api/yerel/etiket_oku', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kod, pin: sahaPin }), signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    if (!r.ok) { if (r.status === 403) sahaPin = null; status(m, d.detail || 'Yerel okuma yapılamadı.', true); return; }
    act.classList.add('hidden');
    if (!d.bulundu) { status(m, `Bu etiket yerel kopyada yok (son eşitleme: ${tarihTR(d.son_esitleme)}). Etiket bu tarihten sonra bağlanmış olabilir.`, true); return; }
    profilKartiCiz(d.profil,
      `📴 Saha cihazındaki yerel kopyadan okundu · son eşitleme ${esc(tarihTR(d.son_esitleme))}. Bu okuma cihazda kayda alındı; internet gelince erişim kaydına gönderilecek.`,
      'ÇEVRİMDIŞI');
    status(m, 'Profil bulundu (çevrimdışı).');
    sahaPaneliniGuncelle();
  } catch (err) { status(m, 'Saha cihazına ulaşılamadı: ' + err.message, true); }
}

// Etiket Oku sayfasındaki "Saha cihazı" paneli (yalnızca site cihazdan açıldıysa görünür)
async function sahaPaneliniGuncelle() {
  const panel = $('#sahaPanel'); if (!panel) return;
  const d = await yerelDurum();
  if (!d) { panel.classList.add('hidden'); return; }
  panel.classList.remove('hidden');
  $('#sahaDurum').textContent = d.ayarli
    ? `Yerel kopya: ${d.profil_sayisi} profil, ${d.etiket_sayisi} etiket · son eşitleme: ${tarihTR(d.son_esitleme)} · buluta gönderilmeyi bekleyen kayıt: ${d.bekleyen_kayit}`
    : 'Çevrimdışı veritabanı modu ayarlı değil (.env içinde SUPABASE_URL, SUPABASE_SERVICE_KEY ve HY_SAHA_PIN gerekli).';
  $('#sahaEsitleForm').classList.toggle('hidden', !d.ayarli);
}
$('#sahaEsitleForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const el = $('#sahaEsitleStatus'), pin = e.target.querySelector('input').value;
  status(el, 'Eşitleniyor…');
  try {
    const r = await fetch('/api/yerel/esitle', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }), signal: AbortSignal.timeout(30000) });
    const d = await r.json();
    if (!r.ok) { status(el, d.detail || 'Eşitlenemedi.', true); return; }
    sahaPin = pin; e.target.reset();
    status(el, `Eşitlendi: ${d.profil} profil, ${d.etiket} etiket; ${d.gonderilen_kayit} çevrimdışı kayıt buluta gönderildi.` + (d.kayit_hatasi ? ' ⚠️ ' + d.kayit_hatasi : ''), !!d.kayit_hatasi);
    sahaPaneliniGuncelle();
  } catch (err) { status(el, 'Eşitlenemedi: ' + err.message, true); }
});
sahaPaneliniGuncelle();

$('#tagActions').addEventListener('click', async e => {
  const git = e.target.closest('[data-git]');
  if (git) { showView(git.dataset.git); return; }
  if (e.target.closest('[data-bagla]')) {
    const kod = window.sonEtiket?.kod; if (!kod) return;
    await etiketBagla(kod, $('#tagMatch'));
  }
});

async function etiketBagla(kod, el) {
  try {
    const { error } = await requireClient().rpc('etiket_bagla', { p_token: kod });
    if (error) throw error;
    status(el, 'Etiket profiline bağlandı. Artık görevli bu etiketi okutunca acil bilgilerin görünecek.');
    $('#tagActions').classList.add('hidden');
    etiketDurumunuYukle();
  } catch (err) { status(el, 'Bağlanamadı: ' + err.message, true); }
}

// ---- Profil sayfası: "Etiketim" paneli ----
async function etiketDurumunuYukle() {
  const st = $('#myTagState'), iptal = $('#myTagCancelBtn');
  const user = await currentUser().catch(() => null);
  if (!user || !supabaseClient) { st.textContent = 'Etiket durumunu görmek için giriş yap.'; iptal.classList.add('hidden'); return; }
  const { data, error } = await supabaseClient.rpc('etiket_durumum');
  if (error) { st.textContent = 'Etiket durumu alınamadı: ' + error.message; return; }
  if (data.bagli && data.aktif) {
    st.textContent = 'Profiline bağlı aktif bir etiketin var (' + new Date(data.tarih).toLocaleDateString('tr-TR') + '). Yeni etiket bağlarsan eskisi geçersiz olur.';
    iptal.classList.remove('hidden');
  } else {
    st.textContent = data.bagli ? 'Etiketin iptal edilmiş. Yeni bir etiket bağlayabilirsin.' : 'Henüz bağlı bir etiketin yok. Etiketini okutarak veya kodunu yazarak bağla.';
    iptal.classList.add('hidden');
  }
}
$('#myTagForm').addEventListener('submit', e => {
  e.preventDefault();
  const kod = etiketKodunuCikar(new FormData(e.target).get('kod'));
  if (!kod) { status($('#myTagStatus'), 'Bu bir HayatNFC etiket kodu veya bağlantısı değil.', true); return; }
  etiketBagla(kod, $('#myTagStatus')); e.target.reset();
});
$('#myTagCancelBtn').addEventListener('click', async () => {
  if (!confirmIptal()) return;
  const { error } = await requireClient().rpc('etiket_iptal');
  status($('#myTagStatus'), error ? 'İptal edilemedi: ' + error.message : 'Etiketin iptal edildi; artık okutulsa da profilin görünmez.', !!error);
  etiketDurumunuYukle();
});
function confirmIptal() { const b = $('#myTagCancelBtn'); if (b.dataset.onay) { delete b.dataset.onay; b.textContent = 'Etiketimi iptal et (kayboldu)'; return true; } b.dataset.onay = '1'; b.textContent = 'Emin misin? İptal için tekrar bas'; setTimeout(() => { delete b.dataset.onay; b.textContent = 'Etiketimi iptal et (kayboldu)'; }, 5000); return false; }
$('#myTagScanBtn').addEventListener('click', async () => {
  const el = $('#myTagStatus');
  if (!('NDEFReader' in window) || !window.isSecureContext) { status(el, 'Bu cihazda NFC ile okuma yok. Etiket kodunu veya bağlantısını yazarak bağlayabilirsin.', true); return; }
  try {
    const ac = new AbortController(); const r = new NDEFReader();
    setTimeout(() => ac.abort(), 30000);
    r.onreading = ev => {
      ac.abort();
      let kod = null;
      for (const rec of ev.message.records) { const t = kayitMetni(rec); if (t) kod = kod || etiketKodunuCikar(t); }
      if (kod) etiketBagla(kod, el); else status(el, 'Bu etiket HayatNFC biçiminde değil.', true);
    };
    await r.scan({ signal: ac.signal });
    status(el, 'Etiketini telefonun arkasına yaklaştır…');
  } catch (err) { status(el, 'NFC başlatılamadı: ' + err.message, true); }
});

function nfcDestekDurumu() {
  const el = $('#nfcSupport');
  const btn = $('#scanBtn'), wbtn = $('#writeTagBtn');
  $('#tagBaseUrl').textContent = ETIKET_ADRESI + '?tag=…';
  if (!window.isSecureContext) {
    status(el, 'NFC yalnızca güvenli (https) bağlantıda çalışır. Siteyi https adresinden aç. Elle kod girişi yine kullanılabilir.', true);
    btn.disabled = wbtn.disabled = true; return;
  }
  if (!('NDEFReader' in window)) {
    status(el, 'Bu tarayıcı Web NFC desteklemiyor (iPhone, bilgisayar veya Chrome dışı tarayıcı). iPhone\'da etiketi telefonun üst kısmına yaklaştırman yeterli; elle kod da girebilirsin.');
    btn.disabled = wbtn.disabled = true; return;
  }
  status(el, 'Bu cihaz NFC okumayı destekliyor. Telefonunun NFC ayarının açık olduğundan emin ol.');
}

function taramayiDurdur(mesaj) {
  if (nfcAbort) { nfcAbort.abort(); nfcAbort = null; }
  $('#scanBtn').classList.remove('hidden'); $('#stopScanBtn').classList.add('hidden');
  if (mesaj) status($('#scanStatus'), mesaj);
}

$('#scanBtn').addEventListener('click', async () => {
  const el = $('#scanStatus');
  try {
    const reader = new NDEFReader();
    nfcAbort = new AbortController();
    reader.onreadingerror = () => status(el, 'Etiket algılandı ama okunamadı. Etiketi biraz daha uzun süre sabit tut veya boşsa önce etikete yaz.', true);
    reader.onreading = event => {
      if (yaziliyor) return;
      let icerik = '', kod = null;
      for (const r of event.message.records) {
        const m = kayitMetni(r);
        if (m) { icerik = m; kod = kod || etiketKodunuCikar(m); }
        else icerik = icerik || `(${r.recordType} türünde kayıt)`;
      }
      if (!event.message.records.length) icerik = '(Boş etiket)';
      etiketGoster({ kod, seri: event.serialNumber, icerik, kaynak: 'NFC' });
      status(el, 'Etiket okundu. Yeni etiket için telefonu tekrar yaklaştırabilirsin.');
    };
    await reader.scan({ signal: nfcAbort.signal });
    $('#scanBtn').classList.add('hidden'); $('#stopScanBtn').classList.remove('hidden');
    status(el, 'Tarama açık. Etiketi telefonun arka yüzüne yaklaştır.');
  } catch (err) {
    taramayiDurdur();
    if (err.name === 'NotAllowedError') status(el, 'NFC izni verilmedi. Tarayıcı ayarlarından bu siteye NFC izni ver.', true);
    else if (err.name === 'NotSupportedError') status(el, 'Cihazın NFC donanımı yok ya da NFC kapalı. Ayarlardan NFC\'yi aç.', true);
    else status(el, 'NFC başlatılamadı: ' + err.message, true);
  }
});
$('#stopScanBtn').addEventListener('click', () => taramayiDurdur('Tarama durduruldu.'));

$('#writeTagBtn').addEventListener('click', async () => {
  const el = $('#writeStatus'), btn = $('#writeTagBtn');
  const kod = yeniEtiketKodu();
  const url = ETIKET_ADRESI + '?tag=' + kod;
  btn.disabled = true; yaziliyor = true;
  status(el, 'Boş etiketi telefonun arkasına yaklaştır ve yazma bitene kadar sabit tut…');
  try {
    const ac = new AbortController();
    const zaman = setTimeout(() => ac.abort(), 30000);
    await new NDEFReader().write({ records: [{ recordType: 'url', data: url }] }, { signal: ac.signal, overwrite: true });
    clearTimeout(zaman);
    status(el, 'Etikete yazıldı. Etiket kodu: ' + kod + ' — bu kodu ekip olarak not edin; 2. adımda profille eşleştireceğiz.');
    etiketGoster({ kod, seri: null, icerik: url, kaynak: 'YAZILDI' });
  } catch (err) {
    if (err.name === 'AbortError') status(el, 'Süre doldu: 30 saniye içinde etiket algılanmadı. Tekrar dene.', true);
    else if (err.name === 'NotAllowedError') status(el, 'Yazma izni verilmedi veya etiket kilitli (salt okunur) olabilir.', true);
    else status(el, 'Etikete yazılamadı: ' + err.message, true);
  } finally { btn.disabled = false; yaziliyor = false; }
});

$('#manualTagForm').addEventListener('submit', e => {
  e.preventDefault();
  const girdi = new FormData(e.target).get('manualTag');
  const kod = etiketKodunuCikar(girdi);
  etiketGoster({ kod, seri: null, icerik: String(girdi).trim(), kaynak: 'ELLE' });
  status($('#scanStatus'), kod ? 'Kod alındı.' : 'Bu bir HayatNFC etiket kodu veya bağlantısı değil.', !kod);
});

nfcDestekDurumu();

/* -------------------------------------------------------------
   AÇILIŞ YÖNLENDİRMESİ
   ?tag=...  → Etiket okutuldu (iPhone veya NFC bağlantısı): okuyucu ekranı açılır
   ?demo=1   → doğrudan örnek profile kaydırır (jüri için QR'a yazılabilir)
   #register, #profile, #responder, #nfc → ilgili ekran
   #how, #trust, #demo ... → ana sayfadaki bölüm
   ------------------------------------------------------------- */
(function initialRoute() {
  const params = new URLSearchParams(location.search);
  const hash = location.hash.replace('#', '');
  if (params.get('tag')) {
    showView('nfc', { scroll: false });
    etiketiAc(params.get('tag'), 'BAĞLANTI');
    status($('#scanStatus'), 'Etiket bağlantısı ile açıldı.');
  } else if (params.get('demo')) {
    scrollToSection('demo');
  } else if (['register', 'profile', 'responder', 'nfc'].includes(hash)) {
    showView(hash, { scroll: false });
  } else if (hash && hash !== 'home' && document.getElementById(hash)) {
    scrollToSection(hash);
  }
})();
