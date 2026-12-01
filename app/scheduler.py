"""Agendador de revisões baseado em FSRS-4.5.

Cada card guarda estabilidade (s) e dificuldade (d). A chance de lembrar cai
com a curva do esquecimento R(t) = (1 + FACTOR * t / s) ** DECAY, e a próxima
revisão é marcada para quando R chegar à retenção desejada.

Tempos em milissegundos (epoch), como no front-end. Notas: 1=Errei 2=Difícil
3=Bom 4=Fácil.
"""
from __future__ import annotations

import math

DAY = 86_400_000
MIN = 60_000
W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474,
     0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755]
DECAY = -0.5
FACTOR = 19 / 81


def _round(x: float) -> int:
    # Math.round do JS (meio sobe), não o arredondamento "do banqueiro" do Python
    return math.floor(x + 0.5)


def _clamp(x: float, a: float, b: float) -> float:
    return min(b, max(a, x))


def retr(t_days: float, s: float) -> float:
    """Chance de lembrar depois de t_days dias, dada a estabilidade s."""
    return (1 + FACTOR * max(0.0, t_days) / s) ** DECAY


def _init_s(g: int) -> float:
    return max(W[g - 1], 0.1)


def _init_d(g: int) -> float:
    return _clamp(W[4] - W[5] * (g - 3), 1, 10)


def _next_d(d: float, g: int) -> float:
    return _clamp(W[7] * W[4] + (1 - W[7]) * (d - W[6] * (g - 3)), 1, 10)


def _recall_s(d: float, s: float, r: float, g: int) -> float:
    hard = W[15] if g == 2 else 1
    easy = W[16] if g == 4 else 1
    return s * (1 + math.exp(W[8]) * (11 - d) * s ** -W[9]
                * (math.exp((1 - r) * W[10]) - 1) * hard * easy)


def _forget_s(d: float, s: float, r: float) -> float:
    return min(s, W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1)
               * math.exp((1 - r) * W[14]))


def interval_days(s: float, retention: float) -> int:
    """Dias até a chance de lembrar cair para `retention`."""
    return max(1, _round(s / FACTOR * (retention ** (1 / DECAY) - 1)))


def _review_plan(c: dict, now: int, retention: float) -> dict:
    r = retr((now - c["last"]) / DAY, c["s"])
    out = {}
    for g in (2, 3, 4):
        s = _recall_s(c["d"], c["s"], r, g)
        out[g] = {"d": _next_d(c["d"], g), "s": s, "i": interval_days(s, retention)}
    out[2]["i"] = min(out[2]["i"], out[3]["i"])
    out[3]["i"] = max(out[3]["i"], out[2]["i"] + 1)
    out[4]["i"] = max(out[4]["i"], out[3]["i"] + 1)
    return out


def schedule(c: dict, g: int, now: int, retention: float) -> dict:
    """Devolve uma cópia do card (dict) já reagendada após a nota g."""
    n = dict(c)
    n["reps"] = (c.get("reps") or 0) + 1
    state = c["state"]
    if state == "new":
        n["d"], n["s"], n["last"] = _init_d(g), _init_s(g), now
        if g <= 2:
            n["state"] = "learning"
            n["due"] = now + (1 if g == 1 else 5) * MIN
        else:
            n["state"] = "review"
            n["due"] = now + interval_days(n["s"], retention) * DAY
    elif state == "learning":
        n["last"] = now
        if g == 1:
            n["due"] = now + MIN
        elif g == 2:
            n["due"] = now + 5 * MIN
        else:
            n["state"] = "review"
            i = interval_days(n["s"], retention)
            if g == 4:
                i = max(2, _round(i * 1.5))
            n["due"] = now + i * DAY
    else:  # review
        if g == 1:
            r = retr((now - c["last"]) / DAY, c["s"])
            n["d"] = _next_d(c["d"], 1)
            n["s"] = _forget_s(c["d"], c["s"], r)
            n["lapses"] = (c.get("lapses") or 0) + 1
            n["state"] = "learning"
            n["due"] = now + 10 * MIN
            n["last"] = now
        else:
            p = _review_plan(c, now, retention)[g]
            n["d"], n["s"], n["last"] = p["d"], p["s"], now
            n["due"] = now + p["i"] * DAY
    return n


def previews(c: dict, now: int, retention: float) -> dict:
    """Quanto falta (ms) para a próxima revisão em cada nota, para os botões."""
    return {g: schedule(c, g, now, retention)["due"] - now for g in (1, 2, 3, 4)}
