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
  if (id === 'profile')   loadProfile();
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
    showView('profile');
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
  const { data: role, error: roleErr } = await supabaseClient.from('staff_roles').select('role').eq('user_id', user.id).maybeSingle();
  if (roleErr || !role || !['responder', 'admin'].includes(role.role)) {
    showStaffLogin();
    status($('#staffStatus'), 'Bu hesapta görevli yetkisi yok. Katılımcı hesabı görevli paneli için yeterli değildir.', true);
    return;
  }
  $('#loginBox').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  const { data, error } = await supabaseClient.from('participant_profiles')
    .select('id,full_name,birth_year,blood_type,allergies,medications,health_notes,created_at')
    .order('created_at', { ascending: false });
  const list = $('#records');
  if (error) { list.textContent = 'Kayıtlar alınamadı. RLS SELECT politikasını kontrol edin.'; return; }
  $('#recordCount').textContent = data.length;
  if (!data.length) { list.innerHTML = '<div class="empty-state">Henüz profil yok.</div>'; return; }
  // Tüm kullanıcı verisi esc() ile kaçırılır (XSS koruması)
  list.innerHTML = data.map(p => `
    <article class="record">
      <div class="record-head">
        <div><h4>${esc(p.full_name)}</h4><div class="meta">Kayıt: ${esc(p.created_at ? new Date(p.created_at).toLocaleString('tr-TR') : 'Tarih yok')}</div></div>
        <span class="tag">SUPABASE</span>
      </div>
      <div class="record-details">
        <div class="detail"><small>Doğum yılı / Kan grubu</small><span>${esc(p.birth_year ?? 'Belirtilmedi')} · ${esc(p.blood_type || 'Bilinmiyor')}</span></div>
        <div class="detail"><small>Alerjiler</small><span>${esc(p.allergies || 'Belirtilmedi')}</span></div>
        <div class="detail"><small>Düzenli ilaçlar</small><span>${esc(p.medications || 'Belirtilmedi')}</span></div>
        <div class="detail"><small>Sağlık notları</small><span>${esc(p.health_notes || 'Belirtilmedi')}</span></div>
      </div>
    </article>`).join('');
}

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
   5) NFC OKUYUCU
   ------------------------------------------------------------- */
$('#scanBtn').addEventListener('click', async () => {
  const el = $('#scanStatus');
  if (!('NDEFReader' in window)) { status(el, 'Bu tarayıcı Web NFC desteklemiyor. iPhone’da etikete GitHub Pages URL’si yazılmalıdır.'); return; }
  try {
    const reader = new NDEFReader();
    await reader.scan();
    status(el, 'NFC taraması başladı.');
    reader.onreading = event => {
      let textValue = '';
      for (const r of event.message.records) {
        try {
          if (r.recordType === 'url') textValue = new TextDecoder().decode(r.data);
          else if (r.recordType === 'text') textValue = new TextDecoder(r.encoding || 'utf-8').decode(r.data);
        } catch {}
      }
      if (textValue) status(el, 'Etiket okundu. Güvenli profil eşleştirmesi bu sürümde henüz etkin değil.');
    };
  } catch (err) { status(el, 'NFC başlatılamadı: ' + err.message, true); }
});

$('#manualTagForm').addEventListener('submit', e => {
  e.preventDefault();
  status($('#scanStatus'), 'Kod alındı. Kişi-profili eşleştirmesi için ayrıca güvenli sunucu işlemi gerekir.');
});

/* -------------------------------------------------------------
   AÇILIŞ YÖNLENDİRMESİ
   ?tag=...  → NFC'den gelindi, hesap ekranı açılır (önceki davranış)
   ?demo=1   → doğrudan örnek profile kaydırır (jüri için QR'a yazılabilir)
   #register, #profile, #responder, #nfc → ilgili ekran
   #how, #trust, #demo ... → ana sayfadaki bölüm
   ------------------------------------------------------------- */
(function initialRoute() {
  const params = new URLSearchParams(location.search);
  const hash = location.hash.replace('#', '');
  if (params.get('tag')) {
    showView('register', { scroll: false });
    status(signupStatus, 'NFC bağlantısı algılandı. Önce hesabına giriş yap veya hesap oluştur; sağlık profilini ayrı bölümde düzenle.');
  } else if (params.get('demo')) {
    scrollToSection('demo');
  } else if (['register', 'profile', 'responder', 'nfc'].includes(hash)) {
    showView(hash, { scroll: false });
  } else if (hash && hash !== 'home' && document.getElementById(hash)) {
    scrollToSection(hash);
  }
})();
