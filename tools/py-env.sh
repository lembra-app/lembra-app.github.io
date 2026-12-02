# Ambiente Python do backend, tudo dentro desta pasta (nada em ~/.local, ~/.cache ou Homebrew).
# Uso (de outro script, a partir da raiz do projeto):  source tools/py-env.sh
#  - uv (binário único) em .tools/uv
#  - Python 3.12 baixado pelo uv em .python/ ; cache do uv em .tools/uv-cache
#  - .venv criado com esse Python; dependências de requirements-dev.txt (inclui requirements.txt)
# Se .tools/uv não existir, explica como baixar (conferindo o SHA-256) e para.

PY_VERSION=3.12
export UV_PYTHON_INSTALL_DIR="$PWD/.python"
export UV_PYTHON_BIN_DIR="$PWD/.python/bin"
export UV_PYTHON_INSTALL_BIN=0
export UV_PYTHON_PREFERENCE=only-managed
export UV_CACHE_DIR="$PWD/.tools/uv-cache"
export UV_TOOL_DIR="$PWD/.tools/uv-tools"
export UV_TOOL_BIN_DIR="$PWD/.tools/uv-tools/bin"
export UV_NO_MODIFY_PATH=1
export UV_NO_CONFIG=1

if [ ! -x .tools/uv ]; then
  echo "Não achei o uv em .tools/. Baixe uv-aarch64-apple-darwin.tar.gz e o .sha256 da mesma versão em"
  echo "https://github.com/astral-sh/uv/releases, confira com 'shasum -a 256 -c' e extraia aqui:"
  echo "  mkdir -p .tools && tar -xzf uv-aarch64-apple-darwin.tar.gz -C .tools --strip-components=1"
  exit 1
fi

# .venv antigo (de outro Python) é recriado
if [ -x .venv/bin/python ] && ! .venv/bin/python -c "import sys; sys.exit(sys.version_info[:2] != (3, 12))" 2>/dev/null; then
  echo "Recriando .venv com Python $PY_VERSION"
  rm -rf .venv
fi
[ -x .venv/bin/python ] || .tools/uv venv --quiet --python "$PY_VERSION" .venv

# só reinstala as dependências quando algum requirements*.txt mudou
STAMP=.venv/.requirements.stamp
CUR=$(cat requirements.txt requirements-dev.txt | cksum)
if [ ! -f "$STAMP" ] || [ "$(cat "$STAMP")" != "$CUR" ]; then
  echo "Instalando dependências do Python..."
  .tools/uv pip install --quiet --python .venv/bin/python -r requirements-dev.txt
  echo "$CUR" > "$STAMP"
fi
source .venv/bin/activate
