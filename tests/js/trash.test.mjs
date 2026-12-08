// Lixeira: excluir move para `trash` (metadados) + `trash_data` (retrato); restaurar, apagar de vez, validade de
// 30 dias, imagens protegidas enquanto citadas, "Substituir tudo" e upgrade do banco.
import 'fake-indexeddb/auto';
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { handle, onImagesDeleted, purgeExpiredTrash, trashCount, TRASH_DAYS, newId } from '../../static/local-api.js';
import { tx, closeDB, openDB, DB_NAME, DB_VERSION } from '../../static/store.js';
import { buildBackup, parseBackup, applyBackup } from '../../static/backup.js';

const DATA = ['subjects', 'decks', 'cards', 'revlog', 'images', 'settings'];
const ALLS = [...DATA, 'trash', 'trash_data'];
const H = 3_600_000, D = 24 * H;

async function wipe() {
  await closeDB();
  await new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = res; r.onerror = () => rej(r.error); });
}
beforeEach(wipe);
afterEach(() => mock.timers.reset());

async function call(m, p, b, status = 200) {
  const r = await handle(m, p, b);
  assert.equal(r.status, status, `${m} ${p}: ${JSON.stringify(r.body)}`);
  return r.body;
}
const post = (p, b, s) => call('POST', p, b, s);
const get = (p) => call('GET', p);
const del = (p, s = 200) => call('DELETE', p, undefined, s);
const restore = (id, s = 200) => call('POST', `/api/trash/${id}/restore`, undefined, s);
const side = (t, imgs = []) => ({ t, imgs });
const png = (n) => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n, 1, 2, 3])], { type: 'image/png' });
const img = async (n) => (await post('/api/images', png(n))).url;
const iid = (url) => url.split('/').pop();
const row = (store, id) => tx([store], 'readonly', (t) => t.get(store, id));
const all = (store) => tx([store], 'readonly', (t) => t.all(store));
async function dump(stores = ALLS) {
  const out = await tx(stores, 'readonly', async (t) => { const o = {}; for (const s of stores) o[s] = await t.all(s); return o; });
  for (const s of stores) out[s].sort((a, b) => (a.id < b.id ? -1 : 1));
  if (out.images) out.images = await Promise.all(out.images.map(async (im) => ({ ...im, blob: [...new Uint8Array(await im.blob.arrayBuffer())] })));
  return out;
}
const old = (url) => tx(['images'], 'readwrite', async (t) => { const r = await t.get('images', iid(url)); r.created -= 2 * H; await t.put('images', r, { raw: true }); });

/** Matéria com ícone e modo prova, 2 baralhos, cards (com imagens) estudados. */
async function seed(name = 'Anatomia') {
  const s = await post('/api/subjects', { name, color: '#2f9e6a', icon: '🫀', examMode: true, examUntil: null });
  const d1 = await post('/api/decks', { subjectId: s.id, name: 'Nervos' });
  const d2 = await post('/api/decks', { subjectId: s.id, name: 'Ossos' });
  const i1 = await img(1), i2 = await img(2);
  const c1 = await post('/api/cards', { deckId: d1.id, front: side('Deltoide?', [i1]), back: side('Axilar', [i2]) });
  const c2 = await post('/api/cards', { deckId: d1.id, front: side('Bíceps?'), back: side('Musculocutâneo') });
  const c3 = await post('/api/cards', { deckId: d2.id, front: side('Fêmur?', [i1]), back: side('Osso longo') });
  for (const c of [c1, c2, c3]) await post(`/api/cards/${c.id}/review`, { rating: 3 });
  await post(`/api/cards/${c1.id}/review`, { rating: 1 });
  return { s, d1, d2, c1, c2, c3, i1, i2 };
}

test('excluir card, baralho e matéria tira dos dados (estado, histórico, estatísticas) e põe na lixeira; restaurar volta idêntico', async () => {
  const a = await seed();
  const before = await dump(DATA);
  const statsBefore = await get('/api/stats');

  // card
  const ec = await del(`/api/cards/${a.c1.id}`);
  assert.equal(ec.kind, 'card');
  assert.equal(ec.title, 'Deltoide?');
  assert.deepEqual([ec.origin.subject, ec.origin.deck, ec.counts.cards], ['Anatomia', 'Nervos', 1]);
  assert.equal(ec.expiresAt - ec.deletedAt, TRASH_DAYS * D);
  let st = await get('/api/state');
  assert.ok(!st.cards.some((c) => c.id === a.c1.id));
  assert.ok(!st.revlog.some((r) => r.cardId === a.c1.id), 'nem o histórico');
  assert.equal((await all('revlog')).filter((r) => r.cardId === a.c1.id).length, 0);
  const s1 = await get('/api/stats');
  assert.deepEqual([s1.cards, s1.accuracy.all.reviews], [statsBefore.cards - 1, statsBefore.accuracy.all.reviews - 2]);
  assert.deepEqual((await get('/api/trash')).items.map((e) => e.id), [ec.id]);
  await restore(ec.id);
  assert.deepEqual(await dump(DATA), before, 'card voltou idêntico (agendamento, histórico, imagens)');

  // baralho
  const ed = await del(`/api/decks/${a.d1.id}`);
  assert.deepEqual([ed.kind, ed.title, ed.origin.subject, ed.counts.cards], ['deck', 'Nervos', 'Anatomia', 2]);
  st = await get('/api/state');
  assert.deepEqual([st.decks.length, st.cards.length], [1, 1]);
  await restore(ed.id);
  assert.deepEqual(await dump(DATA), before, 'baralho voltou idêntico');

  // matéria (ícone, modo prova e tudo dentro)
  const es = await del(`/api/subjects/${a.s.id}`);
  assert.deepEqual([es.kind, es.title, es.icon, es.counts], ['subject', 'Anatomia', '🫀', { decks: 2, cards: 3 }]);
  st = await get('/api/state');
  assert.deepEqual([st.subjects, st.decks, st.cards, st.revlog], [[], [], [], []]);
  const s0 = await get('/api/stats');
  assert.deepEqual([s0.cards, s0.accuracy.all.reviews, s0.subjects.length], [0, 0, 0]);
  const r = await restore(es.id);
  assert.deepEqual(r.restored, { decks: 2, cards: 3, revlog: 4 });
  assert.deepEqual(await dump(DATA), before, 'matéria voltou idêntica');
  const subj = (await get('/api/state')).subjects[0];
  assert.deepEqual([subj.icon, subj.examMode], ['🫀', true]);
  assert.deepEqual(await all('trash'), []);
  assert.deepEqual(await all('trash_data'), []);
});

test('card excluído antes e baralho depois: o baralho volta sem o card; restaurar sem o pai dá mensagem clara', async () => {
  const a = await seed();
  const ec = await del(`/api/cards/${a.c2.id}`);
  const ed = await del(`/api/decks/${a.d1.id}`);
  assert.equal(ed.counts.cards, 1, 'o card já excluído não entra no baralho');
  assert.equal((await restore(ec.id, 409)).detail, 'Restaure primeiro o baralho “Nervos”.');
  const es = await del(`/api/subjects/${a.s.id}`);
  assert.equal((await restore(ed.id, 409)).detail, 'Restaure primeiro a matéria “Anatomia”.');
  assert.equal((await restore(ec.id, 409)).detail, 'Restaure primeiro a matéria “Anatomia”.');
  await restore(es.id);
  await restore(ed.id);
  let st = await get('/api/state');
  assert.ok(st.decks.some((d) => d.id === a.d1.id));
  assert.ok(!st.cards.some((c) => c.id === a.c2.id), 'restaurar o baralho NÃO traz o card que tem entrada própria');
  await restore(ec.id);
  st = await get('/api/state');
  assert.ok(st.cards.some((c) => c.id === a.c2.id));
  // pai apagado de vez
  const ec2 = await del(`/api/cards/${a.c3.id}`);
  const ed2 = await del(`/api/decks/${a.d2.id}`);
  await del(`/api/trash/${ed2.id}`, 204);
  assert.equal((await restore(ec2.id, 409)).detail, 'O baralho “Ossos” foi apagado de vez; este card não tem mais para onde voltar.');
  assert.equal((await restore(newId(), 404)).detail, 'Este item não está mais na lixeira.');
});

test('restaurar quando o item já voltou por um backup ("Juntar"): 409 e nada muda', async () => {
  const a = await seed();
  const file = JSON.stringify(await buildBackup());
  const es = await del(`/api/subjects/${a.s.id}`);
  await applyBackup(parseBackup(file).data, 'merge');
  const before = await dump();
  const r = await restore(es.id, 409);
  assert.equal(r.detail, 'Este item já existe (voltou por um backup). Pode apagar da lixeira.');
  assert.deepEqual(await dump(), before);
});

test('restaurar mantém registros secundários que já existem e devolve só os que faltam', async () => {
  const a = await seed();
  const es = await del(`/api/subjects/${a.s.id}`);
  // o baralho Nervos voltou por outro caminho (simula um backup antigo com só ele) e com outro nome
  const snap = await row('trash_data', es.id);
  const nervos = { ...snap.decks.find((d) => d.id === a.d1.id), name: 'Nervos (do backup)' };
  await tx(['subjects', 'decks'], 'readwrite', async (t) => { await t.put('subjects', { ...snap.subject, id: 'outra' }, { raw: true }); await t.put('decks', nervos, { raw: true }); });
  const r = await restore(es.id);
  assert.deepEqual(r.restored, { decks: 1, cards: 3, revlog: 4 });
  assert.equal((await row('decks', a.d1.id)).name, 'Nervos (do backup)', 'o que já existia não foi sobrescrito');
});

test('imagem citada por duas entradas só some quando as duas forem apagadas de vez; editar e tirar imagem apaga a órfã', async () => {
  const s = await post('/api/subjects', { name: 'X', color: '#2f9e6a' });
  const d = await post('/api/decks', { subjectId: s.id, name: 'Y' });
  const shared = await img(7);
  const c1 = await post('/api/cards', { deckId: d.id, front: side('a', [shared]), back: side('b') });
  const c2 = await post('/api/cards', { deckId: d.id, front: side('c', [shared]), back: side('d') });
  await old(shared);
  const gone = [];
  const off = onImagesDeleted((ids) => gone.push(...ids));
  const e1 = await del(`/api/cards/${c1.id}`);
  const e2 = await del(`/api/cards/${c2.id}`);
  // uma edição qualquer roda a limpeza de órfãs: a imagem fica, pois a lixeira a cita
  const c3 = await post('/api/cards', { deckId: d.id, front: side('e'), back: side('f') });
  await call('PUT', `/api/cards/${c3.id}`, { deckId: d.id, front: side('e2'), back: side('f') });
  assert.ok(await row('images', iid(shared)));
  await del(`/api/trash/${e1.id}`, 204);
  assert.ok(await row('images', iid(shared)), 'ainda citada pela outra entrada');
  assert.deepEqual(gone, []);
  await del(`/api/trash/${e2.id}`, 204);
  assert.equal(await row('images', iid(shared)), undefined);
  assert.deepEqual(gone, [iid(shared)]);

  // regra antiga continua: editar e tirar uma imagem apaga a órfã (passada a folga de 1h)
  const solo = await img(8);
  const c4 = await post('/api/cards', { deckId: d.id, front: side('g', [solo]), back: side('h') });
  await old(solo);
  await call('PUT', `/api/cards/${c4.id}`, { deckId: d.id, front: side('g'), back: side('h') });
  off();
  assert.equal(await row('images', iid(solo)), undefined);
  assert.deepEqual(gone, [iid(shared), iid(solo)]);
});

test('esvaziar a lixeira apaga tudo de vez, com as imagens', async () => {
  const a = await seed();
  await del(`/api/cards/${a.c2.id}`);
  await del(`/api/subjects/${a.s.id}`);
  assert.equal(await trashCount(), 2);
  assert.deepEqual(await call('DELETE', '/api/trash'), { removed: 2 });
  assert.deepEqual([await all('trash'), await all('trash_data'), await all('images')], [[], [], []]);
});

test('validade: aos 29 dias e 23 h ainda existe; aos 30 dias some, com as imagens órfãs', async () => {
  const T0 = Date.UTC(2026, 11, 2, 12);
  mock.timers.enable({ apis: ['Date'], now: T0 });
  const a = await seed();
  const keep = await post('/api/cards', { deckId: a.d2.id, front: side('fica', [a.i1]), back: side('x') }); // i1 também é usada por um card vivo
  const es = await del(`/api/cards/${a.c1.id}`);           // usa i1 e i2
  const gone = [];
  const off = onImagesDeleted((ids) => gone.push(...ids));
  mock.timers.setTime(T0 + 29 * D + 23 * H);
  assert.deepEqual(await purgeExpiredTrash(), { removed: 0, images: [] });
  assert.equal((await get('/api/trash')).items[0].id, es.id);
  mock.timers.setTime(T0 + 30 * D);
  const r = await purgeExpiredTrash();
  off();
  assert.equal(r.removed, 1);
  assert.deepEqual(r.images, [iid(a.i2)], 'i2 só existia pela lixeira; i1 continua num card vivo');
  assert.deepEqual(gone, [iid(a.i2)]);
  assert.deepEqual([await all('trash'), await all('trash_data')], [[], []]);
  assert.ok(await row('images', iid(a.i1)));
  assert.ok((await get('/api/state')).cards.some((c) => c.id === keep.id));
});

test('listar, contar e conferir validade NÃO abrem `trash_data`, mesmo com uma entrada de 20.000 cards', async () => {
  const s = await post('/api/subjects', { name: 'Grande', color: '#2f9e6a' });
  const d = await post('/api/decks', { subjectId: s.id, name: 'Muitos' });
  const now = Date.now();
  await tx(['cards'], 'readwrite', async (t) => {
    for (let i = 0; i < 20_000; i++) t.put('cards', { id: newId(), deckId: d.id, front: { t: 'P' + i, imgs: [] }, back: { t: 'R', imgs: [] }, state: 'new', due: now, last: 0, s: 0, d: 0, reps: 0, lapses: 0, created: now });
  });
  const e = await del(`/api/subjects/${s.id}`);
  assert.deepEqual(e.counts, { decks: 1, cards: 20_000 });

  const db = await openDB();
  const proto = Object.getPrototypeOf(db), orig = proto.transaction, scopes = [];
  proto.transaction = function (stores, mode) { scopes.push([].concat(stores)); return orig.call(this, stores, mode); };
  try {
    scopes.length = 0;
    const t0 = performance.now();
    const list = await get('/api/trash');
    const ms = performance.now() - t0;
    assert.equal(list.count, 1);
    assert.ok(scopes.every((x) => !x.includes('trash_data')), `listagem abriu ${JSON.stringify(scopes)}`);
    assert.ok(ms < 500, `listar levou ${ms} ms`);
    scopes.length = 0;
    assert.equal(await trashCount(), 1);
    assert.deepEqual(scopes, [['trash']], 'contagem só abre `trash`');
    scopes.length = 0;
    assert.equal((await purgeExpiredTrash()).removed, 0);
    assert.deepEqual(scopes, [['trash']], 'validade só abre `trash` quando nada venceu');
  } finally { proto.transaction = orig; }
  // e o retrato estava lá o tempo todo
  assert.equal((await row('trash_data', e.id)).cards.length, 20_000);
});

test('"Substituir tudo" põe os dados atuais na lixeira (uma entrada por matéria) e grava o backup', async () => {
  const a = await seed('Anatomia');
  const file = JSON.stringify(await buildBackup());
  const extra = await post('/api/subjects', { name: 'Só aqui', color: '#d6457a' });
  await post('/api/decks', { subjectId: extra.id, name: 'Z' });
  const res = await applyBackup(parseBackup(file).data, 'replace');
  assert.deepEqual([res.trashed, res.trashDays], [2, TRASH_DAYS]);
  const st = await get('/api/state');
  assert.deepEqual(st.subjects.map((s) => s.name), ['Anatomia']);
  const tr = (await get('/api/trash')).items;
  assert.deepEqual(tr.map((e) => [e.kind, e.title]).sort(), [['subject', 'Anatomia'], ['subject', 'Só aqui']]);
  // "Só aqui" pode voltar; "Anatomia" já voltou pelo backup -> 409
  await restore(tr.find((e) => e.title === 'Só aqui').id);
  assert.equal((await restore(tr.find((e) => e.title === 'Anatomia').id, 409)).detail, 'Este item já existe (voltou por um backup). Pode apagar da lixeira.');
  assert.deepEqual((await get('/api/state')).subjects.map((s) => s.name).sort(), ['Anatomia', 'Só aqui']);
  assert.ok(await row('images', iid(a.i1)), 'imagens do backup presentes');
});

test('"Substituir tudo" que falha no meio não muda nada (nem a lixeira)', async () => {
  const a = await seed();
  const good = await buildBackup();
  await post('/api/subjects', { name: 'Só aqui', color: '#d6457a' });
  const before = await dump();
  const broken = { ...good, revlog: [...good.revlog, { cardId: a.c1.id, deckId: a.d1.id, ts: 1, g: 3 }] }; // sem id: quebra ao gravar
  await assert.rejects(applyBackup(broken, 'replace'));
  assert.deepEqual(await dump(), before);
});

test('o arquivo de backup não leva a lixeira (formato versão 3)', async () => {
  const a = await seed();
  await del(`/api/cards/${a.c2.id}`);
  const b = await buildBackup();
  assert.equal(b.version, 3);
  assert.deepEqual(Object.keys(b).sort(), ['appVersion', 'cards', 'decks', 'exportedAt', 'folders', 'format', 'images', 'revlog', 'settings', 'subjects', 'version']);
  assert.ok(!b.cards.some((c) => c.id === a.c2.id));
  // backup v1 e v2 continuam importando em cima de um banco com lixeira
  for (const v of [1, 2]) {
    const f = structuredClone(b); f.version = v;
    if (v === 1) for (const s of f.subjects) delete s.icon;
    await applyBackup(parseBackup(JSON.stringify(f)).data, 'merge');
  }
  assert.equal((await get('/api/trash')).count, 1);
});

test('upgrade do banco da versão 2 (com dados) para a atual: nada se perde e a lixeira funciona', async () => {
  assert.equal(DB_VERSION, 4);
  await new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('subjects', { keyPath: 'id' });
      db.createObjectStore('decks', { keyPath: 'id' }).createIndex('subjectId', 'subjectId');
      db.createObjectStore('cards', { keyPath: 'id' }).createIndex('deckId', 'deckId');
      const rl = db.createObjectStore('revlog', { keyPath: 'id' }); rl.createIndex('cardId', 'cardId'); rl.createIndex('ts', 'ts');
      for (const n of ['images', 'settings']) db.createObjectStore(n, { keyPath: 'id' });
      db.createObjectStore('meta', { keyPath: 'k' });
    };
    r.onsuccess = () => {
      const db = r.result, t = db.transaction(['subjects', 'decks', 'cards', 'revlog', 'settings', 'meta'], 'readwrite');
      t.objectStore('subjects').put({ id: 's', name: 'Antiga', color: '#2f9e6a', icon: '📚', created: 1, updated: 1 });
      t.objectStore('decks').put({ id: 'd', subjectId: 's', name: 'B', created: 1, updated: 1 });
      t.objectStore('cards').put({ id: 'c', deckId: 'd', front: { t: 'a', imgs: [] }, back: { t: 'b', imgs: [] }, state: 'review', due: 5, last: 4, s: 3, d: 5, reps: 1, lapses: 0, created: 1, updated: 4 });
      t.objectStore('revlog').put({ id: 'r', cardId: 'c', deckId: 'd', ts: 4, g: 3, prev: 'new' });
      t.objectStore('settings').put({ id: 'local', newPerDay: 9, retention: 0.9, updated: 0 });
      t.objectStore('meta').put({ k: 'lastBackup', v: 123 });
      t.oncomplete = () => { db.close(); res(); };
      t.onerror = () => rej(t.error);
    };
    r.onerror = () => rej(r.error);
  });
  const before = await (async () => { await openDB(); return dump(DATA); })();
  assert.equal(before.cards[0].updated, 4, 'a v2 não refaz `updated`');
  assert.equal((await tx(['meta'], 'readonly', (t) => t.get('meta', 'lastBackup'))).v, 123);
  assert.deepEqual([await all('trash'), await all('trash_data')], [[], []]);
  const e = await del('/api/subjects/s');
  await restore(e.id);
  assert.deepEqual(await dump(DATA), before);
});
