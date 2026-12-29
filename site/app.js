/* =============================================================
   HayatYanımda — uygulama kodu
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
  delete el.dataset.msg;          // çevrilemeyen (sunucudan gelen) metin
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
  // Hesap ekranları: oturum yoksa kayıt/giriş, varsa hesabım
  if (id === 'responder' || id === 'account') id = OTURUM ? 'profile' : 'register';
  if ((id === 'profile' || id === 'edit') && !OTURUM) id = 'register';
  if (!document.getElementById(id)) id = 'home';
  views.forEach(v => v.classList.toggle('active', v.id === id));
  $$('.nav-btn').forEach(b => b.classList.toggle('active',
    b.dataset.view === id || (b.id === 'accountBtn' && ['register', 'profile', 'edit'].includes(id))));
  closeMenu();
  if (opts.scroll !== false) window.scrollTo({ top: 0, behavior: 'smooth' });
  if (id === 'profile') { hesabiYukle(); etiketDurumunuYukle(); }
  if (id === 'edit')    duzenlemeyiYukle();
  if (id === 'nfc')     sahaPaneliniGuncelle();
  if (id === 'home')    observeReveals();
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
  if (viewBtn)   {
    if (viewBtn.dataset.view === 'register') authModu(viewBtn.dataset.authMode || 'login');
    showView(viewBtn.dataset.view); return;
  }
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
   JS içinde yazılan mesajlar MSG sözlüğündedir: t('anahtar') ile alınır,
   say(el, 'anahtar') ile yazılır; dil değişince kendiliğinden çevrilir.
   ------------------------------------------------------------- */
let LANG = 'tr';
const EN = {
  'brand.sub':'Emergency Health ID',
  'nav.how':'How It Works','nav.trust':'Security','nav.demo':'Sample Profile',
  'nav.account':'Account / Sign in','nav.profile':'My health profile','nav.responder':'Responder panel','nav.nfc':'Read tag',
  'hero.kicker':'EMERGENCY HEALTH ID · NFC',
  'hero.title':'In an emergency, <em>every second</em> counts.',
  'hero.lead':'HayatYanımda aims to get blood type, allergies, chronic conditions and emergency contacts to responders through a wristband, card or tag. No phone lock, battery or extra app required.',
  'hero.cta1':'View sample profile','hero.cta2':'How does it work?',
  'hero.t1':'No health data stored on the tag','hero.t2':'Full profile for authorised responders only','hero.t3':'Row-level data security (RLS)',
  'hero.read':'NFC read · 2 s','hero.allergyVal':'Penicillin',
  'facts.1a':'One tap','facts.1b':'Opens via NFC','facts.2a':'No app','facts.2b':'The phone browser is enough',
  'facts.3a':'No charging','facts.3b':'Passive chip, no battery','facts.4a':'Two layers','facts.4b':'Basic info + authorised access',
  'problem.kicker':'THE PROBLEM','problem.title':'In an emergency, patients often cannot speak.',
  'problem.lead':'In a disaster, accident or sudden crisis, responders meet a stranger. Every decision made without knowing blood type, allergies and medication carries risk.',
  'problem.c1t':'Responders work blind','problem.c1p':'If the patient is unconscious or panicking, critical facts cannot be asked.',
  'problem.c2t':'The phone does not help','problem.c2p':'It may be locked, dead, broken or lost under rubble.',
  'problem.c3t':'Networks fail in disasters','problem.c3p':'In events like earthquakes, internet and mobile networks can be down for hours.',
  'how.kicker':'HOW IT WORKS','how.title':'Three steps from sign-up to response.',
  'how.s1t':'Create your profile','how.s1p':'Open an account with email, verify it and fill in your health profile on a separate screen. Your data is tied only to your own account.','how.s1cta':'Create account',
  'how.s2t':'Carry it every day','how.s2p':'Wristband, card or key tag. A passive NFC chip needs no battery and never runs out.',
  'how.s3t':'Responders scan','how.s3p':'The responder holds a phone to the tag. The code on the tag opens the person’s record on the site. If the person gave consent, the basic details they chose appear right away; the full profile opens only for a verified responder.','how.s3cta':'See the example',
  'carry.kicker':'HOW TO CARRY','carry.title':'One chip, several ways to carry it.','carry.lead':'Every option has the same NFC chip. Each person picks what fits their daily life.',
  'carry.c1t':'Wristband','carry.c1p':'Waterproof silicone; in the shower, at sport, while sleeping.',
  'carry.c2t':'Wallet card','carry.c2p':'Credit-card size, next to your ID.',
  'carry.c3t':'Key tag','carry.c3p':'The one thing you never leave home without.',
  'carry.c4t':'Sticker','carry.c4p':'On a school bag, helmet or wheelchair.',
  'demo.kicker':'SAMPLE PROFILE · TRY IT','demo.title':'Readable with or without a network.',
  'demo.lead':'The profile below is entirely fictional. The tag holds only a code; no details are written to the chip. Switch between the two layers to see what anyone who scans the tag sees, and what an authorised responder sees.',
  'demo.tab1':'Layer 1 · Public','demo.tab1s':'Only details with consent','demo.tab2':'Layer 2 · Responder','demo.tab2s':'Full profile, authorised account',
  'demo.noLogin':'no sign-in','demo.online':'online','demo.secure':'encrypted connection','demo.emergency':'EMERGENCY',
  'demo.blood':'Blood type','demo.allergy':'Allergy','demo.allergyVal':'Penicillin (anaphylaxis)','demo.cond':'Condition','demo.condVal':'Type 1 diabetes · Asthma',
  'demo.ice':'Emergency contact','demo.chipNote':'If the person has not given consent, nothing is shown here.',
  'demo.emergencyProfile':'EMERGENCY PROFILE','demo.authorized':'Authorised access','demo.age':'Age','demo.sex':'Sex',
  'demo.allergies':'ALLERGIES','demo.conditions':'CHRONIC CONDITIONS','demo.meds':'REGULAR MEDICATION','demo.medsVal':'Insulin (basal + bolus) · Salbutamol inhaler',
  'demo.contacts':'EMERGENCY CONTACT','demo.mother':'mother','demo.audit':'This view is written to the access log (audit log).',
  'demo.locked':'The full profile opens only for a verified responder.','demo.unlock':'Verify as responder (demo)',
  'demo.s1t':'Public read · no sign-in','demo.s1p':'The tag holds only a code; no health data is written to the chip. Whoever scans it sees only the details the person chose with explicit consent.',
  'demo.s2t':'Responder read · authorisation required','demo.s2p':'The full profile is stored in Supabase. Only a responder account with the responder or admin role can see it. Without internet, responders read it from the copy on the field device.',
  'demo.disclaimer':'The person and data in this example are fictional and do not belong to a real person.',
  'status.active':'Live in prototype',
  'trust.kicker':'TRUST & PRIVACY','trust.title':'The right information, only to the right person.',
  'trust.lead':'Health data is among the most sensitive kinds of data. HayatYanımda puts privacy at the centre of the design, alongside speed.',
  'trust.cmpA':'Health note on a phone','trust.a1':'Can be stuck behind the lock screen','trust.a2':'Unreachable if the battery dies','trust.a3':'No record of who looked',
  'trust.b1':'Wristband or card, always on you','trust.b2':'Passive chip, no battery or charging','trust.b3':'Every authorised view is logged',
  'trust.c1t':'Two-layer access','trust.c1p':'Basic emergency info and the full health profile are separate. Scanning a tag alone does not open the full profile.',
  'trust.c2t':'Responder verification','trust.c2p':'Responder roles are assigned only by an administrator. Users cannot give themselves a role.',
  'trust.c3t':'Row-level security','trust.c3p':'Thanks to Supabase RLS policies, each user can read and update only their own record.',
  'trust.c4t':'No data on the tag','trust.c4p':'The tag holds a random key, not health data. The key is not shown on the public screen; in the access log only an administrator can see it.',
  'trust.c5t':'Access log','trust.c5p':'Responder views are designed to be written to the access_audit table.',
  'trust.c6t':'Explicit consent & KVKK','trust.c6p':'The data is only what the person saves themselves. Guardian consent, KVKK and a security review are required before real use.',
  'who.kicker':'WHO IT IS FOR','who.title':'For anyone whose condition must speak when they cannot.',
  'who.1':'Diabetes','who.2':'Severe allergies','who.3':'Epilepsy','who.4':'Heart conditions','who.5':'Blood thinner users','who.6':'Older adults','who.7':'Children and students','who.8':'People in disaster areas',
  'roles.kicker':'WHO DOES WHAT','roles.title':'Separate flows for users, responders and institutions.',
  'roles.r1tag':'USER','roles.r1t':'Manages their own profile','roles.r1a':'Opens and verifies an account by email','roles.r1b':'Saves and updates health info','roles.r1c':'Cannot see anyone else’s data','roles.r1cta':'Account / Sign in',
  'roles.r2tag':'RESPONDER','roles.r2t':'Reads in an emergency','roles.r2a':'Is authorised by an administrator','roles.r2b':'Scans the tag and sees the profile','roles.r2c':'Views are logged','roles.r2cta':'Responder panel',
  'roles.r3tag':'INSTITUTION / ADMIN','roles.r3t':'Controls authorisation','roles.r3a':'Assigns and removes responder roles','roles.r3b':'Reviews access logs','roles.r3c':'Scales with schools, municipalities and AFAD',
  'faq.kicker':'FAQ','faq.title':'Common questions.',
  'faq.q1':'Can someone who finds my tag see my health data?','faq.a1':'Not unless you give explicit consent. If you do, they see only the items you chose one by one, and you can withdraw consent at any time. The full profile opens only with an authorised responder account.',
  'faq.q2':'Does it work on iPhone?','faq.a2':'Yes. The link written to the tag opens directly in Safari on iPhone. Web NFC support on Android depends on the browser.',
  'faq.q3':'Does the wristband need a battery or charging?','faq.a3':'No. The NFC chip is passive and takes its power from the reading phone.',
  'faq.q4':'How do I update my information?','faq.a4':'Sign in, make the change on the My health profile screen and save. The same record is updated.',
  'faq.q5':'Can I enter my real data now?','faq.a5':'No. This version is a student prototype. Please use test data only.',
  'cta.title':'Create your profile, try the prototype.','cta.lead':'Open an account with test data, save a health profile and walk through the whole flow.',
  'cta.btn1':'Create account','cta.btn2':'Sample profile',
  'notice.title':'Important: this version is a prototype.','notice.body':'Use test data only. Authorisation, guardian consent, KVKK and security reviews must be completed before collecting real health data.',
  'footer.warn':'Do not rely on this prototype alone in real emergencies. In an emergency, call 112.'
};

// Uygulama ekranlarının (kayıt, hesap, düzenleme, NFC) İngilizce karşılıkları
Object.assign(EN, {
  'f.email':'Email','f.password':'Password','f.passwordNewPh':'At least 8 characters','f.emailPh':'Your registered email','f.passwordPh':'Your password',
  'f.fullName':'Full name','f.fullNamePh':'Test Participant','f.birthYear':'Birth year','f.birthDate':'Date of birth','f.birthDatePh':'dd.mm.yyyy','f.emailNewPh':'example@email.com','f.blood':'Blood type','f.bloodUnknown':'Unknown',
  'auth.signupTitle':'Create an account','auth.signupSub':'Open your account first, then fill in your health profile.',
  'auth.signupBtn':'Create account','auth.signupHint':'Email verification may be required after sign-up.',
  'auth.haveAccount':'Already have an account?','auth.toLogin':'Sign in',
  'auth.loginTitle':'Sign in','auth.loginSub':'Responder accounts go straight to the responder panel after signing in.',
  'auth.loginBtn':'Sign in','auth.noAccount':'No account yet?','auth.toSignup':'Create one',
  'auth.or':'or','auth.google':'Continue with Google','auth.googleNote':'We receive only your name, email address and profile photo from Google. Your health profile is not shared with Google.',
  'edit.welcome':'Your account is ready and your health profile is still empty. You can fill it in below. Unless you give explicit consent, nobody except authorised responders sees your information.',
  'auth.note':'The verification link is sent to your email; sign in after verifying. Creating an account saves no health data; you fill in your profile separately.',
  'acc.kicker':'MY ACCOUNT','acc.title':'My account','acc.edit':'Edit profile','acc.logout':'Sign out',
  'acc.profileTitle':'My health profile','acc.profileSub':'This is exactly how it looks when your tag is scanned.',
  'acc.asStaff':'Responder view','acc.asPublic':'Public view',
  'staff.title':'Responder panel','staff.lead':'Scan a tag to see only that person’s emergency profile. There is no list of all profiles; every view is written to the access log.',
  'staff.scan':'Read tag',
  'audit.title':'Access log','audit.lead':'Admins only. The last 30 actions and how each was made.','audit.refresh':'Refresh',
  'audit.time':'Time','audit.action':'Action','audit.method':'Method','audit.staff':'Read by','audit.person':'Person','audit.tag':'Tag ID','audit.code':'Secret ID',
  'tag.mineTitle':'My tag','tag.mineScan':'Scan and link my tag','tag.codePh':'Tag code or link','tag.bind':'Link','tag.cancel':'Cancel my tag (lost)',
  'edit.kicker':'PERSONAL AREA','edit.title':'Edit profile','edit.lead':'Add as much information as you like. For each item, choose a category and who can see it.',
  'edit.basic':'Basic information','edit.basicHint':'🔒 Only authorised responders see this information. To make any of it public, choose it under “Public information” below.','edit.items':'My health information',
  'edit.itemsHint':'👁 Everyone: if you consent below, anyone who scans the tag sees it (no sign-in). 🔒 Responder: only authorised responders see it.',
  'edit.photo':'Profile photo (optional)','edit.photoPick':'Choose photo','edit.photoRemove':'Remove photo','edit.photoWho':'Who can see the photo',
  'edit.photoStaff':'🔒 Responder','edit.photoPublic':'👁 Everyone',
  'edit.photoHint':'Choose a photo that shows your face clearly. It is made smaller on this device before upload, and its location data is removed. If you choose “Everyone”, anyone who scans your tag sees it once you give consent below.',
  'edit.public':'Public information (optional)',
  'edit.publicConsent':'I give my explicit consent for the details I select below, and the photo and health information I marked “Everyone”, to be shown without sign-in to anyone who scans my tag.',
  'edit.publicName':'My first name and the first letter of my surname (e.g. Ayşe Y****)','edit.publicBirth':'My date of birth','edit.publicBlood':'My blood type',
  'edit.publicHint':'Consent is not required. Without it, someone who scans your tag sees nothing about you, while authorised responders still see your full profile. You can withdraw it at any time by clearing this box and saving.',
  'edit.add':'Add information','edit.consent':'I understand that I am using test data only.','edit.save':'Save','edit.cancel':'Cancel',
  'nfc.kicker':'NFC READER','nfc.title':'Scan the tag',
  'nfc.lead':'On Android, press “Start NFC reading” in Chrome. On iPhone, just hold the tag near the top of the phone; the link on the tag opens this page in Safari.',
  'ip.title':'Scanning a tag on iPhone','ip.lead':'On iPhone there is no button to press; the phone reads the tag by itself.',
  'ip.s1':'Unlock the phone and keep the screen on.','ip.s2':'Hold the top edge of the iPhone against the tag for 1–2 seconds.',
  'ip.s3':'Tap the notification that appears at the top. The result opens on this site.',
  'ip.help':'No notification?','ip.h1':'Close the camera and Apple Pay, and turn off Airplane Mode.',
  'ip.h2':'On iPhone 7, 8 and X, open Control Center and tap the NFC Tag Reader button first.',
  'ip.h3':'If the notification opens a “404” page, the tag still holds the old site address. It must be updated once with an Android phone, under “Move an old tag to the new address”.',
  'ip.h4':'A blank tag shows no notification; it must be prepared first.',
  'nfc.hold':'Hold the NFC tag to the back of the phone','nfc.start':'Start NFC reading','nfc.stop':'Stop scanning',
  'nfc.read':'Tag read','nfc.code':'Secret ID','nfc.tagId':'Tag ID','nfc.serial':'Chip serial number','nfc.content':'Tag content','nfc.or':'or','nfc.open':'Open code',
  'saha.title':'Field device (offline mode)','saha.lead':'While online, this device copies the profiles from the cloud. When the internet is down, tags are read from this copy with the field PIN; the reads are sent to the access log when the internet returns.',
  'saha.pin':'Field PIN','saha.sync':'Sync now',
  'writer.title':'Prepare a new tag (admin)','writer.lead':'Writes a random tag code and this site’s link to a blank NFC tag. The tag holds no health data. Android + Chrome only.',
  'writer.addr':'Address to write:','writer.btn':'Write to blank tag',
  'writer.addLead':'You can also add a tag that was written earlier but is not linked to anyone yet. If the activation card is lost, the same step creates a new code.',
  'writer.addScan':'Scan and add a written tag','writer.add':'Add to list','writer.actTitle':'Activation code',
  'writer.actHint':'Write this code on a card and put it inside the closed box. Do not write it on the tag. The code is not shown again.',
  'pend.title':'Link the tag you scanned to your account?','pend.code':'Tag code ends with:',
  'pend.noProfile':'Fill in your health profile first. You will continue here after saving; no need to scan the tag again.','pend.fill':'Fill in my profile',
  'pend.act':'Activation code (on the card in the box)','pend.bind':'Link tag to my account','pend.cancel':'Not now',
  'pend.editNote':'We remembered the tag you scanned. You can link it to your account after saving your profile.',
  'migrate.title':'Move an old tag to the new address','migrate.lead':'The code on the tag stays the same; only the link is updated to the new site address. The tag stays linked to its owner. Android + Chrome only.',
  'migrate.btn':'Scan and update tag'
});

/* JS mesajları: [Türkçe, İngilizce]. {ad} yer tutucudur. */
const MSG = {
  'nav.signin':['Kayıt / Giriş','Sign up / Sign in'], 'nav.me':['Hesabım','My account'],
  'role.staff':['Görevli','Responder'], 'role.admin':['Yönetici','Admin'],
  'err.noLib':['Bağlantı kütüphanesi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.','The connection library could not load. Check your internet and reload the page.'],
  'signup.short':['Parola en az 8 karakter olmalı.','Password must be at least 8 characters.'],
  'signup.done':['Hesap oluşturuldu ve oturum açıldı. Şimdi sağlık profilini doldurabilirsin.','Account created and signed in. You can now fill in your health profile.'],
  'signup.verify':['Kayıt isteğin alındı. E-postandaki doğrulama bağlantısına tıkla, sonra "Giriş yap" ile oturum aç.','Request received. Click the verification link in your email, then sign in.'],
  'signup.fail':['Hesap oluşturulamadı: {e}','Could not create account: {e}'],
  'login.verifyFirst':['Önce e-postanı doğrula, sonra yeniden giriş yap.','Verify your email first, then sign in again.'],
  'login.ok':['Giriş başarılı.','Signed in.'],
  'login.fail':['Giriş yapılamadı: {e}','Could not sign in: {e}'],
  'google.wait':['Google sayfasına yönlendiriliyorsun…','Taking you to Google…'],
  'google.cancel':['Google ile giriş tamamlanmadı. Yeniden deneyebilir ya da e-posta ve parolanla girebilirsin.','Google sign-in was not completed. Try again, or sign in with your email and password.'],
  'google.fail':['Google ile giriş yapılamadı: {e}','Could not sign in with Google: {e}'],
  'google.noSession':['oturum açılamadı','no session was created'],
  'logout.done':['Oturum kapatıldı.','Signed out.'],
  'acc.noProfile':['Henüz sağlık profilin yok. Düzenle sayfasından oluşturabilirsin.','You have no health profile yet. Create one on the edit page.'],
  'acc.create':['Profilimi oluştur','Create my profile'],
  'acc.staffNote':['Görevli etiketini okuttuğunda bunları görür. 👁 işaretliler yalnızca açık rıza verdiysen herkese görünür.','A responder who scans your tag sees all of this. Items marked 👁 are public only if you gave consent.'],
  'acc.publicNote':['Açık rızanla, etiketini bulan ve giriş yapmamış biri yalnızca bunları görür. Değiştirmek için "Profili düzenle"yi aç.','With your consent, someone who finds your tag without signing in sees only this. Open “Edit profile” to change it.'],
  'acc.publicOff':['Açık rıza vermediğin için etiketini bulan biri hiçbir bilgini görmez. İstersen "Profili düzenle" sayfasından seçebilirsin.','You have not given consent, so someone who finds your tag sees nothing about you. You can choose what to share on the “Edit profile” page.'],
  'acc.loadFail':['Profil yüklenemedi: {e}','Could not load profile: {e}'],
  'acc.oldSchema':['Bilgi listesi tablosu henüz kurulmamış (supabase/04 SQL). Eski alanlar gösteriliyor.','The information list table is not set up yet (supabase/04 SQL). Showing the old fields.'],
  'card.birth':['Doğum yılı','Birth year'], 'card.birthDate':['Doğum tarihi','Date of birth'], 'rozet.public':['HERKESE AÇIK','PUBLIC'],
  'edit.badDate':['Doğum tarihini gg.aa.yyyy biçiminde ve geçerli bir tarih olarak yaz (ör. 08.06.2005).','Enter a valid date of birth as dd.mm.yyyy (e.g. 08.06.2005).'],
  'edit.needSql05':['Doğum tarihi kaydedilemedi: veritabanında 05 SQL dosyası çalıştırılmamış.','Could not save the date of birth: the 05 SQL file has not been run in the database.'], 'card.none':['Belirtilmedi','Not given'], 'card.bloodUnknown':['Kan grubu ?','Blood type ?'],
  'card.publicTitle':['Herkese açık acil bilgiler','Public emergency information'],
  'card.noItems':['Eklenmiş sağlık bilgisi yok.','No health information added.'],
  'card.noPublic':['Herkese açık bilgi yok. Tüm bilgiler yalnızca görevliye görünür.','No public information. Everything is visible to responders only.'],
  'vis.public':['Herkes','Everyone'], 'vis.staff':['Görevli','Responder'],
  'edit.category':['Kategori','Category'], 'edit.visibility':['Kim görebilir','Who can see'], 'edit.remove':['Bilgiyi sil','Remove item'],
  'edit.titlePh':['Başlık (ör. Gözlük, Diyet)','Title (e.g. Glasses, Diet)'], 'edit.valuePh':['Bilgi (ör. Penisilin alerjisi)','Information (e.g. Penicillin allergy)'],
  'edit.needLogin':['Önce giriş yapmalısın.','Please sign in first.'],
  'edit.needConsent':['Test verisi onay kutusunu işaretle.','Tick the test-data consent box.'],
  'edit.needName':['Ad soyad alanı gerekli.','Full name is required.'],
  'edit.saving':['Kaydediliyor…','Saving…'],
  'edit.saved':['Kaydedildi. Hesabım sayfasına dönülüyor…','Saved. Returning to My account…'],
  'edit.fail':['Kaydedilemedi: {e}','Could not save: {e}'],
  'acc.needSql08':['Veritabanında 08 SQL dosyası çalıştırılmamış: adın, doğum tarihin ve kan grubun hâlâ herkese açık olabilir.','The 08 SQL file has not been run in the database: your name, date of birth and blood type may still be public.'],
  'edit.needSql08':['Açık rıza seçimi kaydedilemedi: veritabanında 08 SQL dosyası çalıştırılmamış.','Could not save your consent choice: the 08 SQL file has not been run in the database.'],
  'edit.needSql':['Bilgi listesi kaydedilemedi: veritabanında 04 SQL dosyası çalıştırılmamış.','Could not save the information list: the 04 SQL file has not been run in the database.'],
  'edit.needSql11':['Fotoğraf kaydedilemedi: veritabanında 11 SQL dosyası çalıştırılmamış.','Could not save the photo: the 11 SQL file has not been run in the database.'],
  'foto.alt':['Profil fotoğrafı','Profile photo'],
  'foto.ready':['Fotoğraf hazır ({kb} KB). Kaydet\'e basınca yüklenir.','Photo ready ({kb} KB). It is uploaded when you press Save.'],
  'foto.removed':['Kaydet\'e basınca fotoğrafın silinir.','Your photo is deleted when you press Save.'],
  'foto.bad':['Bu dosya fotoğraf olarak açılamadı. JPEG veya PNG bir fotoğraf dene.','This file could not be opened as a photo. Try a JPEG or PNG.'],
  'foto.fail':['fotoğraf yüklenemedi ({e})','the photo could not be uploaded ({e})'],
  'kat.alerji':['Alerji','Allergy'], 'kat.ilac':['Düzenli ilaç','Regular medication'], 'kat.kronik':['Kronik rahatsızlık','Chronic condition'],
  'kat.iletisim':['Acil iletişim','Emergency contact'], 'kat.cihaz':['Tıbbi cihaz / implant','Medical device / implant'],
  'kat.not':['Sağlık notu','Health note'], 'kat.diger':['Diğer','Other'],
  'audit.fail':['Kayıtlar alınamadı: {e}','Could not load the log: {e}'], 'audit.empty':['Henüz kayıt yok.','No entries yet.'],
  'audit.anon':['Giriş yapmamış kişi','Not signed in'], 'audit.owner':['Kişinin kendisi','The person themself'], 'audit.saha':['Saha cihazı (PIN)','Field device (PIN)'],
  'islem.etiket_okundu':['Tam profil görüntülendi','Full profile viewed'], 'islem.etiket_bulunamadi':['Etiket bulunamadı','Tag not found'],
  'islem.etiket_baglandi':['Etiket bağlandı','Tag linked'], 'islem.etiket_iptal':['Etiket iptal edildi','Tag cancelled'],
  'islem.cevrimdisi_okundu':['Tam profil görüntülendi (çevrimdışı)','Full profile viewed (offline)'],
  'islem.cevrimdisi_bulunamadi':['Etiket bulunamadı (çevrimdışı)','Tag not found (offline)'],
  'islem.herkese_acik_okundu':['Herkese açık bilgiler görüntülendi','Public information viewed'],
  'yontem.nfc':['NFC ile okutuldu','NFC scan'], 'yontem.baglanti':['Etiket bağlantısı (iPhone)','Tag link (iPhone)'],
  'yontem.elle':['Etiket kodu elle girildi','Code entered manually'], 'yontem.saha':['Saha cihazı (çevrimdışı)','Field device (offline)'],
  'tag.none':['Etiket durumunu görmek için giriş yap.','Sign in to see your tag status.'],
  'tag.stateFail':['Etiket durumu alınamadı: {e}','Could not load tag status: {e}'],
  'tag.active':['Profiline bağlı aktif bir etiketin var ({d}). Yeni etiket bağlarsan eskisi geçersiz olur.','You have an active tag linked to your profile ({d}). Linking a new tag replaces it.'],
  'tag.cancelled':['Etiketin iptal edilmiş. Yeni bir etiket bağlayabilirsin.','Your tag was cancelled. You can link a new one.'],
  'tag.noneYet':['Henüz bağlı bir etiketin yok. Etiketini okutarak veya kodunu yazarak bağla.','No tag linked yet. Scan your tag or type its code to link it.'],
  'act.need':['Bu etiketi ilk kez bağlıyorsun. Kutudan çıkan karttaki aktivasyon kodunu yaz.','You are linking this tag for the first time. Enter the activation code from the card in the box.'],
  'act.wrong':['Aktivasyon kodu yanlış. Kalan deneme: {n}','Wrong activation code. Attempts left: {n}'],
  'act.wrongLocked':['Aktivasyon kodu yanlış. Çok fazla deneme yapıldığı için bu etiket 15 dakika kilitlendi.','Wrong activation code. Too many attempts; this tag is locked for 15 minutes.'],
  'act.locked':['Çok fazla yanlış deneme yapıldı. {d} dakika sonra yeniden dene.','Too many wrong attempts. Try again in {d} minutes.'],
  'act.unknown':['Bu etiket HayatYanımda etiket listesinde yok, bu yüzden bağlanamaz. Etiketi aldığın yere başvur.','This tag is not on the HayatYanımda tag list, so it cannot be linked. Contact whoever you got it from.'],
  'act.needSql09':['Etiket listesi henüz kurulmamış: veritabanında 09 SQL dosyası çalıştırılmamış.','The tag list is not set up yet: the 09 SQL file has not been run in the database.'],
  'reg.done':['Etiket listeye eklendi. Etiket kodu: {k}','Tag added to the list. Tag code: {k}'],
  'reg.fail':['Etiket listeye eklenemedi: {e}','Could not add the tag to the list: {e}'],
  'pend.login':['Etiketini hesabına bağlamak için giriş yap.','Sign in to link the tag to your account.'],
  'tag.invalid':['Bu bir HayatYanımda etiket kodu veya bağlantısı değil.','This is not a HayatYanımda tag code or link.'],
  'tag.linked':['Etiket profiline bağlandı. Artık okutulduğunda bilgilerin görünecek.','Tag linked to your profile. Your information will now appear when it is scanned.'],
  'tag.linkFail':['Bağlanamadı: {e}','Could not link: {e}'],
  'tag.cancelSure':['Emin misin? İptal için tekrar bas','Sure? Press again to cancel'],
  'tag.cancelDone':['Etiketin iptal edildi; artık okutulsa da profilin görünmez.','Your tag is cancelled; your profile no longer appears when it is scanned.'],
  'tag.cancelFail':['İptal edilemedi: {e}','Could not cancel: {e}'],
  'tag.noNfc':['Bu cihazda NFC ile okuma yok. Etiket kodunu veya bağlantısını yazarak bağlayabilirsin.','No NFC reading on this device. You can link by typing the tag code or link.'],
  'tag.iphoneMine':['Şimdi iPhone\'un üst kenarını etikete 1–2 saniye yaklaştır ve üstte çıkan bildirime dokun. Site yeniden açılır ve etiketini hesabına bağlama adımı gelir. Bildirim çıkmazsa kamerayı ve Uçak Modu\'nu kapat.','Now hold the top edge of the iPhone against the tag for 1–2 seconds and tap the notification at the top. The site opens again with the step to link the tag to your account. If no notification appears, close the camera and turn off Airplane Mode.'],
  'tag.iphoneAdd':['iPhone\'un üst kenarını etikete yaklaştır ve üstte çıkan bildirime dokun. Açılan sayfada "Listeye ekle" düğmesine bas.','Hold the top edge of the iPhone against the tag and tap the notification at the top. On the page that opens, press “Add to list”.'],
  'tag.holdMine':['Etiketini telefonun arkasına yaklaştır…','Hold your tag to the back of the phone…'],
  'tag.notOurs':['Bu etiket HayatYanımda biçiminde değil.','This tag is not in HayatYanımda format.'],
  'tag.nfcFail':['NFC başlatılamadı: {e}','Could not start NFC: {e}'],
  'm.searching':['Etiket kodu geçerli. Veritabanında aranıyor…','Valid tag code. Searching the database…'],
  'm.notFormat':['Bu etiket HayatYanımda biçiminde değil.','This tag is not in HayatYanımda format.'],
  'm.notFound':['Bu etiket hiçbir aktif profile bağlı değil (yeni, iptal edilmiş veya hiç bağlanmamış).','This tag is not linked to any active profile (new, cancelled or never linked).'],
  'm.newTag':['Bu etiket şu anda bir hesaba bağlı değil (yeni veya iptal edilmiş olabilir). Seninse hesabına kaydedebilirsin.','This tag is not linked to an account right now (it may be new or cancelled). If it is yours, you can register it.'],
  'm.staffFound':['Profil bulundu.','Profile found.'],
  'm.staffNote':['👁 işaretliler, kişi açık rıza verdiyse herkese görünür. Bu görüntüleme {u} adına erişim kaydına yazıldı · {d}','Items marked 👁 are public only if the person gave consent. This view was written to the access log for {u} · {d}'],
  'm.publicFound':['Herkese açık acil bilgiler gösteriliyor. Tam profil yalnızca yetkili görevliye açılır.','Showing public emergency information. The full profile opens only for an authorised responder.'],
  'm.needStaff':['Bu kişinin herkese açık bilgisi yok. Tam profil için yetkili görevli girişi gerekir.','This person has no public information. Responder sign-in is required for the full profile.'],
  'm.participant':['Görevli değilsin; yalnızca herkese açık bilgileri görebilirsin. Bu senin etiketinse profiline bağlayabilirsin.','You are not a responder; you can see public information only. If this is your tag, you can link it to your profile.'],
  'm.fail':['Profil alınamadı: {e}','Could not get profile: {e}'],
  'm.offlineNoDb':['Veritabanına bağlanılamadı (internet yok olabilir). Elle kod girişi ve Hayat Yanımda AI asistanı yine çalışır.','Could not reach the database (no internet?). Manual code entry and the Hayat Yanımda AI assistant still work.'],
  'm.offlineEmpty':['İnternet yok ve saha cihazı henüz hiç eşitlenmemiş; yerel kopya boş.','No internet and the field device has never synced; the local copy is empty.'],
  'm.offlineAsk':['İnternet yok. Saha cihazındaki yerel kopya kullanılacak (son eşitleme: {d}, {n} profil).','No internet. The field device’s local copy will be used (last sync: {d}, {n} profiles).'],
  'm.offlineNotFound':['Bu etiket yerel kopyada yok (son eşitleme: {d}). Etiket bu tarihten sonra bağlanmış olabilir.','This tag is not in the local copy (last sync: {d}). It may have been linked after that.'],
  'm.offlineFound':['Profil bulundu (çevrimdışı).','Profile found (offline).'],
  'm.offlineNote':['📴 Saha cihazındaki yerel kopyadan okundu · son eşitleme {d}. Bu okuma cihazda kayda alındı; internet gelince erişim kaydına gönderilecek.','📴 Read from the field device’s local copy · last sync {d}. This read was logged on the device and will be sent to the access log when online.'],
  'm.offlineFail':['Saha cihazına ulaşılamadı: {e}','Could not reach the field device: {e}'],
  'm.offlineRead':['Yerel okuma yapılamadı.','Local read failed.'],
  'btn.staffLogin':['Görevli girişi (tam profil)','Responder sign-in (full profile)'],
  'btn.mine':['Bu benim etiketim, giriş yap','This is my tag, sign in'],
  'btn.newAccount':['Bu benim, hesap oluştur','It is mine, create an account'],
  'btn.haveAccount':['Hesabım var, giriş yap','I have an account, sign in'],
  'btn.bind':['Bu etiketi profilime bağla','Link this tag to my profile'],
  'btn.addList':['Listeye ekle ve yeni aktivasyon kodu üret','Add to list and create a new activation code'],
  'btn.offlineOpen':['Yerel kopyadan aç','Open from local copy'],
  'rozet.offline':['ÇEVRİMDIŞI','OFFLINE'],
  'saha.notSet':['Çevrimdışı veritabanı modu ayarlı değil (.env içinde SUPABASE_URL, SUPABASE_SERVICE_KEY ve HY_SAHA_PIN gerekli).','Offline database mode is not configured (.env needs SUPABASE_URL, SUPABASE_SERVICE_KEY and HY_SAHA_PIN).'],
  'saha.state':['Yerel kopya: {p} profil, {e} etiket · son eşitleme: {d} · buluta gönderilmeyi bekleyen kayıt: {b}','Local copy: {p} profiles, {e} tags · last sync: {d} · logs waiting to upload: {b}'],
  'saha.syncing':['Eşitleniyor…','Syncing…'],
  'saha.synced':['Eşitlendi: {p} profil, {e} etiket; {k} çevrimdışı kayıt buluta gönderildi.','Synced: {p} profiles, {e} tags; {k} offline logs uploaded.'],
  'saha.syncFail':['Eşitlenemedi: {e}','Sync failed: {e}'],
  'saha.never':['hiç','never'],
  'nfc.needHttps':['NFC yalnızca güvenli (https) bağlantıda çalışır. Elle kod girişi yine kullanılabilir.','NFC works only over a secure (https) connection. Manual code entry still works.'],
  'nfc.noSupport':['Bu tarayıcı Web NFC desteklemiyor (iPhone, bilgisayar veya Chrome dışı tarayıcı). iPhone\'da etiketi telefonun üst kısmına yaklaştırman yeterli; elle kod da girebilirsin.','This browser does not support Web NFC (iPhone, computer or non-Chrome browser). On iPhone just hold the tag near the top of the phone; you can also type the code.'],
  'nfc.ok':['Bu cihaz NFC okumayı destekliyor. Telefonunun NFC ayarının açık olduğundan emin ol.','This device supports NFC reading. Make sure NFC is turned on.'],
  'nfc.idle':['Henüz tarama başlatılmadı.','No scan started yet.'],
  'nfc.readErr':['Etiket algılandı ama okunamadı. Etiketi biraz daha uzun süre sabit tut veya boşsa önce etikete yaz.','Tag detected but could not be read. Hold it still a bit longer, or write it first if it is blank.'],
  'nfc.readOk':['Etiket okundu. Yeni etiket için telefonu tekrar yaklaştırabilirsin.','Tag read. Hold the phone to another tag to read again.'],
  'nfc.scanning':['Tarama açık. Etiketi telefonun arka yüzüne yaklaştır.','Scanning. Hold the tag to the back of the phone.'],
  'nfc.stopped':['Tarama durduruldu.','Scanning stopped.'],
  'nfc.denied':['NFC izni verilmedi. Tarayıcı ayarlarından bu siteye NFC izni ver.','NFC permission denied. Allow NFC for this site in browser settings.'],
  'nfc.noHw':['Cihazın NFC donanımı yok ya da NFC kapalı. Ayarlardan NFC\'yi aç.','No NFC hardware or NFC is off. Turn NFC on in settings.'],
  'nfc.fromLink':['Etiket bağlantısı ile açıldı.','Opened from a tag link.'],
  'nfc.codeOk':['Kod alındı.','Code received.'],
  'nfc.serialNone':['Okunamadı (iPhone veya elle giriş)','Not available (iPhone or manual entry)'],

  'w.hold':['Boş etiketi telefonun arkasına yaklaştır ve yazma bitene kadar sabit tut…','Hold the blank tag to the back of the phone until writing finishes…'],
  'w.done':['Etikete yazıldı ve listeye eklendi. Etiket kodu: {k}. Aktivasyon kodu aşağıda; sahibi etiketi bu kodla kendi hesabına bağlar.','Tag written and added to the list. Code: {k}. The activation code is below; the owner uses it to link the tag to their account.'],
  'w.noList':['Etikete yazıldı ama listeye eklenemedi: {e} Aşağıdan etiketi okutup yeniden ekle; eklenmeden kimse bağlayamaz.','Tag written, but it could not be added to the list: {e} Scan and add it below; no one can link it until then.'],
  'w.timeout':['Süre doldu: 30 saniye içinde etiket algılanmadı. Tekrar dene.','Timed out: no tag detected in 30 seconds. Try again.'],
  'w.denied':['Yazma izni verilmedi veya etiket kilitli (salt okunur) olabilir.','Write permission denied, or the tag may be locked (read-only).'],
  'w.fail':['Etikete yazılamadı: {e}','Could not write the tag: {e}'],
  'mg.hold':['Etiketi telefonun arkasına yaklaştır ve güncelleme bitene kadar sabit tut…','Hold the tag to the back of the phone until the update finishes…'],
  'mg.done':['Etiket yeni adrese taşındı. Kod aynı kaldı ({k}), kişiye bağlantısı korunuyor.','Tag moved to the new address. The code is unchanged ({k}) and stays linked to its owner.'],
  'mg.already':['Bu etiket zaten yeni adreste. Bir şey yapmaya gerek yok.','This tag already points to the new address. Nothing to do.'],
  'mg.notOurs':['Bu etikette HayatYanımda kodu bulunamadı.','No HayatYanımda code found on this tag.']
};

function t(k, v = {}) {
  const m = MSG[k];
  const s = m ? (LANG === 'en' ? m[1] : m[0]) : k;
  return s.replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
}
/** Çevrilebilir durum mesajı yazar; dil değişince yeniden çevrilir. */
function say(el, k, v = {}, error = false) {
  if (!el) return;
  el.dataset.msg = JSON.stringify({ k, v });
  el.textContent = t(k, v);
  el.classList.toggle('error', !!error);
}
const tarihTR = d => d ? new Date(d).toLocaleString(LANG === 'en' ? 'en-GB' : 'tr-TR') : t('saha.never');

function applyLang(lang) {
  LANG = lang === 'en' ? 'en' : 'tr';
  $$('[data-i18n],[data-i18n-html]').forEach(el => {
    const html = el.hasAttribute('data-i18n-html');
    const key  = el.dataset.i18n || el.dataset.i18nHtml;
    if (el.dataset.tr === undefined) el.dataset.tr = html ? el.innerHTML : el.textContent; // orijinal TR'yi sakla
    const value = LANG === 'en' && EN[key] ? EN[key] : el.dataset.tr;
    if (html) el.innerHTML = value; else el.textContent = value;   // innerHTML yalnızca kendi sözlüğümüzden
  });
  $$('[data-i18n-ph]').forEach(el => {
    if (el.dataset.trPh === undefined) el.dataset.trPh = el.placeholder;
    el.placeholder = LANG === 'en' && EN[el.dataset.i18nPh] ? EN[el.dataset.i18nPh] : el.dataset.trPh;
  });
  $$('[data-msg]').forEach(el => { try { const { k, v } = JSON.parse(el.dataset.msg); el.textContent = t(k, v); } catch {} });
  document.documentElement.lang = LANG;
  $$('.lang-btn').forEach(b => { const on = b.dataset.lang === LANG; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  try { localStorage.setItem('hayatnfc-lang', LANG); } catch {}
  document.dispatchEvent(new CustomEvent('hayatnfc:lang', { detail: LANG }));
}
$$('.lang-btn').forEach(b => b.addEventListener('click', () => applyLang(b.dataset.lang)));

/* -------------------------------------------------------------
   4) SUPABASE — oturum, roller, hesap, profil düzenleme
   ------------------------------------------------------------- */
const SUPABASE_URL = 'https://gcvzucqqdwdqlqaooaqy.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ug_reIhOvpfRIRk7YeYpvQ_xgcg2ve9';

// Google'dan dönüş bilgisi (#access_token=… veya #error=…). İstemci adresi temizlemeden ÖNCE okunmalı.
const DONUS = new URLSearchParams(location.hash.slice(1) || location.search);

// CDN yüklenemezse tanıtım sayfası yine çalışsın diye istemci korumalı oluşturulur
const supabaseClient = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) : null;
function requireClient() { if (!supabaseClient) throw new Error(t('err.noLib')); return supabaseClient; }

// Doğrulama e-postasındaki bağlantı, sitenin yayınlandığı adrese döner
const SITE_URL = location.origin + location.pathname;

let OTURUM = null;                               // giriş yapmış kullanıcı (yoksa null)
let ROL = { gorevli: false, yonetici: false };   // staff_roles'tan

function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function currentUser() {
  const { data, error } = await requireClient().auth.getSession();
  if (error) throw error;
  return data.session?.user || null;
}

/** Oturumu ve rolü okur, menüyü ve yetkiye bağlı bölümleri günceller. */
async function oturumuYenile() {
  OTURUM = supabaseClient ? await currentUser().catch(() => null) : null;
  ROL = { gorevli: false, yonetici: false };
  if (OTURUM) {
    try {
      const [g, y] = await Promise.all([supabaseClient.rpc('gorevli_mi'), supabaseClient.rpc('yonetici_mi')]);
      ROL = { gorevli: !!g.data, yonetici: !!y.data };
    } catch {}
  }
  yetkiArayuzu();
}
function yetkiArayuzu() {
  $('#accountLabel').textContent = OTURUM ? t('nav.me') : t('nav.signin');
  $('#accountBtn').classList.toggle('signed-in', !!OTURUM);
  menuFotosunuYukle();
  $('#writerPanel').classList.toggle('hidden', !ROL.yonetici);
  gizliIdCiz();   // oturum kapanınca gizli ID ekranda kalmasın
  sahaPaneliniGuncelle();
}
$('#accountBtn').addEventListener('click', () => { if (!OTURUM) authModu('login'); showView('account'); });

/* ---- Kayıt / giriş ---- */
function authModu(mod) {
  $('#signupPane').classList.toggle('hidden', mod !== 'signup');
  $('#loginPane').classList.toggle('hidden', mod !== 'login');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-auth]');
  if (b) { authModu(b.dataset.auth); $(b.dataset.auth === 'login' ? '#loginPane input' : '#signupPane input')?.focus(); }
});

const signupForm = $('#signupForm'), loginForm = $('#participantLoginForm');
const signupStatus = $('#signupStatus'), loginStatus = $('#participantLoginStatus');

signupForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = signupForm.querySelector('button[type="submit"]'); btn.disabled = true;
  const f = new FormData(signupForm);
  const email = String(f.get('email') || '').trim(), password = String(f.get('password') || '');
  try {
    if (password.length < 8) throw new Error(t('signup.short'));
    // Doğrulama bağlantısı başka tarayıcıda açılsa da okutulan etiket kaybolmasın
    const bekleyen = bekleyenEtiket();
    const donus = SITE_URL + (bekleyen ? '?kaydet=' + bekleyen : '');
    const { data, error } = await requireClient().auth.signUp({ email, password, options: { emailRedirectTo: donus } });
    if (error) throw error;
    if (data.session) { await oturumuYenile(); say(signupStatus, 'signup.done'); showView('edit'); }
    else say(signupStatus, 'signup.verify');
  } catch (err) { say(signupStatus, 'signup.fail', { e: err.message }, true); }
  finally { btn.disabled = false; }
});

/** Giriş yapmadan önce bir etiket okutulduysa onu açar. */
function girisOncesiEtiketiAc() {
  const kod = sessionStorage.getItem('bekleyenEtiket');
  sessionStorage.removeItem('bekleyenEtiket');
  if (!kod || bekleyenEtiket()) return false;
  showView('nfc'); etiketiAc(kod, 'BAĞLANTI');
  return true;
}

// Tek giriş formu: görevli hesapları otomatik olarak görevli paneline (Hesabım) gider
loginForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = loginForm.querySelector('button[type="submit"]'); btn.disabled = true;
  const f = new FormData(loginForm);
  try {
    const client = requireClient();
    const { data, error } = await client.auth.signInWithPassword({ email: String(f.get('email') || '').trim(), password: String(f.get('password') || '') });
    if (error) throw error;
    if (!data.user?.email_confirmed_at) { await client.auth.signOut(); throw new Error(t('login.verifyFirst')); }
    await oturumuYenile();
    say(loginStatus, 'login.ok'); loginForm.reset();
    if (!girisOncesiEtiketiAc()) showView('profile');
  } catch (err) { say(loginStatus, 'login.fail', { e: err.message }, true); }
  finally { btn.disabled = false; }
});

/* ---- Google ile giriş ----
   Düğme yalnızca Supabase'de Google girişi açıksa görünür (Authentication → Sign In / Providers → Google).
   Aynı doğrulanmış e-postayla açılmış hesap varsa Supabase ikisini birleştirir; profil ve rol korunur. */
const GOOGLE_BEKLIYOR = 'hayatnfc-google';

async function googleDugmesiniHazirla() {
  // Saha cihazı gibi başka adreslerde gösterme: Google girişi canlı siteye döner
  if (!supabaseClient || !SITE_URL.startsWith(ETIKET_ADRESI)) return;
  try {
    const r = await fetch(SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
    const acik = r.ok && (await r.json()).external?.google === true;
    $$('.google-giris').forEach(el => el.classList.toggle('hidden', !acik));
  } catch {}   // ayar okunamazsa düğme gizli kalır, e-posta ile giriş çalışır
}
const googleDugmeleri = kapali => $$('.google-btn').forEach(b => { b.disabled = kapali; });

document.addEventListener('click', async e => {
  const btn = e.target.closest('.google-btn');
  if (!btn) return;
  const el = btn.closest('#signupPane') ? signupStatus : loginStatus;
  googleDugmeleri(true); say(el, 'google.wait');
  try {
    sessionStorage.setItem(GOOGLE_BEKLIYOR, '1');
    const { error } = await requireClient().auth.signInWithOAuth({
      provider: 'google', options: { redirectTo: SITE_URL, queryParams: { prompt: 'select_account' } }
    });
    if (error) throw error;
  } catch (err) {
    sessionStorage.removeItem(GOOGLE_BEKLIYOR);
    say(el, 'google.fail', { e: err.message }, true); googleDugmeleri(false);
  }
});
// Google sayfasından tarayıcının geri tuşuyla dönülürse düğme yeniden kullanılabilsin
window.addEventListener('pageshow', e => {
  if (!e.persisted) return;
  sessionStorage.removeItem(GOOGLE_BEKLIYOR);
  googleDugmeleri(false); status(loginStatus, ''); status(signupStatus, '');
});

/** Google'dan dönüldüyse doğru ekranı açar ve true döner. */
async function googleDonusu() {
  const bekliyordu = sessionStorage.getItem(GOOGLE_BEKLIYOR);
  sessionStorage.removeItem(GOOGLE_BEKLIYOR);
  if (!bekliyordu || !(DONUS.has('access_token') || DONUS.has('error'))) return false;
  history.replaceState(null, '', location.pathname);
  if (DONUS.has('error') || !OTURUM) {
    const vazgecti = DONUS.get('error') === 'access_denied' && !DONUS.get('error_code');
    authModu('login'); showView('register', { scroll: false });
    if (vazgecti) say(loginStatus, 'google.cancel', {}, true);
    else say(loginStatus, 'google.fail', { e: DONUS.get('error_description') || t('google.noSession') }, true);
    return true;
  }
  if (girisOncesiEtiketiAc()) return true;
  // İlk kez gelenin profili yoktur: açık rıza seçiminin de olduğu profil formuna gider
  let yeni = false;
  if (!ROL.gorevli) { try { await profilimiGetir(); yeni = !PROFILIM.profil; } catch {} }
  showView(yeni ? 'edit' : 'profile', { scroll: false });
  return true;
}

$('#profileLogoutBtn').addEventListener('click', async () => {
  if (supabaseClient) await supabaseClient.auth.signOut();
  bekleyeniSil();
  PROFILIM = null; fotoOnbelleginiSil(); await oturumuYenile();
  authModu('login'); say(loginStatus, 'logout.done'); showView('register');
});

/* ---- Kategoriler ve profil kartı (hem etiket okumada hem Hesabım'da aynı görünüm) ---- */
const KATEGORILER = ['alerji', 'ilac', 'kronik', 'iletisim', 'cihaz', 'not', 'diger'];
const katAdi = o => (o.kategori === 'diger' && o.baslik) ? o.baslik : t('kat.' + o.kategori);
// 04 SQL öncesi şema: eski metin alanlarını bilgi listesine çevir
const eskiAlanlar = p => [['alerji', p.allergies], ['ilac', p.medications], ['not', p.health_notes]]
  .filter(([, v]) => v).map(([kategori, deger]) => ({ kategori, deger, gorunurluk: 'gorevli' }));

/** "Ayşe Nur Yılmaz" → "Ayşe Nur Y****" (veritabanındaki hayatnfc_maskeli_ad ile aynı) */
function maskeliAd(ad) {
  const k = String(ad || '').trim().split(/\s+/).filter(Boolean);
  if (k.length < 2) return k[0] || '';
  const son = [...k.pop()];
  return k.join(' ') + ' ' + son[0] + '*'.repeat(son.length - 1);
}
/** '2005-06-08' → '08.06.2005' */
const tarihGoster = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };
/** '8.6.2005' → '2005-06-08' (geçersizse null) */
function tarihOku(metin) {
  const m = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/.exec(String(metin || '').trim());
  if (!m) return null;
  const [g, a, y] = [+m[1], +m[2], +m[3]];
  const d = new Date(Date.UTC(y, a - 1, g));
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== a - 1 || d.getUTCDate() !== g) return null;
  if (y < 1900 || d > new Date()) return null;
  return `${y}-${String(a).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
}

/** Veritabanındaki etiket_herkese_acik ile aynı kural: rıza yoksa hiçbir şey, varsa yalnızca seçilenler. */
function acikGorunum(p, ogeler) {
  if (!p.acik_riza) return { profil: null, ogeler: [], foto: null };
  const profil = {};
  if (p.acik_ad) profil.full_name = maskeliAd(p.full_name);
  if (p.acik_dogum) { profil.birth_date = p.birth_date; profil.birth_year = p.birth_date ? null : p.birth_year; }
  if (p.acik_kan) profil.blood_type = p.blood_type;
  return { profil: Object.keys(profil).length ? profil : null, ogeler: ogeler.filter(o => o.gorunurluk === 'herkes'), foto: p.acik_foto ? profilFotosu(p) : null };
}

/* ---- Profil fotoğrafı ----
   Dosya, Supabase Storage'daki gizli kovada durur; profilde yalnızca yolu (<kimlik>/<rastgele ad>.jpg)
   saklanır. Kimin indirebileceğine veritabanı karar verir (supabase/kurulum.sql, bölüm 7). */
const FOTO_KOVASI = 'profil-fotograflari', FOTO_BOYUTU = 512;
const profilFotosu = p => p?.foto_yolu ? { yol: p.foto_yolu, gorunurluk: p.acik_foto ? 'herkes' : 'gorevli' } : null;
const fotoOnbellek = new Map();   // yol → indirilen fotoğrafın tarayıcı içi adresi (Promise)
function fotoIndir(yol) {
  if (!fotoOnbellek.has(yol)) {
    const is = requireClient().storage.from(FOTO_KOVASI).download(yol)
      .then(({ data, error }) => { if (error) throw error; return URL.createObjectURL(data); });
    fotoOnbellek.set(yol, is);
    is.catch(() => fotoOnbellek.delete(yol));
  }
  return fotoOnbellek.get(yol);
}
function fotoOnbelleginiSil() {
  fotoOnbellek.forEach(is => is.then(URL.revokeObjectURL, () => {}));
  fotoOnbellek.clear();
}
function fotoCiz(el, adres) {
  const img = new Image(); img.alt = t('foto.alt'); img.src = adres;
  el.replaceChildren(img); el.classList.remove('bos');
}
/** Üst menüdeki "Hesabım" düğmesi: fotoğraf varsa kişi simgesinin yerine geçer, yoksa veya açılamazsa simge kalır. */
let menuYolu = null;
function menuFotosu(yol) {
  yol = (OTURUM && yol) || null;
  if (yol === menuYolu) return;
  menuYolu = yol;
  const img = $('#accountPhoto'), goster = v => { img.classList.toggle('hidden', !v); $('#accountBtn .person-ic').classList.toggle('hidden', v); };
  if (!yol) { goster(false); img.removeAttribute('src'); return; }
  fotoIndir(yol)
    .then(adres => { if (menuYolu === yol) { img.src = adres; goster(true); } })
    .catch(() => { if (menuYolu === yol) { menuYolu = null; goster(false); } });
}
async function menuFotosunuYukle() {
  const kisi = OTURUM?.id;
  if (!kisi) { menuFotosu(null); return; }
  try {
    const { data, error } = await supabaseClient.from('participant_profiles').select('foto_yolu').eq('id', kisi).maybeSingle();
    if (!error && OTURUM?.id === kisi) menuFotosu(data?.foto_yolu);
  } catch {}
}
/** Çizilmiş karttaki fotoğraf yerini doldurur. Kart fotoğrafı beklemez; açılamazsa yer kaldırılır. */
function fotolariDoldur(kok) {
  $$('.profil-foto[data-yol]', kok).forEach(el => fotoIndir(el.dataset.yol)
    .then(adres => fotoCiz(el, adres))
    .catch(err => { console.warn('Fotoğraf açılamadı:', err.message); el.closest('.kart-foto').remove(); }));
}
/** Okutulan etiketin fotoğrafı: { yol, gorunurluk } ya da izin/fotoğraf yoksa null. Hata okumayı durdurmaz. */
async function etiketFotografi(kod, kaynak) {
  try { return (await supabaseClient.rpc('etiket_fotografi', { p_token: kod, p_kaynak: kaynak })).data || null; }
  catch { return null; }
}
/** Seçilen dosyayı en fazla 512 piksellik JPEG'e çevirir. Yeniden çizildiği için konum gibi ek bilgiler silinir. */
async function fotoKucult(dosya) {
  const adres = URL.createObjectURL(dosya);
  try {
    const img = new Image(); img.src = adres;
    await img.decode();
    const oran = Math.min(1, FOTO_BOYUTU / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * oran)); c.height = Math.max(1, Math.round(img.naturalHeight * oran));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);   // saydam PNG siyah olmasın
    x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    if (!blob) throw new Error('toBlob');
    return blob;
  } finally { URL.revokeObjectURL(adres); }
}

/** Profil kartı HTML'i. Herkese açık görünümde yalnızca cevapta bulunan alanlar çizilir. */
function profilKartiHTML({ profil, ogeler = [], foto = null }, { not = '', rozet = '', gorunurlukRozeti = false, herkes = false } = {}) {
  const alanVar = alan => !!profil && (!herkes || alan in profil);
  const kan = alanVar('blood_type')
    ? `<span class="blood">${esc(profil.blood_type && profil.blood_type !== 'Bilinmiyor' ? profil.blood_type : t('card.bloodUnknown'))}</span>` : '';
  const dogum = alanVar('birth_date')
    ? `<p class="card-meta">${profil.birth_date
          ? `${esc(t('card.birthDate'))}: ${esc(tarihGoster(profil.birth_date))}`
          : `${esc(t('card.birth'))}: ${esc(profil.birth_year ?? t('card.none'))}`}</p>` : '';
  const rozetHTML = g => ` <span class="vis vis-${g === 'herkes' ? 'herkes' : 'gorevli'}">${g === 'herkes' ? '👁 ' + esc(t('vis.public')) : '🔒 ' + esc(t('vis.staff'))}</span>`;
  const fotoHTML = foto ? `<div class="kart-foto"><div class="profil-foto bos" data-yol="${esc(foto.yol)}"></div>${gorunurlukRozeti ? rozetHTML(foto.gorunurluk) : ''}</div>` : '';
  const bas = `<div class="kart-bas">${fotoHTML}<div><h4>${esc(alanVar('full_name') ? profil.full_name : t('card.publicTitle'))}${kan}</h4>${dogum}</div></div>`;
  const liste = ogeler.length
    ? `<ul class="item-view">${ogeler.map(o => `<li class="kat-${esc(o.kategori)}"><small>${esc(katAdi(o))}${gorunurlukRozeti ? rozetHTML(o.gorunurluk) : ''}</small><span>${esc(o.deger)}</span></li>`).join('')}</ul>`
    : (herkes && (profil || foto)) ? '' : `<p class="form-hint">${esc(t(profil ? 'card.noItems' : 'card.noPublic'))}</p>`;
  return `${rozet ? `<span class="tag yerel-rozet">${esc(rozet)}</span>` : ''}${bas}${liste}${not ? `<p class="audit-note">${esc(not)}</p>` : ''}`;
}

/* ---- Hesabım ---- */
let PROFILIM = null;          // { profil, ogeler, eski }
let GORUNUM = 'gorevli';      // Hesabım'daki önizleme: gorevli | herkes
const profileStatus = $('#profileStatus');

async function profilimiGetir() {
  // '*': 05 ve 08 SQL henüz çalıştırılmamışsa da var olan sütunlar gelir
  const { data: p, error } = await requireClient().from('participant_profiles').select('*').eq('id', OTURUM.id).maybeSingle();
  if (error) throw error;
  let ogeler = [], eski = false;
  const r = await supabaseClient.from('profile_items').select('kategori,baslik,deger,gorunurluk,sira').eq('owner_id', OTURUM.id).order('sira');
  if (r.error) { eski = true; ogeler = p ? eskiAlanlar(p) : []; } else ogeler = r.data;
  PROFILIM = { profil: p, ogeler, eski };
  menuFotosu(p?.foto_yolu);
}

async function hesabiYukle() {
  if (!OTURUM) return;
  $('#accountEmail').textContent = OTURUM.email;
  const chip = $('#roleChip');
  chip.classList.toggle('hidden', !ROL.gorevli);
  chip.textContent = ROL.yonetici ? t('role.admin') : t('role.staff');
  $('#staffBox').classList.toggle('hidden', !ROL.gorevli);
  $('#auditBox').classList.toggle('hidden', !ROL.yonetici);
  if (ROL.yonetici) erisimKayitlariniYukle();
  try { await profilimiGetir(); profilimiCiz(); bekleyeniCiz(); onayaKaydir(); }
  catch (err) { say(profileStatus, 'acc.loadFail', { e: err.message }, true); }
}

function profilimiCiz() {
  const box = $('#myProfileCard');
  if (!PROFILIM) return;
  if (!PROFILIM.profil) {
    box.innerHTML = `<p>${esc(t('acc.noProfile'))}</p><button class="btn btn-primary" type="button" data-view="edit">${esc(t('acc.create'))}</button>`;
    return;
  }
  const herkes = GORUNUM === 'herkes';
  const p = PROFILIM.profil;
  box.innerHTML = profilKartiHTML(
    herkes ? acikGorunum(p, PROFILIM.ogeler) : { profil: p, ogeler: PROFILIM.ogeler, foto: profilFotosu(p) },
    { gorunurlukRozeti: !herkes, herkes, rozet: herkes ? t('rozet.public') : '', not: t(!herkes ? 'acc.staffNote' : p.acik_riza ? 'acc.publicNote' : 'acc.publicOff') });
  fotolariDoldur(box);
  if (PROFILIM.eski) say(profileStatus, 'acc.oldSchema', {}, true);
  else if (!('acik_riza' in p)) say(profileStatus, 'acc.needSql08', {}, true);
  else status(profileStatus, '');
}
$$('.view-tab').forEach(b => b.addEventListener('click', () => {
  GORUNUM = b.dataset.gorunum;
  $$('.view-tab').forEach(x => { const on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-selected', String(on)); });
  profilimiCiz();
}));

/* ---- Erişim kayıtları (yönetici) ---- */
let KAYITLAR = null;
async function erisimKayitlariniYukle() {
  const tb = $('#auditRows');
  const { data, error } = await requireClient().rpc('erisim_kayitlari', { p_limit: 30 });
  if (error) { KAYITLAR = null; tb.innerHTML = `<tr><td colspan="7">${esc(t('audit.fail', { e: error.message }))}</td></tr>`; return; }
  KAYITLAR = data; kayitlariCiz();
}
function kayitlariCiz() {
  const tb = $('#auditRows');
  if (!KAYITLAR) return;
  if (!KAYITLAR.length) { tb.innerHTML = `<tr><td colspan="7">${esc(t('audit.empty'))}</td></tr>`; return; }
  const okuyan = r => {
    if (r.gorevli && r.gorevli !== '—') return r.gorevli;
    if (r.islem?.startsWith('cevrimdisi')) return t('audit.saha');
    if (r.islem === 'herkese_acik_okundu') return t('audit.anon');
    if (r.islem === 'etiket_baglandi' || r.islem === 'etiket_iptal') return t('audit.owner');
    return '—';
  };
  const yontem = r => r.kaynak ? t('yontem.' + r.kaynak) : (r.islem?.startsWith('cevrimdisi') ? t('yontem.saha') : '—');
  tb.innerHTML = KAYITLAR.map(r => `<tr><td>${esc(tarihTR(r.zaman))}</td><td>${esc(MSG['islem.' + r.islem] ? t('islem.' + r.islem) : r.islem)}</td><td>${esc(yontem(r))}</td><td>${esc(okuyan(r))}</td><td>${esc(r.kisi)}</td><td>${r.etiket ? `<code>${esc(r.etiket)}</code>` : '—'}</td><td>${r.kod ? `<code>${esc(r.kod)}</code>` : '—'}</td></tr>`).join('');
}
$('#auditRefreshBtn').addEventListener('click', erisimKayitlariniYukle);

/* ---- Profili düzenle ---- */
const profileForm = $('#profileForm'), editStatus = $('#editStatus');
const field = name => profileForm.elements.namedItem(name);
// Alanlar ancak açık rıza kutusu işaretliyken seçilebilir
const rizaArayuzu = () => { $('#publicFields').disabled = !field('acikRiza').checked; };
field('acikRiza').addEventListener('change', rizaArayuzu);

// Fotoğraf seçimi: Kaydet'e basılana kadar hiçbir şey yüklenmez veya silinmez
let FOTO = { yeni: null, sil: false };
const photoStatus = $('#photoStatus');
function fotoArayuzu(var_) {
  $('#photoRemoveBtn').classList.toggle('hidden', !var_);
  field('fotoGorunurluk').disabled = !var_;
  if (!var_) { $('#photoPreview').replaceChildren(); $('#photoPreview').classList.add('bos'); field('fotoGorunurluk').value = 'gorevli'; }
}
function fotoDuzenlemeyiYukle(p) {
  FOTO = { yeni: null, sil: false };
  status(photoStatus, '');
  $('#photoEdit').classList.toggle('hidden', !!p && !('foto_yolu' in p));   // 11 SQL çalıştırılmamış
  fotoArayuzu(false);
  if (!p?.foto_yolu) return;
  fotoArayuzu(true);
  field('fotoGorunurluk').value = p.acik_foto ? 'herkes' : 'gorevli';
  const secim = FOTO;
  fotoIndir(p.foto_yolu).then(adres => { if (FOTO === secim && !FOTO.yeni && !FOTO.sil) fotoCiz($('#photoPreview'), adres); }).catch(() => {});
}
$('#photoPickBtn').addEventListener('click', () => $('#photoInput').click());
$('#photoInput').addEventListener('change', async e => {
  const dosya = e.target.files[0]; e.target.value = '';   // aynı dosya yeniden seçilebilsin
  if (!dosya) return;
  try {
    const blob = await fotoKucult(dosya);
    FOTO = { yeni: blob, sil: false };
    fotoArayuzu(true); fotoCiz($('#photoPreview'), URL.createObjectURL(blob));
    say(photoStatus, 'foto.ready', { kb: Math.max(1, Math.round(blob.size / 1024)) });
  } catch { say(photoStatus, 'foto.bad', {}, true); }
});
$('#photoRemoveBtn').addEventListener('click', () => {
  const kayitli = !!PROFILIM?.profil?.foto_yolu;
  FOTO = { yeni: null, sil: kayitli };
  fotoArayuzu(false);
  if (kayitli) say(photoStatus, 'foto.removed'); else status(photoStatus, '');
});
/** Fotoğraf değişikliğini kaydeder: önce yeni dosya, sonra profildeki yol, en son eski dosyalar silinir. */
async function fotoyuKaydet(client) {
  const eskiYol = PROFILIM?.profil?.foto_yolu || null, acik = field('fotoGorunurluk').value === 'herkes';
  if (!FOTO.yeni && !FOTO.sil && (!eskiYol || acik === !!PROFILIM.profil.acik_foto)) return;
  const kova = client.storage.from(FOTO_KOVASI);
  const temizle = async kalan => {   // kişinin klasöründe yalnızca geçerli fotoğraf kalsın
    const { data } = await kova.list(OTURUM.id);
    const fazla = (data || []).map(d => `${OTURUM.id}/${d.name}`).filter(y => y !== kalan);
    if (fazla.length) await kova.remove(fazla);
  };
  let yol = FOTO.sil ? null : eskiYol;
  if (FOTO.yeni) {
    await temizle(eskiYol);          // yarıda kalmış eski denemeler yer kaplamasın
    // Rastgele ad: adres tahmin edilemez, eski fotoğraf önbellekten gelmez (randomUUID http'de yok)
    const ad = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    yol = `${OTURUM.id}/${ad}.jpg`;
    const y = await kova.upload(yol, FOTO.yeni, { contentType: 'image/jpeg', cacheControl: '0' });
    if (y.error) throw new Error(/bucket not found/i.test(y.error.message) ? t('edit.needSql11') : t('foto.fail', { e: y.error.message }));
  }
  const { error } = await client.from('participant_profiles').update({ foto_yolu: yol, acik_foto: !!yol && acik }).eq('id', OTURUM.id);
  if (error) throw (/foto/.test(error.message) ? new Error(t('edit.needSql11')) : error);
  FOTO = { yeni: null, sil: false };
  if (PROFILIM?.profil) Object.assign(PROFILIM.profil, { foto_yolu: yol, acik_foto: !!yol && acik });
  if (yol !== eskiYol) await temizle(yol);
}

function ogeSatiri(o = { kategori: 'alerji', baslik: '', deger: '', gorunurluk: 'gorevli' }) {
  const d = document.createElement('div');
  d.className = 'item-row';
  d.innerHTML = `
    <div class="item-top">
      <select class="it-kat" aria-label="${esc(t('edit.category'))}">${KATEGORILER.map(k => `<option value="${k}">${esc(t('kat.' + k))}</option>`).join('')}</select>
      <select class="it-gor" aria-label="${esc(t('edit.visibility'))}"><option value="gorevli">🔒 ${esc(t('vis.staff'))}</option><option value="herkes">👁 ${esc(t('vis.public'))}</option></select>
      <button type="button" class="it-sil" aria-label="${esc(t('edit.remove'))}" title="${esc(t('edit.remove'))}">×</button>
    </div>
    <input class="it-baslik" maxlength="60" placeholder="${esc(t('edit.titlePh'))}">
    <textarea class="it-deger" rows="2" maxlength="500" placeholder="${esc(t('edit.valuePh'))}"></textarea>`;
  const kat = d.querySelector('.it-kat'), bas = d.querySelector('.it-baslik');
  kat.value = KATEGORILER.includes(o.kategori) ? o.kategori : 'diger';
  d.querySelector('.it-gor').value = o.gorunurluk === 'herkes' ? 'herkes' : 'gorevli';
  bas.value = o.baslik || '';
  d.querySelector('.it-deger').value = o.deger || '';
  const basGoster = () => bas.classList.toggle('hidden', kat.value !== 'diger');
  kat.addEventListener('change', basGoster); basGoster();
  d.querySelector('.it-sil').addEventListener('click', () => d.remove());
  return d;
}
function ogeleriTopla() {
  return $$('#itemList .item-row').map(r => ({
    kategori: r.querySelector('.it-kat').value,
    baslik: r.querySelector('.it-kat').value === 'diger' ? r.querySelector('.it-baslik').value.trim() : '',
    deger: r.querySelector('.it-deger').value.trim(),
    gorunurluk: r.querySelector('.it-gor').value
  }));
}
function listeyiCiz(ogeler) {
  const l = $('#itemList'); l.innerHTML = '';
  (ogeler.length ? ogeler : [undefined]).forEach(o => l.appendChild(ogeSatiri(o)));
}
$('#addItemBtn').addEventListener('click', () => { const r = ogeSatiri(); $('#itemList').appendChild(r); r.querySelector('.it-deger').focus(); });

field('birthDate').addEventListener('input', e => {
  const el = e.target;
  if (e.inputType && e.inputType.startsWith('delete')) return;
  const r = el.value.replace(/[^\d]/g, '').slice(0, 8);
  el.value = r.length > 4 ? `${r.slice(0, 2)}.${r.slice(2, 4)}.${r.slice(4)}` : r.length > 2 ? `${r.slice(0, 2)}.${r.slice(2)}` : r;
});

async function duzenlemeyiYukle() {
  if (!OTURUM) return;
  status(editStatus, '');
  $('#editPendingNote').classList.toggle('hidden', !bekleyenEtiket());
  try { if (!PROFILIM) await profilimiGetir(); }
  catch (err) { say(editStatus, 'acc.loadFail', { e: err.message }, true); return; }
  const p = PROFILIM.profil;
  $('#editWelcome')?.classList.toggle('hidden', !!p);
  field('fullName').value  = p?.full_name || '';
  field('birthDate').value = p?.birth_date ? tarihGoster(p.birth_date) : '';
  field('bloodType').value = p?.blood_type || 'Bilinmiyor';
  field('acikRiza').checked  = !!p?.acik_riza;
  field('acikAd').checked    = !!p?.acik_ad;
  field('acikDogum').checked = !!p?.acik_dogum;
  field('acikKan').checked   = !!p?.acik_kan;
  rizaArayuzu();
  fotoDuzenlemeyiYukle(p);
  listeyiCiz(PROFILIM.ogeler);
}

profileForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#saveProfileBtn'); btn.disabled = true;
  try {
    if (!OTURUM) throw new Error(t('edit.needLogin'));
    if (!$('#testConsent').checked) throw new Error(t('edit.needConsent'));
    const fullName = String(field('fullName').value || '').trim();
    if (!fullName) throw new Error(t('edit.needName'));
    const tarihMetni = String(field('birthDate').value || '').trim();
    const dogum = tarihMetni ? tarihOku(tarihMetni) : null;
    if (tarihMetni && !dogum) throw new Error(t('edit.badDate'));
    say(editStatus, 'edit.saving');
    const client = requireClient();
    const riza = field('acikRiza').checked;
    const sql08 = err => /acik_/.test(err.message) ? new Error(t('edit.needSql08')) : err;
    // Rıza geri alındıysa veya fotoğraf herkese kapatıldıysa önce onu kaydet: sonraki adımlar başarısız olsa da kapanmış olur
    const kapat = {};
    if (PROFILIM?.profil?.acik_riza && !riza) kapat.acik_riza = false;
    if (PROFILIM?.profil?.acik_foto && field('fotoGorunurluk').value !== 'herkes') kapat.acik_foto = false;
    if (Object.keys(kapat).length) {
      const g = await client.from('participant_profiles').update(kapat).eq('id', OTURUM.id);
      if (g.error) throw sql08(g.error);
    }
    // 1) Temel bilgiler
    const { error } = await client.from('participant_profiles').upsert({
      id: OTURUM.id, full_name: fullName,
      birth_date: dogum, birth_year: dogum ? Number(dogum.slice(0, 4)) : null,
      blood_type: String(field('bloodType').value || 'Bilinmiyor')
    }, { onConflict: 'id' });
    if (error) throw (/birth_date/.test(error.message) ? new Error(t('edit.needSql05')) : error);
    // 2) Bilgi listesi (tek işlemde)
    const ogeler = ogeleriTopla().filter(o => o.deger);
    const r = await client.rpc('profil_ogelerini_kaydet', { p_ogeler: ogeler });
    if (r.error) {
      if (/profil_ogelerini_kaydet|PGRST202|schema cache/i.test(r.error.message + (r.error.code || ''))) throw new Error(t('edit.needSql'));
      throw r.error;
    }
    // 3) Eski metin alanları artık listede; boşalt
    await client.from('participant_profiles').update({ allergies: null, medications: null, health_notes: null }).eq('id', OTURUM.id);
    // 4) Fotoğraf
    await fotoyuKaydet(client);
    // 5) Açık rıza en son açılır: bilgi listesi kaydedilmeden hiçbir şey herkese açılmaz
    const k = await client.from('participant_profiles').update({
      acik_riza: riza, acik_ad: field('acikAd').checked, acik_dogum: field('acikDogum').checked, acik_kan: field('acikKan').checked
    }).eq('id', OTURUM.id);
    if (k.error) throw sql08(k.error);
    PROFILIM = null;
    say(editStatus, 'edit.saved');
    setTimeout(() => showView('profile'), 700);
  } catch (err) { say(editStatus, 'edit.fail', { e: err.message }, true); }
  finally { btn.disabled = false; }
});

/* -------------------------------------------------------------
   5) NFC OKUYUCU VE ETİKET YAZICI
   Etiket formatı: bir URL kaydı →  <ETIKET_ADRESI>?tag=<etiket kodu>
   Etiket kodu 22 karakterlik rastgele bir anahtardır; sağlık verisi içermez.
   ------------------------------------------------------------- */
// Etikete yazılacak KALICI site adresi (GitHub Pages). Site adresi değişirse burayı güncelleyin.
const ETIKET_ADRESI = 'https://emirnetwork.github.io/hayatnfc/';
// Önceki adresler: https://poaqua.github.io/hayatnfc-hackathon/ ve https://emirnetwork.github.io/hayatnfc-hackathon/
// Bu adreslere yazılmış etiketler NFC ekranındaki "Eski etiketi yeni adrese taşı" ile güncellenir
// (etiketteki ?tag= kodu hangi adreste olursa olsun okunur; bkz. docs/ETIKET_TASIMA.md).
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
const KAYNAK_KODU = { 'NFC': 'nfc', 'BAĞLANTI': 'baglanti', 'ELLE': 'elle' };  // erişim kaydındaki "yöntem"
// iPhone'da hiçbir tarayıcı Web NFC desteklemez; etiketi telefonun kendisi okur ve bağlantıyı (?tag=) açar.
const IPHONE = /iPhone/.test(navigator.userAgent) && !('NDEFReader' in window);
let nfcAbort = null;      // tarama durdurma kontrolü
let yaziliyor = false;    // yazma sırasında okumaları yok say
let sonKartCiz = null;    // dil değişince etiket sonucunu yeniden çizmek için

function yeniEtiketKodu() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function etiketKodunuCikar(metin) {
  const s = String(metin || '').trim();
  if (!s) return null;
  try { const k = new URL(s).searchParams.get('tag'); if (k && TOKEN_RE.test(k)) return k; } catch {}
  return TOKEN_RE.test(s) ? s : null;
}
function kayitMetni(r) {
  try {
    if (r.recordType === 'url' || r.recordType === 'absolute-url') return new TextDecoder().decode(r.data);
    if (r.recordType === 'text') return new TextDecoder(r.encoding || 'utf-8').decode(r.data);
  } catch {}
  return null;
}

function kartiGoster(ciz) { sonKartCiz = () => { ciz(); fotolariDoldur($('#tagProfile')); }; sonKartCiz(); $('#tagProfile').classList.remove('hidden'); }
function aksiyonlar(html) { const a = $('#tagActions'); a.innerHTML = html; a.classList.toggle('hidden', !html); }

/**
 * Gizli ID (etiketin uzun kodu) yalnızca görevli görünümünde ve bir kez yazılır.
 * "Etiketteki içerik" satırında kodun yerine … gelir; geriye bir şey kalmıyorsa satır gizlenir.
 */
function gizliIdCiz() {
  const { kod, icerik, sahaGorevlisi } = window.sonEtiket || {};
  const goster = !!kod && ((!!OTURUM && ROL.gorevli) || !!sahaGorevlisi);
  $('#tagTokenRow').classList.toggle('hidden', !goster);
  $('#tagToken').textContent = goster ? kod : '–';
  const kalan = !kod ? (icerik || '–') : String(icerik || '').includes(kod) ? icerik.replaceAll(kod, '…') : '';
  $('#tagContentRow').classList.toggle('hidden', !kalan || kalan === '…');
  $('#tagContent').textContent = kalan || '–';
}

function etiketGoster({ kod, seri, icerik, kaynak }) {
  $('#tagResult').classList.remove('hidden');
  $('#tagSource').textContent = kaynak;
  $('#tagSerial').textContent = seri || t('nfc.serialNone');
  $('#tagId').textContent = '–';
  etiketKimligi(kod).then(id => { if (id && window.sonEtiket?.kod === kod) $('#tagId').textContent = id; });
  $('#tagProfile').classList.add('hidden'); sonKartCiz = null; aksiyonlar('');
  window.sonEtiket = { kod, seri, icerik, kaynak };
  gizliIdCiz();
  const m = $('#tagMatch');
  if (kod) { say(m, 'm.searching'); etiketiEslestir(kod, KAYNAK_KODU[kaynak] || null); }
  else say(m, 'm.notFormat', {}, true);
}
/** Kısa etiket ID'si; erişim kayıtlarındakiyle aynı (veritabanındaki hayatnfc_etiket_id). */
async function etiketKimligi(kod) {
  if (!kod || !crypto.subtle) return null;     // http ile açılan saha cihazında crypto.subtle yoktur
  const ozet = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(kod)));
  const h = [...ozet.slice(0, 4)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return h.slice(0, 4) + '-' + h.slice(4);
}
function etiketiAc(metin, kaynak) { etiketGoster({ kod: etiketKodunuCikar(metin), seri: null, icerik: metin, kaynak }); }

// Ağ (internet) hatası mı? Öyleyse saha cihazının yerel kopyasına geçilir.
const agHatasi = err => /failed to fetch|networkerror|network request failed|load failed|fetch/i.test(String(err?.message || err || ''));

async function etiketiEslestir(kod, kaynak) {
  try { await cevrimiciEslestir(kod, kaynak); }
  catch (err) {
    if (agHatasi(err)) return yerelModaGec(kod);
    say($('#tagMatch'), 'm.fail', { e: err.message }, true);
  }
}

/**
 * Okunan etiketi oturuma göre işler:
 *   görevli → tam profil (kayda geçer)
 *   diğer herkes → yalnızca "herkes" işaretli bilgiler; giriş yapmış kişiye bağlama önerilir
 */
async function cevrimiciEslestir(kod, kaynak) {
  const m = $('#tagMatch');
  if (!supabaseClient) return yerelModaGec(kod);

  if (OTURUM && ROL.gorevli) {
    let r = await supabaseClient.rpc('etiket_oku', { p_token: kod, p_kaynak: kaynak });
    if (r.error && /PGRST202|schema cache|p_kaynak/i.test(r.error.message + (r.error.code || '')))
      r = await supabaseClient.rpc('etiket_oku', { p_token: kod });          // 04 SQL öncesi sürüm
    if (r.error) throw r.error;
    if (!r.data.bulundu) {
      // Görevlinin de kendi etiketi olabilir; yönetici ayrıca etiketi listeye ekleyebilir
      say(m, 'm.notFound', {}, true);
      aksiyonlar(`<button class="btn btn-primary" type="button" data-bagla="1">${esc(t('btn.bind'))}</button>` +
        (ROL.yonetici ? `<button class="btn btn-ghost" type="button" data-listele="1">${esc(t('btn.addList'))}</button>` : ''));
      return;
    }
    const veri = { profil: r.data.profil, ogeler: r.data.ogeler || eskiAlanlar(r.data.profil) };
    const zaman = new Date();
    kartiGoster(() => { $('#tagProfile').innerHTML = profilKartiHTML(veri, { gorunurlukRozeti: true, not: t('m.staffNote', { u: OTURUM.email, d: tarihTR(zaman) }) }); });
    say(m, 'm.staffFound');
    // Sağlık bilgileri fotoğrafı beklemez; fotoğraf gelince karta eklenir
    const okunan = window.sonEtiket;
    etiketFotografi(kod, kaynak).then(foto => { if (foto && window.sonEtiket === okunan && sonKartCiz) { veri.foto = foto; sonKartCiz(); } });
    return;
  }

  // Herkese açık bilgiler (giriş gerekmez)
  const [r, foto] = await Promise.all([supabaseClient.rpc('etiket_herkese_acik', { p_token: kod, p_kaynak: kaynak }), etiketFotografi(kod, kaynak)]);
  if (r.error && agHatasi(r.error)) throw r.error;
  const ogeler = (!r.error && r.data?.bulundu) ? r.data.ogeler : [];
  const acikProfil = (!r.error && r.data?.bulundu) ? r.data.profil : null;   // 08 SQL: yalnızca kişinin açık rızayla seçtiği alanlar
  const bagliDegil = !r.error && r.data && !r.data.bulundu;
  const gosterilecek = acikProfil || ogeler.length || foto;
  if (gosterilecek) kartiGoster(() => { $('#tagProfile').innerHTML = profilKartiHTML({ profil: acikProfil, ogeler, foto }, { rozet: t('rozet.public'), gorunurlukRozeti: true, herkes: true }); });

  if (bagliDegil) {
    say(m, 'm.newTag');
    aksiyonlar(OTURUM
      ? `<button class="btn btn-primary" type="button" data-bagla="1">${esc(t('btn.bind'))}</button>`
      : `<button class="btn btn-primary" type="button" data-kaydet="signup">${esc(t('btn.newAccount'))}</button>
         <button class="btn btn-ghost" type="button" data-kaydet="login">${esc(t('btn.haveAccount'))}</button>`);
    if (!OTURUM) sessionStorage.setItem('bekleyenEtiket', kod);
    return;
  }
  if (!OTURUM) {
    if (r.error || r.data?.bulundu) say(m, gosterilecek ? 'm.publicFound' : 'm.needStaff');
    aksiyonlar(`<button class="btn btn-primary" type="button" data-git="login">${esc(t('btn.staffLogin'))}</button>
                <button class="btn btn-ghost" type="button" data-git="login">${esc(t('btn.mine'))}</button>`);
    sessionStorage.setItem('bekleyenEtiket', kod);
    return;
  }
  // Giriş yapmış ama görevli olmayan kişi: kendi etiketiyse bağlayabilir
  say(m, 'm.participant');
  aksiyonlar(`<button class="btn btn-primary" type="button" data-bagla="1">${esc(t('btn.bind'))}</button>`);
}

$('#tagActions').addEventListener('click', e => {
  const git = e.target.closest('[data-git]');
  if (git) { bekleyeniSil(); authModu('login'); showView('register'); return; }
  const kod = window.sonEtiket?.kod; if (!kod) return;
  const kaydet = e.target.closest('[data-kaydet]');
  if (kaydet) { bekleyeniYaz(kod); authModu(kaydet.dataset.kaydet); showView('register'); return; }
  if (e.target.closest('[data-bagla]')) { bekleyeniYaz(kod); onayaGit = true; showView('profile'); return; }
  const listele = e.target.closest('[data-listele]');
  if (listele) {
    listele.disabled = true;   // her basış yeni kod üretir ve öncekini geçersiz kılar
    $('#writerPanel').open = true;
    yazilmisEtiketiEkle(kod).then(() => $('#registerStatus').scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }
});

/* ---------- Saha cihazı: çevrimdışı veritabanı modu ----------
   Site Raspberry Pi / sanal makineden açıldıysa ve internet yoksa,
   profil cihazdaki yerel kopyadan (son eşitleme) saha PIN'i ile okunur. */
let sahaPin = null;   // yalnızca bu sayfa açıkken bellekte tutulur

async function yerelDurum() {
  try {
    const r = await fetch('/api/yerel/durum', { signal: AbortSignal.timeout(3000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function yerelModaGec(kod) {
  const m = $('#tagMatch');
  const d = await yerelDurum();
  if (!d || !d.ayarli) { say(m, 'm.offlineNoDb', {}, true); return; }
  if (!d.son_esitleme) { say(m, 'm.offlineEmpty', {}, true); return; }
  if (sahaPin) return yerelOku(kod);
  say(m, 'm.offlineAsk', { d: tarihTR(d.son_esitleme), n: d.profil_sayisi });
  aksiyonlar(`<form class="manual-tag" id="sahaPinForm">
      <input type="password" inputmode="numeric" autocomplete="off" required placeholder="${esc(LANG === 'en' ? EN['saha.pin'] : 'Saha PIN\'i')}" aria-label="PIN">
      <button class="btn btn-primary" type="submit">${esc(t('btn.offlineOpen'))}</button></form>`);
  $('#sahaPinForm').addEventListener('submit', e => {
    e.preventDefault(); sahaPin = e.target.querySelector('input').value; yerelOku(kod);
  });
}

async function yerelOku(kod) {
  const m = $('#tagMatch');
  try {
    const r = await fetch('/api/yerel/etiket_oku', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kod, pin: sahaPin }), signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    if (!r.ok) { if (r.status === 403) sahaPin = null; status(m, d.detail || t('m.offlineRead'), true); return; }
    aksiyonlar('');
    if (window.sonEtiket?.kod === kod) { window.sonEtiket.sahaGorevlisi = true; gizliIdCiz(); }   // PIN'i yalnızca görevli bilir
    if (!d.bulundu) { say(m, 'm.offlineNotFound', { d: tarihTR(d.son_esitleme) }, true); return; }
    const veri = { profil: d.profil, ogeler: d.ogeler || [] };
    kartiGoster(() => { $('#tagProfile').innerHTML = profilKartiHTML(veri, { gorunurlukRozeti: true, rozet: t('rozet.offline'), not: t('m.offlineNote', { d: tarihTR(d.son_esitleme) }) }); });
    say(m, 'm.offlineFound');
    sahaPaneliniGuncelle();
  } catch (err) { say(m, 'm.offlineFail', { e: err.message }, true); }
}

// "Saha cihazı" paneli: yalnızca görevli/yönetici + site saha cihazından açıldıysa
async function sahaPaneliniGuncelle() {
  const panel = $('#sahaPanel'); if (!panel) return;
  if (!ROL.gorevli) { panel.classList.add('hidden'); return; }
  const d = await yerelDurum();
  if (!d || !ROL.gorevli) { panel.classList.add('hidden'); return; }
  panel.classList.remove('hidden');
  if (d.ayarli) say($('#sahaDurum'), 'saha.state', { p: d.profil_sayisi, e: d.etiket_sayisi, d: tarihTR(d.son_esitleme), b: d.bekleyen_kayit });
  else say($('#sahaDurum'), 'saha.notSet');
  $('#sahaEsitleForm').classList.toggle('hidden', !d.ayarli);
}
$('#sahaEsitleForm').addEventListener('submit', async e => {
  e.preventDefault();
  const el = $('#sahaEsitleStatus'), pin = e.target.querySelector('input').value;
  say(el, 'saha.syncing');
  try {
    const r = await fetch('/api/yerel/esitle', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }), signal: AbortSignal.timeout(30000) });
    const d = await r.json();
    if (!r.ok) { status(el, d.detail || t('saha.syncFail', { e: r.status }), true); return; }
    sahaPin = pin; e.target.reset();
    say(el, 'saha.synced', { p: d.profil, e: d.etiket, k: d.gonderilen_kayit });
    if (d.kayit_hatasi) { el.textContent += ' ⚠️ ' + d.kayit_hatasi; el.classList.add('error'); }
    sahaPaneliniGuncelle();
  } catch (err) { say(el, 'saha.syncFail', { e: err.message }, true); }
});

/* ---- Etiketim (Hesabım sayfası) ---- */
// Okutulan ama henüz bağlanmamış etiket. Kayıt, e-posta doğrulama ve profil doldurma
// sürerken kaybolmasın diye bu tarayıcıda 24 saat tutulur; bağlama her zaman kişinin onayıyla olur.
const BEKLEYEN = 'hayatnfc-bekleyen-etiket', BEKLEME_SURESI = 24 * 60 * 60 * 1000;
function bekleyenEtiket() {
  try {
    const b = JSON.parse(localStorage.getItem(BEKLEYEN));
    if (b && TOKEN_RE.test(b.kod) && Date.now() - b.zaman < BEKLEME_SURESI) return b.kod;
    localStorage.removeItem(BEKLEYEN);
  } catch {}
  return null;
}
function bekleyeniYaz(kod) {
  try { localStorage.setItem(BEKLEYEN, JSON.stringify({ kod, zaman: Date.now() })); } catch {}
}
function bekleyeniSil() {
  try { localStorage.removeItem(BEKLEYEN); } catch {}
  bekleyeniCiz();
}
// iPhone: "Etiketimi okut ve bağla"ya basan kişinin etiketi yeni sekmede açılır.
// Bu işaret, 10 dakika içinde okutulan etiketi doğrudan bağlama onayına götürür.
const BAGLAMA_NIYETI = 'hayatnfc-baglama-niyeti', NIYET_SURESI = 10 * 60 * 1000;
function baglamaNiyetiYaz() { try { localStorage.setItem(BAGLAMA_NIYETI, String(Date.now())); } catch {} }
function baglamaNiyetiAl() {
  try {
    const z = Number(localStorage.getItem(BAGLAMA_NIYETI));
    localStorage.removeItem(BAGLAMA_NIYETI);
    return !!z && Date.now() - z < NIYET_SURESI;
  } catch { return false; }
}
let onayaGit = false;   // Hesabım yüklenince bağlama onayı ekrana gelsin (küçük ekranda aşağıda kalıyor)
function onayaKaydir() {
  if (onayaGit && bekleyenEtiket()) $('#pendingTag').scrollIntoView({ block: 'center' });
  onayaGit = false;
}
function bekleyeniCiz() {
  const kod = bekleyenEtiket(), profilVar = !!PROFILIM?.profil;
  $('#pendingTag').classList.toggle('hidden', !kod);
  $('#pendingTagEnd').textContent = kod ? '…' + kod.slice(-4) : '';
  $('#pendingNoProfile').classList.toggle('hidden', profilVar);
  $('#pendingTagForm').classList.toggle('hidden', !profilVar);
}
/** Hesabım'da okutulan/yazılan etiketi onay kutusuna taşır. */
function etiketiBeklemeyeAl(kod) {
  bekleyeniYaz(kod); bekleyeniCiz(); status($('#myTagStatus'), '');
  if (PROFILIM?.profil) $('#pendingTagForm input').focus();
}
$('#pendingTagCancel').addEventListener('click', () => { bekleyeniSil(); status($('#myTagStatus'), ''); });
$('#pendingTagForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, el = $('#myTagStatus'), kod = bekleyenEtiket();
  if (!kod) { bekleyeniCiz(); return; }
  const btn = form.querySelector('button'); btn.disabled = true;
  try {
    const { data, error } = await requireClient().rpc('etiket_bagla',
      { p_token: kod, p_aktivasyon: String(new FormData(form).get('aktivasyon') || '').trim() });
    if (error) {
      if (error.hint === 'kod_gerekli') say(el, 'act.need', {}, true);
      else if (error.hint === 'tanimsiz') say(el, 'act.unknown', {}, true);
      else if (error.hint === 'kilitli') say(el, 'act.locked', { d: error.details }, true);
      else if (error.code === 'PGRST202') say(el, 'act.needSql09', {}, true);
      else say(el, 'tag.linkFail', { e: error.message }, true);
      return;
    }
    if (data.durum === 'kod_hatali') { say(el, data.kalan > 0 ? 'act.wrong' : 'act.wrongLocked', { n: data.kalan }, true); return; }
    form.reset(); bekleyeniSil();
    say(el, 'tag.linked');
    etiketDurumunuYukle();
  } catch (err) { say(el, 'tag.linkFail', { e: err.message }, true); }
  finally { btn.disabled = false; }
});

async function etiketDurumunuYukle() {
  const st = $('#myTagState'), iptal = $('#myTagCancelBtn');
  if (!OTURUM || !supabaseClient) { say(st, 'tag.none'); iptal.classList.add('hidden'); return; }
  const { data, error } = await supabaseClient.rpc('etiket_durumum');
  if (error) { say(st, 'tag.stateFail', { e: error.message }); return; }
  if (data.bagli && data.aktif) {
    say(st, 'tag.active', { d: new Date(data.tarih).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'tr-TR') });
    iptal.classList.remove('hidden');
  } else {
    say(st, data.bagli ? 'tag.cancelled' : 'tag.noneYet');
    iptal.classList.add('hidden');
  }
}
$('#myTagForm').addEventListener('submit', e => {
  e.preventDefault();
  const kod = etiketKodunuCikar(new FormData(e.target).get('kod'));
  if (!kod) { say($('#myTagStatus'), 'tag.invalid', {}, true); return; }
  etiketiBeklemeyeAl(kod); e.target.reset();
});
$('#myTagCancelBtn').addEventListener('click', async () => {
  const b = $('#myTagCancelBtn');
  const sifirla = () => { delete b.dataset.onay; b.textContent = LANG === 'en' ? EN['tag.cancel'] : 'Etiketimi iptal et (kayboldu)'; };
  if (!b.dataset.onay) { b.dataset.onay = '1'; b.textContent = t('tag.cancelSure'); setTimeout(sifirla, 5000); return; }
  sifirla();
  const { error } = await requireClient().rpc('etiket_iptal');
  if (error) say($('#myTagStatus'), 'tag.cancelFail', { e: error.message }, true);
  else say($('#myTagStatus'), 'tag.cancelDone');
  etiketDurumunuYukle();
});
/** Bir HayatYanımda etiketi okuyup kodunu verir; durum mesajlarını el'e yazar. */
async function tekEtiketOku(el, okununca) {
  if (!('NDEFReader' in window) || !window.isSecureContext) { say(el, 'tag.noNfc', {}, true); return; }
  try {
    const ac = new AbortController(); const r = new NDEFReader();
    setTimeout(() => ac.abort(), 30000);
    r.onreading = ev => {
      ac.abort();
      let kod = null;
      for (const rec of ev.message.records) { const s = kayitMetni(rec); if (s) kod = kod || etiketKodunuCikar(s); }
      if (kod) okununca(kod); else say(el, 'tag.notOurs', {}, true);
    };
    await r.scan({ signal: ac.signal });
    say(el, 'tag.holdMine');
  } catch (err) { say(el, 'tag.nfcFail', { e: err.message }, true); }
}
$('#myTagScanBtn').addEventListener('click', () => {
  if (IPHONE) { baglamaNiyetiYaz(); say($('#myTagStatus'), 'tag.iphoneMine'); return; }
  tekEtiketOku($('#myTagStatus'), etiketiBeklemeyeAl);
});

/* ---- NFC okuma / yazma ---- */
function nfcDestekDurumu() {
  const el = $('#nfcSupport'), btn = $('#scanBtn'), wbtn = $('#writeTagBtn');
  $('#tagBaseUrl').textContent = ETIKET_ADRESI + '?tag=…';
  if (IPHONE) {   // çalışmayan düğme yerine adımları göster
    $('#iphoneSteps').classList.remove('hidden');
    ['#nfcHold', '#nfcSupport', '#scanBtn'].forEach(x => $(x).classList.add('hidden'));
    wbtn.disabled = $('#migrateTagBtn').disabled = true;
    return;
  }
  if (!window.isSecureContext) { say(el, 'nfc.needHttps', {}, true); btn.disabled = wbtn.disabled = $('#migrateTagBtn').disabled = true; return; }
  if (!('NDEFReader' in window)) { say(el, 'nfc.noSupport'); btn.disabled = wbtn.disabled = $('#migrateTagBtn').disabled = true; return; }
  say(el, 'nfc.ok');
}

function taramayiDurdur(mesaj) {
  if (nfcAbort) { nfcAbort.abort(); nfcAbort = null; }
  $('#scanBtn').classList.remove('hidden'); $('#stopScanBtn').classList.add('hidden');
  if (mesaj) say($('#scanStatus'), mesaj);
}

$('#scanBtn').addEventListener('click', async () => {
  const el = $('#scanStatus');
  try {
    const reader = new NDEFReader();
    nfcAbort = new AbortController();
    reader.onreadingerror = () => say(el, 'nfc.readErr', {}, true);
    reader.onreading = event => {
      if (yaziliyor) return;
      let icerik = '', kod = null;
      for (const r of event.message.records) {
        const m = kayitMetni(r);
        if (m) { icerik = m; kod = kod || etiketKodunuCikar(m); }
        else icerik = icerik || `(${r.recordType})`;
      }
      if (!event.message.records.length) icerik = '( )';
      etiketGoster({ kod, seri: event.serialNumber, icerik, kaynak: 'NFC' });
      say(el, 'nfc.readOk');
    };
    await reader.scan({ signal: nfcAbort.signal });
    $('#scanBtn').classList.add('hidden'); $('#stopScanBtn').classList.remove('hidden');
    say(el, 'nfc.scanning');
  } catch (err) {
    taramayiDurdur();
    if (err.name === 'NotAllowedError') say(el, 'nfc.denied', {}, true);
    else if (err.name === 'NotSupportedError') say(el, 'nfc.noHw', {}, true);
    else say(el, 'tag.nfcFail', { e: err.message }, true);
  }
});
$('#stopScanBtn').addEventListener('click', () => taramayiDurdur('nfc.stopped'));

/** Yönetici: etiketi üretilenler listesine ekler ve aktivasyon kodunu gösterir. */
async function etiketiListeyeEkle(kod) {
  $('#activationBox').classList.add('hidden'); $('#activationCode').textContent = '';
  const { data, error } = await requireClient().rpc('etiket_uret', { p_token: kod });
  if (error) throw (error.code === 'PGRST202' ? new Error(t('act.needSql09')) : error);
  $('#activationCode').textContent = data.aktivasyon;
  $('#activationBox').classList.remove('hidden');
}
async function yazilmisEtiketiEkle(kod) {
  const el = $('#registerStatus');
  try { await etiketiListeyeEkle(kod); say(el, 'reg.done', { k: kod }); }
  catch (err) { say(el, 'reg.fail', { e: err.message }, true); }
}
$('#registerTagScanBtn').addEventListener('click', () => {
  if (IPHONE) { say($('#registerStatus'), 'tag.iphoneAdd'); return; }
  tekEtiketOku($('#registerStatus'), yazilmisEtiketiEkle);
});
$('#registerTagForm').addEventListener('submit', e => {
  e.preventDefault();
  const kod = etiketKodunuCikar(new FormData(e.target).get('kod'));
  if (!kod) { say($('#registerStatus'), 'tag.invalid', {}, true); return; }
  e.target.reset(); yazilmisEtiketiEkle(kod);
});

$('#writeTagBtn').addEventListener('click', async () => {
  const el = $('#writeStatus'), btn = $('#writeTagBtn');
  const kod = yeniEtiketKodu();
  const url = ETIKET_ADRESI + '?tag=' + kod;
  btn.disabled = true; yaziliyor = true;
  say(el, 'w.hold');
  try {
    const ac = new AbortController();
    const zaman = setTimeout(() => ac.abort(), 30000);
    await new NDEFReader().write({ records: [{ recordType: 'url', data: url }] }, { signal: ac.signal, overwrite: true });
    clearTimeout(zaman);
    try { await etiketiListeyeEkle(kod); say(el, 'w.done', { k: kod }); }
    catch (err) { say(el, 'w.noList', { e: err.message }, true); }
    etiketGoster({ kod, seri: null, icerik: url, kaynak: 'YAZILDI' });
  } catch (err) {
    if (err.name === 'AbortError') say(el, 'w.timeout', {}, true);
    else if (err.name === 'NotAllowedError') say(el, 'w.denied', {}, true);
    else say(el, 'w.fail', { e: err.message }, true);
  } finally { btn.disabled = false; yaziliyor = false; }
});

// Eski adrese yazılmış etiketi taşı: kodu okur, aynı kodla yeni adresi yazar.
// Kod değişmediği için veritabanındaki etiket–profil eşleşmesi aynen kalır.
$('#migrateTagBtn').addEventListener('click', async () => {
  const el = $('#migrateStatus'), btn = $('#migrateTagBtn');
  btn.disabled = true; yaziliyor = true;
  say(el, 'mg.hold');
  const ac = new AbortController();
  const zaman = setTimeout(() => ac.abort(), 30000);
  try {
    const ndef = new NDEFReader();
    const sonuc = await new Promise((coz, red) => {
      ac.signal.addEventListener('abort', () => red(new DOMException('timeout', 'AbortError')));
      ndef.onreadingerror = () => red(new Error(t('nfc.readErr')));
      ndef.onreading = async event => {
        try {
          let kod = null, eski = null;
          for (const r of event.message.records) {
            const m = kayitMetni(r), k = m && etiketKodunuCikar(m);
            if (k) { kod = k; eski = m; break; }
          }
          if (!kod) return red(new Error(t('mg.notOurs')));
          const yeni = ETIKET_ADRESI + '?tag=' + kod;
          if (eski === yeni) return coz({ kod, zaten: true });
          await ndef.write({ records: [{ recordType: 'url', data: yeni }] }, { overwrite: true });
          coz({ kod, zaten: false });
        } catch (err) { red(err); }
      };
      ndef.scan({ signal: ac.signal }).catch(red);
    });
    say(el, sonuc.zaten ? 'mg.already' : 'mg.done', { k: sonuc.kod });
  } catch (err) {
    if (err.name === 'AbortError') say(el, 'w.timeout', {}, true);
    else if (err.name === 'NotAllowedError') say(el, 'w.denied', {}, true);
    else say(el, 'w.fail', { e: err.message }, true);
  } finally { clearTimeout(zaman); ac.abort(); btn.disabled = false; yaziliyor = false; }
});

$('#manualTagForm').addEventListener('submit', e => {
  e.preventDefault();
  const girdi = new FormData(e.target).get('manualTag');
  const kod = etiketKodunuCikar(girdi);
  etiketGoster({ kod, seri: null, icerik: String(girdi).trim(), kaynak: 'ELLE' });
  say($('#scanStatus'), kod ? 'nfc.codeOk' : 'tag.invalid', {}, !kod);
});

/* ---- Dil değişince dinamik içerikleri yeniden çiz ---- */
document.addEventListener('hayatnfc:lang', () => {
  yetkiArayuzu();
  profilimiCiz(); kayitlariCiz();
  if (sonKartCiz) sonKartCiz();
  if ($('#edit').classList.contains('active')) listeyiCiz(ogeleriTopla());
  const chip = $('#roleChip'); chip.textContent = ROL.yonetici ? t('role.admin') : t('role.staff');
});

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange(event => {
    // Supabase önerisi: bu geri çağrının içinde başka Supabase çağrısı beklenmez
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(oturumuYenile, 0);
  });
}

/* -------------------------------------------------------------
   AÇILIŞ
   ?tag=...  → etiket okutuldu (iPhone veya NFC bağlantısı)
   ?kaydet=... → e-posta doğrulamasından dönüş: okutulan etiket bağlanmayı bekler
   ?demo=1   → örnek profile kaydırır
   #register, #profile, #edit, #nfc → ilgili ekran (#responder → Hesabım)
   #how, #trust, #demo ... → ana sayfadaki bölüm
   ------------------------------------------------------------- */
(async function acilis() {
  try { if (localStorage.getItem('hayatnfc-lang') === 'en') applyLang('en'); } catch {}
  if (!IPHONE) say($('#scanStatus'), 'nfc.idle');
  nfcDestekDurumu();
  googleDugmesiniHazirla();
  await oturumuYenile();
  if (await googleDonusu()) return;
  const params = new URLSearchParams(location.search);
  const hash = location.hash.replace('#', '');
  const kaydet = params.get('kaydet');
  if (kaydet && TOKEN_RE.test(kaydet)) {
    bekleyeniYaz(kaydet);
    history.replaceState(null, '', location.pathname);   // kod adres çubuğunda kalmasın
    if (OTURUM) showView('profile', { scroll: false });
    else { authModu('login'); say(loginStatus, 'pend.login'); showView('register', { scroll: false }); }
  } else if (params.get('tag')) {
    const kod = etiketKodunuCikar(params.get('tag'));
    if (baglamaNiyetiAl() && OTURUM && kod) {
      bekleyeniYaz(kod); onayaGit = true;
      history.replaceState(null, '', location.pathname);
      showView('profile', { scroll: false });
    } else {
      showView('nfc', { scroll: false });
      etiketiAc(params.get('tag'), 'BAĞLANTI');
      say($('#scanStatus'), 'nfc.fromLink');
    }
  } else if (params.get('demo')) {
    scrollToSection('demo');
  } else if (['register', 'profile', 'edit', 'responder', 'nfc'].includes(hash)) {
    showView(hash, { scroll: false });
  } else if (hash && hash !== 'home' && document.getElementById(hash)) {
    scrollToSection(hash);
  }
})();
