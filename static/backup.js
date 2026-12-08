// Backup e restauração dos dados do aparelho (arquivo .lembra = JSON).
//
// Formato: { format:"lembra-backup", version:3, exportedAt, appVersion, settings, folders, subjects, decks,
//            cards, revlog, images:[{ id, type, base64, created }] }
// Versões: 1 = original; 2 = matérias podem ter `icon` (um emoji ou null); 3 = `folders` ({ id, name, paused,
// created, updated }) e, na matéria, `folderId` (pasta ou null) e `paused`. Lê 1, 2 e 3; exporta sempre 3.
// Um app antigo recusa um arquivo mais novo com "atualize o app".
// Importar nunca deixa o banco pela metade: a validação roda antes e a gravação é uma transação só.

import { tx } from './store.js';
import { isoDay, validDate, validIcon, moveToTrash, moveFolderToTrash, TRASH_DAYS } from './local-api.js';
import { FOLDER_NAME_MAX, MAX_FOLDERS } from './filas.js';
import { APP_VERSION } from './version.js';

export const FORMAT = 'lembra-backup';
export const VERSION = 3;
const DATA_STORES = ['subjects', 'decks', 'cards', 'revlog', 'images', 'settings', 'folders'];
const STATES = new Set(['new', 'learning', 'relearning', 'review']);

export class BackupError extends Error {}
const bad = (msg) => new BackupError(msg);
const NOT_BACKUP = 'Este arquivo não é um backup do Lembra.';

// ---------- base64 <-> Blob ----------
async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function base64ToBlob(b64, type) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

// ---------- exportar ----------
/** Foto consistente de todos os dados (uma transação de leitura só). */
export async function buildBackup() {
  const snap = await tx(DATA_STORES, 'readonly', async (t) => {
    const out = {};
    for (const s of DATA_STORES) out[s] = await t.all(s);
    return out;
  });
  const images = [];
  for (const im of snap.images) {
    images.push({ id: im.id, type: im.type, base64: await blobToBase64(im.blob), created: im.created });
  }
  const st = snap.settings.find((r) => r.id === 'local');
  return {
    format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), appVersion: APP_VERSION,
    settings: st ? { newPerDay: st.newPerDay, retention: st.retention, updated: st.updated ?? 0 } : null,
    folders: snap.folders.map((f) => ({ id: f.id, name: f.name, paused: f.paused === true, created: f.created, updated: f.updated ?? f.created })),
    subjects: snap.subjects, decks: snap.decks, cards: snap.cards, revlog: snap.revlog, images,
  };
}

export const backupFileName = () => `lembra-backup-${isoDay()}.lembra`;

/** Gera o arquivo do backup. */
export async function makeBackupFile() {
  const data = await buildBackup();
  const file = new File([JSON.stringify(data)], backupFileName(), { type: 'application/json' });
  return { file, summary: summarize(data) };
}

export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Entrega o arquivo: folha de compartilhar (Arquivos/iCloud no iPad e iPhone) se houver, senão baixa.
 * Devolve 'shared' | 'downloaded' | 'cancelled' | 'blocked' (o navegador exigiu um toque novo: a tela
 * oferece o botão de novo).
 */
export async function deliverBackup(file) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Backup do Lembra' });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
      return 'blocked';
    }
  }
  downloadFile(file);
  return 'downloaded';
}

// ---------- validar ----------
// O arquivo vem de fora (pode ter sido editado à mão ou forjado): tudo é conferido campo a campo antes de
// gravar, com as mesmas regras da tela e do local-api.js, e só os campos conhecidos são gravados.
export const MAX_FILE_BYTES = 200 * 1024 * 1024;
export const LIMITS = { subjects: 10_000, decks: 50_000, cards: 100_000, revlog: 3_000_000, images: 50_000, folders: MAX_FOLDERS };
const MAX_NAME = 60, MAX_TEXT = 10_000, MAX_IMGS = 6;
const MAX_STABILITY = 1e6, MAX_COUNT = 1e6, MAX_ELAPSED = 1e6;
const SPAN = 100 * 365.25 * 86_400_000; // datas aceitas: até 100 anos antes ou depois de agora
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const ID_RE = /^[0-9a-f-]{36}$/; // mesmo formato do newId()
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const B64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const IMG_REF_RE = /^\/media\/([0-9a-f-]{36})$/;
const isId = (v) => typeof v === 'string' && ID_RE.test(v);
const isName = (v) => typeof v === 'string' && v.length >= 1 && v.length <= MAX_NAME;
const count = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_COUNT;
const inRange = (v, a, b) => num(v) && v >= a && v <= b;

export function summarize(d) {
  return {
    folders: (d.folders || []).length,
    subjects: d.subjects.length, decks: d.decks.length, cards: d.cards.length,
    images: d.images.length, revlog: d.revlog.length, exportedAt: d.exportedAt,
  };
}

/** Lê e confere o texto de um arquivo .lembra. Lança BackupError com mensagem clara se algo estiver errado. */
export function parseBackup(text, now = Date.now()) {
  if (typeof text !== 'string') throw bad(NOT_BACKUP);
  if (text.length > MAX_FILE_BYTES) throw bad('Este arquivo é grande demais para ser um backup do Lembra (limite de 200 MB).');
  const date = (v) => num(v) && Math.abs(v - now) <= SPAN;
  const optDate = (v) => v === undefined || v === 0 || date(v);

  let d, evil = false;
  try {
    d = JSON.parse(text, function (k, v) { if (FORBIDDEN_KEYS.has(k)) evil = true; return v; });
  } catch (e) { throw bad(NOT_BACKUP); }
  if (!isObj(d) || d.format !== FORMAT) throw bad(NOT_BACKUP);
  if (evil) throw bad('Backup danificado: contém campos não permitidos.');
  if (!Number.isInteger(d.version) || d.version < 1) throw bad('Este backup está danificado (versão inválida).');
  if (d.version > VERSION) throw bad('Este backup foi feito por uma versão mais nova do Lembra. Atualize o app neste aparelho e tente de novo.');
  for (const k of ['subjects', 'decks', 'cards', 'revlog', 'images']) {
    if (!Array.isArray(d[k])) throw bad(`Backup danificado: falta a lista "${k}".`);
    if (d[k].length > LIMITS[k]) throw bad(`Este backup tem itens demais (${k}: mais de ${LIMITS[k].toLocaleString('pt-BR')}).`);
  }
  // pastas só a partir da versão 3 (num arquivo 1 ou 2 é sinal de arquivo forjado ou corrompido)
  // (uma lista vazia é aceita: não muda nada)
  if (d.version < 3) {
    if (d.folders !== undefined && !(Array.isArray(d.folders) && !d.folders.length)) throw bad('Backup danificado: pastas num backup antigo.');
    d.folders = [];
  }
  if (!Array.isArray(d.folders)) throw bad('Backup danificado: falta a lista "folders".');
  if (d.folders.length > LIMITS.folders) throw bad(`Este backup tem pastas demais (mais de ${LIMITS.folders}).`);
  if (d.settings !== null && d.settings !== undefined && !isObj(d.settings)) throw bad('Backup danificado: configurações inválidas.');
  d.settings = d.settings ?? null;
  if (d.exportedAt !== undefined && (typeof d.exportedAt !== 'string' || d.exportedAt.length > 64)) throw bad('Backup danificado: data inválida.');

  const ids = (list, kind) => {
    const seen = new Set();
    for (const r of list) {
      if (!isObj(r) || !isId(r.id)) throw bad(`Backup danificado: item sem identificador válido em ${kind}.`);
      if (seen.has(r.id)) throw bad(`Backup danificado: ${kind} repetido.`);
      seen.add(r.id);
    }
    return seen;
  };
  ids(d.folders, 'pastas');
  for (const f of d.folders) {
    if (typeof f.name !== 'string' || !f.name.trim() || f.name.length > FOLDER_NAME_MAX || typeof f.paused !== 'boolean'
      || !date(f.created) || !optDate(f.updated)) {
      throw bad('Backup danificado: pasta inválida.');
    }
  }
  const subjectIds = ids(d.subjects, 'matérias'), deckIds = ids(d.decks, 'baralhos');
  const cardIds = ids(d.cards, 'cards'); ids(d.revlog, 'histórico');
  const imageIds = ids(d.images, 'imagens');

  for (const s of d.subjects) {
    if (!isName(s.name) || typeof s.color !== 'string' || !COLOR_RE.test(s.color) || !date(s.created) || !optDate(s.updated)
      || (s.examMode !== undefined && typeof s.examMode !== 'boolean')
      || (s.examUntil !== undefined && s.examUntil !== null && !validDate(s.examUntil))) {
      throw bad('Backup danificado: matéria inválida.');
    }
    // `icon` só existe a partir da versão 2 (num arquivo 1 é sinal de arquivo forjado ou corrompido)
    if (d.version === 1 ? Object.prototype.hasOwnProperty.call(s, 'icon') : (s.icon !== undefined && s.icon !== null && !validIcon(s.icon))) {
      throw bad('Backup danificado: ícone de matéria inválido.');
    }
    // pasta e pausa só a partir da versão 3; folderId que não é UUID recusa o arquivo (UUID sem pasta vira null ao gravar)
    const own = (k) => Object.prototype.hasOwnProperty.call(s, k);
    if (d.version < 3 ? (own('folderId') && s.folderId !== null) || (own('paused') && s.paused !== false) // só os valores neutros
      : (s.folderId !== undefined && s.folderId !== null && !isId(s.folderId)) || (s.paused !== undefined && typeof s.paused !== 'boolean')) {
      throw bad('Backup danificado: pasta ou pausa de matéria inválida.');
    }
  }
  for (const k of d.decks) {
    if (!isName(k.name) || !isId(k.subjectId) || !date(k.created) || !optDate(k.updated)) throw bad('Backup danificado: baralho inválido.');
    if (!subjectIds.has(k.subjectId)) throw bad('Backup danificado: baralho sem matéria.');
  }
  for (const c of d.cards) {
    if (!isId(c.deckId) || !deckIds.has(c.deckId)) throw bad('Backup danificado: card sem baralho.');
    const fresh = c.state === 'new' && c.s === 0 && c.d === 0; // card nunca estudado: s e d ainda zerados
    const memory = inRange(c.s, Number.MIN_VALUE, MAX_STABILITY) && inRange(c.d, 1, 10);
    if (!STATES.has(c.state) || !(fresh || memory) || !date(c.due) || !(c.last === 0 || date(c.last)) || !date(c.created)
      || !optDate(c.updated) || !count(c.reps) || !count(c.lapses)) {
      throw bad('Backup danificado: card com dados inválidos.');
    }
    for (const side of [c.front, c.back]) {
      if (!isObj(side) || typeof side.t !== 'string' || !Array.isArray(side.imgs) || side.imgs.length > MAX_IMGS) throw bad('Backup danificado: card inválido.');
      if (side.t.length > MAX_TEXT) throw bad(`Backup danificado: um card tem texto longo demais (mais de ${MAX_TEXT.toLocaleString('pt-BR')} caracteres).`);
      for (const u of side.imgs) {
        const m = typeof u === 'string' && u.match(IMG_REF_RE);
        if (!m) throw bad('Backup danificado: imagem inválida em um card.');
        if (!imageIds.has(m[1])) throw bad('Backup incompleto: falta uma imagem usada por um card.');
      }
    }
  }
  for (const r of d.revlog) {
    if (!isId(r.cardId) || !cardIds.has(r.cardId) || !isId(r.deckId) || !date(r.ts) || !Number.isInteger(r.g) || r.g < 1 || r.g > 4
      || (r.prev !== undefined && !STATES.has(r.prev))
      || (r.s !== undefined && !inRange(r.s, 0, MAX_STABILITY))
      || (r.elapsed !== undefined && !inRange(r.elapsed, 0, MAX_ELAPSED))) {
      throw bad('Backup danificado: histórico inválido.');
    }
  }
  for (const im of d.images) {
    if (!['image/jpeg', 'image/png'].includes(im.type) || typeof im.base64 !== 'string' || !B64_RE.test(im.base64) || im.base64.length % 4
      || !optDate(im.created)) {
      throw bad('Backup danificado: imagem inválida.');
    }
  }
  if (d.settings) {
    const { newPerDay, retention, updated } = d.settings;
    if (!Number.isInteger(newPerDay) || newPerDay < 0 || newPerDay > 100_000 || typeof retention !== 'number'
      || !(retention >= 0.8 && retention <= 0.95) || !optDate(updated)) {
      throw bad('Backup danificado: configurações inválidas.');
    }
  }
  return { data: d, summary: summarize(d) };
}

// ---------- importar ----------
const ts = (r) => (typeof r.updated === 'number' ? r.updated : Math.max(r.created || 0, r.last || 0));

// Lista branca: só estes campos de cada registro vão para o banco (campos extras do arquivo são ignorados).
const side = (x) => ({ t: x.t, imgs: [...x.imgs] });
const PICK = {
  // folderId é conferido em applyBackup (pasta que não existe vira null)
  subjects: (s, folderOk = () => false) => ({ id: s.id, name: s.name, color: s.color, icon: s.icon ?? null, created: s.created,
    examMode: s.examMode === true, examUntil: s.examUntil ?? null, updated: ts(s),
    folderId: s.folderId && folderOk(s.folderId) ? s.folderId : null, paused: s.paused === true }),
  folders: (f) => ({ id: f.id, name: f.name.trim(), paused: f.paused === true, created: f.created, updated: ts(f) }),
  decks: (k) => ({ id: k.id, subjectId: k.subjectId, name: k.name, created: k.created, updated: ts(k) }),
  cards: (c) => ({ id: c.id, deckId: c.deckId, front: side(c.front), back: side(c.back), state: c.state,
    due: c.due, last: c.last, s: c.s, d: c.d, reps: c.reps, lapses: c.lapses, created: c.created, updated: ts(c) }),
  revlog: (r) => {
    const o = { id: r.id, cardId: r.cardId, deckId: r.deckId, ts: r.ts, g: r.g };
    for (const k of ['prev', 's', 'elapsed']) if (r[k] !== undefined) o[k] = r[k];
    return o;
  },
};

/**
 * Aplica um backup já validado (de parseBackup).
 *  - mode 'merge': união por id; se o registro existe dos dois lados, fica o de `updated` maior
 *    (empate: o que já está neste aparelho). Histórico e imagens: só entra o que falta.
 *    Excluir algo num aparelho NÃO exclui no outro.
 *  - mode 'replace': cada matéria daqui vai para a LIXEIRA (uma entrada por matéria, por 30 dias, com
 *    baralhos, cards e histórico), cada pasta também (com a lista das matérias que tinha) e o arquivo entra no
 *    lugar. As imagens citadas pela lixeira ficam.
 *  - pastas: unidas por id como o resto; o `folderId` de uma matéria que não aponta para nenhuma pasta (do
 *    arquivo ou já existente aqui, no "Juntar") é gravado como null.
 * Tudo numa transação: se algo falhar, nada muda (nem a lixeira). Devolve um resumo do que aconteceu.
 * A lixeira nunca entra no arquivo de backup.
 */
export async function applyBackup(data, mode) {
  if (mode !== 'merge' && mode !== 'replace') throw new Error('Modo de importação desconhecido.');
  const blobs = new Map(data.images.map((im) => [im.id, base64ToBlob(im.base64, im.type)])); // antes da transação
  const now = Date.now();
  const stats = { added: 0, updated: 0, kept: 0, trashed: 0, trashDays: TRASH_DAYS };

  await tx([...DATA_STORES, 'trash', 'trash_data'], 'readwrite', async (t) => {
    if (mode === 'replace') {
      const inFolder = new Map();
      for (const s of await t.all('subjects')) if (s.folderId) (inFolder.get(s.folderId) || inFolder.set(s.folderId, []).get(s.folderId)).push(s.id);
      // uma matéria de cada vez: só os baralhos/cards/histórico dela ficam na memória a cada passo
      for (const s of await t.all('subjects')) { await moveToTrash(t, 'subject', s, now); stats.trashed++; }
      // as pastas vão para a lixeira com a lista das matérias que tinham (restaurando as duas, voltam juntas)
      for (const f of await t.all('folders')) { await moveFolderToTrash(t, f, now, inFolder.get(f.id) || []); stats.trashed++; }
      // sobras sem matéria (não deveriam existir) e configurações: limpas como antes
      for (const s of ['decks', 'cards', 'revlog', 'settings']) await t.clear(s);
    }

    for (const rec of data.folders) {
      const cur = mode === 'merge' ? await t.get('folders', rec.id) : undefined;
      if (!cur) { await t.put('folders', PICK.folders(rec), { raw: true }); stats.added++; }
      else if (ts(rec) > ts(cur)) { await t.put('folders', PICK.folders(rec), { raw: true }); stats.updated++; }
      else stats.kept++;
    }
    const folderIds = new Set((await t.all('folders')).map((f) => f.id)); // do arquivo + as que já estavam aqui
    const folderOk = (id) => folderIds.has(id);
    for (const store of ['subjects', 'decks', 'cards']) {
      for (const rec of data[store]) {
        const cur = mode === 'merge' ? await t.get(store, rec.id) : undefined;
        if (!cur) { await t.put(store, PICK[store](rec, folderOk), { raw: true }); stats.added++; }
        else if (ts(rec) > ts(cur)) { await t.put(store, PICK[store](rec, folderOk), { raw: true }); stats.updated++; }
        else stats.kept++;
      }
    }
    if (data.settings) {
      const cur = mode === 'merge' ? await t.get('settings', 'local') : undefined;
      if (!cur || (data.settings.updated ?? 0) > (cur.updated ?? 0)) {
        await t.put('settings', { id: 'local', newPerDay: data.settings.newPerDay, retention: data.settings.retention,
          updated: data.settings.updated ?? 0 }, { raw: true });
      }
    }
    for (const r of data.revlog) {
      if (mode === 'merge' && await t.get('revlog', r.id)) continue;
      await t.put('revlog', PICK.revlog(r), { raw: true });
    }
    for (const im of data.images) {
      if (mode === 'merge' && await t.get('images', im.id)) continue;
      await t.put('images', { id: im.id, blob: blobs.get(im.id), type: im.type, created: im.created || now }, { raw: true });
    }

    if (mode === 'replace') {
      const keep = new Set(data.images.map((im) => im.id));
      for (const e of await t.all('trash')) for (const id of e.imageIds || []) keep.add(id);
      for (const im of await t.all('images')) if (!keep.has(im.id)) await t.del('images', im.id);
    }

    // o histórico acompanha o baralho em que o card ficou (um card pode ter sido movido de um lado só)
    const deckOf = new Map((await t.all('cards')).map((c) => [c.id, c.deckId]));
    for (const r of await t.all('revlog')) {
      const d = deckOf.get(r.cardId);
      if (d && d !== r.deckId) await t.put('revlog', { ...r, deckId: d }, { raw: true });
    }
  });
  return stats;
}

// ---------- último backup, lembrete, armazenamento ----------
const getMeta = (k) => tx(['meta'], 'readonly', async (t) => (await t.get('meta', k))?.v ?? null);
const setMeta = (k, v) => tx(['meta'], 'readwrite', (t) => t.put('meta', { k, v }));

export async function getBackupInfo() {
  return { last: await getMeta('lastBackup'), snoozeUntil: await getMeta('backupSnoozeUntil') };
}
export const markBackupDone = (t = Date.now()) => setMeta('lastBackup', t);
export const snoozeBackupReminder = (days = 3) => setMeta('backupSnoozeUntil', Date.now() + days * 86_400_000);

/** Dias sem backup até a tela inicial lembrar. */
export const REMINDER_DAYS = 3;
/** Precisa mostrar o lembrete? Só com cards, último backup há mais de REMINDER_DAYS dias (ou nunca) e sem "Depois" ativo. */
export function reminderDue(info, cardCount, now = Date.now()) {
  if (!cardCount) return false;
  if (info.snoozeUntil && info.snoozeUntil > now) return false;
  return !info.last || now - info.last > REMINDER_DAYS * 86_400_000;
}

export function daysAgoText(last, now = Date.now()) {
  if (!last) return 'nunca';
  const n = Math.floor((now - last) / 86_400_000);
  return n <= 0 ? 'hoje' : n === 1 ? 'há 1 dia' : `há ${n} dias`;
}

export async function storageInfo() {
  const s = globalThis.navigator && navigator.storage;
  const out = { usage: null, quota: null, persisted: null };
  try { if (s && s.estimate) { const e = await s.estimate(); out.usage = e.usage ?? null; out.quota = e.quota ?? null; } } catch (e) { /* sem suporte */ }
  try { if (s && s.persisted) out.persisted = await s.persisted(); } catch (e) { /* sem suporte */ }
  return out;
}
export const fmtMB = (b) => (b / 1048576 < 10 ? (b / 1048576).toFixed(1) : Math.round(b / 1048576)).toString().replace('.', ',') + ' MB';
