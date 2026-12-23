"""
Hayat Yanımda — Raspberry Pi offline sunucusu
------------------------------------------------
Ne yapar?
  * HayatNFC sitesini yerel ağda yayınlar (repodaki ../site klasörü).
  * /api/chat: kullanıcının sorusunu bilgi tabanındaki doğrulanmış cevaplarla
    karşılaştırır, en yakın kaydı OLDUĞU GİBİ döndürür. Model metin üretmez,
    yalnızca konuyu seçer. Hiçbir soru internete gönderilmez.
  * Hayati durumlar ("nefes almıyor" gibi) yapay zekâya sorulmadan sabit
    kuralla yakalanır.

Eşleştirme iki katmanlıdır:
  1) Anlam benzerliği: çok dilli embedding modeli (sentence-transformers).
     Kuruluysa otomatik kullanılır.
  2) Yazım benzerliği: karakter n-gram TF-IDF. Model yoksa bile çalışır;
     yazım hatalarını ve Türkçe ekleri tolere eder.

Çalıştırma:  uvicorn server:app --host 0.0.0.0 --port 8000
"""
import json, os, re, time, urllib.request, urllib.error
from pathlib import Path

import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer

BASE = Path(__file__).parent

# .env dosyasından ayarları oku (SUPABASE_URL=... gibi). Dosya yoksa sorun değil.
_env = BASE / ".env"
if _env.exists():
    for _l in _env.read_text(encoding="utf-8").splitlines():
        if "=" in _l and not _l.strip().startswith("#"):
            _k, _v = _l.split("=", 1)
            os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))
# Site klasörü repoda bu klasörün yanında durur (../site). Eski düzende (site/ bu klasörün içindeyse) onu kullan.
SITE_DIR = BASE / "site" if (BASE / "site").is_dir() else BASE.parent / "site"
KB_FILE = SITE_DIR / "bilgi_tabani.json"   # tek bilgi tabanı: site ve Pi aynı dosyayı kullanır
MODEL_NAME = os.getenv("HY_MODEL", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
USE_EMBED = os.getenv("HY_EMBED", "1") == "1"
ESIK = float(os.getenv("HY_ESIK", "0.45"))   # bunun altındaki eşleşmeler "anlayamadım" sayılır

ANLAM_ESIK = float(os.getenv("HY_ANLAM_ESIK", "0.65"))   # anlam modelinin tek başına sayılması için en düşük puan
ONERI_ESIK = 0.20   # "bunlardan biri olabilir mi?" önerileri için en düşük puan


# ---------- Türkçe metin sadeleştirme ----------
TR = str.maketrans("çğıöşüâîûÇĞIİÖŞÜ", "cgiosuaiucgiiosu")
def sade(s: str) -> str:
    s = s.replace("İ", "i").replace("I", "ı").lower().translate(TR)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


# ---------- Hayati durum kuralları (yapay zekâdan önce çalışır) ----------
# Desenler bilgi_tabani.json içindedir (kritik_kurallar); tarayıcıdaki hy-motor.js de aynı desenleri okur.


# ---------- Bilgi tabanı ----------
_VERI = json.loads(KB_FILE.read_text(encoding="utf-8"))
KB = _VERI["kayitlar"]
BY_ID = {k["id"]: k for k in KB}
KRITIK_KURALLAR = [(re.compile("|".join(k["desenler"])), k["id"]) for k in _VERI["kritik_kurallar"]]

SOHBET = re.compile(_VERI["sohbet_deseni"])   # "selam", "teşekkürler": önceki soruyla birleştirilmez

def kritik_kayit(q: str):
    """Sadeleştirilmiş metin hayati bir desene uyuyorsa kaydı döndürür. Sıra önemlidir: önce nefes/kalp."""
    for kural, kid in KRITIK_KURALLAR:
        if kural.search(q):
            return BY_ID[kid]
    return None

DOCS, DOC_OWNER = [], []
for i, k in enumerate(KB):
    for t in [k["baslik"]] + k["ornek_sorular"]:
        DOCS.append(sade(t)); DOC_OWNER.append(i)
DOC_OWNER = np.array(DOC_OWNER)

tfidf = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True)
TF_DOCS = tfidf.fit_transform(DOCS)

embedder, EMB_DOCS = None, None
if USE_EMBED:
    try:
        from sentence_transformers import SentenceTransformer
        t0 = time.time()
        embedder = SentenceTransformer(MODEL_NAME, device="cpu")
        raw_docs = []
        for k in KB:
            raw_docs += [k["baslik"]] + k["ornek_sorular"]
        EMB_DOCS = embedder.encode(raw_docs, normalize_embeddings=True, batch_size=32)
        print(f"[Hayat Yanımda] Embedding modeli hazır: {MODEL_NAME} ({time.time()-t0:.1f} sn)")
    except Exception as e:   # model yoksa sistem yine çalışır
        embedder = None
        print(f"[Hayat Yanımda] Embedding modeli yüklenemedi, yalnızca TF-IDF kullanılacak: {e}")


def kayit_skorlari(soru: str) -> np.ndarray:
    """Her bilgi tabanı kaydı için benzerlik puanı döndürür (anahtar kelimeyle 1'i aşabilir)."""
    q = sade(soru)
    tf = (tfidf.transform([q]) @ TF_DOCS.T).toarray()[0]
    if embedder is not None:
        e = EMB_DOCS @ embedder.encode([soru], normalize_embeddings=True)[0]
        # Anlam modeli alakasız cümlelere de orta puan verir ("nasılsın" ~0.6); yalnızca emin olduğunda sayılır
        anlam = 0.65 * np.clip(e, 0, 1) + 0.35 * tf
        doc = np.maximum(tf, np.where(anlam >= ANLAM_ESIK, anlam, 0))
    else:
        doc = tf
    puan = np.zeros(len(KB))
    for d, o in zip(doc, DOC_OWNER):
        puan[o] = max(puan[o], d)
    # 3) Anahtar kelime kökleri: her eşleşen kök puanı artırır
    qq = " " + q + " "
    for i, k in enumerate(KB):
        n = sum(1 for a in k.get("anahtar", []) if " " + a in qq)
        if n:
            puan[i] += min(0.6, 0.25 + 0.15 * n)   # 1'i aşabilir: eşitlikte daha iyi eşleşen kazansın
    return puan


DUZELTME = re.compile(r"[^,.;!?]*\b(demedim|dememistim|degil ki|degildi)\b")

def cevapla(soru: str, onceki: str = "") -> dict:
    """Yerel cevap. onceki: kullanıcının bir önceki mesajı (takip sorularını anlamak için)."""
    q = sade(soru)
    kr = kritik_kayit(q)
    if kr:
        return paketle(kr, 1.0, "kritik_kural")
    # "göğsüm ağrıyor demedim, bacağım ağrıyor" → düzeltilen kısmı çıkar
    temiz = DUZELTME.sub(" ", q).strip() or q
    puan = kayit_skorlari(temiz)
    # Kısa / belirsiz takip mesajı ("ama oturmaktan ağrıyor") → önceki mesajla birlikte değerlendir
    if onceki and not SOHBET.search(q):
        birlikte = kayit_skorlari(DUZELTME.sub(" ", sade(onceki)) + " " + temiz)
        if birlikte.max() > puan.max() or puan.max() < ESIK:
            puan = np.maximum(puan * 0.9, birlikte)
    sira = np.argsort(-puan)
    en = int(sira[0])
    if puan[en] < ESIK:
        return {
            "bulundu": False, "mod": "offline",
            "mesaj": "Bunu tam anlayamadım. Durumu birkaç kelimeyle tekrar yazar mısın? Hayati tehlike varsa hemen <b>112</b>'yi ara.",
            "oneriler": [KB[int(i)]["baslik"] for i in sira[:3] if puan[int(i)] >= ONERI_ESIK],
            "skor": round(float(puan[en]), 3),
        }
    return paketle(KB[en], float(puan[en]), "anlam_esleme" if embedder else "yazim_esleme")


def paketle(k: dict, skor: float, yontem: str) -> dict:
    return {"bulundu": True, "mod": "offline", "id": k["id"], "baslik": k["baslik"], 
            # Bakanlık metni yüklendiyse özet yerine o metin aynen gösterilir
            "adimlar": k["resmi_metin"] if k.get("resmi_metin") else k["adimlar"],
            "aynen": bool(k.get("resmi_metin")), "kaynak": k.get("kaynak"),
            "kritik": k.get("kritik", False), "skor": round(min(1.0, skor), 3), "yontem": yontem}


# ---------- Web sunucusu ----------
app = FastAPI(title="Hayat Yanımda (offline)")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

class GecmisMesaj(BaseModel):
    rol: str = Field(..., pattern=r"^(kullanici|asistan)$")
    metin: str = Field(..., max_length=1500)

class Soru(BaseModel):
    mesaj: str = Field(..., min_length=1, max_length=300)
    gecmis: list[GecmisMesaj] = Field(default_factory=list, max_length=12)   # son mesajlar (hafıza)

@app.get("/api/saglik")
def saglik():
    return {"durum": "calisiyor", "kayit_sayisi": len(KB), "embedding": embedder is not None,
            "model": MODEL_NAME if embedder else None}

@app.post("/api/chat")
def chat(s: Soru):
    t0 = time.time()
    onceki = next((m.metin for m in reversed(s.gecmis) if m.rol == "kullanici"), "")
    r = cevapla(s.mesaj, onceki)
    r["sure_ms"] = round((time.time() - t0) * 1000)
    return r


# ---------- Saha cihazı: çevrimdışı veritabanı modu ----------
# Ayrıntılar yerel_veri.py içinde. .env'de SUPABASE_URL, SUPABASE_SERVICE_KEY ve HY_SAHA_PIN yoksa kapalı kalır.
import yerel_veri
from fastapi import HTTPException

class YerelOkuma(BaseModel):
    kod: str = Field(..., pattern=r"^[A-Za-z0-9_-]{16,64}$")
    pin: str = Field(..., min_length=1, max_length=64)

class PinIstek(BaseModel):
    pin: str = Field(..., min_length=1, max_length=64)

def _pin_kontrol(pin):
    if not yerel_veri.ayarli_mi():
        raise HTTPException(503, "Saha cihazı çevrimdışı mod için ayarlı değil.")
    try:
        if not yerel_veri.pin_dogru(pin):
            raise HTTPException(403, "Saha PIN'i yanlış.")
    except PermissionError as e:
        raise HTTPException(429, str(e))

@app.get("/api/yerel/durum")
def yerel_durum():
    return yerel_veri.durum()

@app.post("/api/yerel/etiket_oku")
def yerel_etiket_oku(i: YerelOkuma):
    _pin_kontrol(i.pin)
    return yerel_veri.etiket_oku(i.kod)

@app.post("/api/yerel/esitle")
def yerel_esitle(i: PinIstek):
    _pin_kontrol(i.pin)
    try:
        return yerel_veri.esitle()
    except (urllib.error.URLError, TimeoutError, OSError):
        raise HTTPException(503, "Buluta ulaşılamadı (internet yok). Yerel kopya kullanılmaya devam ediyor.")
    except Exception as e:
        raise HTTPException(500, f"Eşitleme hatası: {e}")

yerel_veri.arka_plani_baslat()

if SITE_DIR.exists():   # site/ klasörü varsa siteyi de buradan yayınla
    app.mount("/", StaticFiles(directory=SITE_DIR, html=True), name="site")
