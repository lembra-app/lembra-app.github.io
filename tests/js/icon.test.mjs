// Ícone (emoji) da matéria: validação na API local e no backup (formato versão 2).
import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle, validIcon, _graphemesFallback } from '../../static/local-api.js';
import { closeDB, DB_NAME } from '../../static/store.js';
import { buildBackup, parseBackup, applyBackup, BackupError, VERSION } from '../../static/backup.js';
import * as OldApp from './fixtures/backup-v1-app.mjs';

beforeEach(async () => {
  await closeDB();
  await new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = res; r.onerror = () => rej(r.error); });
});
const call = (m, p, b) => handle(m, p, b);
async function ok(m, p, b) { const r = await call(m, p, b); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; }
const subject = (icon, extra = {}) => ({ name: 'Anatomia', color: '#2f9e6a', ...(icon === undefined ? {} : { icon }), ...extra });

const VALID = ['📚', '🧠', '⚖️', '⚖', '👩‍⚕️', '🧑🏽‍🔬', '👍🏽', '🏳️‍🌈', '❤️‍🔥', '🇧🇷', '🧑🏻‍❤️‍💋‍🧑🏼'];
const INVALID = ['📚📚', '🌸✨', 'a', 'A', 'abc', '<b>', '<b>📚</b>', '🌸a', '1', '1️⃣', '#', 'x'.repeat(17), '📚'.repeat(9),
  '"><img src=x onerror=alert(1)>', '‍', '️', '🇧', 'é', '​', 123, true, {}, []];

test('validIcon: um emoji só (com ZWJ, tom de pele, seletor de variação, bandeira)', () => {
  for (const v of VALID) assert.equal(validIcon(v), true, v);
  for (const v of INVALID) assert.equal(validIcon(v), false, JSON.stringify(v));
  assert.equal(validIcon(' 📚'), false, 'espaços em volta não (a API apara antes)');
  assert.equal(validIcon('👨‍👩‍👧‍👦'), true);
  assert.equal(validIcon('🧑🏻‍❤️‍💋‍🧑🏼🧑🏻‍❤️‍💋‍🧑🏼'), false, 'mais de 16 unidades');
});

test('contagem sem Intl.Segmenter (Safari antigo) concorda com o Segmenter nos casos comuns', () => {
  for (const v of VALID) assert.equal(_graphemesFallback(v), 1, v);
  for (const v of ['📚📚', '🌸✨', '🇧🇷🇧🇷']) assert.equal(_graphemesFallback(v), 2, v);
});

test('criar e editar matéria com ícone', async () => {
  const semIcone = await ok('POST', '/api/subjects', subject(undefined));
  assert.equal(semIcone.icon, null);

  const s = await ok('POST', '/api/subjects', subject('📚'));
  assert.equal(s.icon, '📚');
  const zwj = await ok('POST', '/api/subjects', subject(' 👩‍⚕️ '));
  assert.equal(zwj.icon, '👩‍⚕️', 'apara espaços');

  // editar: troca, mantém quando não vem `icon`, e texto vazio / null tira o ícone
  assert.equal((await ok('PUT', `/api/subjects/${s.id}`, subject('🧬'))).icon, '🧬');
  assert.equal((await ok('PUT', `/api/subjects/${s.id}`, subject(undefined, { name: 'Outra' }))).icon, '🧬');
  assert.equal((await ok('PUT', `/api/subjects/${s.id}`, subject(''))).icon, null);
  assert.equal((await ok('PUT', `/api/subjects/${s.id}`, subject('⚖️'))).icon, '⚖️');
  assert.equal((await ok('PUT', `/api/subjects/${s.id}`, subject(null))).icon, null);

  const st = await ok('GET', '/api/state');
  assert.deepEqual(st.subjects.map((x) => x.icon).sort(), [null, null, '👩‍⚕️'].sort());
});

test('ícone inválido é recusado com o erro de sempre (422 "Dados inválidos.")', async () => {
  const s = await ok('POST', '/api/subjects', subject('📚'));
  for (const v of ['📚📚', 'texto comum', '<b>', 'x'.repeat(500), '🌸a', 42, { x: 1 }]) {
    for (const [m, p] of [['POST', '/api/subjects'], ['PUT', `/api/subjects/${s.id}`]]) {
      const r = await call(m, p, subject(v));
      assert.equal(r.status, 422, `${m} ${JSON.stringify(v)}`);
      assert.equal(r.body.detail, 'Dados inválidos.');
    }
  }
  assert.equal((await ok('GET', '/api/state')).subjects.length, 1, 'nada foi criado');
  assert.equal((await ok('GET', '/api/state')).subjects[0].icon, '📚', 'nada foi alterado');
});

// ---------- backup ----------
async function seed() {
  const a = await ok('POST', '/api/subjects', subject('👩‍⚕️'));
  const b = await ok('POST', '/api/subjects', { name: 'Direito', color: '#d6457a' });
  const d = await ok('POST', '/api/decks', { subjectId: a.id, name: 'Nervos' });
  await ok('POST', '/api/cards', { deckId: d.id, front: { t: 'P', imgs: [] }, back: { t: 'R', imgs: [] } });
  return { a, b };
}
const icons = async () => Object.fromEntries((await ok('GET', '/api/state')).subjects.map((s) => [s.name, s.icon]));

test('exportar gera versão 2 e importar preserva o ícone (substituir e juntar)', async () => {
  await seed();
  const file = JSON.parse(JSON.stringify(await buildBackup()));
  assert.equal(VERSION, 2);
  assert.equal(file.version, 2);
  for (const mode of ['replace', 'merge']) {
    await applyBackup(parseBackup(JSON.stringify(file)).data, mode);
    assert.deepEqual(await icons(), { Anatomia: '👩‍⚕️', Direito: null }, mode);
  }
});

test('backup versão 1 (antigo, sem ícone) continua importando', async () => {
  await seed();
  const v1 = JSON.parse(JSON.stringify(await buildBackup()));
  v1.version = 1;
  for (const s of v1.subjects) delete s.icon;
  const { data, summary } = parseBackup(JSON.stringify(v1));
  assert.equal(summary.subjects, 2);
  await applyBackup(data, 'replace');
  assert.deepEqual(await icons(), { Anatomia: null, Direito: null });
});

test('versão 1 com campo icon é recusada; versão 2 com ícone hostil é recusada', async () => {
  await seed();
  const base = JSON.parse(JSON.stringify(await buildBackup()));
  const mk = (version, icon) => { const d = structuredClone(base); d.version = version; d.subjects[0].icon = icon; return JSON.stringify(d); };
  for (const icon of ['📚', null, '']) {
    assert.throws(() => parseBackup(mk(1, icon)), (e) => e instanceof BackupError && /ícone/.test(e.message), `v1 com icon ${JSON.stringify(icon)}`);
  }
  for (const icon of ['"><img src=x onerror=alert(1)>', '<b>', '📚📚', 'A', '', ' 📚', 'x'.repeat(100), 7, true, { a: 1 }, ['📚']]) {
    assert.throws(() => parseBackup(mk(2, icon)), (e) => e instanceof BackupError && /ícone/.test(e.message), `v2 com icon ${JSON.stringify(icon)}`);
  }
  for (const icon of ['📚', '👩‍⚕️', '🇧🇷', null]) assert.doesNotThrow(() => parseBackup(mk(2, icon)), JSON.stringify(icon));
});

test('um app antigo (formato 1) recusa o arquivo novo com "atualize o app"', async () => {
  await seed();
  const text = JSON.stringify(await buildBackup());
  assert.equal(OldApp.VERSION, 1);
  assert.throws(() => OldApp.parseBackup(text), (e) => e instanceof OldApp.BackupError && /versão mais nova do Lembra\. Atualize o app/.test(e.message));
});
