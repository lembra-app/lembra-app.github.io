#!/usr/bin/env bash
# Backup dos dados (banco + imagens) em backups/AAAA-MM-DD_HHMM/. Pode rodar com o servidor ligado.
# Guarda os 14 mais recentes. Para uma cópia de verdade, leve a pasta backups/ para outro lugar
# (pendrive, iCloud, Drive): backup só neste disco não protege se o Mac der problema.
set -e
cd "$(dirname "$0")"
DATA="${LEMBRA_DATA:-data}"
[ -f "$DATA/lembra.db" ] || { echo "Não achei $DATA/lembra.db"; exit 1; }
DEST="backups/$(date +%Y-%m-%d_%H%M%S)"
mkdir -p "$DEST"
# cópia consistente do banco, mesmo com o servidor escrevendo
python3 - "$DATA/lembra.db" "$DEST/lembra.db" <<'PY'
import sqlite3, sys
src = sqlite3.connect(sys.argv[1])
dst = sqlite3.connect(sys.argv[2])
src.backup(dst)
dst.close(); src.close()
PY
[ -d "$DATA/media" ] && cp -R "$DATA/media" "$DEST/media"
echo "Backup salvo em $DEST"
# mantém só os 14 mais recentes
ls -1dt backups/*/ 2>/dev/null | tail -n +15 | while read -r old; do rm -rf "$old"; done
