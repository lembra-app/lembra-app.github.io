import os
import sqlite3
import tempfile
import uuid

_tmp = tempfile.mkdtemp(prefix="lembra-test-")
os.environ["LEMBRA_DATA"] = _tmp  # antes de importar o app
os.environ["LEMBRA_AUTH"] = "1"  # os testes de login valem para o modo com autenticação

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import db  # noqa: E402
from app import main  # noqa: E402
from app.main import app  # noqa: E402
from app.scheduler import DAY, MIN, previews, retr, schedule  # noqa: E402

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 200


def new_client(email=None):
    c = TestClient(app)
    email = email or f"{uuid.uuid4().hex[:8]}@teste.com"
    r = c.post("/api/register", json={"email": email, "password": "senha-forte-123"})
    assert r.status_code == 200, r.text
    return c, email


def make_deck(c):
    s = c.post("/api/subjects", json={"name": "Anatomia", "color": "#2f9e6a"}).json()
    d = c.post("/api/decks", json={"subjectId": s["id"], "name": "Nervos"}).json()
    return s, d


def card_body(deck_id, front="Pergunta", back="Resposta", fi=None, bi=None):
    return {"deckId": deck_id, "front": {"t": front, "imgs": fi or []}, "back": {"t": back, "imgs": bi or []}}


# ---------- agendador (paridade com o protótipo em JS) ----------
def test_scheduler_matches_js_prototype():
    t0 = 1_767_268_800_000
    c = {"state": "new", "due": t0, "last": 0, "s": 0, "d": 0, "reps": 0, "lapses": 0}
    t = t0
    seen = []

    def step(g):
        nonlocal c, t
        n = schedule(c, g, t, 0.9)
        seen.append((n["state"], round(n["s"], 2), round(n["d"], 2), round((n["due"] - t) / DAY, 3)))
        c, t = n, n["due"]

    for g in (3, 3, 3, 3, 1, 3, 3, 2, 4):
        step(g)
    assert seen == [
        ("review", 3.71, 5.16, 4.0), ("review", 14.81, 5.16, 15.0),
        ("review", 49.46, 5.16, 49.0), ("review", 145.67, 5.16, 146.0),
        ("learning", 8.78, 6.9, 0.007), ("review", 8.78, 6.9, 9.0),
        ("review", 24.44, 6.85, 24.0), ("review", 32.83, 7.66, 33.0),
        ("review", 145.25, 6.72, 145.0),
    ]


def test_preview_intervals_are_ordered():
    now = 1_767_268_800_000
    c = {"state": "review", "d": 5, "s": 10, "last": now - 10 * DAY, "due": now, "reps": 3, "lapses": 0}
    p = previews(c, now, 0.9)
    assert p[1] == 10 * MIN
    assert p[1] < p[2] < p[3] < p[4]
    assert [round(p[g] / DAY) for g in (2, 3, 4)] == [16, 35, 82]


def test_retention_changes_interval():
    now = 1_767_268_800_000
    new = {"state": "new", "due": now, "last": 0, "s": 0, "d": 0, "reps": 0, "lapses": 0}
    days = {r: round((schedule(new, 3, now, r)["due"] - now) / DAY) for r in (0.8, 0.9, 0.95)}
    assert days[0.8] > days[0.9] > days[0.95]


def test_forgetting_curve_is_90_percent_at_stability():
    assert retr(10, 10) == pytest.approx(0.9, abs=1e-9)
    assert retr(0, 10) == 1.0


# ---------- autenticação ----------
def test_auth_flow():
    c, email = new_client()
    assert c.get("/api/me").json()["email"] == email
    assert c.post("/api/logout").status_code == 204
    assert c.get("/api/me").status_code == 401
    assert TestClient(app).get("/api/state").status_code == 401
    bad = TestClient(app).post("/api/login", json={"email": email, "password": "errada-errada"})
    assert bad.status_code == 401
    ok = c.post("/api/login", json={"email": email.upper(), "password": "senha-forte-123"})
    assert ok.status_code == 200
    assert c.get("/api/me").status_code == 200


def test_register_validation():
    c, email = new_client()
    other = TestClient(app)
    assert other.post("/api/register", json={"email": email, "password": "outra-senha-1"}).status_code == 409
    assert other.post("/api/register", json={"email": "x@y.com", "password": "curta"}).status_code == 422
    assert other.post("/api/register", json={"email": "sem-arroba", "password": "senha-forte-123"}).status_code == 422


def test_register_can_be_closed(monkeypatch):
    monkeypatch.setenv("LEMBRA_ALLOW_REGISTER", "0")
    r = TestClient(app).post("/api/register", json={"email": "a@b.com", "password": "senha-forte-123"})
    assert r.status_code == 403


def test_login_is_throttled():
    c, email = new_client()
    other = TestClient(app)
    codes = [other.post("/api/login", json={"email": email, "password": "errada-errada"}).status_code for _ in range(9)]
    assert codes[:8] == [401] * 8 and codes[8] == 429


def test_password_is_not_stored_in_clear():
    c, email = new_client()
    con = sqlite3.connect(db.DB_PATH)
    row = con.execute("SELECT pw_hash, pw_salt FROM users WHERE email=?", (email,)).fetchone()
    con.close()
    assert b"senha-forte-123" not in row[0] and len(row[0]) == 32 and len(row[1]) == 16


# ---------- fluxo de dados ----------
def test_full_study_flow():
    c, _ = new_client()
    s, d = make_deck(c)
    card = c.post("/api/cards", json=card_body(d["id"], "12 pares de quê?", "Nervos cranianos")).json()
    assert card["state"] == "new"
    st = c.get("/api/state").json()
    assert [x["name"] for x in st["subjects"]] == ["Anatomia"]
    assert st["settings"] == {"newPerDay": 20, "retention": 0.9}

    pv = c.get(f"/api/cards/{card['id']}/preview").json()
    assert pv["1"] == MIN and pv["3"] == 4 * DAY and pv["4"] == 14 * DAY

    r = c.post(f"/api/cards/{card['id']}/review", json={"rating": 3}).json()
    assert r["card"]["state"] == "review" and r["log"]["prev"] == "new"
    st = c.get("/api/state").json()
    assert st["cards"][0]["reps"] == 1 and len(st["revlog"]) == 1

    assert c.post(f"/api/cards/{card['id']}/review", json={"rating": 9}).status_code == 422
    assert c.put("/api/settings", json={"newPerDay": 5, "retention": 0.95}).json() == {"newPerDay": 5, "retention": 0.95}
    pv2 = c.get(f"/api/cards/{card['id']}/preview").json()
    assert pv2["3"] != pv["3"]  # a retenção nova mudou o intervalo


def test_new_cards_limit_has_no_200_cap():
    c, _ = new_client()
    assert c.put("/api/settings", json={"newPerDay": 500, "retention": 0.9}).json()["newPerDay"] == 500
    assert c.put("/api/settings", json={"newPerDay": 100_000, "retention": 0.9}).status_code == 200
    assert c.put("/api/settings", json={"newPerDay": -1, "retention": 0.9}).status_code == 422


def test_general_retention_is_limited_to_95_percent():
    c, _ = new_client()
    for bad in (0.96, 1.0, 0.79):
        assert c.put("/api/settings", json={"newPerDay": 20, "retention": bad}).status_code == 422
    assert c.put("/api/settings", json={"newPerDay": 20, "retention": 0.95}).status_code == 200


def test_migration_clamps_saved_retention(tmp_path):
    path = tmp_path / "v2.db"
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    con.executescript(db.SCHEMA)
    db.MIGRATIONS[0](con)
    con.execute("PRAGMA user_version=2")
    con.execute("INSERT INTO users VALUES ('a','a@b.com',x'00',x'00',1)")
    con.execute("INSERT INTO users VALUES ('b','b@b.com',x'00',x'00',1)")
    con.execute("INSERT INTO settings (user_id,retention) VALUES ('a',1.0)")
    con.execute("INSERT INTO settings (user_id,retention) VALUES ('b',0.7)")
    con.execute("INSERT INTO subjects VALUES ('s','a','Anatomia','#2f9e6a',1)")
    con.commit()
    db.migrate(con)
    assert dict(con.execute("SELECT user_id, retention FROM settings").fetchall()) == {"a": 0.95, "b": 0.8}
    row = con.execute("SELECT exam_mode, exam_until FROM subjects WHERE id='s'").fetchone()
    assert (row["exam_mode"], row["exam_until"]) == (0, None)
    db.migrate(con)  # rodar de novo não quebra
    con.close()


def reviewed_card(c, deck_id):
    card = c.post("/api/cards", json=card_body(deck_id)).json()
    c.post(f"/api/cards/{card['id']}/review", json={"rating": 3})  # vira "revisão", próxima em 4 dias
    return card


def subject_body(s, **kw):
    return {"name": s["name"], "color": s["color"], **kw}


def test_exam_mode_brings_cards_back_every_day():
    c, _ = new_client()
    s, d = make_deck(c)
    other = c.post("/api/subjects", json={"name": "Direito", "color": "#0ea5e9"}).json()
    d2 = c.post("/api/decks", json={"subjectId": other["id"], "name": "Civil"}).json()
    card, card2 = reviewed_card(c, d["id"]), reviewed_card(c, d2["id"])

    up = c.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=True)).json()
    assert up["examMode"] is True and up["examActive"] is True and up["examUntil"] is None
    pv = c.get(f"/api/cards/{card['id']}/preview").json()
    assert pv["2"] == pv["3"] == pv["4"] == DAY  # Difícil, Bom e Fácil: amanhã
    r = c.post(f"/api/cards/{card['id']}/review", json={"rating": 4}).json()["card"]
    assert r["due"] - r["last"] == DAY and r["s"] > card["s"]  # FSRS segue atualizando a estabilidade

    pv2 = c.get(f"/api/cards/{card2['id']}/preview").json()  # a outra matéria não muda
    assert pv2["3"] > DAY and pv2["4"] > pv2["3"]

    # renomear sem mandar os campos do modo prova mantém o modo
    assert c.put(f"/api/subjects/{s['id']}", json={"name": "Anato", "color": s["color"]}).json()["examActive"] is True
    # desligar: volta aos intervalos normais
    c.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=False))
    assert c.get(f"/api/cards/{card['id']}/preview").json()["3"] > DAY


def card_due(c, cid):
    return next(x for x in c.get("/api/state").json()["cards"] if x["id"] == cid)


def set_due(cid, days):
    con = sqlite3.connect(db.DB_PATH)
    con.execute("UPDATE cards SET due=? WHERE id=?", (main.now_ms() + days * DAY, cid))
    con.commit()
    con.close()


def test_turning_exam_mode_on_brings_review_cards_back_today():
    c, _ = new_client()
    s, d = make_deck(c)
    rev = reviewed_card(c, d["id"])
    set_due(rev["id"], 20)
    new = c.post("/api/cards", json=card_body(d["id"], "novo")).json()
    learn = c.post("/api/cards", json=card_body(d["id"], "aprendendo")).json()
    c.post(f"/api/cards/{learn['id']}/review", json={"rating": 1})  # vira "aprendendo"
    before = {x["id"]: x for x in c.get("/api/state").json()["cards"]}
    assert before[learn["id"]]["state"] == "learning" and before[new["id"]]["state"] == "new"

    # outra matéria do mesmo usuário e uma matéria de outro usuário
    other_s = c.post("/api/subjects", json={"name": "Direito", "color": "#0ea5e9"}).json()
    other_d = c.post("/api/decks", json={"subjectId": other_s["id"], "name": "Civil"}).json()
    other = reviewed_card(c, other_d["id"])
    set_due(other["id"], 20)
    b, _ = new_client()
    bs, bd = make_deck(b)
    bcard = reviewed_card(b, bd["id"])
    set_due(bcard["id"], 20)
    other_due, b_due = card_due(c, other["id"])["due"], card_due(b, bcard["id"])["due"]

    up = c.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=True)).json()
    assert up["pulledForward"] == 1 and up["examActive"] is True
    after = {x["id"]: x for x in c.get("/api/state").json()["cards"]}
    r = after[rev["id"]]
    assert r["due"] <= main.now_ms()  # vencido: entra na fila de hoje
    assert (r["s"], r["d"], r["reps"], r["state"]) == (before[rev["id"]]["s"], before[rev["id"]]["d"],
                                                      before[rev["id"]]["reps"], "review")
    assert after[new["id"]]["due"] == before[new["id"]]["due"]
    assert after[learn["id"]]["due"] == before[learn["id"]]["due"]
    assert card_due(c, other["id"])["due"] == other_due
    assert card_due(b, bcard["id"])["due"] == b_due

    # renomear com o modo já ativo não antecipa de novo
    reviewed = reviewed_card(c, d["id"])
    set_due(reviewed["id"], 20)
    again = c.put(f"/api/subjects/{s['id']}", json={"name": "Anato", "color": s["color"]}).json()
    assert again["pulledForward"] == 0
    assert card_due(c, reviewed["id"])["due"] > main.now_ms() + 19 * DAY


def test_turning_exam_mode_off_changes_no_due():
    c, _ = new_client()
    s, d = make_deck(c)
    c.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=True))
    card = reviewed_card(c, d["id"])  # respondido no modo prova: volta amanhã
    set_due(card["id"], 5)
    before = card_due(c, card["id"])["due"]
    off = c.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=False)).json()
    assert off["pulledForward"] == 0 and off["examActive"] is False
    assert card_due(c, card["id"])["due"] == before


def test_new_date_on_expired_exam_mode_brings_cards_back():
    import datetime
    c, _ = new_client()
    s, d = make_deck(c)
    card = reviewed_card(c, d["id"])
    set_due(card["id"], 20)
    ontem = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
    con = sqlite3.connect(db.DB_PATH)  # modo ligado, mas a prova já passou (inativo)
    con.execute("UPDATE subjects SET exam_mode=1, exam_until=? WHERE id=?", (ontem, s["id"]))
    con.commit()
    con.close()
    hoje = datetime.date.today().isoformat()
    up = c.put(f"/api/subjects/{s['id']}", json={"name": s["name"], "color": s["color"], "examUntil": hoje}).json()
    assert up["examActive"] is True and up["pulledForward"] == 1
    assert card_due(c, card["id"])["due"] <= main.now_ms()


def test_creating_subject_in_exam_mode_reports_pulled_forward():
    c, _ = new_client()
    r = c.post("/api/subjects", json={"name": "Prova já", "color": "#2f9e6a", "examMode": True}).json()
    assert r["examActive"] is True and r["pulledForward"] == 0


def test_exam_mode_until_date():
    import datetime
    c, _ = new_client()
    s, d = make_deck(c)
    card = reviewed_card(c, d["id"])
    hoje = datetime.date.today().isoformat()
    up = c.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=True, examUntil=hoje)).json()
    assert up["examActive"] is True and up["examUntil"] == hoje
    assert c.get(f"/api/cards/{card['id']}/preview").json()["3"] == DAY

    ontem = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
    con = sqlite3.connect(db.DB_PATH)  # simula a prova ter passado
    con.execute("UPDATE subjects SET exam_until=? WHERE id=?", (ontem, s["id"]))
    con.commit()
    assert c.get(f"/api/cards/{card['id']}/preview").json()["3"] > DAY
    st = [x for x in c.get("/api/state").json()["subjects"] if x["id"] == s["id"]][0]
    assert st["examActive"] is False and st["examMode"] is False  # desligado no banco ao listar
    assert con.execute("SELECT exam_mode FROM subjects WHERE id=?", (s["id"],)).fetchone()[0] == 0
    con.close()


def test_exam_mode_rejects_past_or_invalid_date():
    import datetime
    c, _ = new_client()
    s, d = make_deck(c)
    ontem = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
    assert c.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=True, examUntil=ontem)).status_code == 422
    assert c.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=True, examUntil="31/12/2030")).status_code == 422
    assert c.post("/api/subjects", json={"name": "X", "color": "#2f9e6a", "examMode": True, "examUntil": ontem}).status_code == 422


def test_user_cannot_turn_on_exam_mode_for_someone_else():
    a, _ = new_client()
    b, _ = new_client()
    s, d = make_deck(a)
    assert b.put(f"/api/subjects/{s['id']}", json=subject_body(s, examMode=True)).status_code == 404
    assert [x["examMode"] for x in a.get("/api/state").json()["subjects"]] == [False]


def test_card_validation_and_edit():
    c, _ = new_client()
    s, d = make_deck(c)
    assert c.post("/api/cards", json=card_body(d["id"], "  ", "x")).status_code == 422
    assert c.post("/api/cards", json=card_body(d["id"], "x", "")).status_code == 422
    card = c.post("/api/cards", json=card_body(d["id"])).json()
    up = c.put(f"/api/cards/{card['id']}", json=card_body(d["id"], "Nova", "Resp")).json()
    assert up["front"]["t"] == "Nova" and up["state"] == "new"
    assert c.post("/api/subjects", json={"name": "x", "color": "vermelho"}).status_code == 422


def test_cascade_delete():
    c, _ = new_client()
    s, d = make_deck(c)
    card = c.post("/api/cards", json=card_body(d["id"])).json()
    c.post(f"/api/cards/{card['id']}/review", json={"rating": 3})
    assert c.delete(f"/api/subjects/{s['id']}").status_code == 204
    st = c.get("/api/state").json()
    assert st["subjects"] == st["decks"] == st["cards"] == st["revlog"] == []


# ---------- isolamento entre usuários ----------
def test_users_cannot_touch_each_other():
    a, _ = new_client()
    b, _ = new_client()
    s, d = make_deck(a)
    card = a.post("/api/cards", json=card_body(d["id"])).json()
    assert b.get("/api/state").json()["cards"] == []
    assert b.put(f"/api/cards/{card['id']}", json=card_body(d["id"])).status_code == 404
    assert b.delete(f"/api/cards/{card['id']}").status_code == 404
    assert b.get(f"/api/cards/{card['id']}/preview").status_code == 404
    assert b.post(f"/api/cards/{card['id']}/review", json={"rating": 3}).status_code == 404
    assert b.post("/api/cards", json=card_body(d["id"])).status_code == 404
    assert b.post("/api/decks", json={"subjectId": s["id"], "name": "x"}).status_code == 404
    assert b.delete(f"/api/subjects/{s['id']}").status_code == 404
    assert len(a.get("/api/state").json()["cards"]) == 1


# ---------- imagens ----------
def upload(c, data=JPEG):
    return c.post("/api/images", content=data, headers={"Content-Type": "image/jpeg"})


def test_image_upload_and_access_control():
    a, _ = new_client()
    b, _ = new_client()
    url = upload(a).json()["url"]
    assert a.get(url).status_code == 200 and a.get(url).headers["content-type"] == "image/jpeg"
    assert b.get(url).status_code == 404
    assert TestClient(app).get(url).status_code == 401
    assert upload(a, b"\x89PNG\r\n\x1a\n" + b"0" * 50).status_code == 415
    assert upload(a, JPEG + b"0" * (6 * 1024 * 1024)).status_code == 413
    assert a.get("/media/../../etc/passwd").status_code in (404, 422)

    s, d = make_deck(a)
    ok = a.post("/api/cards", json=card_body(d["id"], fi=[url]))
    assert ok.status_code == 200 and ok.json()["front"]["imgs"] == [url]
    for fake in ("https://evil.example/x.jpg", "/media/../x", "data:image/png;base64,AAAA"):
        assert a.post("/api/cards", json=card_body(d["id"], fi=[fake])).status_code == 422
    assert a.post("/api/cards", json=card_body(d["id"], fi=[url] * 7)).status_code == 422


def test_unused_images_are_collected_after_an_hour():
    a, _ = new_client()
    s, d = make_deck(a)
    keep, drop = upload(a).json()["url"], upload(a).json()["url"]
    card = a.post("/api/cards", json=card_body(d["id"], fi=[keep], bi=[drop])).json()
    con = sqlite3.connect(db.DB_PATH)
    con.execute("UPDATE images SET created=created-7200000")  # envelhece tudo
    con.commit()
    con.close()
    a.put(f"/api/cards/{card['id']}", json=card_body(d["id"], fi=[keep]))  # tira a imagem do verso
    assert a.get(keep).status_code == 200
    assert a.get(drop).status_code == 404
    assert not (db.MEDIA_DIR / f"{drop.rsplit('/', 1)[-1]}.jpg").exists()


def test_index_served():
    r = TestClient(app).get("/")
    assert r.status_code == 200 and "Lembra" in r.text


# ---------- modo teste (sem login) e recarga automática ----------
def test_local_mode_works_without_login(monkeypatch):
    monkeypatch.setattr(main, "AUTH_REQUIRED", False)
    c = TestClient(app)
    st = c.get("/api/state")
    assert st.status_code == 200 and st.json()["auth"] is False
    s = c.post("/api/subjects", json={"name": "Direito", "color": "#d6457a"}).json()
    d = c.post("/api/decks", json={"subjectId": s["id"], "name": "Civil"}).json()
    card = c.post("/api/cards", json=card_body(d["id"])).json()
    assert c.post(f"/api/cards/{card['id']}/review", json={"rating": 3}).status_code == 200
    # outra "sessão" sem cookie enxerga os mesmos dados (é o mesmo usuário local)
    assert [x["name"] for x in TestClient(app).get("/api/state").json()["subjects"]] == ["Direito"]
    # o usuário local não serve para entrar quando o login for ligado
    monkeypatch.setattr(main, "AUTH_REQUIRED", True)
    r = TestClient(app).post("/api/login", json={"email": "modo local", "password": "x" * 12})
    assert r.status_code == 401


def test_register_is_closed_in_local_mode(monkeypatch):
    monkeypatch.setattr(main, "AUTH_REQUIRED", False)
    r = TestClient(app).post("/api/register", json={"email": "intruso@rede.com", "password": "senha-forte-123"})
    assert r.status_code == 403
    con = sqlite3.connect(db.DB_PATH)
    assert con.execute("SELECT COUNT(*) FROM users WHERE email='intruso@rede.com'").fetchone()[0] == 0
    con.close()


def test_auth_mode_flag_is_reported():
    c, _ = new_client()
    assert c.get("/api/state").json()["auth"] is True
    assert c.get("/api/me").json()["auth"] is True


def test_dev_reload_script_only_in_dev(monkeypatch):
    assert "/__dev/" not in TestClient(app).get("/").text
    monkeypatch.setattr(main, "DEV", True)
    r = TestClient(app).get("/")
    assert '<script src="/__dev/dev.js">' in r.text and r.text.rstrip().endswith("</html>")
    assert r.headers["cache-control"] == "no-store"


def test_index_is_served_as_is_without_rewriting(monkeypatch):
    """O index.html tem de funcionar numa hospedagem estática: o servidor não reescreve nada."""
    monkeypatch.setattr(main, "DEV", False)
    c = TestClient(app)
    assert c.get("/").text == (main.STATIC_DIR / "index.html").read_text(encoding="utf-8")
    assert "?v=" not in c.get("/").text


def test_static_files_use_relative_paths_and_revalidate():
    import re
    html = (main.STATIC_DIR / "index.html").read_text(encoding="utf-8")
    assert not re.search(r'(?:href|src)="/', html)  # nada de caminho absoluto (qualquer raiz de domínio)
    c = TestClient(app)
    for f in ("style.css", "app.js", "sw.js", "manifest.webmanifest"):
        r = c.get("/" + f)
        assert r.status_code == 200 and r.headers["cache-control"] == "no-cache", f


def test_dev_marks_page_so_the_service_worker_stays_off(monkeypatch):
    monkeypatch.setattr(main, "DEV", True)
    html = TestClient(app).get("/").text
    assert html.index("/__dev/dev.js") < html.index("pwa.js")  # a marca vem antes do script que decide
    assert "<script>" not in html  # nada inline: o CSP (script-src 'self') bloquearia


def test_dev_script_marks_dev_and_reloads():
    # a rota /__dev/dev.js só é registrada quando o servidor sobe com LEMBRA_DEV=1 (conferido no navegador)
    assert "window.LEMBRA_DEV=true" in main.DEV_JS and "/__dev/version" in main.DEV_JS


def test_theme_choice_is_applied_before_the_css():
    html = TestClient(app).get("/").text
    theme = (main.STATIC_DIR / "theme.js").read_text(encoding="utf-8")
    assert "lembra-tema" in theme and "dataset.theme" in theme
    assert html.index('src="theme.js"') < html.index("style.css")  # sem piscar o tema errado


def test_static_version_changes_when_a_file_changes(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "STATIC_DIR", tmp_path)
    (tmp_path / "index.html").write_text("a")
    v1 = main._static_version()
    os.utime(tmp_path / "index.html", ns=(10**18, 10**18 + 5))
    assert main._static_version() != v1


# ---------- migrações do banco ----------
def test_fresh_database_is_at_latest_version():
    con = sqlite3.connect(db.DB_PATH)
    assert con.execute("PRAGMA user_version").fetchone()[0] == 1 + len(db.MIGRATIONS)
    assert con.execute("SELECT name FROM sqlite_master WHERE name='card_images'").fetchone()
    con.close()


def test_old_database_without_version_is_migrated(tmp_path):
    """Banco criado antes das migrações (v1, sem card_images) sobe de versão e não perde nada."""
    path = tmp_path / "antigo.db"
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    con.executescript(db.SCHEMA)  # esquema v1; user_version continua 0
    con.execute("INSERT INTO users VALUES ('u','a@b.com',x'00',x'00',1)")
    con.execute("INSERT INTO subjects VALUES ('s','u','Anatomia','#2f9e6a',1)")
    con.execute("INSERT INTO decks VALUES ('d','u','s','Nervos',1)")
    a, b = str(uuid.uuid4()), str(uuid.uuid4())
    con.execute("INSERT INTO cards (id,user_id,deck_id,front_t,front_imgs,back_t,back_imgs,due,created) "
                "VALUES ('c','u','d','p',?,'r',?,1,1)", (f'["/media/{a}"]', f'["/media/{b}","/media/{a}"]'))
    con.commit()
    assert db.schema_version(con) == 0
    db.migrate(con)
    assert db.schema_version(con) == 1 + len(db.MIGRATIONS)
    links = {r[0] for r in con.execute("SELECT image_id FROM card_images WHERE card_id='c'")}
    assert links == {a, b}
    db.migrate(con)  # rodar de novo não muda nada nem duplica
    assert con.execute("SELECT COUNT(*) FROM card_images").fetchone()[0] == 2
    assert con.execute("SELECT COUNT(*) FROM cards").fetchone()[0] == 1
    con.close()


# ---------- dados do modo teste ----------
def test_first_account_inherits_local_mode_data(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "lembra.db")
    monkeypatch.setattr(db, "MEDIA_DIR", tmp_path / "media")
    db.init_db()
    with db.connect() as con:
        main.ensure_local_user(con)

    monkeypatch.setattr(main, "AUTH_REQUIRED", False)
    local = TestClient(app)
    s, d = make_deck(local)
    url = upload(local).json()["url"]
    card = local.post("/api/cards", json=card_body(d["id"], "Feita no modo teste", fi=[url])).json()
    local.post(f"/api/cards/{card['id']}/review", json={"rating": 3})
    local.put("/api/settings", json={"newPerDay": 7, "retention": 0.85})

    monkeypatch.setattr(main, "AUTH_REQUIRED", True)
    primeira, _ = new_client()  # primeira conta real
    st = primeira.get("/api/state").json()
    assert [x["name"] for x in st["subjects"]] == ["Anatomia"]
    assert [x["front"]["t"] for x in st["cards"]] == ["Feita no modo teste"]
    assert len(st["revlog"]) == 1
    assert st["settings"] == {"newPerDay": 7, "retention": 0.85}
    assert primeira.get(url).status_code == 200  # a imagem também veio junto

    other, _ = new_client()  # a segunda conta não herda nada
    assert other.get("/api/state").json()["cards"] == []


def test_local_mode_requests_do_not_write_user_rows(monkeypatch):
    monkeypatch.setattr(main, "AUTH_REQUIRED", False)

    def boom(conn):
        raise AssertionError("ensure_local_user não pode rodar a cada requisição")

    monkeypatch.setattr(main, "ensure_local_user", boom)
    c = TestClient(app)
    assert c.get("/api/state").status_code == 200
    assert c.get("/api/me").status_code == 200


# ---------- imagens e baralhos ----------
def test_card_cannot_use_someone_elses_image():
    a, _ = new_client()
    b, _ = new_client()
    url = upload(a).json()["url"]
    s, d = make_deck(b)
    assert b.post("/api/cards", json=card_body(d["id"], fi=[url])).status_code == 422
    ghost = f"/media/{uuid.uuid4()}"  # formato válido, mas nunca enviada
    assert b.post("/api/cards", json=card_body(d["id"], fi=[ghost])).status_code == 422
    assert b.get("/api/state").json()["cards"] == []


def test_deleting_card_frees_its_images():
    a, _ = new_client()
    s, d = make_deck(a)
    url = upload(a).json()["url"]
    card = a.post("/api/cards", json=card_body(d["id"], fi=[url])).json()
    con = sqlite3.connect(db.DB_PATH)
    con.execute("UPDATE images SET created=created-7200000")
    con.commit()
    assert a.delete(f"/api/cards/{card['id']}").status_code == 204
    assert con.execute("SELECT COUNT(*) FROM card_images WHERE card_id=?", (card["id"],)).fetchone()[0] == 0
    con.close()
    assert a.get(url).status_code == 404


def test_move_card_to_another_deck_moves_its_history():
    c, _ = new_client()
    s, d1 = make_deck(c)
    d2 = c.post("/api/decks", json={"subjectId": s["id"], "name": "Vasos"}).json()
    card = c.post("/api/cards", json=card_body(d1["id"])).json()
    c.post(f"/api/cards/{card['id']}/review", json={"rating": 3})
    moved = c.put(f"/api/cards/{card['id']}", json=card_body(d2["id"], "Nova", "Resp")).json()
    assert moved["deckId"] == d2["id"] and moved["reps"] == 1 and moved["state"] == "review"
    st = c.get("/api/state").json()
    assert [r["deckId"] for r in st["revlog"]] == [d2["id"]]
