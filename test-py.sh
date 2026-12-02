#!/usr/bin/env bash
# Testes do backend Python (pytest) com o Python 3.12 do .venv. Não instala nada fora desta pasta.
# Uso:  bash test-py.sh   (argumentos extras vão para o pytest)
set -e
cd "$(dirname "$0")"
source tools/py-env.sh
python -m pytest -q "$@"
