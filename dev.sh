#!/usr/bin/env bash
# Servidor de desenvolvimento com recarga automática.
#  - mudou um .py em app/  -> o servidor reinicia sozinho
#  - mudou algo em static/ (ou o servidor reiniciou) -> a página abre de novo sozinha
# Uso:  bash dev.sh          só neste Mac:  http://localhost:8000
#       bash dev.sh --lan    também na sua rede (para testar no iPhone / mostrar para a usuária)
# Tudo fica dentro desta pasta: .tools/ (uv), .python/ (Python 3.12), .venv e data/.
set -e
cd "$(dirname "$0")"

HOST=127.0.0.1
for arg in "$@"; do
  [ "$arg" = "--lan" ] && HOST=0.0.0.0
done

# Python 3.12 e .venv, tudo dentro desta pasta (uv em .tools/, Python em .python/)
source tools/py-env.sh

echo "Abra http://localhost:8000"
if [ "$HOST" = "0.0.0.0" ]; then
  IP=$(ipconfig getifaddr en0 2>/dev/null || true)
  [ -n "$IP" ] && echo "Na rede (iPhone): http://$IP:8000"
  if [ "${LEMBRA_AUTH:-0}" != "1" ]; then
    echo "ATENCAO: o login está desligado; quem estiver na mesma rede consegue ver e apagar seus dados."
    echo "         Use --lan só em rede de confiança, e feche com Ctrl+C quando terminar."
  fi
fi
LEMBRA_DEV=1 exec uvicorn app.main:app --host "$HOST" --port 8000 --reload --reload-dir app
