#!/usr/bin/env bash
# =====================================================================
# Hayat Yanımda — sunucuyu KALICI hale getirir (Ubuntu: VM, AWS EC2, Raspberry Pi)
#
#   bash servis_kur.sh            → sunucu bilgisayar açılınca kendiliğinden başlar,
#                                   çökerse yeniden başlar (terminal açık kalmak zorunda değil)
#   bash servis_kur.sh --https    → ek olarak Caddy kurar ve sunucuya ücretsiz, kalıcı bir
#                                   https adresi verir: https://<IP-tireli>.sslip.io
#                                   (bulut sunucu için; 80 ve 443 portları açık olmalı)
#
# Önce bir kez:  bash kur.sh   (sanal ortam + model)   ve   .env dosyası hazır olmalı.
# =====================================================================
set -e
cd "$(dirname "$0")"
DIZIN="$(pwd)"
KULLANICI="$(whoami)"

[ -x venv/bin/uvicorn ] || { echo "Önce 'bash kur.sh' çalıştırın (venv bulunamadı)."; exit 1; }
[ -f .env ] || echo "UYARI: .env dosyası yok; Gemini ve çevrimdışı veritabanı modu kapalı çalışır."
chmod 600 .env 2>/dev/null || true

HOST="0.0.0.0"
[ "$1" = "--https" ] && HOST="127.0.0.1"   # https modunda dışarıya yalnızca Caddy açılır

echo "==> systemd servisi kuruluyor: hayat-yanimda"
sudo tee /etc/systemd/system/hayat-yanimda.service >/dev/null <<EOF
[Unit]
Description=Hayat Yanimda asistan sunucusu
After=network-online.target
Wants=network-online.target

[Service]
User=$KULLANICI
WorkingDirectory=$DIZIN
Environment=HF_HUB_OFFLINE=1
ExecStart=$DIZIN/venv/bin/uvicorn server:app --host $HOST --port 8000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now hayat-yanimda
sleep 3
sudo systemctl --no-pager --lines=5 status hayat-yanimda || true

if [ "$1" = "--https" ]; then
  echo "==> Caddy (otomatik https) kuruluyor"
  sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt update && sudo apt install -y caddy

  IP="$(curl -s https://checkip.amazonaws.com | tr -d '[:space:]')"
  [ -n "$IP" ] || { echo "Genel IP adresi bulunamadı."; exit 1; }
  ALAN="$(echo "$IP" | tr '.' '-').sslip.io"
  sudo tee /etc/caddy/Caddyfile >/dev/null <<EOF
$ALAN {
    reverse_proxy 127.0.0.1:8000
}
EOF
  sudo systemctl restart caddy
  if command -v ufw >/dev/null && sudo ufw status | grep -q "Status: active"; then
    sudo ufw allow 80/tcp; sudo ufw allow 443/tcp
  fi
  echo ""
  echo "Kalıcı adres: https://$ALAN"
  echo "Sertifika ilk açılışta birkaç saniyede alınır. Test:  curl https://$ALAN/api/saglik"
  echo "İsterseniz ../site/index.html içinde window.HY_API = 'https://$ALAN' yazarak siteyi bu sunucuya bağlayın"
  echo "(varsayılan: canlı site Supabase Edge Function'ı kullanır)."
else
  echo ""
  echo "Tamam. Sunucu artık bilgisayar açılınca kendiliğinden başlar."
  echo "Durum: sudo systemctl status hayat-yanimda   ·   Log: sudo journalctl -u hayat-yanimda -f"
  echo "Kod veya .env değişince:  sudo systemctl restart hayat-yanimda"
fi
