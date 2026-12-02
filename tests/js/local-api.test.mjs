// Regras do "servidor local" (static/local-api.js), portadas dos testes de tests/test_app.py.
// Roda no Node com um IndexedDB falso (fake-indexeddb), sem navegador.
import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle, onImagesDeleted, isoDay } from '../../static/local-api.js';
import { tx, closeDB, DB_NAME } from '../../static/store.js';
import { DAY, MIN } from '../../static/scheduler.js';

beforeEach(async () => {
  await closeDB();
  await new Promise((res, rej) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = res; r.onerror = () => rej(r.error);
  });
});

async function call(method, path, body, status = 200) {
  const r = await handle(method, path, body);
  assert.equal(r.status, status, `${method} ${path}: ${JSON.stringify(r.body)}`);
  return r.body;
}
const post = (p, b, s) => call('POST', p, b, s);
const put = (p, b, s) => call('PUT', p, b, s);
const get = (p, s) => call('GET', p, undefined, s);
const del = (p, s = 200) => call('DELETE', p, undefined, s);

const card = (deckId, front = 'Pergunta', back = 'Resposta', fi = [], bi = []) =>
  ({ deckId, front: { t: front, imgs: fi }, back: { t: back, imgs: bi } });

async function makeDeck(name = 'Anatomia') {
  const s = await post('/api/subjects', { name, color: '#2f9e6a' });
  const d = await post('/api/decks', { subjectId: s.id, name: 'Nervos' });
  return { s, d };
}
async function reviewedCard(deckId) {
  const c = await post('/api/cards', card(deckId));
  await post(`/api/cards/${c.id}/review`, { rating: 3 }); // vira "revisão", próxima em 4 dias
  return c;
}
/** Muda campos direto no banco (para simular o tempo passando). */
const patch = (store, id, fields) => tx([store], 'readwrite', async t => {
  await t.put(store, { ...await t.get(store, id), ...fields });
});
const row = (store, id) => tx([store], 'readonly', t => t.get(store, id));
const subjectBody = (s, extra) => ({ name: s.name, color: s.color, ...extra });
const yesterday = () => isoDay(Date.now() - DAY);
const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5])], { type: 'image/jpeg' });

test('estado inicial vem como o servidor manda, sem login', async () => {
  const st = await get('/api/state');
  assert.equal(st.auth, false);
  assert.deepEqual(st.settings, { newPerDay: 20, retention: 0.9 });
  assert.deepEqual([st.subjects, st.decks, st.cards, st.revlog], [[], [], [], []]);
});

test('retenção geral: 0.95 ok; 0.96 e 0.79 recusadas', async () => {
  assert.deepEqual(await put('/api/settings', { newPerDay: 500, retention: 0.95 }), { newPerDay: 500, retention: 0.95 });
  for (const r of [0.96, 0.79, 1.0]) await put('/api/settings', { newPerDay: 20, retention: r }, 422);
  await put('/api/settings', { newPerDay: 100_001, retention: 0.9 }, 422);
  await put('/api/settings', { newPerDay: -1, retention: 0.9 }, 422);
});

test('validações de matéria, baralho e card (mesmas mensagens)', async () => {
  const { d } = await makeDeck();
  await post('/api/subjects', { name: '', color: '#2f9e6a' }, 422);
  await post('/api/subjects', { name: 'x', color: 'vermelho' }, 422);
  assert.equal((await post('/api/cards', card(d.id, '  ', 'x'), 422)).detail, 'A frente precisa de texto ou imagem.');
  assert.equal((await post('/api/cards', card(d.id, 'x', ''), 422)).detail, 'O verso precisa de texto ou imagem.');
  assert.equal((await post('/api/cards', card('nao-existe'), 404)).detail, 'Baralho não encontrado.');
  await post(`/api/cards/${(await post('/api/cards', card(d.id))).id}/review`, { rating: 9 }, 422);
});

test('estudo: prévia, resposta e histórico', async () => {
  const { d } = await makeDeck();
  const c = await post('/api/cards', card(d.id));
  const pv = await get(`/api/cards/${c.id}/preview`);
  assert.deepEqual([pv[1], pv[3], pv[4]], [MIN, 4 * DAY, 14 * DAY]);
  const r = await post(`/api/cards/${c.id}/review`, { rating: 3 });
  assert.equal(r.card.state, 'review');
  assert.equal(r.log.prev, 'new');
  const st = await get('/api/state');
  assert.equal(st.cards[0].reps, 1);
  assert.equal(st.revlog.length, 1);
});

test('Modo prova: Difícil/Bom/Fácil em 1 dia, Errei em minutos, outra matéria normal', async () => {
  const { s, d } = await makeDeck();
  const other = await makeDeck('Direito');
  const c = await reviewedCard(d.id), c2 = await reviewedCard(other.d.id);
  const up = await put(`/api/subjects/${s.id}`, subjectBody(s, { examMode: true }));
  assert.deepEqual([up.examMode, up.examActive, up.examUntil], [true, true, null]);
  const pv = await get(`/api/cards/${c.id}/preview`);
  assert.deepEqual([pv[2], pv[3], pv[4]], [DAY, DAY, DAY]);
  assert.equal(pv[1], 10 * MIN);
  const before = await row('cards', c.id);
  const r = await post(`/api/cards/${c.id}/review`, { rating: 4 });
  assert.equal(r.card.due - r.card.last, DAY);
  assert.ok(r.card.s > before.s); // o FSRS segue atualizando a estabilidade
  const pv2 = await get(`/api/cards/${c2.id}/preview`);
  assert.ok(pv2[3] > DAY && pv2[4] > pv2[3]);
  // desligar: volta aos intervalos normais
  await put(`/api/subjects/${s.id}`, subjectBody(s, { examMode: false }));
  assert.ok((await get(`/api/cards/${c.id}/preview`))[3] > DAY);
});

test('Modo prova: antecipa só ao ligar; renomear não antecipa de novo; desligar não mexe', async () => {
  const { s, d } = await makeDeck();
  const rev = await reviewedCard(d.id);
  await patch('cards', rev.id, { due: Date.now() + 20 * DAY });
  const nw = await post('/api/cards', card(d.id, 'novo'));
  const learn = await post('/api/cards', card(d.id, 'aprendendo'));
  await post(`/api/cards/${learn.id}/review`, { rating: 1 });
  const other = await makeDeck('Direito');
  const oc = await reviewedCard(other.d.id);
  await patch('cards', oc.id, { due: Date.now() + 20 * DAY });
  const before = { nw: (await row('cards', nw.id)).due, learn: (await row('cards', learn.id)).due,
    oc: (await row('cards', oc.id)).due, rev: await row('cards', rev.id) };

  const up = await put(`/api/subjects/${s.id}`, subjectBody(s, { examMode: true }));
  assert.equal(up.pulledForward, 1);
  const r = await row('cards', rev.id);
  assert.ok(r.due <= Date.now());
  assert.deepEqual([r.s, r.d, r.reps, r.state], [before.rev.s, before.rev.d, before.rev.reps, 'review']);
  assert.equal((await row('cards', nw.id)).due, before.nw);
  assert.equal((await row('cards', learn.id)).due, before.learn);
  assert.equal((await row('cards', oc.id)).due, before.oc);

  const again = await reviewedCard(d.id);
  await patch('cards', again.id, { due: Date.now() + 20 * DAY });
  assert.equal((await put(`/api/subjects/${s.id}`, { name: 'Anato', color: s.color })).pulledForward, 0);
  const due = (await row('cards', again.id)).due;
  const off = await put(`/api/subjects/${s.id}`, subjectBody(s, { examMode: false }));
  assert.deepEqual([off.pulledForward, off.examActive], [0, false]);
  assert.equal((await row('cards', again.id)).due, due);
});

test('Modo prova: desliga sozinho depois da data; hoje ainda vale; data passada é recusada', async () => {
  const { s, d } = await makeDeck();
  const c = await reviewedCard(d.id);
  const up = await put(`/api/subjects/${s.id}`, subjectBody(s, { examMode: true, examUntil: isoDay() }));
  assert.equal(up.examActive, true);
  assert.equal((await get(`/api/cards/${c.id}/preview`))[3], DAY);
  await patch('subjects', s.id, { examUntil: yesterday() });
  assert.ok((await get(`/api/cards/${c.id}/preview`))[3] > DAY);
  const st = (await get('/api/state')).subjects.find(x => x.id === s.id);
  assert.deepEqual([st.examActive, st.examMode], [false, false]);
  assert.equal((await row('subjects', s.id)).examMode, false); // gravado ao listar

  assert.equal((await put(`/api/subjects/${s.id}`, subjectBody(s, { examMode: true, examUntil: yesterday() }), 422)).detail,
    'A data da prova já passou.');
  await put(`/api/subjects/${s.id}`, subjectBody(s, { examMode: true, examUntil: '31/12/2030' }), 422);
  await post('/api/subjects', { name: 'X', color: '#2f9e6a', examMode: true, examUntil: yesterday() }, 422);
});

test('mover card de baralho leva o histórico junto', async () => {
  const { s, d } = await makeDeck();
  const d2 = await post('/api/decks', { subjectId: s.id, name: 'Vasos' });
  const c = await reviewedCard(d.id);
  const moved = await put(`/api/cards/${c.id}`, card(d2.id, 'Nova', 'Resp'));
  assert.deepEqual([moved.deckId, moved.reps, moved.state], [d2.id, 1, 'review']);
  assert.deepEqual((await get('/api/state')).revlog.map(r => r.deckId), [d2.id]);
});

test('excluir matéria tira baralhos, cards e histórico dos dados; imagens ficam até apagar da lixeira', async () => {
  const { s, d } = await makeDeck();
  const { url } = await post('/api/images', jpeg());
  const c = await post('/api/cards', card(d.id, 'com imagem', 'r', [url]));
  await post(`/api/cards/${c.id}/review`, { rating: 3 });
  const iid = url.split('/').pop();
  await patch('images', iid, { created: Date.now() - 2 * 3_600_000 }); // passou a folga de 1h
  const gone = [];
  const off = onImagesDeleted(ids => gone.push(...ids));
  const entry = await del(`/api/subjects/${s.id}`);
  const st = await get('/api/state');
  assert.deepEqual([st.subjects, st.decks, st.cards, st.revlog], [[], [], [], []]);
  assert.equal(await tx(['revlog'], 'readonly', t => t.all('revlog')).then(x => x.length), 0);
  assert.ok(await row('images', iid), 'a imagem fica enquanto a lixeira a cita');
  assert.deepEqual(gone, []);
  await del(`/api/trash/${entry.id}`, 204); // apagar de vez libera a imagem
  off();
  assert.equal(await row('images', iid), undefined);
  assert.deepEqual(gone, [iid]);
});

test('imagens: até 6 por lado, só JPEG/PNG, só imagens que existem', async () => {
  const { d } = await makeDeck();
  const { url } = await post('/api/images', jpeg());
  assert.match(url, /^\/media\/[0-9a-f-]{36}$/);
  assert.equal((await row('images', url.split('/').pop())).blob.size, 9);
  await post('/api/cards', card(d.id, 'x', 'y', Array(7).fill(url)), 422);
  assert.equal((await post('/api/cards', card(d.id, 'x', 'y', Array(6).fill(url)))).front.imgs.length, 6);
  await post('/api/images', new Blob([new Uint8Array([1, 2, 3, 4])]), 415);
  const ghost = `/media/${crypto.randomUUID()}`;
  assert.equal((await post('/api/cards', card(d.id, 'x', 'y', [ghost]), 422)).detail, 'Imagem não encontrada. Envie de novo.');
  await post('/api/cards', card(d.id, 'x', 'y', ['https://evil.example/x.jpg']), 422);
});

test('excluir card e apagar da lixeira libera as imagens dele', async () => {
  const { d } = await makeDeck();
  const { url } = await post('/api/images', jpeg());
  const iid = url.split('/').pop();
  const c = await post('/api/cards', card(d.id, 'x', 'y', [url]));
  await patch('images', iid, { created: Date.now() - 2 * 3_600_000 });
  const entry = await del(`/api/cards/${c.id}`);
  assert.ok(await row('images', iid));
  await del(`/api/trash/${entry.id}`, 204);
  assert.equal(await row('images', iid), undefined);
});
