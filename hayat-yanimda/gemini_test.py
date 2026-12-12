"""Gemini + RAG bağlantısını test eder:  python3 gemini_test.py"""
import time
from server import hibrit_cevap, gemini_model_sec, GEMINI_KEY
print("Gemini anahtarı:", "VAR" if GEMINI_KEY else "YOK (.env dosyasını kontrol edin)")
print("Seçilen model:", gemini_model_sec() or "seçilemedi (internet veya anahtar sorunu)")
for soru in ["arkadaşım merdivenden düştü ve bayıldı", "fıstık yedim boğazım kaşınıyor", "nefes almıyor", "bugün hava nasıl"]:
    t = time.time(); r = hibrit_cevap(soru)
    print("\n>>", soru)
    print(f"   süre: {time.time()-t:.1f} sn | mod:", r.get("mod"), "| yöntem:", r.get("yontem"), "| kaynak:", r.get("kaynaklar", r.get("id")))
    print("  ", r.get("baslik", r.get("mesaj", "")))
    for a in r.get("adimlar", []):
        print("   -", a)
