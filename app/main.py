"""Lembra — API FastAPI + SQLite.

Rodar:  uvicorn app.main:app --reload
Variáveis de ambiente (todas opcionais):
  LEMBRA_AUTH             "1" liga o login (e-mail + senha). Desligado por padrão: modo teste,
                          em que todo acesso usa um único usuário local
  LEMBRA_DEV              "1" recarrega a página sozinha quando static/ ou o servidor mudam
  LEMBRA_DATA             pasta dos dados (padrão: ./data)
  LEMBRA_ALLOW_REGISTER   "0" fecha o cadastro de novas contas (padrão: "1")
  LEMBRA_COOKIE_SECURE    "1" marca o cookie como Secure (use atrás de HTTPS)
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
import uuid
from contextlib import closing
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Annotated, Optional

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, StringConstraints, model_validator

from . import db
from .scheduler import DAY, schedule

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
COOKIE = "lembra_session"
SESSION_MS = 90 * DAY
MAX_IMAGE_BYTES = 6 * 1024 * 1024
AUTH_REQUIRED = os.environ.get("LEMBRA_AUTH", "0") == "1"
DEV = os.environ.get("LEMBRA_DEV") == "1"
LOCAL_USER = {"id": "local-user", "email": "modo local"}
STARTED = str(time.time())
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

db.init_db()
app = FastAPI(title="Lembra", docs_url=None, redoc_url=None, openapi_url=None)


# ---------- utilidades ----------
def now_ms() -> int:
    return int(time.time() * 1000)


def new_id() -> str:
    return str(uuid.uuid4())


def sha(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def hash_pw(password: str, salt: bytes) -> bytes:
    # PBKDF2 existe em qualquer Python (o scrypt falta no Python do macOS)
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600_000, dklen=32)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Referrer-Policy", "same-origin")
    return resp


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    msg = "Dados inválidos."
    for err in exc.errors():
        text = err.get("msg", "")
        if text.startswith("Value error, "):
            msg = text[len("Value error, "):]
            break
    return JSONResponse({"detail": msg}, status_code=422)


# ---------- autenticação ----------
_fails: dict[tuple[str, str], list[float]] = {}


def _throttled(key: tuple[str, str]) -> bool:
    recent = [t for t in _fails.get(key, []) if time.time() - t < 600]
    _fails[key] = recent
    return len(recent) >= 8


def ensure_local_user(conn: sqlite3.Connection) -> None:
    """Cria (uma vez, na inicialização) o usuário local do modo teste, que não consegue fazer login."""
    conn.execute("INSERT OR IGNORE INTO users (id,email,pw_salt,pw_hash,created) VALUES (?,?,?,?,?)",
                 (LOCAL_USER["id"], LOCAL_USER["email"], b"\0" * 16, b"\0" * 32, now_ms()))
    conn.execute("INSERT OR IGNORE INTO settings (user_id) VALUES (?)", (LOCAL_USER["id"],))
    conn.commit()


with closing(db.connect()) as _conn:
    ensure_local_user(_conn)

LOCAL_TABLES = ("subjects", "decks", "cards", "revlog", "images")


def claim_local_data(conn: sqlite3.Connection, uid: str) -> None:
    """O primeiro cadastro real herda o que foi criado no modo teste (senão esses dados ficariam
    presos no usuário local, que não faz login)."""
    for table in LOCAL_TABLES:
        conn.execute(f"UPDATE {table} SET user_id=? WHERE user_id=?", (uid, LOCAL_USER["id"]))
    row = conn.execute("SELECT new_per_day, retention FROM settings WHERE user_id=?",
                       (LOCAL_USER["id"],)).fetchone()
    if row:
        conn.execute("UPDATE settings SET new_per_day=?, retention=? WHERE user_id=?",
                     (row["new_per_day"], row["retention"], uid))


def current_user(request: Request, conn: sqlite3.Connection = Depends(db.get_conn)) -> dict:
    if not AUTH_REQUIRED:
        return dict(LOCAL_USER)
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Faça login para continuar.")
    row = conn.execute(
        "SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id "
        "WHERE s.token_hash = ? AND s.created > ?",
        (sha(token), now_ms() - SESSION_MS),
    ).fetchone()
    if not row:
        raise HTTPException(401, "Sessão expirada. Entre de novo.")
    return {"id": row["id"], "email": row["email"]}


User = Annotated[dict, Depends(current_user)]
Conn = Annotated[sqlite3.Connection, Depends(db.get_conn)]


def start_session(request: Request, resp: Response, conn: sqlite3.Connection, user_id: str) -> None:
    token = secrets.token_urlsafe(32)
    conn.execute("INSERT INTO sessions (token_hash, user_id, created) VALUES (?,?,?)",
                 (sha(token), user_id, now_ms()))
    conn.commit()
    secure = os.environ.get("LEMBRA_COOKIE_SECURE") == "1" or request.url.scheme == "https"
    resp.set_cookie(COOKIE, token, max_age=SESSION_MS // 1000, httponly=True,
                    samesite="lax", secure=secure, path="/")


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


@app.post("/api/register")
def register(body: Credentials, request: Request, resp: Response, conn: Conn):
    # no modo teste não há login: um cadastro aqui herdaria os dados locais (ex.: alguém na rede com --lan)
    if not AUTH_REQUIRED:
        raise HTTPException(403, "O cadastro só funciona com o login ligado (LEMBRA_AUTH=1).")
    if os.environ.get("LEMBRA_ALLOW_REGISTER", "1") == "0":
        raise HTTPException(403, "O cadastro está fechado.")
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "E-mail inválido.")
    if len(body.password) < 8:
        raise HTTPException(422, "A senha precisa ter pelo menos 8 caracteres.")
    salt = secrets.token_bytes(16)
    uid = new_id()
    first_real_user = conn.execute(
        "SELECT COUNT(*) FROM users WHERE id<>?", (LOCAL_USER["id"],)).fetchone()[0] == 0
    try:
        conn.execute("INSERT INTO users (id,email,pw_salt,pw_hash,created) VALUES (?,?,?,?,?)",
                     (uid, email, salt, hash_pw(body.password, salt), now_ms()))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Já existe uma conta com esse e-mail.")
    conn.execute("INSERT INTO settings (user_id) VALUES (?)", (uid,))
    if first_real_user:
        claim_local_data(conn, uid)
    conn.commit()
    start_session(request, resp, conn, uid)
    return {"email": email}


@app.post("/api/login")
def login(body: Credentials, request: Request, resp: Response, conn: Conn):
    email = body.email.strip().lower()
    key = (request.client.host if request.client else "?", email)
    if _throttled(key):
        raise HTTPException(429, "Muitas tentativas. Aguarde alguns minutos.")
    row = conn.execute("SELECT id, pw_salt, pw_hash FROM users WHERE email=?", (email,)).fetchone()
    # calcula o hash mesmo se o e-mail não existir, para não revelar quais contas existem
    salt = row["pw_salt"] if row else b"\0" * 16
    ok = hmac.compare_digest(hash_pw(body.password, salt), row["pw_hash"] if row else b"\0" * 32)
    if not row or not ok:
        _fails.setdefault(key, []).append(time.time())
        raise HTTPException(401, "E-mail ou senha incorretos.")
    _fails.pop(key, None)
    start_session(request, resp, conn, row["id"])
    return {"email": email}


@app.post("/api/logout", status_code=204)
def logout(request: Request, resp: Response, conn: Conn):
    token = request.cookies.get(COOKIE)
    if token:
        conn.execute("DELETE FROM sessions WHERE token_hash=?", (sha(token),))
        conn.commit()
    resp.delete_cookie(COOKIE, path="/")


@app.get("/api/me")
def me(user: User):
    return {"email": user["email"], "auth": AUTH_REQUIRED}


# ---------- modelos ----------
ImgUrl = Annotated[str, StringConstraints(pattern=r"^/media/[0-9a-f\-]{36}$")]


class Side(BaseModel):
    t: str = Field("", max_length=5000)
    imgs: list[ImgUrl] = Field(default_factory=list, max_length=6)


class CardIn(BaseModel):
    deckId: str
    front: Side
    back: Side

    @model_validator(mode="after")
    def _not_empty(self):
        if not self.front.t.strip() and not self.front.imgs:
            raise ValueError("A frente precisa de texto ou imagem.")
        if not self.back.t.strip() and not self.back.imgs:
            raise ValueError("O verso precisa de texto ou imagem.")
        return self


class SubjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$", default="#4c5fd5")
    # Modo prova: ao editar, campos que não vierem continuam como estão
    examMode: Optional[bool] = None
    examUntil: Optional[str] = None

    @model_validator(mode="after")
    def _exam_date(self):
        if self.examUntil is not None:
            try:
                d = date.fromisoformat(self.examUntil)
            except ValueError:
                raise ValueError("Data da prova inválida.")
            self.examUntil = d.isoformat()
            if self.examMode and d < date.today():
                raise ValueError("A data da prova já passou.")
        return self


class DeckIn(BaseModel):
    subjectId: str
    name: str = Field(min_length=1, max_length=60)


class DeckRename(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class SettingsIn(BaseModel):
    newPerDay: int = Field(ge=0, le=100_000)  # quantos quiser; o teto só evita números absurdos
    retention: float = Field(ge=0.8, le=0.95)  # perto da prova, use o Modo prova da matéria


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=4)


# ---------- linhas -> JSON ----------
def card_out(r: sqlite3.Row) -> dict:
    return {
        "id": r["id"], "deckId": r["deck_id"],
        "front": {"t": r["front_t"], "imgs": json.loads(r["front_imgs"])},
        "back": {"t": r["back_t"], "imgs": json.loads(r["back_imgs"])},
        "state": r["state"], "due": r["due"], "last": r["last"], "s": r["s"], "d": r["d"],
        "reps": r["reps"], "lapses": r["lapses"], "created": r["created"],
    }


def deck_out(r: sqlite3.Row) -> dict:
    return {"id": r["id"], "subjectId": r["subject_id"], "name": r["name"], "created": r["created"]}


def settings_out(r: sqlite3.Row | None) -> dict:
    return {"newPerDay": r["new_per_day"] if r else 20, "retention": r["retention"] if r else 0.9}


def get_settings(conn: sqlite3.Connection, user_id: str) -> dict:
    return settings_out(conn.execute("SELECT * FROM settings WHERE user_id=?", (user_id,)).fetchone())


# ---------- modo prova ----------
EXAM_RETENTION = 1.0


def today() -> str:
    """Hoje na data local do servidor, "AAAA-MM-DD"."""
    return date.today().isoformat()


def exam_active(exam_mode, exam_until) -> bool:
    """Ligado e (sem data ou hoje <= data da prova). Depois do dia da prova deixa de valer sozinho."""
    return bool(exam_mode) and (exam_until is None or today() <= exam_until)


def subject_out(r: sqlite3.Row) -> dict:
    return {"id": r["id"], "name": r["name"], "color": r["color"], "created": r["created"],
            "examMode": bool(r["exam_mode"]), "examUntil": r["exam_until"],
            "examActive": exam_active(r["exam_mode"], r["exam_until"])}


def expire_exams(conn: sqlite3.Connection, user_id: str) -> None:
    """Desliga (no banco) o modo prova das matérias cuja data já passou, para a tela refletir."""
    conn.execute("UPDATE subjects SET exam_mode=0 WHERE user_id=? AND exam_mode=1 "
                 "AND exam_until IS NOT NULL AND exam_until<?", (user_id, today()))


def card_in_exam(conn: sqlite3.Connection, user_id: str, card: dict) -> bool:
    r = conn.execute("SELECT s.exam_mode, s.exam_until FROM decks d JOIN subjects s ON s.id=d.subject_id "
                     "WHERE d.id=? AND d.user_id=?", (card["deckId"], user_id)).fetchone()
    return bool(r) and exam_active(r["exam_mode"], r["exam_until"])


def effective_retention(conn: sqlite3.Connection, user_id: str, card: dict) -> float:
    """Retenção usada para agendar/prever este card: 100% se a matéria está no Modo prova,
    senão a retenção geral do usuário. Todo agendamento passa por aqui."""
    if card_in_exam(conn, user_id, card):
        return EXAM_RETENTION
    return get_settings(conn, user_id)["retention"]


def end_of_today_ms() -> int:
    """Último milissegundo de hoje, na data local do servidor (a mesma régua do exam_active)."""
    tomorrow = datetime.combine(date.today() + timedelta(days=1), datetime.min.time())
    return int(tomorrow.timestamp() * 1000) - 1


def pull_forward_for_exam(conn: sqlite3.Connection, user_id: str, subject_id: str) -> int:
    """Ao LIGAR o Modo prova, traz para agora os cards em revisão da matéria marcados para depois
    de hoje, para entrarem na fila de hoje. Só mexe no due: estabilidade, dificuldade, reps e
    revlog ficam como estão; cards novos e em aprendizado não mudam. Devolve quantos cards mudaram."""
    cur = conn.execute(
        "UPDATE cards SET due=? WHERE user_id=? AND state='review' AND due>? "
        "AND deck_id IN (SELECT d.id FROM decks d JOIN subjects s ON s.id=d.subject_id "
        "                WHERE s.id=? AND s.user_id=? AND d.user_id=?)",
        (now_ms(), user_id, end_of_today_ms(), subject_id, user_id, user_id))
    return cur.rowcount


def plan(conn: sqlite3.Connection, user_id: str, card: dict, g: int, now: int) -> dict:
    """Card reagendado após a nota g. O FSRS atualiza estabilidade e dificuldade como sempre;
    no Modo prova a próxima data fica em no máximo 1 dia (com 100% o FSRS ainda separaria
    Difícil/Bom/Fácil em 1/2/3 dias), para todo card voltar todo dia."""
    n = schedule(card, g, now, effective_retention(conn, user_id, card))
    if card_in_exam(conn, user_id, card):
        n["due"] = min(n["due"], now + DAY)
    return n


def own_card(conn: sqlite3.Connection, user_id: str, cid: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM cards WHERE id=? AND user_id=?", (cid, user_id)).fetchone()
    if not row:
        raise HTTPException(404, "Card não encontrado.")
    return row


def own_deck(conn: sqlite3.Connection, user_id: str, did: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM decks WHERE id=? AND user_id=?", (did, user_id)).fetchone()
    if not row:
        raise HTTPException(404, "Baralho não encontrado.")
    return row


def own_subject(conn: sqlite3.Connection, user_id: str, sid: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM subjects WHERE id=? AND user_id=?", (sid, user_id)).fetchone()
    if not row:
        raise HTTPException(404, "Matéria não encontrada.")
    return row


def image_ids(*sides: list[str]) -> set[str]:
    return {url.rsplit("/", 1)[-1] for imgs in sides for url in imgs}


def check_images(conn: sqlite3.Connection, user_id: str, ids: set[str]) -> None:
    """Um card só pode usar imagens que o próprio usuário enviou."""
    for iid in ids:
        if not conn.execute("SELECT 1 FROM images WHERE id=? AND user_id=?", (iid, user_id)).fetchone():
            raise HTTPException(422, "Imagem não encontrada. Envie de novo.")


def link_images(conn: sqlite3.Connection, card_id: str, ids: set[str]) -> None:
    conn.execute("DELETE FROM card_images WHERE card_id=?", (card_id,))
    for iid in ids:
        conn.execute("INSERT INTO card_images (card_id, image_id) VALUES (?,?)", (card_id, iid))


def gc_images(conn: sqlite3.Connection, user_id: str) -> None:
    """Apaga imagens que nenhum card usa mais (com 1h de folga para uploads em edição)."""
    cutoff = now_ms() - 3600_000
    orphans = conn.execute(
        "SELECT id FROM images WHERE user_id=? AND created<? "
        "AND id NOT IN (SELECT image_id FROM card_images)", (user_id, cutoff)).fetchall()
    for r in orphans:
        conn.execute("DELETE FROM images WHERE id=?", (r["id"],))
        (db.MEDIA_DIR / f"{r['id']}.jpg").unlink(missing_ok=True)
    conn.commit()


# ---------- dados ----------
@app.get("/api/state")
def state(user: User, conn: Conn):
    uid = user["id"]
    since = now_ms() - 48 * 3600_000
    expire_exams(conn, uid)
    return {
        "email": user["email"],
        "auth": AUTH_REQUIRED,
        "subjects": [subject_out(r) for r in conn.execute("SELECT * FROM subjects WHERE user_id=?", (uid,))],
        "decks": [deck_out(r) for r in conn.execute("SELECT * FROM decks WHERE user_id=?", (uid,))],
        "cards": [card_out(r) for r in conn.execute("SELECT * FROM cards WHERE user_id=?", (uid,))],
        "revlog": [{"cardId": r["card_id"], "deckId": r["deck_id"], "ts": r["ts"], "g": r["g"], "prev": r["prev"]}
                   for r in conn.execute("SELECT * FROM revlog WHERE user_id=? AND ts>=?", (uid, since))],
        "settings": get_settings(conn, uid),
    }


@app.put("/api/settings")
def put_settings(body: SettingsIn, user: User, conn: Conn):
    conn.execute(
        "INSERT INTO settings (user_id,new_per_day,retention) VALUES (?,?,?) "
        "ON CONFLICT(user_id) DO UPDATE SET new_per_day=excluded.new_per_day, retention=excluded.retention",
        (user["id"], body.newPerDay, body.retention))
    conn.commit()
    return get_settings(conn, user["id"])


# matérias
@app.post("/api/subjects")
def create_subject(body: SubjectIn, user: User, conn: Conn):
    sid, created = new_id(), now_ms()
    conn.execute("INSERT INTO subjects (id,user_id,name,color,created,exam_mode,exam_until) VALUES (?,?,?,?,?,?,?)",
                 (sid, user["id"], body.name.strip(), body.color, created, int(bool(body.examMode)), body.examUntil))
    pulled = pull_forward_for_exam(conn, user["id"], sid) if exam_active(body.examMode, body.examUntil) else 0
    conn.commit()
    return {**subject_out(own_subject(conn, user["id"], sid)), "pulledForward": pulled}


@app.put("/api/subjects/{sid}")
def update_subject(sid: str, body: SubjectIn, user: User, conn: Conn):
    row = own_subject(conn, user["id"], sid)
    sent = body.model_fields_set
    mode = int(body.examMode) if "examMode" in sent and body.examMode is not None else row["exam_mode"]
    until = body.examUntil if "examUntil" in sent else row["exam_until"]
    if mode and until is not None and until < today():
        raise HTTPException(422, "A data da prova já passou.")
    was_active = exam_active(row["exam_mode"], row["exam_until"])
    conn.execute("UPDATE subjects SET name=?, color=?, exam_mode=?, exam_until=? WHERE id=?",
                 (body.name.strip(), body.color, mode, until, sid))
    # só ao passar de inativo para ativo; renomear ou mudar a data com o modo já ativo não antecipa de novo
    pulled = pull_forward_for_exam(conn, user["id"], sid) if exam_active(mode, until) and not was_active else 0
    conn.commit()
    return {**subject_out(own_subject(conn, user["id"], sid)), "pulledForward": pulled}


@app.delete("/api/subjects/{sid}", status_code=204)
def delete_subject(sid: str, user: User, conn: Conn):
    own_subject(conn, user["id"], sid)
    conn.execute("DELETE FROM subjects WHERE id=?", (sid,))
    conn.commit()
    gc_images(conn, user["id"])


# baralhos
@app.post("/api/decks")
def create_deck(body: DeckIn, user: User, conn: Conn):
    own_subject(conn, user["id"], body.subjectId)
    did, created = new_id(), now_ms()
    conn.execute("INSERT INTO decks (id,user_id,subject_id,name,created) VALUES (?,?,?,?,?)",
                 (did, user["id"], body.subjectId, body.name.strip(), created))
    conn.commit()
    return {"id": did, "subjectId": body.subjectId, "name": body.name.strip(), "created": created}


@app.put("/api/decks/{did}")
def rename_deck(did: str, body: DeckRename, user: User, conn: Conn):
    row = own_deck(conn, user["id"], did)
    conn.execute("UPDATE decks SET name=? WHERE id=?", (body.name.strip(), did))
    conn.commit()
    return {"id": did, "subjectId": row["subject_id"], "name": body.name.strip(), "created": row["created"]}


@app.delete("/api/decks/{did}", status_code=204)
def delete_deck(did: str, user: User, conn: Conn):
    own_deck(conn, user["id"], did)
    conn.execute("DELETE FROM decks WHERE id=?", (did,))
    conn.commit()
    gc_images(conn, user["id"])


# cards
@app.post("/api/cards")
def create_card(body: CardIn, user: User, conn: Conn):
    own_deck(conn, user["id"], body.deckId)
    ids = image_ids(body.front.imgs, body.back.imgs)
    check_images(conn, user["id"], ids)
    cid, now = new_id(), now_ms()
    conn.execute(
        "INSERT INTO cards (id,user_id,deck_id,front_t,front_imgs,back_t,back_imgs,state,due,last,s,d,reps,lapses,created) "
        "VALUES (?,?,?,?,?,?,?,'new',?,0,0,0,0,0,?)",
        (cid, user["id"], body.deckId, body.front.t.strip(), json.dumps(body.front.imgs),
         body.back.t.strip(), json.dumps(body.back.imgs), now, now))
    link_images(conn, cid, ids)
    conn.commit()
    return card_out(own_card(conn, user["id"], cid))


@app.put("/api/cards/{cid}")
def update_card(cid: str, body: CardIn, user: User, conn: Conn):
    own_card(conn, user["id"], cid)
    own_deck(conn, user["id"], body.deckId)
    ids = image_ids(body.front.imgs, body.back.imgs)
    check_images(conn, user["id"], ids)
    conn.execute(
        "UPDATE cards SET deck_id=?, front_t=?, front_imgs=?, back_t=?, back_imgs=? WHERE id=?",
        (body.deckId, body.front.t.strip(), json.dumps(body.front.imgs),
         body.back.t.strip(), json.dumps(body.back.imgs), cid))
    # mover o card de baralho leva o histórico junto (a contagem de "novos de hoje" é por baralho)
    conn.execute("UPDATE revlog SET deck_id=? WHERE card_id=?", (body.deckId, cid))
    link_images(conn, cid, ids)
    conn.commit()
    gc_images(conn, user["id"])
    return card_out(own_card(conn, user["id"], cid))


@app.delete("/api/cards/{cid}", status_code=204)
def delete_card(cid: str, user: User, conn: Conn):
    own_card(conn, user["id"], cid)
    conn.execute("DELETE FROM cards WHERE id=?", (cid,))
    conn.commit()
    gc_images(conn, user["id"])


@app.get("/api/cards/{cid}/preview")
def preview(cid: str, user: User, conn: Conn):
    card = card_out(own_card(conn, user["id"], cid))
    now = now_ms()
    # quanto falta (ms) para a próxima revisão em cada nota, para os botões
    return {g: plan(conn, user["id"], card, g, now)["due"] - now for g in (1, 2, 3, 4)}


@app.post("/api/cards/{cid}/review")
def review(cid: str, body: ReviewIn, user: User, conn: Conn):
    card = card_out(own_card(conn, user["id"], cid))
    now = now_ms()
    n = plan(conn, user["id"], card, body.rating, now)
    conn.execute(
        "UPDATE cards SET state=?, due=?, last=?, s=?, d=?, reps=?, lapses=? WHERE id=?",
        (n["state"], n["due"], n["last"], n["s"], n["d"], n["reps"], n["lapses"], cid))
    elapsed = (now - card["last"]) / DAY if card["last"] else 0
    conn.execute(
        "INSERT INTO revlog (id,user_id,card_id,deck_id,ts,g,prev,s,elapsed) VALUES (?,?,?,?,?,?,?,?,?)",
        (new_id(), user["id"], cid, card["deckId"], now, body.rating, card["state"], card["s"], elapsed))
    conn.commit()
    return {"card": n, "log": {"cardId": cid, "deckId": card["deckId"], "ts": now,
                               "g": body.rating, "prev": card["state"]}}


# ---------- imagens ----------
@app.post("/api/images")
async def upload_image(request: Request, user: User, conn: Conn):
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Imagem grande demais.")
    data = await request.body()
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Imagem grande demais.")
    if not data.startswith(b"\xff\xd8\xff"):
        raise HTTPException(415, "Envie a imagem em JPEG.")
    iid = await run_in_threadpool(_save_image, conn, user["id"], data)
    return {"url": f"/media/{iid}"}


def _save_image(conn: sqlite3.Connection, user_id: str, data: bytes) -> str:
    """Grava no disco e no banco fora do loop assíncrono, para um upload não travar as outras telas."""
    iid = new_id()
    (db.MEDIA_DIR / f"{iid}.jpg").write_bytes(data)
    conn.execute("INSERT INTO images (id,user_id,created) VALUES (?,?,?)", (iid, user_id, now_ms()))
    conn.commit()
    return iid


@app.get("/media/{iid}")
def get_image(iid: str, user: User, conn: Conn):
    if not UUID_RE.match(iid):
        raise HTTPException(404, "Imagem não encontrada.")
    row = conn.execute("SELECT id FROM images WHERE id=? AND user_id=?", (iid, user["id"])).fetchone()
    path = db.MEDIA_DIR / f"{iid}.jpg"
    if not row or not path.exists():
        raise HTTPException(404, "Imagem não encontrada.")
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


# ---------- front-end ----------
# A pasta static/ é um site estático puro: o index.html é servido exatamente como está (a mesma
# coisa que a hospedagem estática fará). Em desenvolvimento, só se acrescenta um <script src> para
# /__dev/dev.js: marca LEMBRA_DEV (o service worker fica desligado) e recarrega a página quando algo
# muda. É um arquivo, não um script inline, para respeitar o CSP do index.html (script-src 'self').
DEV_TAG = '<script src="/__dev/dev.js"></script>'
DEV_JS = """window.LEMBRA_DEV=true;
(()=>{let cur=null;
async function tick(){try{const r=await fetch('/__dev/version',{cache:'no-store'});const j=await r.json();
if(cur===null)cur=j.v;else if(j.v!==cur)location.reload();}catch(e){}}
setInterval(tick,1000);tick();})();
"""


def _static_mtime() -> int:
    return max((p.stat().st_mtime_ns for p in STATIC_DIR.rglob("*") if p.is_file()), default=0)


def _static_version() -> str:
    return f"{STARTED}:{_static_mtime()}"


class NoCacheStatic(StaticFiles):
    """Sempre revalida (ETag): sem reescrever links com ?v=, o navegador não mistura HTML novo com JS velho."""

    async def get_response(self, path, scope):
        r = await super().get_response(path, scope)
        r.headers["Cache-Control"] = "no-cache"
        return r


if DEV:
    @app.get("/__dev/version", include_in_schema=False)
    def dev_version():
        return JSONResponse({"v": _static_version()}, headers={"Cache-Control": "no-store"})

    @app.get("/__dev/dev.js", include_in_schema=False)
    def dev_js():
        return Response(DEV_JS, media_type="text/javascript", headers={"Cache-Control": "no-store"})


@app.get("/", include_in_schema=False)
def index():
    html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
    if DEV:  # só em desenvolvimento
        html = html.replace("</head>", DEV_TAG + "\n</head>")
    return HTMLResponse(html, headers={"Cache-Control": "no-store" if DEV else "no-cache"})


app.mount("/", NoCacheStatic(directory=STATIC_DIR), name="static")
