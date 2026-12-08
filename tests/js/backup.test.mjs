// Backup: exportar -> importar (substituir/juntar), validação, atomicidade, campo `updated` e upgrade do banco.
import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../../static/local-api.js';
import { tx, closeDB, openDB, DB_NAME, DB_VERSION } from '../../static/store.js';
import {
  buildBackup, parseBackup, applyBackup, BackupError, reminderDue, daysAgoText, markBackupDone, getBackupInfo,
  snoozeBackupReminder, backupFileName, REMINDER_DAYS,
} from '../../static/backup.js';

const STORES = ['subjects', 'decks', 'cards', 'revlog', 'images', 'settings'];

async function wipe() {
  await closeDB();
  await new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = res; r.onerror = () => rej(r.error); });
}
beforeEach(wipe);

async function call(method, path, body, status = 200) {
  const r = await handle(method, path, body);
  assert.equal(r.status, status, `${method} ${path}: ${JSON.stringify(r.body)}`);
  return r.body;
}
const png = (n) => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n, 255 - n, 7, 0, 1, 2, 3])], { type: 'image/png' });
const side = (t, imgs = []) => ({ t, imgs });

/** Monta um banco com 2 matérias, baralhos, cards (um com 2 imagens), revisões e configurações. */
async function seed() {
  const s1 = await call('POST', '/api/subjects', { name: 'Anatomia', color: '#2f9e6a' });
  const s2 = await call('POST', '/api/subjects', { name: 'Direito', color: '#d6457a' });
  const d1 = await call('POST', '/api/decks', { subjectId: s1.id, name: 'Nervos' });
  const d2 = await call('POST', '/api/decks', { subjectId: s2.id, name: 'Civil' });
  const i1 = (await call('POST', '/api/images', png(1))).url, i2 = (await call('POST', '/api/images', png(2))).url;
  const c1 = await call('POST', '/api/cards', { deckId: d1.id, front: side('F1', [i1]), back: side('B1', [i2]) });
  const c2 = await call('POST', '/api/cards', { deckId: d2.id, front: side('F2'), back: side('B2') });
  await call('POST', `/api/cards/${c1.id}/review`, { rating: 3 });
  await call('POST', `/api/cards/${c1.id}/review`, { rating: 1 });
  await call('POST', `/api/cards/${c2.id}/review`, { rating: 4 });
  await call('PUT', '/api/settings', { newPerDay: 33, retention: 0.85 });
  return { s1, s2, d1, d2, c1, c2 };
}

/** Todo o conteúdo do banco, com as imagens em bytes, para comparar. */
async function snapshot() {
  const raw = await tx(STORES, 'readonly', async (t) => {
    const o = {};
    for (const s of STORES) o[s] = await t.all(s);
    return o;
  });
  for (const s of STORES) raw[s].sort((a, b) => (a.id < b.id ? -1 : 1));
  raw.images = await Promise.all(raw.images.map(async (im) => ({
    id: im.id, type: im.type, created: im.created, bytes: [...new Uint8Array(await im.blob.arrayBuffer())], blobType: im.blob.type,
  })));
  return raw;
}
const roundTrip = (data) => parseBackup(JSON.stringify(data));

test('exportar e importar "substituir" num banco vazio dá dados idênticos (imagens byte a byte)', async () => {
  await seed();
  const before = await snapshot();
  assert.equal(before.images.length, 2);
  const file = JSON.stringify(await buildBackup());
  await wipe();
  const { data, summary } = parseBackup(file);
  assert.deepEqual([summary.subjects, summary.decks, summary.cards, summary.images], [2, 2, 2, 2]);
  await applyBackup(data, 'replace');
  assert.deepEqual(await snapshot(), before);
});

test('o arquivo tem o formato combinado', async () => {
  await seed();
  const d = await buildBackup();
  assert.equal(d.format, 'lembra-backup');
  assert.equal(d.version, 3);
  assert.ok(!isNaN(Date.parse(d.exportedAt)));
  assert.equal(typeof d.appVersion, 'string');
  assert.deepEqual([d.settings.newPerDay, d.settings.retention], [33, 0.85]);
  assert.ok(d.images.every((i) => i.id && i.type && typeof i.base64 === 'string'));
  assert.match(backupFileName(), /^lembra-backup-\d{4}-\d{2}-\d{2}\.lembra$/);
});

test('"substituir" apaga o que havia antes', async () => {
  const a = await seed();
  const file = JSON.stringify(await buildBackup());
  await call('POST', '/api/subjects', { name: 'Só aqui' });
  await call('DELETE', `/api/cards/${a.c2.id}`);
  await applyBackup(parseBackup(file).data, 'replace');
  const st = await call('GET', '/api/state');
  assert.deepEqual(st.subjects.map((s) => s.name).sort(), ['Anatomia', 'Direito']);
  assert.equal(st.cards.length, 2);
});

test('"juntar": o mesmo registro nos dois lados fica com o modificado mais recente', async () => {
  const a = await seed();
  const old = JSON.stringify(await buildBackup());          // estado A
  await new Promise((r) => setTimeout(r, 5));
  await call('PUT', `/api/subjects/${a.s1.id}`, { name: 'Anatomia (aqui, mais novo)', color: '#2f9e6a' });
  // o backup é mais velho: o que está aqui vence
  await applyBackup(parseBackup(old).data, 'merge');
  assert.equal((await call('GET', '/api/state')).subjects.find((s) => s.id === a.s1.id).name, 'Anatomia (aqui, mais novo)');

  // agora o backup é mais novo: ele vence, e o que só existe no backup entra
  const newer = JSON.parse(old);
  const t0 = Date.now() + 10_000;
  newer.subjects.find((s) => s.id === a.s1.id).name = 'Anatomia (do backup, mais novo)';
  newer.subjects.find((s) => s.id === a.s1.id).updated = t0;
  newer.cards.find((c) => c.id === a.c2.id).back.t = 'B2 do backup (velho)';
  newer.cards.find((c) => c.id === a.c2.id).updated = 1; // velho: perde
  await applyBackup(roundTrip(newer).data, 'merge');
  const st = await call('GET', '/api/state');
  assert.equal(st.subjects.find((s) => s.id === a.s1.id).name, 'Anatomia (do backup, mais novo)');
  assert.equal(st.cards.find((c) => c.id === a.c2.id).back.t, 'B2');
});

test('"juntar": traz o que só existe no backup e mantém o que só existe aqui; excluir não propaga', async () => {
  const a = await seed();
  const file = JSON.stringify(await buildBackup());
  await wipe();                                        // "outro aparelho", vazio
  const other = await call('POST', '/api/subjects', { name: 'Só do outro aparelho' });
  await applyBackup(parseBackup(file).data, 'merge');
  let st = await call('GET', '/api/state');
  assert.deepEqual(st.subjects.map((s) => s.name).sort(), ['Anatomia', 'Direito', 'Só do outro aparelho']);
  assert.ok(st.subjects.some((s) => s.id === other.id));
  // excluir aqui e juntar de novo traz de volta (excluir não vale entre aparelhos)
  await call('DELETE', `/api/subjects/${a.s2.id}`);
  await applyBackup(parseBackup(file).data, 'merge');
  st = await call('GET', '/api/state');
  assert.ok(st.subjects.some((s) => s.id === a.s2.id));
});

test('"juntar" não duplica histórico nem imagens, nem ao repetir', async () => {
  await seed();
  const file = JSON.stringify(await buildBackup());
  const before = await snapshot();
  await applyBackup(parseBackup(file).data, 'merge');
  await applyBackup(parseBackup(file).data, 'merge');
  const after = await snapshot();
  assert.equal(after.revlog.length, before.revlog.length);
  assert.equal(after.images.length, before.images.length);
  assert.deepEqual(after, before);
});

test('"juntar" leva o histórico para o baralho em que o card ficou', async () => {
  const a = await seed();
  const file = JSON.stringify(await buildBackup());
  await new Promise((r) => setTimeout(r, 5));
  // aqui o card c1 foi movido para o baralho d2 (mais novo que o backup)
  await call('PUT', `/api/cards/${a.c1.id}`, { deckId: a.d2.id, front: side('F1', a.c1.front.imgs), back: side('B1', a.c1.back.imgs) });
  await applyBackup(parseBackup(file).data, 'merge');
  const logs = (await snapshot()).revlog.filter((r) => r.cardId === a.c1.id);
  assert.ok(logs.length === 2 && logs.every((r) => r.deckId === a.d2.id));
});

test('configurações: no "juntar" vale a mais recente', async () => {
  await seed();
  const file = JSON.parse(JSON.stringify(await buildBackup()));
  file.settings = { newPerDay: 5, retention: 0.8, updated: 1 };           // velha
  await applyBackup(roundTrip(file).data, 'merge');
  assert.deepEqual((await call('GET', '/api/state')).settings, { newPerDay: 33, retention: 0.85 });
  file.settings.updated = Date.now() + 10_000;                              // nova
  await applyBackup(roundTrip(file).data, 'merge');
  assert.deepEqual((await call('GET', '/api/state')).settings, { newPerDay: 5, retention: 0.8 });
});

test('arquivos inválidos ou de versão desconhecida são recusados com mensagem clara', async () => {
  const ok = JSON.parse(JSON.stringify(await (async () => { await seed(); return buildBackup(); })()));
  const cases = [
    ['isto não é json', /não é um backup/],
    ['{"a":1}', /não é um backup/],
    [JSON.stringify({ ...ok, format: 'outro' }), /não é um backup/],
    [JSON.stringify({ ...ok, version: 4 }), /mais nova/],
    [JSON.stringify({ ...ok, version: 0 }), /danificado/],
    [JSON.stringify({ ...ok, cards: 'x' }), /danificado/],
    [JSON.stringify({ ...ok, decks: [{ ...ok.decks[0], subjectId: '00000000-0000-4000-8000-000000000000' }] }), /sem matéria/],
    [JSON.stringify({ ...ok, images: [] }), /falta uma imagem/],
    [JSON.stringify({ ...ok, images: ok.images.map((i) => ({ ...i, base64: '###' })) }), /imagem inválida/],
    [JSON.stringify({ ...ok, settings: { newPerDay: 5, retention: 0.99 } }), /configurações/],
  ];
  for (const [text, re] of cases) {
    assert.throws(() => parseBackup(text), (e) => e instanceof BackupError && re.test(e.message), text.slice(0, 40));
  }
});

test('backups forjados (ids, cores, nomes, números, campos estranhos) são recusados', async () => {
  await seed();
  const ok = JSON.parse(JSON.stringify(await buildBackup()));
  const evil = (fn) => { const d = structuredClone(ok); fn(d); return JSON.stringify(d); };
  const XSS = '"><img src=x onerror=alert(1)>';
  const cases = {
    'id de matéria com aspas/HTML': (d) => { d.subjects[0].id = XSS; },
    'id de matéria com 36 caracteres fora do formato': (d) => { d.subjects[0].id = '"'.repeat(36); },
    'id de baralho com HTML': (d) => { d.decks[0].id = '<b>' + d.decks[0].id.slice(3); },
    'id de card com aspas': (d) => { d.cards[0].id = `x" onclick="alert(1)`; },
    'id de histórico com HTML': (d) => { d.revlog[0].id = XSS; },
    'id de imagem inválido': (d) => { d.images[0].id = XSS; },
    'subjectId com HTML': (d) => { d.decks[0].subjectId = XSS; },
    'deckId do card com HTML': (d) => { d.cards[0].deckId = XSS; },
    'cardId do histórico com HTML': (d) => { d.revlog[0].cardId = XSS; },
    'deckId do histórico com HTML': (d) => { d.revlog[0].deckId = XSS; },
    'cor com CSS': (d) => { d.subjects[0].color = 'red;background:url(//evil.example/x)'; },
    'cor com 3 dígitos': (d) => { d.subjects[0].color = '#fff'; },
    'nome de matéria gigante': (d) => { d.subjects[0].name = 'a'.repeat(61); },
    'nome de matéria vazio': (d) => { d.subjects[0].name = ''; },
    'nome de baralho gigante': (d) => { d.decks[0].name = 'b'.repeat(100_000); },
    'nome que não é texto': (d) => { d.decks[0].name = { toString: 1 }; },
    'texto de card gigante': (d) => { d.cards[0].front.t = 'x'.repeat(10_001); },
    'imagens demais num card': (d) => { d.cards[0].back.imgs = Array(7).fill(d.cards[0].back.imgs[0]); },
    'due infinito (vira null no JSON)': (d) => { d.cards[0].due = Infinity; },
    'due em texto': (d) => { d.cards[0].due = '2026-01-01'; },
    'data a 200 anos': (d) => { d.cards[0].created = Date.now() + 200 * 365 * 86_400_000; },
    'data negativa (antes de 1926)': (d) => { d.cards[0].last = -2e12; },
    's negativo': (d) => { d.cards[0].s = -3; },
    's gigante': (d) => { d.cards[0].s = 1e300; },
    'd acima de 10': (d) => { d.cards[0].d = 11; },
    'd abaixo de 1 num card estudado': (d) => { d.cards[0].d = 0.5; },
    'reps fracionário': (d) => { d.cards[0].reps = 1.5; },
    'lapses negativo': (d) => { d.cards[0].lapses = -1; },
    'estado desconhecido': (d) => { d.cards[0].state = 'hacked'; },
    'nota do histórico fora de 1–4': (d) => { d.revlog[0].g = 9; },
    'ts do histórico absurdo': (d) => { d.revlog[0].ts = 1e20; },
    'prev do histórico desconhecido': (d) => { d.revlog[0].prev = '<x>'; },
    'examMode em texto': (d) => { d.subjects[0].examMode = 'true'; },
    'examUntil em formato errado': (d) => { d.subjects[0].examUntil = '31/12/2026'; },
    'examUntil com data impossível': (d) => { d.subjects[0].examUntil = '2026-02-31'; },
    'updated em texto': (d) => { d.decks[0].updated = 'agora'; },
    'cards demais': (d) => { d.cards = Array(100_001).fill(d.cards[0]); },
  };
  for (const [name, fn] of Object.entries(cases)) {
    assert.throws(() => parseBackup(evil(fn)), BackupError, name);
  }
  // __proto__ / constructor como chave (em qualquer nível) não entram
  const t = JSON.stringify(ok);
  for (const [name, text] of Object.entries({
    '__proto__ no topo': t.replace('{"format"', '{"__proto__":{"admin":true},"format"'),
    '__proto__ num card': t.replace('"front":', '"__proto__":{"x":1},"front":'),
    'constructor numa matéria': t.replace('"color":', '"constructor":{"prototype":{}},"color":'),
    '__proto__ escrito com escape': t.replace('"front":', '"\\u005f_proto__":{"x":1},"front":'),
  })) {
    assert.notEqual(text, t, name);
    assert.throws(() => parseBackup(text), (e) => e instanceof BackupError && /não permitidos/.test(e.message), name);
  }
  // arquivo grande demais é recusado antes de ler o JSON
  assert.throws(() => parseBackup(' '.repeat(200 * 1024 * 1024 + 1)), (e) => e instanceof BackupError && /grande demais/.test(e.message));
  // e o backup verdadeiro, exportado pelo app, continua passando
  assert.equal(parseBackup(t).summary.cards, 2);
});

test('importar grava só os campos conhecidos (campos extras do arquivo são ignorados)', async () => {
  await seed();
  const before = await snapshot();
  const d = JSON.parse(JSON.stringify(await buildBackup()));
  d.subjects[0].onclick = 'alert(1)'; d.decks[0].html = '<b>x</b>';
  d.cards[0].extra = { big: 'x'.repeat(1000) }; d.cards[0].front.evil = 1;
  d.revlog[0].junk = true; d.images[0].blob = 'nao'; d.settings.theme = 'hack';
  await applyBackup(parseBackup(JSON.stringify(d)).data, 'replace');
  const after = await snapshot();
  assert.deepEqual(after, before);
  const hasKey = (o, k) => JSON.stringify(o).includes(`"${k}"`);
  for (const k of ['onclick', 'html', 'extra', 'evil', 'junk', 'theme']) assert.ok(!hasKey(after, k), k);
});

test('arquivo inválido não altera nada; falha no meio da importação desfaz tudo', async () => {
  await seed();
  const before = await snapshot();
  assert.throws(() => parseBackup('lixo'), BackupError);
  assert.deepEqual(await snapshot(), before);

  // dado que passa pela leitura, mas quebra no meio da gravação (histórico sem id): nada muda, nem no "substituir"
  const good = (await buildBackup());
  const broken = { ...good, revlog: [...good.revlog, { cardId: good.cards[0].id, deckId: good.cards[0].deckId, ts: 1, g: 3 }] };
  for (const mode of ['merge', 'replace']) {
    await assert.rejects(applyBackup(broken, mode));
    assert.deepEqual(await snapshot(), before, `modo ${mode}`);
  }
});

test('toda gravação preenche `updated`', async () => {
  const t0 = Date.now();
  const s = await call('POST', '/api/subjects', { name: 'X' });
  const d = await call('POST', '/api/decks', { subjectId: s.id, name: 'D' });
  const c = await call('POST', '/api/cards', { deckId: d.id, front: side('a'), back: side('b') });
  const upd = async () => ({
    s: (await tx(['subjects'], 'readonly', (t) => t.get('subjects', s.id))).updated,
    d: (await tx(['decks'], 'readonly', (t) => t.get('decks', d.id))).updated,
    c: (await tx(['cards'], 'readonly', (t) => t.get('cards', c.id))).updated,
  });
  let u = await upd();
  assert.ok(u.s >= t0 && u.d >= t0 && u.c >= t0);
  await new Promise((r) => setTimeout(r, 5));
  await call('PUT', `/api/subjects/${s.id}`, { name: 'Y', color: '#2f9e6a' });
  await call('PUT', `/api/decks/${d.id}`, { name: 'E' });
  await call('POST', `/api/cards/${c.id}/review`, { rating: 3 });
  const u2 = await upd();
  assert.ok(u2.s > u.s && u2.d > u.d && u2.c > u.c);
  await call('PUT', '/api/settings', { newPerDay: 7, retention: 0.9 });
  assert.ok((await tx(['settings'], 'readonly', (t) => t.get('settings', 'local'))).updated >= t0);
});

test('upgrade do banco: dados que já existiam ganham `updated` (sem perder nada)', async () => {
  assert.equal(DB_VERSION, 4);
  // banco na versão 1, como estava antes (sem `updated`)
  await new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const n of ['subjects', 'decks', 'cards', 'revlog', 'images', 'settings']) db.createObjectStore(n, { keyPath: 'id' });
      db.createObjectStore('meta', { keyPath: 'k' });
    };
    r.onsuccess = () => {
      const db = r.result, t = db.transaction(['subjects', 'cards', 'settings'], 'readwrite');
      t.objectStore('subjects').put({ id: 's', name: 'Velha', color: '#2f9e6a', created: 1000 });
      t.objectStore('cards').put({ id: 'c', deckId: 'd', created: 2000, last: 5000, front: { t: 'a', imgs: [] }, back: { t: 'b', imgs: [] } });
      t.objectStore('cards').put({ id: 'c2', deckId: 'd', created: 3000, last: 0 });
      t.objectStore('settings').put({ id: 'local', newPerDay: 9, retention: 0.9 });
      t.oncomplete = () => { db.close(); res(); };
      t.onerror = () => rej(t.error);
    };
    r.onerror = () => rej(r.error);
  });
  await openDB();
  const get = (store, id) => tx([store], 'readonly', (t) => t.get(store, id));
  assert.equal((await get('subjects', 's')).updated, 1000);
  assert.equal((await get('cards', 'c')).updated, 5000);   // o mais recente entre criação e último estudo
  assert.equal((await get('cards', 'c2')).updated, 3000);
  assert.equal((await get('settings', 'local')).updated, 0);
  assert.equal((await get('subjects', 's')).name, 'Velha');
  assert.deepEqual(await tx(['trash', 'trash_data'], 'readonly', async (t) => [await t.all('trash'), await t.all('trash_data')]), [[], []]);
});

test('lembrete de backup: só com cards e passados 7 dias; "Depois" esconde por 3 dias', async () => {
  const day = 86_400_000, now = Date.now();
  assert.equal(reminderDue({ last: null, snoozeUntil: null }, 0, now), false);       // sem cards
  assert.equal(reminderDue({ last: null, snoozeUntil: null }, 5, now), true);        // nunca
  assert.equal(REMINDER_DAYS, 3);
  assert.equal(reminderDue({ last: now - 2 * day, snoozeUntil: null }, 5, now), false);      // 2 dias: ainda não
  assert.equal(reminderDue({ last: now - 3 * day, snoozeUntil: null }, 5, now), false);      // exatamente 3: ainda não
  assert.equal(reminderDue({ last: now - 3 * day - 1, snoozeUntil: null }, 5, now), true);   // passou de 3
  assert.equal(reminderDue({ last: now - 4 * day, snoozeUntil: null }, 5, now), true);       // 4 dias: sim
  assert.equal(reminderDue({ last: now - 4 * day, snoozeUntil: now + day }, 5, now), false); // "Depois" ativo
  assert.equal(reminderDue({ last: now - 4 * day, snoozeUntil: now - 1 }, 5, now), true);    // "Depois" venceu
  assert.equal(reminderDue({ last: null, snoozeUntil: now + day }, 5, now), false);          // nunca, mas com "Depois"
  assert.equal(daysAgoText(null), 'nunca');
  assert.equal(daysAgoText(now - 3 * day, now), 'há 3 dias');
  assert.equal(daysAgoText(now - day, now), 'há 1 dia');
  assert.equal(daysAgoText(now, now), 'hoje');
  await markBackupDone(); await snoozeBackupReminder(3);
  const i = await getBackupInfo();
  assert.ok(i.last <= Date.now() && i.snoozeUntil > Date.now() + 2.9 * day);
  assert.equal(reminderDue(i, 5), false);
});

test('o backup não leva as marcas deste aparelho (último backup)', async () => {
  await markBackupDone();
  const d = await buildBackup();
  assert.ok(!('meta' in d));
});
