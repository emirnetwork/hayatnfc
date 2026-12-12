#!/usr/bin/env bash
# Hayat Yanımda sunucusunu başlatır (internet gerekmez)
cd "$(dirname "$0")"
. venv/bin/activate
export HF_HUB_OFFLINE=1
echo "Sunucu açılıyor. Tarayıcıdan:  http://$(hostname -I | awk '{print $1}'):8000/?asistan=1"
exec uvicorn server:app --host 0.0.0.0 --port 8000
