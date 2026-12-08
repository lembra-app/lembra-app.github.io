// Pastas e pausa: regra única de "ativa", filas/contagens/agenda ignorando o que está pausado, migração do banco
// (v3 -> v4), reativar sem mexer em datas, "Revisar ... toda hoje", lixeira de pasta e backup versão 3.
import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../../static/local-api.js';
import { tx, closeDB, openDB, DB_NAME, DB_VERSION } from '../../static/store.js';
import { buildBackup, parseBackup, applyBackup, BackupError } from '../../static/backup.js';
import {
  subjectActive, pauseReason, activeSubjectIds, queues, total, agenda, overdueCount, naturalCompare, MAX_FOLDERS,
} from '../../static/filas.js';

const D = 86_400_000;

async function wipe() {
  await closeDB();
  await new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = res; r.onerror = () => rej(r.error); });
}
beforeEach(wipe);

async function call(m, p, b, status = 200) {
  const r = await handle(m, p, b);
  assert.equal(r.status, status, `${m} ${p}: ${JSON.stringify(r.body)}`);
  return r.body;
}
const post = (p, b, s) => call('POST', p, b, s);
const put = (p, b, s) => call('PUT', p, b, s);
const get = (p) => call('GET', p);
const del = (p, s) => call('DELETE', p, undefined, s);
const side = (t) => ({ t, imgs: [] });
const row = (store, id) => tx([store], 'readonly', (t) => t.get(store, id));
const all = (store) => tx([store], 'readonly', (t) => t.all(store));
const cardsOf = async (sid) => {
  const decks = (await all('decks')).filter((d) => d.subjectId === sid).map((d) => d.id);
  return (await all('cards')).filter((c) => decks.includes(c.deckId)).sort((a, b) => (a.id < b.id ? -1 : 1));
};
/** Corpo completo da matéria (o PUT recebe a matéria inteira). */
const body = (s, extra = {}) => ({ name: s.name, color: s.color, icon: s.icon, examMode: s.examMode, examUntil: s.examUntil, folderId: s.folderId, paused: s.paused, ...extra });

/** Matéria com 1 baralho e 4 cards: 2 atrasados (revisão), 1 em revisão para daqui a 10 dias, 1 novo. */
async function seed(name = 'Anatomia', extra = {}) {
  const s = await post('/api/subjects', { name, color: '#2f9e6a', ...extra });
  const d = await post('/api/decks', { subjectId: s.id, name: 'Nervos' });
  const cs = [];
  for (const q of ['a', 'b', 'c', 'n']) cs.push(await post('/api/cards', { deckId: d.id, front: side(q), back: side(q) }));
  const now = Date.now();
  await tx(['cards'], 'readwrite', async (t) => {
    const set = async (c, due) => t.put('cards', { ...(await t.get('cards', c.id)), state: 'review', due, last: now - 5 * D, s: 5, d: 5, reps: 2 }, { raw: true });
    await set(cs[0], now - 2 * D);
    await set(cs[1], now - D);
    await set(cs[2], now + 10 * D);
  });
  return { s, d, cs };
}

// ---------- regra única ----------

test('ativa = matéria não pausada E pasta (se tiver) não pausada; pasta e matéria são independentes', () => {
  const on = { paused: false }, off = { paused: true };
  assert.equal(subjectActive(on, null), true);
  assert.equal(subjectActive(on, undefined), true);
  assert.equal(subjectActive(on, on), true);
  assert.equal(subjectActive(off, null), false);
  assert.equal(subjectActive(off, on), false);
  assert.equal(subjectActive(on, off), false);
  assert.equal(subjectActive(off, off), false);
  assert.equal(subjectActive({}, null), true, 'sem o campo (dado antigo) = ativa');
  assert.equal(subjectActive(null, null), false);
  assert.deepEqual([pauseReason(off, off), pauseReason(on, off), pauseReason(on, on)], ['subject', 'folder', null]);
  const ids = activeSubjectIds(
    [{ id: 'a', paused: false, folderId: 'f' }, { id: 'b', paused: true, folderId: null }, { id: 'c', paused: false, folderId: 'g' }, { id: 'd', paused: false, folderId: 'sumiu' }],
    [{ id: 'f', paused: true }, { id: 'g', paused: false }],
  );
  assert.deepEqual([...ids].sort(), ['c', 'd']);
});

test('ordem natural das pastas: "2º período" antes de "10º período"', () => {
  assert.deepEqual(['10º período', 'Álgebra', '2º período', 'algebra 1'].sort(naturalCompare), ['2º período', '10º período', 'Álgebra', 'algebra 1']);
});

test('filas, contagens, limite de novos e agenda ignoram matéria pausada e matéria em pasta pausada', () => {
  const now = new Date(2026, 11, 8, 12).getTime();
  const subjects = [{ id: 's1', folderId: null, paused: false }, { id: 's2', folderId: null, paused: true }, { id: 's3', folderId: 'f', paused: false }];
  const decks = [{ id: 'd1', subjectId: 's1' }, { id: 'd2', subjectId: 's2' }, { id: 'd3', subjectId: 's3' }];
  const cards = [];
  for (const deckId of ['d1', 'd2', 'd3']) {
    cards.push({ id: `${deckId}r`, deckId, state: 'review', due: now - D, created: 1 });
    cards.push({ id: `${deckId}l`, deckId, state: 'learning', due: now - 1000, created: 1 });
    cards.push({ id: `${deckId}f`, deckId, state: 'review', due: now + 3 * D, created: 1 });
    for (let i = 0; i < 4; i++) cards.push({ id: `${deckId}n${i}`, deckId, state: 'new', due: 0, created: 10 + i });
  }
  const data = (fp) => ({ subjects, decks, folders: [{ id: 'f', paused: fp }], revlog: [{ ts: now - 1000, prev: 'new', deckId: 'd1' }], newPerDay: 3 });

  let q = queues(cards, data(true), now);
  assert.deepEqual(q.rev.map((c) => c.id), ['d1r']);
  assert.deepEqual(q.learnNow.map((c) => c.id), ['d1l']);
  assert.deepEqual(q.news.map((c) => c.id), ['d1n0', 'd1n1'], 'limite diário: 3 menos 1 já apresentado hoje');
  assert.equal(total(q), 4);
  let a = agenda(cards, data(true), now);
  assert.equal(a.counts[0], 4);
  assert.equal(a.counts[3], 1);
  assert.equal(a.waiting, 2);
  assert.ok(a.cards.every((c) => c.deckId === 'd1'));

  // reativar a pasta devolve s3 (e só ela: s2 continua pausada pela própria chave)
  q = queues(cards, data(false), now);
  assert.equal(total(q), 4 + 5);
  assert.ok(!q.rev.some((c) => c.deckId === 'd2'));
  a = agenda(cards, data(false), now);
  assert.equal(a.counts[3], 2);
});

test('atrasados ao reativar: só cards já estudados vencidos até o fim de hoje', () => {
  const now = new Date(2026, 11, 8, 12).getTime();
  const cards = [
    { state: 'review', due: now - 5 * D }, { state: 'learning', due: now - 1 }, { state: 'review', due: now + 3600_000 },
    { state: 'review', due: now + 2 * D }, { state: 'new', due: 0 },
  ];
  assert.equal(overdueCount(cards, now), 3);
});

// ---------- banco ----------

test('upgrade do banco da versão 3 (com dados) para a 4: matérias ganham folderId null e paused false, nada mais muda', async () => {
  assert.equal(DB_VERSION, 4);
  await new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 3);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('subjects', { keyPath: 'id' });
      db.createObjectStore('decks', { keyPath: 'id' }).createIndex('subjectId', 'subjectId');
      db.createObjectStore('cards', { keyPath: 'id' }).createIndex('deckId', 'deckId');
      const rl = db.createObjectStore('revlog', { keyPath: 'id' }); rl.createIndex('cardId', 'cardId'); rl.createIndex('ts', 'ts');
      for (const n of ['images', 'settings', 'trash_data']) db.createObjectStore(n, { keyPath: 'id' });
      db.createObjectStore('trash', { keyPath: 'id' }).createIndex('deletedAt', 'deletedAt');
      db.createObjectStore('meta', { keyPath: 'k' });
    };
    r.onsuccess = () => {
      const db = r.result, t = db.transaction(['subjects', 'cards'], 'readwrite');
      t.objectStore('subjects').put({ id: 's', name: 'Antiga', color: '#2f9e6a', icon: null, examMode: true, examUntil: null, created: 1, updated: 7 });
      t.objectStore('cards').put({ id: 'c', deckId: 'd', state: 'review', due: 5, updated: 4 });
      t.oncomplete = () => { db.close(); res(); };
      t.onerror = () => rej(t.error);
    };
    r.onerror = () => rej(r.error);
  });
  await openDB();
  assert.deepEqual(await row('subjects', 's'), { id: 's', name: 'Antiga', color: '#2f9e6a', icon: null, examMode: true, examUntil: null, created: 1, updated: 7, folderId: null, paused: false });
  assert.deepEqual(await row('cards', 'c'), { id: 'c', deckId: 'd', state: 'review', due: 5, updated: 4 });
  assert.deepEqual(await all('folders'), []);
});

// ---------- API ----------

test('criar, renomear e validar pastas; mover matéria para a pasta', async () => {
  const f = await post('/api/folders', { name: '  2º período  ' });
  assert.deepEqual([f.name, f.paused], ['2º período', false]);
  await post('/api/folders', { name: '' }, 422);
  await post('/api/folders', { name: 'x'.repeat(81) }, 422);
  await post('/api/folders', { name: 'ok', paused: 'sim' }, 422);
  assert.equal((await put(`/api/folders/${f.id}`, { name: 'x'.repeat(80) })).name.length, 80);
  await put('/api/folders/00000000-0000-4000-8000-000000000000', { name: 'a' }, 404);
  const { s } = await seed();
  assert.deepEqual([s.folderId, s.paused], [null, false]);
  const moved = await put(`/api/subjects/${s.id}`, body(s, { folderId: f.id }));
  assert.equal(moved.folderId, f.id);
  await put(`/api/subjects/${s.id}`, body(s, { folderId: 'nao-e-uuid' }), 422);
  await put(`/api/subjects/${s.id}`, body(s, { folderId: '00000000-0000-4000-8000-000000000000' }), 404);
  await put(`/api/subjects/${s.id}`, body(s, { paused: 1 }), 422);
  const st = await get('/api/state');
  assert.deepEqual(st.folders.map((x) => x.name), ['x'.repeat(80)]);
  assert.equal(st.subjects[0].folderId, f.id);
});

test('pausar e reativar não mudam nenhum campo de agendamento; reativar conta os atrasados', async () => {
  const { s } = await seed();
  const before = await cardsOf(s.id);
  const p = await put(`/api/subjects/${s.id}`, body(s, { paused: true }));
  assert.deepEqual([p.paused, p.reactivated, p.examOff], [true, null, false]);
  assert.deepEqual(await cardsOf(s.id), before);
  const r = await put(`/api/subjects/${s.id}`, body(s, { paused: false }));
  assert.deepEqual(r.reactivated, { overdue: 2 });
  assert.deepEqual(await cardsOf(s.id), before);
  // renomear uma matéria já ativa não "reativa"
  assert.equal((await put(`/api/subjects/${s.id}`, body(s, { name: 'Outra' }))).reactivated, null);

  // pela pasta: soma só as matérias que voltaram a ficar ativas
  const f = await post('/api/folders', { name: 'P' });
  const b = await seed('Bio');
  const c = await seed('Química');
  for (const x of [s, b.s, c.s]) await put(`/api/subjects/${x.id}`, body(x, { folderId: f.id, paused: x === c.s }));
  const allBefore = await all('cards');
  const fp = await put(`/api/folders/${f.id}`, { paused: true });
  assert.deepEqual([fp.paused, fp.reactivated], [true, null]);
  const fr = await put(`/api/folders/${f.id}`, { paused: false });
  assert.deepEqual(fr.reactivated, { subjects: 2, overdue: 4 }, 'Química continua pausada pela própria chave');
  assert.deepEqual(await all('cards'), allBefore);
});

test('"Revisar ... toda hoje" só traz cards em revisão com vencimento futuro; novos não mudam', async () => {
  const { s, cs } = await seed();
  const before = await cardsOf(s.id);
  await put(`/api/subjects/${s.id}`, body(s, { paused: true }));
  await post(`/api/subjects/${s.id}/pull-forward`, undefined, 409);
  await put(`/api/subjects/${s.id}`, body(s, { paused: false }));
  const t0 = Date.now();
  assert.deepEqual(await post(`/api/subjects/${s.id}/pull-forward`), { pulled: 1 });
  const after = await cardsOf(s.id);
  for (const c of after) {
    const b = before.find((x) => x.id === c.id);
    if (c.id === cs[2].id) assert.ok(c.due >= t0 && c.due <= Date.now(), 'o futuro vence agora');
    else assert.equal(c.due, b.due, 'atrasados e novos ficam como estavam');
    assert.deepEqual([c.state, c.s, c.d, c.reps], [b.state, b.s, b.d, b.reps]);
  }
  // pasta: soma as matérias ativas da pasta
  const f = await post('/api/folders', { name: 'P' });
  const b2 = await seed('Bio');
  const b3 = await seed('Física');
  await put(`/api/subjects/${b2.s.id}`, body(b2.s, { folderId: f.id }));
  await put(`/api/subjects/${b3.s.id}`, body(b3.s, { folderId: f.id, paused: true }));
  assert.deepEqual(await post(`/api/folders/${f.id}/pull-forward`), { pulled: 1 });
  assert.ok((await row('cards', b3.cs[2].id)).due > Date.now() + 5 * D, 'matéria pausada da pasta não muda');
});

test('pausar desliga o Modo prova (matéria ou pasta); matéria pausada não liga o modo', async () => {
  const { s } = await seed('Anatomia', { examMode: true });
  assert.equal(s.examMode, true);
  const p = await put(`/api/subjects/${s.id}`, body(s, { paused: true }));
  assert.deepEqual([p.examMode, p.examOff], [false, true]);
  const again = await put(`/api/subjects/${s.id}`, body(p, { examMode: true }));
  assert.equal(again.examMode, false, 'pausada não fica em Modo prova');
  const r = await put(`/api/subjects/${s.id}`, body(p, { paused: false }));
  assert.equal(r.examMode, false, 'reativar não religa o modo');

  const f = await post('/api/folders', { name: 'P' });
  const b = await seed('Bio', { examMode: true });
  const c = await seed('Química');
  for (const x of [b.s, c.s]) await put(`/api/subjects/${x.id}`, body(x, { folderId: f.id }));
  const fp = await put(`/api/folders/${f.id}`, { paused: true });
  assert.equal(fp.examOff, 1);
  assert.equal((await row('subjects', b.s.id)).examMode, false);
  const n = await post('/api/subjects', { name: 'Nova', color: '#2f9e6a', examMode: true, folderId: f.id });
  assert.equal(n.examMode, false);
});

test('excluir pasta: matérias vão para Sem pasta; restaurar devolve só as que continuam sem pasta', async () => {
  const f = await post('/api/folders', { name: 'P', paused: true });
  const g = await post('/api/folders', { name: 'G' });
  const a = await seed('A'), b = await seed('B'), c = await seed('C');
  for (const x of [a.s, b.s, c.s]) await put(`/api/subjects/${x.id}`, body(x, { folderId: f.id }));
  const cardsBefore = await all('cards');
  const e = await del(`/api/folders/${f.id}`);
  assert.deepEqual([e.kind, e.title, e.counts.subjects], ['folder', 'P', 3]);
  let st = await get('/api/state');
  assert.deepEqual(st.folders.map((x) => x.id), [g.id]);
  assert.ok(st.subjects.every((s) => s.folderId === null), 'nenhuma matéria foi apagada, todas em Sem pasta');
  assert.equal(st.subjects.length, 3);
  assert.deepEqual(await all('cards'), cardsBefore);

  // enquanto isso: B foi para outra pasta e C foi para a lixeira
  await put(`/api/subjects/${b.s.id}`, body(b.s, { folderId: g.id }));
  const ec = await del(`/api/subjects/${c.s.id}`);
  const r = await post(`/api/trash/${e.id}/restore`);
  assert.deepEqual(r.restored, { subjects: 1 });
  st = await get('/api/state');
  const by = Object.fromEntries(st.subjects.map((s) => [s.name, s.folderId]));
  assert.deepEqual(by, { A: f.id, B: g.id });
  assert.equal(st.folders.find((x) => x.id === f.id).paused, true, 'volta como estava');
  // restaurar a pasta de novo: 409 (já existe)
  const e2 = await del(`/api/folders/${g.id}`);
  await tx(['folders'], 'readwrite', (t) => t.put('folders', { id: g.id, name: 'G', paused: false, created: 1 }));
  await post(`/api/trash/${e2.id}/restore`, undefined, 409);
  // C foi excluída já em Sem pasta: volta em Sem pasta
  await post(`/api/trash/${ec.id}/restore`);
  assert.equal((await row('subjects', c.s.id)).folderId, null);
});

test('restaurar matéria cuja pasta não existe mais: volta em Sem pasta, com a pausa como estava', async () => {
  const f = await post('/api/folders', { name: 'P' });
  const { s } = await seed();
  await put(`/api/subjects/${s.id}`, body(s, { folderId: f.id, paused: true }));
  const es = await del(`/api/subjects/${s.id}`);
  const snap = await row('trash_data', es.id);
  assert.deepEqual([snap.subject.folderId, snap.subject.paused], [f.id, true]);
  await del(`/api/folders/${f.id}`);
  await post(`/api/trash/${es.id}/restore`);
  const back = await row('subjects', s.id);
  assert.deepEqual([back.folderId, back.paused], [null, true]);
});

// ---------- backup versão 3 ----------

async function seedBackup() {
  const f = await post('/api/folders', { name: '1º período' });
  const g = await post('/api/folders', { name: 'Pausada', paused: true });
  const a = await seed('A'), b = await seed('B');
  await put(`/api/subjects/${a.s.id}`, body(a.s, { folderId: f.id, paused: true }));
  await put(`/api/subjects/${b.s.id}`, body(b.s, { folderId: g.id }));
  return { f, g, a, b };
}
const state = async () => {
  const st = await get('/api/state');
  return {
    folders: st.folders.map(({ id, name, paused }) => ({ id, name, paused })).sort((x, y) => (x.id < y.id ? -1 : 1)),
    subjects: st.subjects.map(({ name, folderId, paused }) => ({ name, folderId, paused })).sort((x, y) => (x.name < y.name ? -1 : 1)),
  };
};

test('backup v3 leva pastas e folderId/paused; ida e volta igual (substituir e juntar)', async () => {
  await seedBackup();
  const before = await state();
  const file = JSON.parse(JSON.stringify(await buildBackup()));
  assert.equal(file.version, 3);
  assert.equal(file.folders.length, 2);
  assert.deepEqual(Object.keys(file.folders[0]).sort(), ['created', 'id', 'name', 'paused', 'updated']);
  const { data, summary } = parseBackup(JSON.stringify(file));
  assert.equal(summary.folders, 2);
  await applyBackup(data, 'replace');
  assert.deepEqual(await state(), before);
  // "Substituir tudo" manda as pastas atuais para a lixeira junto com as matérias
  const trash = await get('/api/trash');
  assert.deepEqual(trash.items.map((e) => e.kind).sort(), ['folder', 'folder', 'subject', 'subject']);
  await wipe();
  await applyBackup(parseBackup(JSON.stringify(file)).data, 'merge');
  assert.deepEqual(await state(), before);
});

test('juntar pastas: por id, fica a modificada mais recentemente; folderId que aponta para pasta nenhuma vira null', async () => {
  const { f } = await seedBackup();
  const file = JSON.parse(JSON.stringify(await buildBackup()));
  file.folders.find((x) => x.id === f.id).name = 'Velho';
  file.folders.find((x) => x.id === f.id).updated -= 1000;
  await applyBackup(parseBackup(JSON.stringify(file)).data, 'merge');
  assert.equal((await row('folders', f.id)).name, '1º período', 'a do banco é mais nova');
  file.folders.find((x) => x.id === f.id).updated = Date.now() + 10_000;
  await applyBackup(parseBackup(JSON.stringify(file)).data, 'merge');
  assert.equal((await row('folders', f.id)).name, 'Velho');

  await wipe();
  const orphan = JSON.parse(JSON.stringify(file));
  orphan.folders = [];
  await applyBackup(parseBackup(JSON.stringify(orphan)).data, 'replace');
  assert.ok((await get('/api/state')).subjects.every((s) => s.folderId === null));
});

test('backups v1 e v2 continuam importando (sem pastas, tudo em Sem pasta e ativo)', async () => {
  await seed('A'); await seed('B');
  const file = JSON.parse(JSON.stringify(await buildBackup()));
  for (const v of [1, 2]) {
    const f = structuredClone(file);
    f.version = v;
    delete f.folders;
    for (const s of f.subjects) { delete s.folderId; delete s.paused; if (v === 1) delete s.icon; }
    await wipe();
    await applyBackup(parseBackup(JSON.stringify(f)).data, 'replace');
    const st = await get('/api/state');
    assert.equal(st.subjects.length, 2, `v${v}`);
    assert.ok(st.subjects.every((s) => s.folderId === null && s.paused === false), `v${v}`);
    assert.deepEqual(st.folders, []);
  }
  // num arquivo antigo, pasta é sinal de arquivo forjado
  const forged = { ...structuredClone(file), version: 2 };
  forged.folders = [{ id: '00000000-0000-4000-8000-000000000001', name: 'x', paused: false, created: Date.now() }];
  assert.throws(() => parseBackup(JSON.stringify(forged)), (e) => e instanceof BackupError && /backup antigo/.test(e.message));
});

test('backups forjados com pastas são recusados', async () => {
  await seedBackup();
  const ok = JSON.parse(JSON.stringify(await buildBackup()));
  const f0 = ok.folders[0];
  const s0 = ok.subjects[0];
  const many = Array.from({ length: MAX_FOLDERS + 1 }, (_, i) => ({ ...f0, id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}` }));
  const cases = [
    [{ ...ok, subjects: [{ ...s0, folderId: 'pasta-1' }, ...ok.subjects.slice(1)] }, /pasta ou pausa/],
    [{ ...ok, subjects: [{ ...s0, folderId: 42 }, ...ok.subjects.slice(1)] }, /pasta ou pausa/],
    [{ ...ok, subjects: [{ ...s0, paused: 'true' }, ...ok.subjects.slice(1)] }, /pasta ou pausa/],
    [{ ...ok, folders: [{ ...f0, name: 'x'.repeat(81) }] }, /pasta inválida/],
    [{ ...ok, folders: [{ ...f0, name: '   ' }] }, /pasta inválida/],
    [{ ...ok, folders: [{ ...f0, paused: 0 }] }, /pasta inválida/],
    [{ ...ok, folders: [{ ...f0, id: 'nao-e-uuid' }] }, /identificador/],
    [{ ...ok, folders: [f0, f0] }, /repetido/],
    [{ ...ok, folders: 'x' }, /folders/],
    [{ ...ok, folders: many }, /pastas demais/],
  ];
  for (const [d, re] of cases) {
    assert.throws(() => parseBackup(JSON.stringify(d)), (e) => e instanceof BackupError && re.test(e.message), re.source);
  }
  const proto = JSON.stringify(ok).replace(`"id":"${f0.id}"`, `"id":"${f0.id}","__proto__":{"paused":false}`);
  assert.ok(proto.includes('__proto__'));
  assert.throws(() => parseBackup(proto), (e) => e instanceof BackupError && /não permitidos/.test(e.message));
  // campo estranho numa pasta não chega ao banco (lista branca ao gravar)
  const extra = structuredClone(ok);
  extra.folders[0].hack = '<img src=x>';
  await applyBackup(parseBackup(JSON.stringify(extra)).data, 'replace');
  assert.deepEqual(Object.keys(await row('folders', f0.id)).sort(), ['created', 'id', 'name', 'paused', 'updated']);
});
