"""Eşleştirme kalitesini test eder: python3 test_sorular.py   (sorular: test_sorular.json)
Aynı soruları tarayıcı motorunda denemek için: node test_tarayici.js"""
import json, sys
from pathlib import Path
from server import cevapla, embedder

print("Embedding modeli:", "AÇIK" if embedder else "KAPALI (yalnızca TF-IDF)")
sorular = json.loads((Path(__file__).parent / "test_sorular.json").read_text(encoding="utf-8"))
toplam = hatali = 0
for beklenen, liste in sorular.items():
    for s in liste:
        r = cevapla(s)
        gelen = r.get("id", "ANLASILMADI")
        dogru = gelen != "nefes_yok" if beklenen == "NEFES_YOK_DEGIL" else gelen == beklenen
        toplam += 1
        if not dogru:
            hatali += 1
            print(f"YANLIŞ  {s:45s} beklenen={beklenen}  gelen={gelen}  skor={r['skor']}")
print(f"{toplam - hatali}/{toplam} doğru")
sys.exit(1 if hatali else 0)
