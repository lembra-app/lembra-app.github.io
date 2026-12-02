// Estatísticas (GET /api/stats e computeStats): sequência, 30 dias, acerto, filtro, maduros, fuso e desempenho.
process.env.TZ = 'America/Sao_Paulo'; // o "dia" é o dia local do aparelho; os testes fixam o fuso
import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle, computeStats, isoDay, newId } from '../../static/local-api.js';
import { tx, closeDB, DB_NAME } from '../../static/store.js';

const H = 3600e3, DAYMS = 24 * H;
const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime(); // hora LOCAL
const NOW = at(2026, 12, 2, 15);                                                 // "agora": 2 de dez., 15h
const daysAgo = (n, h = 12) => { const d = new Date(NOW); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, h).getTime(); };

const S1 = 's1', S2 = 's2';
const base = () => ({
  subjects: [{ id: S1, name: 'Anatomia', color: '#2f9e6a', icon: '🫀' }, { id: S2, name: 'Direito', color: '#d6457a' }],
  decks: [{ id: 'd1', subjectId: S1 }, { id: 'd2', subjectId: S2 }],
  cards: [
    { id: 'c1', deckId: 'd1', state: 'review', s: 30 }, { id: 'c2', deckId: 'd1', state: 'review', s: 20.9 },
    { id: 'c3', deckId: 'd2', state: 'relearning', s: 21 }, { id: 'c4', deckId: 'd2', state: 'learning', s: 1 },
    { id: 'c5', deckId: 'd2', state: 'new', s: 0 },
  ],
});
let seq = 0;
const rev = (ts, g = 3, cardId = 'c1') => ({ id: 'r' + seq++, cardId, deckId: cardId === 'c1' || cardId === 'c2' ? 'd1' : 'd2', ts, g });
const stats = (revlog, subjectId = null, now = NOW) =>
  computeStats({ ...base(), revlog: revlog.slice().sort((a, b) => a.ts - b.ts) }, now, subjectId);

test('sem histórico: tudo zerado, 30 dias vazios e taxas sem valor', () => {
  const s = stats([]);
  assert.deepEqual(s.today, { reviews: 0, cards: 0 });
  assert.deepEqual(s.streak, { current: 0, best: 0, todayDone: false });
  assert.equal(s.days.length, 30);
  assert.equal(s.days[29].day, '2026-12-02');
  assert.equal(s.days[0].day, '2026-11-03');
  assert.ok(s.days.every((d) => d.reviews === 0 && d.ok === 0));
  assert.equal(s.accuracy.all.rate, null);
  assert.equal(s.accuracy.last30.rate, null);
  assert.equal(s.activeDays, 0);
});

test('sequência com buraco: atual conta só o trecho mais recente; melhor guarda o maior', () => {
  // estudou hoje, ontem, anteontem; faltou há 3 dias; estudou 4 a 8 dias atrás (5 seguidos)
  const s = stats([0, 1, 2, 4, 5, 6, 7, 8].map((n) => rev(daysAgo(n))));
  assert.equal(s.streak.current, 3);
  assert.equal(s.streak.best, 5);
  assert.equal(s.streak.todayDone, true);
});

test('hoje ainda sem revisão: a sequência continua até ontem; só quebra quando o dia acaba', () => {
  const log = [1, 2, 3].map((n) => rev(daysAgo(n)));
  let s = stats(log);
  assert.equal(s.streak.current, 3);
  assert.equal(s.streak.todayDone, false);
  // revisou hoje: vira 4
  s = stats([...log, rev(daysAgo(0, 9))]);
  assert.equal(s.streak.current, 4);
  // o dia acabou sem revisão (agora é amanhã, e ontem = hoje-antigo ficou vazio): quebra
  s = stats(log, null, NOW + 2 * DAYMS);
  assert.equal(s.streak.current, 0);
  assert.equal(s.streak.best, 3);
});

test('virada de dia: 23h59 conta no dia, 00h00 já é o dia seguinte (hora local)', () => {
  const s = stats([rev(at(2026, 12, 1, 23, 59), 1), rev(at(2026, 12, 2, 0, 0), 3), rev(at(2026, 12, 2, 0, 1), 4, 'c2')]);
  assert.deepEqual(s.days.slice(-2).map((d) => [d.day, d.reviews, d.ok]), [['2026-12-01', 1, 0], ['2026-12-02', 2, 2]]);
  assert.deepEqual(s.today, { reviews: 2, cards: 2 });
  assert.equal(s.streak.current, 2);
});

test('fuso diferente: o mesmo instante cai no dia local de cada aparelho', () => {
  const ts = Date.UTC(2026, 11, 2, 2, 30); // 2 de dez. 02:30 UTC
  const now = Date.UTC(2026, 11, 2, 18, 0);
  try {
    process.env.TZ = 'America/Sao_Paulo';   // 1º de dez., 23:30 → ontem
    let s = computeStats({ ...base(), revlog: [rev(ts)] }, now);
    assert.equal(isoDay(ts), '2026-12-01');
    assert.deepEqual([s.day, s.today.reviews, s.streak.current, s.streak.todayDone], ['2026-12-02', 0, 1, false]);
    process.env.TZ = 'Asia/Tokyo';          // 2 de dez., 11:30 → hoje
    s = computeStats({ ...base(), revlog: [rev(ts)] }, now);
    assert.equal(isoDay(ts), '2026-12-02');
    assert.deepEqual([s.day, s.today.reviews, s.streak.current, s.streak.todayDone], ['2026-12-03', 0, 1, false]);
    s = computeStats({ ...base(), revlog: [rev(ts)] }, Date.UTC(2026, 11, 2, 10, 0)); // 19h em Tóquio, mesmo dia
    assert.deepEqual([s.day, s.today.reviews, s.streak.todayDone], ['2026-12-02', 1, true]);
  } finally { process.env.TZ = 'America/Sao_Paulo'; }
});

test('horário de verão: o dia de 23 h e o de 25 h contam como um dia cada', () => {
  try {
    process.env.TZ = 'America/New_York'; // 8/mar/2026 tem 23 h; 1º/nov/2026 tem 25 h
    const log = [at(2026, 3, 7, 23, 50), at(2026, 3, 8, 0, 10), at(2026, 3, 8, 23, 50), at(2026, 3, 9, 0, 10),
      at(2026, 10, 31, 23, 50), at(2026, 11, 1, 0, 10), at(2026, 11, 1, 23, 50), at(2026, 11, 2, 0, 10)].map((t) => rev(t));
    const s = computeStats({ ...base(), revlog: log }, at(2026, 11, 2, 12));
    assert.equal(s.activeDays, 6);
    assert.deepEqual(s.days.slice(-3).map((d) => [d.day, d.reviews]), [['2026-10-31', 1], ['2026-11-01', 2], ['2026-11-02', 1]]);
    assert.equal(s.streak.current, 3);
    assert.equal(s.streak.best, 3);
  } finally { process.env.TZ = 'America/Sao_Paulo'; }
});

test('taxa de acerto: só "Errei" (1) é erro; geral e últimos 30 dias separados', () => {
  const log = [rev(daysAgo(0), 1), rev(daysAgo(0), 2), rev(daysAgo(1), 3), rev(daysAgo(5), 4), // 30 dias: 3 de 4
    rev(daysAgo(40), 1), rev(daysAgo(41), 1)];                                                   // antigas: 2 erros
  const s = stats(log);
  assert.deepEqual(s.accuracy.last30, { reviews: 4, ok: 3, rate: 0.75 });
  assert.deepEqual(s.accuracy.all, { reviews: 6, ok: 3, rate: 0.5 });
  assert.equal(s.days.reduce((n, d) => n + d.reviews, 0), 4, 'só os 30 dias entram no gráfico');
});

test('por matéria e filtro por matéria', () => {
  const log = [rev(daysAgo(0), 1, 'c1'), rev(daysAgo(0), 3, 'c2'), rev(daysAgo(1), 4, 'c3'), rev(daysAgo(2), 3, 'c3')];
  const all = stats(log);
  assert.deepEqual(all.subjects.map((s) => [s.name, s.icon, s.cards, s.reviews, s.ok, s.rate]),
    [['Anatomia', '🫀', 2, 2, 1, 0.5], ['Direito', null, 3, 2, 2, 1]]);
  const s1 = stats(log, S1);
  assert.equal(s1.subjects, null, 'filtrado: sem tabela por matéria');
  assert.deepEqual([s1.cards, s1.accuracy.all.reviews, s1.today.reviews, s1.streak.current], [2, 2, 2, 1]);
  const s2 = stats(log, S2);
  assert.deepEqual([s2.cards, s2.accuracy.all.reviews, s2.today.reviews, s2.streak.current], [3, 2, 0, 2]);
});

test('cards por estado e maduros (S >= 21 dias, nunca os novos)', () => {
  assert.deepEqual(stats([]).states, { new: 1, learning: 2, review: 2, mature: 2 });
  assert.deepEqual(stats([], S1).states, { new: 0, learning: 0, review: 2, mature: 1 });
});

// ---------- pela rota, com o banco ----------
beforeEach(async () => {
  await closeDB();
  await new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = res; r.onerror = () => rej(r.error); });
});
async function ok(m, p, b) { const r = await handle(m, p, b); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; }

test('GET /api/stats: depois de estudar um card; filtro; matéria inexistente dá 404', async () => {
  const empty = await ok('GET', '/api/stats');
  assert.equal(empty.accuracy.all.reviews, 0);
  assert.deepEqual(empty.subjects, []);
  const a = await ok('POST', '/api/subjects', { name: 'Anatomia', color: '#2f9e6a' });
  const b = await ok('POST', '/api/subjects', { name: 'Direito', color: '#d6457a' });
  const d = await ok('POST', '/api/decks', { subjectId: a.id, name: 'Nervos' });
  const c = await ok('POST', '/api/cards', { deckId: d.id, front: { t: 'P', imgs: [] }, back: { t: 'R', imgs: [] } });
  await ok('POST', `/api/cards/${c.id}/review`, { rating: 1 });
  await ok('POST', `/api/cards/${c.id}/review`, { rating: 3 });
  const s = await ok('GET', '/api/stats');
  assert.deepEqual(s.today, { reviews: 2, cards: 1 });
  assert.deepEqual(s.streak, { current: 1, best: 1, todayDone: true });
  assert.equal(s.accuracy.all.rate, 0.5);
  assert.equal(s.days[29].day, isoDay());
  assert.deepEqual(s.subjects.map((x) => [x.name, x.reviews]), [['Anatomia', 2], ['Direito', 0]]);
  assert.equal((await ok('GET', `/api/stats?subjectId=${b.id}`)).accuracy.all.reviews, 0);
  assert.equal((await ok('GET', `/api/stats?subjectId=${a.id}`)).accuracy.all.reviews, 2);
  const r = await handle('GET', `/api/stats?subjectId=${newId()}`);
  assert.equal(r.status, 404);
});

test('desempenho: 50.000 revisões', async () => {
  const a = await ok('POST', '/api/subjects', { name: 'Anatomia', color: '#2f9e6a' });
  const d = await ok('POST', '/api/decks', { subjectId: a.id, name: 'Nervos' });
  const cards = [];
  for (let i = 0; i < 200; i++) cards.push((await ok('POST', '/api/cards', { deckId: d.id, front: { t: 'P' + i, imgs: [] }, back: { t: 'R', imgs: [] } })).id);
  const now = Date.now();
  await tx(['revlog'], 'readwrite', async (t) => {
    for (let i = 0; i < 50_000; i++) {
      t.put('revlog', { id: newId(), cardId: cards[i % 200], deckId: d.id, ts: now - Math.floor(i / 50_000 * 400) * DAYMS - (i % 97) * 60e3, g: 1 + (i % 4), prev: 'review' });
    }
  });
  // cálculo puro (o que o navegador faz depois de ler o banco)
  const rows = await tx(['revlog', 'cards', 'decks', 'subjects'], 'readonly', async (t) => ({
    revlog: await t.byIndex('revlog', 'ts'), cards: await t.all('cards'), decks: await t.all('decks'), subjects: await t.all('subjects') }));
  let t0 = performance.now();
  const s = computeStats(rows);
  const calc = performance.now() - t0;
  assert.equal(s.accuracy.all.reviews, 50_000);
  t0 = performance.now();
  await ok('GET', '/api/stats');
  const route = performance.now() - t0;
  console.log(`  50.000 revisões: cálculo ${calc.toFixed(0)} ms; rota inteira no fake-indexeddb ${route.toFixed(0)} ms`);
  assert.ok(calc < 300, `cálculo demorou ${calc} ms`);
  assert.ok(route < 5000, `rota demorou ${route} ms (fake-indexeddb é bem mais lento que o navegador)`);
});
