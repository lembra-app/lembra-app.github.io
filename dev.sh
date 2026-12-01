#!/usr/bin/env bash
# Servidor de desenvolvimento com recarga automática.
#  - mudou um .py em app/  -> o servidor reinicia sozinho
#  - mudou algo em static/ (ou o servidor reiniciou) -> a página abre de novo sozinha
# Uso:  bash dev.sh      (Ctrl+C para parar)
# Tudo fica dentro desta pasta: .venv, data/ e o cache do pip desligado.
set -e
cd "$(dirname "$0")"
[ -d .venv ] || python3 -m venv .venv
source .venv/bin/activate
pip install -q --no-cache-dir -r requirements.txt
echo "Abra http://localhost:8000"
LEMBRA_DEV=1 exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --reload-dir app
