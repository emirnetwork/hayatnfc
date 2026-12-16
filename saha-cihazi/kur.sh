#!/usr/bin/env bash
# Hayat Yanımda — tek komutla kurulum (Ubuntu Server / Raspberry Pi OS)
# Kullanım:  bash kur.sh      (internet bağlantısı gerekir, bir kez çalıştırılır)
set -e
cd "$(dirname "$0")"
echo "==> Sistem paketleri kuruluyor"
sudo apt update
sudo apt install -y python3-venv python3-pip
echo "==> Python sanal ortamı oluşturuluyor"
python3 -m venv venv
. venv/bin/activate
pip install --upgrade pip
if [ "$(uname -m)" = "x86_64" ]; then
  echo "==> x86_64 (VirtualBox/PC): torch yalnızca CPU sürümüyle kuruluyor (GPU sürümü ~2 GB fazla yer kaplar)"
  pip install torch --index-url https://download.pytorch.org/whl/cpu
fi
echo "==> Python paketleri kuruluyor"
pip install -r requirements.txt
echo "==> Yapay zekâ modeli indiriliyor ve test ediliyor (ilk seferde ~470 MB)"
python3 test_sorular.py
if command -v ufw >/dev/null && sudo ufw status | grep -q "Status: active"; then
  sudo ufw allow 8000/tcp
fi
echo ""
echo "Kurulum tamam. Sunucuyu başlatmak için:  bash calistir.sh"
