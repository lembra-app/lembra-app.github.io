// FSRS em JS (static/scheduler.js) com os mesmos números de tests/test_app.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, MIN, schedule, previews, retr, intervalDays } from '../../static/scheduler.js';

const T0 = 1_767_268_800_000;
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b}`);

test('mesma sequência e números do agendador em Python', () => {
  let c = { state: 'new', due: T0, last: 0, s: 0, d: 0, reps: 0, lapses: 0 };
  let t = T0;
  const seen = [];
  for (const g of [3, 3, 3, 3, 1, 3, 3, 2, 4]) {
    const n = schedule(c, g, t, 0.9);
    seen.push([n.state, n.s, n.d, (n.due - t) / DAY]);
    c = n; t = n.due;
  }
  const expected = [
    ['review', 3.71, 5.16, 4.0], ['review', 14.81, 5.16, 15.0],
    ['review', 49.46, 5.16, 49.0], ['review', 145.67, 5.16, 146.0],
    ['learning', 8.78, 6.9, 0.007], ['review', 8.78, 6.9, 9.0],
    ['review', 24.44, 6.85, 24.0], ['review', 32.83, 7.66, 33.0],
    ['review', 145.25, 6.72, 145.0],
  ];
  seen.forEach(([state, s, d, days], i) => {
    const [es, ess, ed, edays] = expected[i];
    assert.equal(state, es, `passo ${i + 1}: estado`);
    close(s, ess, 0.005, `passo ${i + 1}: s`);
    close(d, ed, 0.005, `passo ${i + 1}: d`);
    close(days, edays, 0.0005, `passo ${i + 1}: dias`);
  });
});

test('Difícil < Bom < Fácil num card em revisão (prévia dos botões)', () => {
  const c = { state: 'review', d: 5, s: 10, last: T0 - 10 * DAY, due: T0, reps: 3, lapses: 0 };
  const p = previews(c, T0, 0.9);
  assert.equal(p[1], 10 * MIN);
  assert.ok(p[1] < p[2] && p[2] < p[3] && p[3] < p[4]);
  assert.deepEqual([2, 3, 4].map(g => Math.round(p[g] / DAY)), [16, 35, 82]);
});

test('retenção maior encurta o intervalo', () => {
  const nw = { state: 'new', due: T0, last: 0, s: 0, d: 0, reps: 0, lapses: 0 };
  const days = r => Math.round((schedule(nw, 3, T0, r).due - T0) / DAY);
  assert.ok(days(0.8) > days(0.9) && days(0.9) > days(0.95));
});

test('com 100% de retenção o FSRS ainda separa Difícil/Bom/Fácil em 1/2/3 dias', () => {
  const c = { state: 'review', d: 5, s: 10, last: T0 - 10 * DAY, due: T0, reps: 3, lapses: 0 };
  const p = previews(c, T0, 1.0);
  assert.deepEqual([2, 3, 4].map(g => p[g] / DAY), [1, 2, 3]);
  assert.equal(intervalDays(500, 1.0), 1);
});

test('aprendizado: Errei 1 min, Difícil 5 min, Bom/Fácil vão para revisão', () => {
  const nw = { state: 'new', due: T0, last: 0, s: 0, d: 0, reps: 0, lapses: 0 };
  const l = schedule(nw, 1, T0, 0.9);
  assert.equal(l.state, 'learning');
  assert.equal(l.due - T0, MIN);
  assert.equal(schedule(nw, 2, T0, 0.9).due - T0, 5 * MIN);
  assert.equal(schedule(l, 1, T0, 0.9).due - T0, MIN);
  assert.equal(schedule(l, 2, T0, 0.9).due - T0, 5 * MIN);
  const good = schedule(l, 3, T0, 0.9);
  assert.equal(good.state, 'review');
  assert.equal(good.due - T0, intervalDays(l.s, 0.9) * DAY);
  const easy = schedule(l, 4, T0, 0.9);
  assert.equal(easy.due - T0, Math.max(2, Math.floor(intervalDays(l.s, 0.9) * 1.5 + 0.5)) * DAY);
  assert.equal(easy.reps, 2);
});

test('Errei num card em revisão volta em 10 min e conta um lapso', () => {
  const c = { state: 'review', d: 5, s: 10, last: T0 - 10 * DAY, due: T0, reps: 3, lapses: 0 };
  const n = schedule(c, 1, T0, 0.9);
  assert.equal(n.state, 'learning');
  assert.equal(n.due - T0, 10 * MIN);
  assert.equal(n.lapses, 1);
  assert.ok(n.s < c.s);
});

test('curva do esquecimento: 90% quando t = s', () => {
  close(retr(10, 10), 0.9, 1e-9, 'retr');
  assert.equal(retr(0, 10), 1);
});
