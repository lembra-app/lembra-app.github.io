"""SQLite: conexão por requisição, criação do esquema e migrações."""
from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path

DATA_DIR = Path(os.environ.get("LEMBRA_DATA", Path(__file__).resolve().parent.parent / "data"))
DB_PATH = DATA_DIR / "lembra.db"
MEDIA_DIR = DATA_DIR / "media"

# Esquema da versão 1. Bancos novos e antigos começam daqui; mudanças futuras entram em MIGRATIONS
# (nunca edite o SCHEMA: quem já tem banco não passaria pela mudança).
SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  pw_salt BLOB NOT NULL,
  pw_hash BLOB NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  new_per_day INTEGER NOT NULL DEFAULT 20,
  retention REAL NOT NULL DEFAULT 0.9
);
CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS decks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  front_t TEXT NOT NULL DEFAULT '',
  front_imgs TEXT NOT NULL DEFAULT '[]',
  back_t TEXT NOT NULL DEFAULT '',
  back_imgs TEXT NOT NULL DEFAULT '[]',
  state TEXT NOT NULL DEFAULT 'new',
  due INTEGER NOT NULL,
  last INTEGER NOT NULL DEFAULT 0,
  s REAL NOT NULL DEFAULT 0,
  d REAL NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cards_user ON cards(user_id, deck_id);
CREATE TABLE IF NOT EXISTS revlog (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  g INTEGER NOT NULL,
  prev TEXT NOT NULL,
  s REAL NOT NULL,
  elapsed REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_revlog_user_ts ON revlog(user_id, ts);
CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL
);
"""


def _m2_card_images(conn: sqlite3.Connection) -> None:
    """v2: liga cada card às imagens que usa, para limpar imagens órfãs sem ler todos os cards."""
    conn.execute(
        "CREATE TABLE IF NOT EXISTS card_images ("
        " card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,"
        " image_id TEXT NOT NULL,"
        " PRIMARY KEY (card_id, image_id))")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_card_images_img ON card_images(image_id)")
    for r in conn.execute("SELECT id, front_imgs, back_imgs FROM cards").fetchall():
        for url in json.loads(r["front_imgs"]) + json.loads(r["back_imgs"]):
            conn.execute("INSERT OR IGNORE INTO card_images (card_id, image_id) VALUES (?,?)",
                         (r["id"], url.rsplit("/", 1)[-1]))


def _m3_exam_mode(conn: sqlite3.Connection) -> None:
    """v3: retenção geral fica entre 80% e 95% (o 100% virou o Modo prova, por matéria) e
    as matérias ganham exam_mode (0/1) e exam_until ("AAAA-MM-DD" ou NULL)."""
    conn.execute("UPDATE settings SET retention=0.95 WHERE retention>0.95")
    conn.execute("UPDATE settings SET retention=0.8 WHERE retention<0.8")
    cols = {r[1] for r in conn.execute("PRAGMA table_info(subjects)")}
    if "exam_mode" not in cols:
        conn.execute("ALTER TABLE subjects ADD COLUMN exam_mode INTEGER NOT NULL DEFAULT 0")
    if "exam_until" not in cols:
        conn.execute("ALTER TABLE subjects ADD COLUMN exam_until TEXT NULL")


# MIGRATIONS[0] leva a versão 1 para a 2, MIGRATIONS[1] a 2 para a 3, e assim por diante.
# Cada uma precisa poder rodar de novo sem estragar nada (IF NOT EXISTS, INSERT OR IGNORE...).
MIGRATIONS = [_m2_card_images, _m3_exam_mode]


def schema_version(conn: sqlite3.Connection) -> int:
    return conn.execute("PRAGMA user_version").fetchone()[0]


def migrate(conn: sqlite3.Connection) -> None:
    """Aplica as migrações que faltam. Banco sem versão (criado antes das migrações) é a v1."""
    ver = schema_version(conn) or 1
    for target, fn in enumerate(MIGRATIONS[ver - 1:], start=ver + 1):
        fn(conn)
        conn.execute(f"PRAGMA user_version={target}")
        conn.commit()


def connect() -> sqlite3.Connection:
    # uma conexão por requisição, usada em sequência; o endpoint async de upload roda em outra thread
    conn = sqlite3.connect(DB_PATH, timeout=10, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    conn = connect()
    try:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.executescript(SCHEMA)
        conn.commit()
        migrate(conn)
    finally:
        conn.close()


def get_conn():
    """Dependência do FastAPI: abre a conexão e confirma/desfaz no fim."""
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
