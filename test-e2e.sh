#!/usr/bin/env bash
# Testes de tela (Playwright) em WebKit (motor do Safari no iPad) e Chromium, com o Node de .node/.
# Os navegadores ficam em .playwright-browsers/ e o cache do npm em .node/: nada fora desta pasta.
# Uso:  bash test-e2e.sh                 (argumentos extras vão para o playwright, ex.: --project=chromium)
set -e
cd "$(dirname "$0")"

if [ ! -x .node/bin/node ]; then
  echo "Não achei o Node em .node/ (veja o test-js.sh para como baixar)."
  exit 1
fi
export PATH="$PWD/.node/bin:$PATH"
export npm_config_cache="$PWD/.node/npm-cache"
export npm_config_update_notifier=false
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.playwright-browsers"
export PLAYWRIGHT_SKIP_BROWSER_GC=1

echo "Node $(node --version)"
[ -d node_modules/@playwright/test ] || npm install --no-audit --no-fund
# baixa WebKit e Chromium só na primeira vez (ou quando a versão do Playwright mudar)
npx playwright install webkit chromium
echo "Gerando static/sw.js e static/version.js (npm run build)"
npm run build --silent
npx playwright test "$@"
