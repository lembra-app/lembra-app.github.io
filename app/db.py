"""SQLite: conexão por requisição e criação do esquema."""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path

DATA_DIR = Path(os.environ.get("LEMBRA_DATA", Path(__file__).resolve().parent.parent / "data"))
DB_PATH = DATA_DIR / "lembra.db"
MEDIA_DIR = DATA_DIR / "media"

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
