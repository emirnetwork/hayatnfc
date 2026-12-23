"""Bakanlık PDF'inden metni AYNEN bilgi_tabani.json içine aktarır (yazılı izin alındıktan sonra).

eslesme.json örneği (sayfa: PDF'teki sıra, 1'den başlar; bas ve son metnin ilk ve son sözleri):
  {"nefes_yok": {"sayfa": [66, 68], "yer": "s. 64–66", "bas": "Göğüs basısı", "son": "devam edilir."}}
"""
import argparse, html, json, re, sys
from pathlib import Path

KB = Path(__file__).resolve().parent.parent / "site" / "bilgi_tabani.json"

def parca(sayfalar, e):
    ilk, son = e["sayfa"]
    metin = "\n".join(sayfalar[ilk - 1:son])
    i = metin.find(e["bas"])
    j = metin.find(e["son"], i)
    if i < 0 or j < 0:
        raise ValueError("bas/son metni bu sayfalarda bulunamadı")
    metin = metin[i:j + len(e["son"])]
    # Yalnızca satır sonları birleştirilir; sözcüklere dokunulmaz. Madde işaretleri yeni satır başlatır.
    bloklar = re.split(r"\n(?=\s*(?:[•●▪✓-]|\d+[.)])\s)|\n\s*\n", metin)
    return [html.escape(re.sub(r"\s+", " ", b).strip()) for b in bloklar if b.strip()]

def main():
    a = argparse.ArgumentParser()
    a.add_argument("pdf"); a.add_argument("eslesme")
    a.add_argument("--ad", required=True); a.add_argument("--url", required=True)
    a.add_argument("--izin", required=True, help="Bakanlık izin yazısının tarihi ve sayısı")
    a = a.parse_args()
    from pypdf import PdfReader
    sayfalar = [s.extract_text() or "" for s in PdfReader(a.pdf).pages]
    ham = KB.read_bytes().decode("utf-8")
    veri = json.loads(ham)
    kayit = {k["id"]: k for k in veri["kayitlar"]}
    hata = False
    for kid, e in json.loads(Path(a.eslesme).read_text(encoding="utf-8")).items():
        try:
            k = kayit[kid]
            k["resmi_metin"] = parca(sayfalar, e)
            k["kaynak"] = {"durum": "bakanlik", "ad": a.ad, "yer": e["yer"], "url": a.url, "izin": a.izin}
            print(f"\n[{kid}]", *k["resmi_metin"], sep="\n  ")
        except (KeyError, ValueError) as h:
            hata = True
            print(f"HATA [{kid}]: {h}", file=sys.stderr)
    if hata:
        sys.exit("Hiçbir şey yazılmadı.")
    cikti = json.dumps(veri, ensure_ascii=False, indent=2)
    KB.write_bytes((cikti.replace("\n", "\r\n") if "\r\n" in ham else cikti).encode("utf-8"))
    print("\nYazıldı. Metni kitapla karşılaştırın.")

if __name__ == "__main__":
    main()
