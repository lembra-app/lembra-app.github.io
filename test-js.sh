#!/usr/bin/env bash
# Testes em JS (FSRS e "servidor local") com o Node que fica em .node/ (fora do git).
# Não instala nada fora desta pasta: o cache do npm também fica em .node/.
# Uso:  bash test-js.sh
set -e
cd "$(dirname "$0")"

if [ ! -x .node/bin/node ]; then
  echo "Não achei o Node em .node/. Baixe a versão LTS para Mac Apple Silicon (darwin-arm64) de"
  echo "https://nodejs.org/dist/, confira o SHA-256 com o SHASUMS256.txt da mesma versão e extraia aqui:"
  echo "  mkdir .node && tar -xzf node-vXX-darwin-arm64.tar.gz -C .node --strip-components=1"
  exit 1
fi

export PATH="$PWD/.node/bin:$PATH"
export npm_config_cache="$PWD/.node/npm-cache"
export npm_config_update_notifier=false

echo "Node $(node --version)"
# só instala as dependências de teste (fake-indexeddb) na primeira vez
[ -d node_modules ] || npm install --no-audit --no-fund
npm test
