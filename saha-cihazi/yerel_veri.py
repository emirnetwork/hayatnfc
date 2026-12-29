"""
HayatNFC · Saha cihazı yerel veri kopyası (çevrimdışı mod)
-----------------------------------------------------------
İnternet VARKEN : Supabase'den profilleri ve etiket hash'lerini çekip yerel SQLite'a yazar
                  (her HY_ESITLE_DK dakikada bir, arka planda).
İnternet YOKKEN : Görevli, saha PIN'i ile etiketi yerel kopyadan okur. Her okuma yerelde kayda alınır.
İnternet GELİNCE: Yerel erişim kayıtları Supabase'deki access_audit tablosuna gönderilir.

Gerekli .env ayarları:
  SUPABASE_URL          https://xxxx.supabase.co
  SUPABASE_SERVICE_KEY  service_role / secret anahtar (YALNIZCA bu cihazda; asla GitHub'a koymayın)
  HY_SAHA_PIN           görevlinin internetsiz modda gireceği PIN (en az 6 karakter)
  HY_ESITLE_DK          otomatik eşitleme aralığı, dakika (varsayılan 5; 0 = kapalı)
"""
import hashlib, hmac, json, os, sqlite3, threading, time, urllib.error, urllib.request
from datetime import datetime, timezone
from pathlib import Path

DB_YOLU = Path(__file__).parent / "yerel_veri.db"
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SERVIS_ANAHTARI = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
SAHA_PIN = os.getenv("HY_SAHA_PIN", "").strip()
ESITLE_DK = float(os.getenv("HY_ESITLE_DK", "5"))
PROFIL_ALANLARI = ["id", "full_name", "birth_year", "birth_date", "blood_type", "allergies", "medications", "health_notes", "updated_at"]

_kilit = threading.Lock()
_yanlis_pin = {"sayi": 0, "kilit_bitis": 0.0}


def ayarli_mi() -> bool:
    return bool(SUPABASE_URL and SERVIS_ANAHTARI and len(SAHA_PIN) >= 6)


def _baglanti():
    yeni = not DB_YOLU.exists()
    db = sqlite3.connect(DB_YOLU, timeout=10)
    db.row_factory = sqlite3.Row
    if yeni:
        os.chmod(DB_YOLU, 0o600)          # dosyayı yalnızca bu kullanıcı okuyabilsin
    db.executescript("""
      create table if not exists profiller (id text primary key, full_name text, birth_year int, blood_type text,
                                            allergies text, medications text, health_notes text, updated_at text);
      create table if not exists etiketler (token_hash text primary key, participant_id text not null);
      create table if not exists erisim (no integer primary key autoincrement, zaman text not null, islem text not null,
                                         participant_id text, gonderildi int not null default 0);
      create table if not exists meta (anahtar text primary key, deger text);
      create table if not exists ogeler (owner_id text not null, kategori text, baslik text, deger text,
                                         gorunurluk text, sira int);
    """)
    if "birth_date" not in [r[1] for r in db.execute("pragma table_info(profiller)")]:
        db.execute("alter table profiller add column birth_date text")
    if "token_hash" not in [r[1] for r in db.execute("pragma table_info(erisim)")]:
        db.execute("alter table erisim add column token_hash text")
    return db


def _simdi():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _istek(yol, veri=None, yontem="GET", zaman=15):
    basliklar = {"apikey": SERVIS_ANAHTARI, "Content-Type": "application/json"}
    if SERVIS_ANAHTARI.startswith("eyJ"):          # eski tip (JWT) service_role anahtarı
        basliklar["Authorization"] = "Bearer " + SERVIS_ANAHTARI
    if yontem == "POST":
        basliklar["Prefer"] = "return=minimal"
    istek = urllib.request.Request(SUPABASE_URL + "/rest/v1/" + yol, method=yontem, headers=basliklar,
                                   data=json.dumps(veri).encode() if veri is not None else None)
    with urllib.request.urlopen(istek, timeout=zaman) as y:
        govde = y.read().decode()
        return json.loads(govde) if govde else None


def esitle() -> dict:
    """Buluttan yerel kopyayı yeniler, bekleyen yerel erişim kayıtlarını buluta gönderir."""
    if not ayarli_mi():
        raise RuntimeError("Saha cihazı ayarlı değil: .env içinde SUPABASE_URL, SUPABASE_SERVICE_KEY ve HY_SAHA_PIN gerekli.")
    try:
        profiller = _istek("participant_profiles?select=" + ",".join(PROFIL_ALANLARI))
    except urllib.error.HTTPError:   # 05 SQL öncesi: birth_date sütunu yok
        profiller = _istek("participant_profiles?select=" + ",".join(a for a in PROFIL_ALANLARI if a != "birth_date"))
    etiketler = _istek("nfc_tags?select=token_hash,participant_id&is_active=eq.true&participant_id=not.is.null")
    try:   # 04 SQL çalıştırılmadıysa tablo yoktur; o zaman bilgi listesi boş kalır
        ogeler = _istek("profile_items?select=owner_id,kategori,baslik,deger,gorunurluk,sira&order=owner_id,sira")
    except urllib.error.HTTPError:
        ogeler = []
    with _kilit:
        db = _baglanti()
        try:
            # 1) Önce bekleyen yerel kayıtları buluta gönder
            # (Gönderim başarısız olursa kayıtlar bekler; yerel kopyanın yenilenmesi yine de yapılır.)
            bekleyen = db.execute("select no, zaman, islem, participant_id, token_hash from erisim where gonderildi = 0 order by no").fetchall()
            gonderilen, kayit_hatasi = 0, None
            if bekleyen:
                try:
                    kayitlar = [{"staff_user_id": None, "participant_id": r["participant_id"], "action": r["islem"],
                                 "accessed_at": r["zaman"], "kaynak": "saha", "token_hash": r["token_hash"]} for r in bekleyen]
                    try:
                        _istek("access_audit", kayitlar, yontem="POST")
                    except urllib.error.HTTPError as e:
                        if e.code != 400:
                            raise
                        # 10 SQL öncesi: token_hash sütunu yok, etiketsiz gönder
                        _istek("access_audit", [{k: v for k, v in r.items() if k != "token_hash"} for r in kayitlar], yontem="POST")
                    db.executemany("update erisim set gonderildi = 1 where no = ?", [(r["no"],) for r in bekleyen])
                    gonderilen = len(bekleyen)
                except urllib.error.HTTPError as e:
                    kayit_hatasi = f"Erişim kayıtları gönderilemedi (HTTP {e.code}). supabase/03 ve 04 SQL dosyaları çalıştırıldı mı?"
                    print("[Saha cihazı]", kayit_hatasi, e.read().decode(errors="ignore")[:300])
            # 2) Yerel kopyayı tamamen yenile
            db.execute("delete from profiller"); db.execute("delete from etiketler"); db.execute("delete from ogeler")
            db.executemany("insert into ogeler values (?, ?, ?, ?, ?, ?)",
                           [(o["owner_id"], o["kategori"], o.get("baslik"), o["deger"], o["gorunurluk"], o.get("sira", 0)) for o in ogeler])
            db.executemany(f"insert into profiller ({','.join(PROFIL_ALANLARI)}) values ({','.join('?' * len(PROFIL_ALANLARI))})",
                           [tuple(p.get(a) for a in PROFIL_ALANLARI) for p in profiller])
            db.executemany("insert or replace into etiketler (token_hash, participant_id) values (?, ?)",
                           [(e["token_hash"], e["participant_id"]) for e in etiketler])
            db.execute("insert or replace into meta values ('son_esitleme', ?)", (_simdi(),))
            db.commit()
        finally:
            db.close()
    return {"profil": len(profiller), "etiket": len(etiketler), "gonderilen_kayit": gonderilen,
            "kayit_hatasi": kayit_hatasi, "zaman": _simdi()}


def durum() -> dict:
    with _kilit:
        db = _baglanti()
        try:
            son = db.execute("select deger from meta where anahtar = 'son_esitleme'").fetchone()
            return {"ayarli": ayarli_mi(),
                    "son_esitleme": son["deger"] if son else None,
                    "profil_sayisi": db.execute("select count(*) from profiller").fetchone()[0],
                    "etiket_sayisi": db.execute("select count(*) from etiketler").fetchone()[0],
                    "bekleyen_kayit": db.execute("select count(*) from erisim where gonderildi = 0").fetchone()[0]}
        finally:
            db.close()


def pin_dogru(pin: str) -> bool:
    """Saha PIN'ini kontrol eder; 5 yanlış denemede 60 sn kilitlenir."""
    if time.time() < _yanlis_pin["kilit_bitis"]:
        raise PermissionError("Çok fazla yanlış PIN denemesi. 1 dakika sonra tekrar dene.")
    if SAHA_PIN and hmac.compare_digest(str(pin or ""), SAHA_PIN):
        _yanlis_pin["sayi"] = 0
        return True
    _yanlis_pin["sayi"] += 1
    if _yanlis_pin["sayi"] >= 5:
        _yanlis_pin.update(sayi=0, kilit_bitis=time.time() + 60)
    return False


def etiket_oku(kod: str) -> dict:
    """Etiket kodunu yerel kopyada arar; sonucu yerel erişim kaydına yazar."""
    h = hashlib.sha256(kod.encode("utf-8")).hexdigest()       # Supabase'deki etiket_hash() ile aynı
    with _kilit:
        db = _baglanti()
        try:
            e = db.execute("select participant_id from etiketler where token_hash = ?", (h,)).fetchone()
            p = db.execute("select * from profiller where id = ?", (e["participant_id"],)).fetchone() if e else None
            db.execute("insert into erisim (zaman, islem, participant_id, token_hash) values (?, ?, ?, ?)",
                       (_simdi(), "cevrimdisi_okundu" if p else "cevrimdisi_bulunamadi", p["id"] if p else None, h))
            og = [dict(r) for r in db.execute("select kategori, baslik, deger, gorunurluk from ogeler where owner_id = ? order by sira",
                                               (p["id"],)).fetchall()] if p else []
            son = db.execute("select deger from meta where anahtar = 'son_esitleme'").fetchone()
            db.commit()
        finally:
            db.close()
    if not p:
        return {"bulundu": False, "son_esitleme": son["deger"] if son else None}
    profil = {k: p[k] for k in ("full_name", "birth_year", "birth_date", "blood_type", "updated_at")}
    # 04 SQL öncesi veriler için: liste boşsa eski metin alanlarını göster
    if not og:
        og = [{"kategori": k, "baslik": None, "deger": p[a], "gorunurluk": "gorevli"}
              for k, a in (("alerji", "allergies"), ("ilac", "medications"), ("not", "health_notes")) if p[a]]
    return {"bulundu": True, "profil": profil, "ogeler": og, "son_esitleme": son["deger"] if son else None}


def _arka_plan_esitleme():
    while True:
        try:
            r = esitle()
            print(f"[Saha cihazı] Eşitlendi: {r['profil']} profil, {r['etiket']} etiket, {r['gonderilen_kayit']} kayıt gönderildi")
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            print(f"[Saha cihazı] Eşitleme yapılamadı (internet yok olabilir), yerel kopya kullanılmaya devam ediyor: {e}")
        except Exception as e:
            print(f"[Saha cihazı] Eşitleme hatası: {e}")
        time.sleep(max(1.0, ESITLE_DK) * 60)


def arka_plani_baslat():
    if ayarli_mi() and ESITLE_DK > 0:
        threading.Thread(target=_arka_plan_esitleme, daemon=True).start()
        print(f"[Saha cihazı] Otomatik eşitleme açık: her {ESITLE_DK:g} dakikada bir")
    elif not ayarli_mi():
        print("[Saha cihazı] Çevrimdışı veritabanı modu kapalı (.env ayarları eksik)")
