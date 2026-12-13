"""
Hayat Yanımda — Raspberry Pi offline sunucusu
------------------------------------------------
Ne yapar?
  * HayatNFC sitesini yerel ağda yayınlar (site/ klasörü).
  * /api/chat: kullanıcının sorusunu bilgi tabanındaki doğrulanmış cevaplarla
    karşılaştırır, en yakın cevabı OLDUĞU GİBİ döndürür. Model metin üretmez,
    bu yüzden uydurma (halüsinasyon) riski yoktur.
  * Hayati durumlar ("nefes almıyor" gibi) yapay zekâya sorulmadan sabit
    kuralla yakalanır.

Eşleştirme iki katmanlıdır:
  1) Anlam benzerliği: çok dilli embedding modeli (sentence-transformers).
     Kuruluysa otomatik kullanılır.
  2) Yazım benzerliği: karakter n-gram TF-IDF. Model yoksa bile çalışır;
     yazım hatalarını ve Türkçe ekleri tolere eder.

Çalıştırma:  uvicorn server:app --host 0.0.0.0 --port 8000
"""
import html, json, os, re, time, urllib.request, urllib.error
from pathlib import Path

import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer

BASE = Path(__file__).parent

# .env dosyasından ayarları oku (GEMINI_API_KEY=... gibi). Dosya yoksa sorun değil.
_env = BASE / ".env"
if _env.exists():
    for _l in _env.read_text(encoding="utf-8").splitlines():
        if "=" in _l and not _l.strip().startswith("#"):
            _k, _v = _l.split("=", 1)
            os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))
KB_FILE = BASE / "bilgi_tabani.json"
SITE_DIR = BASE / "site"
MODEL_NAME = os.getenv("HY_MODEL", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
USE_EMBED = os.getenv("HY_EMBED", "1") == "1"
ESIK = float(os.getenv("HY_ESIK", "0.42"))   # bunun altındaki eşleşmeler "anlayamadım" sayılır


# ---------- Türkçe metin sadeleştirme ----------
TR = str.maketrans("çğıöşüâîûÇĞIİÖŞÜ", "cgiosuaiucgiiosu")
def sade(s: str) -> str:
    s = s.replace("İ", "i").replace("I", "ı").lower().translate(TR)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


# ---------- Hayati durum kuralları (yapay zekâdan önce çalışır) ----------
KRITIK_KURALLAR = [
    (re.compile(r"nefes(i)? (almiyor|yok)|nefes alip vermiyor|kal(p|bi) ?dur|kalp atmiyor|nabzi? yok|nabiz yok|kalp masaj|cpr|suni teneffus"), "nefes_yok"),
]


# ---------- Bilgi tabanı ----------
KB = json.loads(KB_FILE.read_text(encoding="utf-8"))["kayitlar"]
BY_ID = {k["id"]: k for k in KB}
DOCS, DOC_OWNER = [], []
for i, k in enumerate(KB):
    if k.get("kritik"):          # kritik kayıtlar yalnızca kesin kurallarla açılır
        continue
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
            if not k.get("kritik"):
                raw_docs += [k["baslik"]] + k["ornek_sorular"]
        EMB_DOCS = embedder.encode(raw_docs, normalize_embeddings=True, batch_size=32)
        print(f"[Hayat Yanımda] Embedding modeli hazır: {MODEL_NAME} ({time.time()-t0:.1f} sn)")
    except Exception as e:   # model yoksa sistem yine çalışır
        embedder = None
        print(f"[Hayat Yanımda] Embedding modeli yüklenemedi, yalnızca TF-IDF kullanılacak: {e}")


def kayit_skorlari(soru: str) -> np.ndarray:
    """Her bilgi tabanı kaydı için 0-1 arası benzerlik puanı döndürür."""
    q = sade(soru)
    tf = (tfidf.transform([q]) @ TF_DOCS.T).toarray()[0]
    if embedder is not None:
        e = EMB_DOCS @ embedder.encode([soru], normalize_embeddings=True)[0]
        doc = 0.65 * np.clip(e, 0, 1) + 0.35 * tf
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
            puan[i] = min(1.0, puan[i] + min(0.6, 0.25 + 0.15 * n))
    return puan


def cevapla(soru: str) -> dict:
    q = sade(soru)
    for kural, kid in KRITIK_KURALLAR:
        if kural.search(q):
            return paketle(BY_ID[kid], 1.0, "kritik_kural")
    puan = kayit_skorlari(soru)
    sira = np.argsort(-puan)
    en = int(sira[0])
    if puan[en] < ESIK:
        return {
            "bulundu": False, "mod": "offline",
            "mesaj": "Bunu tam anlayamadım. Durumu birkaç kelimeyle tekrar yazar mısın? Hayati tehlike varsa hemen <b>112</b>'yi ara.",
            "oneriler": [KB[int(i)]["baslik"] for i in sira[:3]],
            "skor": round(float(puan[en]), 3),
        }
    return paketle(KB[en], float(puan[en]), "anlam_esleme" if embedder else "yazim_esleme")


def paketle(k: dict, skor: float, yontem: str) -> dict:
    return {"bulundu": True, "mod": "offline", "id": k["id"], "baslik": k["baslik"], "adimlar": k["adimlar"],
            "kritik": k.get("kritik", False), "skor": round(skor, 3), "yontem": yontem}


# ---------- Çevrimiçi mod: Gemini + RAG ----------
GEMINI_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("HY_GEMINI_MODEL", "").strip()
RAG_ESIK = float(os.getenv("HY_RAG_ESIK", "0.30"))
GEMINI_ZAMAN = float(os.getenv("HY_GEMINI_ZAMAN", "20"))   # Gemini için en fazla bekleme (sn)   # bilgi tabanından kaynak sayılacak en düşük puan
_cevrimdisi_kadar = 0.0                                # internet yoksa bir süre Gemini'yi hiç denememek için

API_URL = "https://generativelanguage.googleapis.com/v1beta"

def _istek(url, veri=None, zaman=8):
    req = urllib.request.Request(url, data=json.dumps(veri).encode() if veri else None,
                                 headers={"Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY})
    with urllib.request.urlopen(req, timeout=zaman) as r:
        return json.loads(r.read().decode())

def gemini_model_sec():
    """HY_GEMINI_MODEL verilmediyse anahtarın erişebildiği en yeni 'flash' modelini seçer."""
    global GEMINI_MODEL
    if GEMINI_MODEL or not GEMINI_KEY:
        return GEMINI_MODEL
    try:
        adaylar = []
        for m in _istek(API_URL + "/models?pageSize=200", zaman=6).get("models", []):
            ad = m["name"].split("/")[-1]
            if "generateContent" in m.get("supportedGenerationMethods", []) and "flash" in ad \
               and not any(x in ad for x in ("lite", "image", "tts", "audio", "live", "exp", "preview")):
                surum = [int(n) for n in re.findall(r"\d+", ad)[:2]] or [0]
                adaylar.append((surum, ad))
        if adaylar:
            GEMINI_MODEL = sorted(adaylar)[-1][1]
            print(f"[Hayat Yanımda] Gemini modeli seçildi: {GEMINI_MODEL}")
    except Exception as e:
        global _cevrimdisi_kadar
        _cevrimdisi_kadar = time.time() + 30
        print(f"[Hayat Yanımda] Gemini model listesi alınamadı (internet yok olabilir): {e}")
    return GEMINI_MODEL

SISTEM = """Sen HayatNFC'nin "Hayat Yanımda" acil durum asistanısın. Gençlere Türkçe, sade ve sakin bir dille yardım edersin.
KURALLAR:
1. YALNIZCA aşağıda verilen KAYNAKLAR'daki bilgileri kullan. Kaynakta olmayan bilgi, ilaç adı veya doz ASLA ekleme.
2. Kullanıcının durumuna en uygun kaynağı seç ve adımları onun cümlesine göre sadeleştirip sırala (en fazla 6 adım).
3. Kaynaklar soruyu karşılamıyorsa "kapsam_disi": true döndür.
4. Hayati tehlike olabilecek her durumda 112'yi aramayı ilk adımlarda belirt.
5. Türkçe karakterleri (ç,ğ,ı,ö,ş,ü) her zaman doğru kullan.
6. Kaynaktaki güvenlik adımlarını atlama; sadece sırasını ve dilini kişiye göre uyarla.
Yanıtı yalnızca şu JSON biçiminde ver:
{"baslik": "kısa başlık", "adimlar": ["adım 1", "adım 2"], "kullanilan_kaynaklar": ["kaynak_id"], "kapsam_disi": false}"""

def _temiz(t):  # bilgi tabanındaki <b> etiketlerini modele göndermeden önce kaldır
    return re.sub(r"<[^>]+>", "", t)

def gemini_cevap(soru, kaynaklar):
    global _cevrimdisi_kadar
    if not GEMINI_KEY or time.time() < _cevrimdisi_kadar or not gemini_model_sec():
        return None
    metin = "\n\n".join(f"[{k['id']}] {k['baslik']}\n" + "\n".join(f"- {_temiz(a)}" for a in k["adimlar"]) for k in kaynaklar)
    govde = {
        "systemInstruction": {"parts": [{"text": SISTEM}]},
        "contents": [{"role": "user", "parts": [{"text": f"KAYNAKLAR:\n{metin}\n\nKULLANICININ MESAJI: {soru}"}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 2048, "responseMimeType": "application/json",
                             "thinkingConfig": {"thinkingLevel": "low"}},   # acil durumda hız önemli: kısa düşünme
    }
    try:
        try:
            r = _istek(f"{API_URL}/models/{GEMINI_MODEL}:generateContent", govde, zaman=GEMINI_ZAMAN)
        except urllib.error.HTTPError as e:
            if e.code != 400 or "thinkingConfig" not in govde["generationConfig"]:
                raise
            # Bu model düşünme ayarını desteklemiyorsa ayarsız tekrar dene
            govde["generationConfig"].pop("thinkingConfig")
            r = _istek(f"{API_URL}/models/{GEMINI_MODEL}:generateContent", govde, zaman=GEMINI_ZAMAN)
        parca = [p.get("text", "") for p in r["candidates"][0]["content"]["parts"] if not p.get("thought")]
        d = json.loads("".join(parca))
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        _cevrimdisi_kadar = time.time() + 30          # internet yok: 30 sn boyunca doğrudan yerel moda geç
        print(f"[Hayat Yanımda] Gemini'ye ulaşılamadı, yerel moda geçiliyor: {e}")
        return None
    except Exception as e:
        print(f"[Hayat Yanımda] Gemini yanıtı okunamadı, yerel moda geçiliyor: {e}")
        return None
    if d.get("kapsam_disi") or not d.get("adimlar"):
        return None
    gecerli = {k["id"] for k in kaynaklar}
    kul = [i for i in d.get("kullanilan_kaynaklar", []) if i in gecerli] or [kaynaklar[0]["id"]]
    return {
        "bulundu": True, "mod": "cevrimici", "yontem": "gemini_rag", "model": GEMINI_MODEL,
        "id": kul[0], "baslik": html.escape(str(d.get("baslik") or BY_ID[kul[0]]["baslik"])),
        "adimlar": [html.escape(str(a)) for a in d["adimlar"][:6]],     # model çıktısı HTML olarak çalıştırılmaz
        "kritik": False, "kaynaklar": [BY_ID[i]["baslik"] for i in kul],
    }

def hibrit_cevap(soru):
    """1) Hayati kural  2) İnternet varsa Gemini + RAG  3) Yoksa yerel doğrulanmış cevap"""
    q = sade(soru)
    for kural, kid in KRITIK_KURALLAR:
        if kural.search(q):
            return paketle(BY_ID[kid], 1.0, "kritik_kural")
    if GEMINI_KEY:
        puan = kayit_skorlari(soru)
        sira = [int(i) for i in np.argsort(-puan)[:3] if puan[int(i)] >= RAG_ESIK]
        if sira:
            g = gemini_cevap(soru, [KB[i] for i in sira])
            if g:
                return g
    return cevapla(soru)


# ---------- Web sunucusu ----------
app = FastAPI(title="Hayat Yanımda (offline)")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

class Soru(BaseModel):
    mesaj: str = Field(..., min_length=1, max_length=300)

@app.get("/api/saglik")
def saglik():
    return {"durum": "calisiyor", "kayit_sayisi": len(KB), "embedding": embedder is not None,
            "model": MODEL_NAME if embedder else None, "gemini": bool(GEMINI_KEY)}

@app.post("/api/chat")
def chat(s: Soru):
    t0 = time.time()
    r = hibrit_cevap(s.mesaj)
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
