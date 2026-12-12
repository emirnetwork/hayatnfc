"""Pi üzerinde eşleştirme kalitesini test eder: python3 test_sorular.py"""
from server import cevapla, embedder
print("Embedding modeli:", "AÇIK" if embedder else "KAPALI (yalnızca TF-IDF)")
SORULAR = [
    "arkadaşım bayıldı", "arı soktu dudakları şişiyor", "telefon çekmiyor", "deprm oldu ne yapcam",
    "binamız çöktü", "kafamı çarptım başım dönüyor", "fıstığa alerjim var boğazım kapanıyor",
    "dedemin göğsü sıkışıyor", "sahilde boğulmak üzere biri var", "ocakta yağ alev aldı",
    "nefes almıyor", "şekerim düştü titriyorum", "sara krizi geçiriyor", "sınavım var stres",
    "bugün hava nasıl", "futbol maçı kaç kaç", "en sevdiğin film ne",
]
for s in SORULAR:
    r = cevapla(s)
    print(f"{s:45s} -> {r.get('id', 'ANLAŞILMADI'):14s} skor={r['skor']}")
print("\nAlakasız sorular eşleşiyorsa HY_ESIK değerini artırın, doğru sorular reddediliyorsa azaltın.")
