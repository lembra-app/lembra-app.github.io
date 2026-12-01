// Agendador de revisões FSRS-4.5: porte EXATO de app/scheduler.py (mesmas constantes,
// arredondamentos e regras). Se mudar um, mude o outro e rode os testes dos dois lados.
//
// Cada card guarda estabilidade (s) e dificuldade (d). A chance de lembrar cai com a curva do
// esquecimento R(t) = (1 + FACTOR * t / s) ** DECAY, e a próxima revisão é marcada para quando R
// chegar à retenção desejada. Tempos em milissegundos (epoch). Notas: 1=Errei 2=Difícil 3=Bom 4=Fácil.

export const DAY = 86_400_000;
export const MIN = 60_000;
export const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474,
  0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
export const DECAY = -0.5;
export const FACTOR = 19 / 81;

// "meio sobe", igual ao _round do Python
const round = x => Math.floor(x + 0.5);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** Chance de lembrar depois de tDays dias, dada a estabilidade s. */
export function retr(tDays, s) {
  return (1 + FACTOR * Math.max(0, tDays) / s) ** DECAY;
}

const initS = g => Math.max(W[g - 1], 0.1);
const initD = g => clamp(W[4] - W[5] * (g - 3), 1, 10);
const nextD = (d, g) => clamp(W[7] * W[4] + (1 - W[7]) * (d - W[6] * (g - 3)), 1, 10);

function recallS(d, s, r, g) {
  const hard = g === 2 ? W[15] : 1;
  const easy = g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * s ** -W[9]
    * (Math.exp((1 - r) * W[10]) - 1) * hard * easy);
}

function forgetS(d, s, r) {
  return Math.min(s, W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1) * Math.exp((1 - r) * W[14]));
}

/** Dias até a chance de lembrar cair para `retention`. */
export function intervalDays(s, retention) {
  return Math.max(1, round(s / FACTOR * (retention ** (1 / DECAY) - 1)));
}

function reviewPlan(c, now, retention) {
  const r = retr((now - c.last) / DAY, c.s);
  const out = {};
  for (const g of [2, 3, 4]) {
    const s = recallS(c.d, c.s, r, g);
    out[g] = { d: nextD(c.d, g), s, i: intervalDays(s, retention) };
  }
  out[2].i = Math.min(out[2].i, out[3].i);
  out[3].i = Math.max(out[3].i, out[2].i + 1);
  out[4].i = Math.max(out[4].i, out[3].i + 1);
  return out;
}

/** Devolve uma cópia do card já reagendada após a nota g. */
export function schedule(c, g, now, retention) {
  const n = { ...c };
  n.reps = (c.reps || 0) + 1;
  const state = c.state;
  if (state === 'new') {
    n.d = initD(g); n.s = initS(g); n.last = now;
    if (g <= 2) {
      n.state = 'learning';
      n.due = now + (g === 1 ? 1 : 5) * MIN;
    } else {
      n.state = 'review';
      n.due = now + intervalDays(n.s, retention) * DAY;
    }
  } else if (state === 'learning') {
    n.last = now;
    if (g === 1) n.due = now + MIN;
    else if (g === 2) n.due = now + 5 * MIN;
    else {
      n.state = 'review';
      let i = intervalDays(n.s, retention);
      if (g === 4) i = Math.max(2, round(i * 1.5));
      n.due = now + i * DAY;
    }
  } else { // review
    if (g === 1) {
      const r = retr((now - c.last) / DAY, c.s);
      n.d = nextD(c.d, 1);
      n.s = forgetS(c.d, c.s, r);
      n.lapses = (c.lapses || 0) + 1;
      n.state = 'learning';
      n.due = now + 10 * MIN;
      n.last = now;
    } else {
      const p = reviewPlan(c, now, retention)[g];
      n.d = p.d; n.s = p.s; n.last = now;
      n.due = now + p.i * DAY;
    }
  }
  return n;
}

/** Quanto falta (ms) para a próxima revisão em cada nota, para os botões. */
export function previews(c, now, retention) {
  const out = {};
  for (const g of [1, 2, 3, 4]) out[g] = schedule(c, g, now, retention).due - now;
  return out;
}
