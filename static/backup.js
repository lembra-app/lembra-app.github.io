// Backup e restauração dos dados do aparelho (arquivo .lembra = JSON).
//
// Formato: { format:"lembra-backup", version:1, exportedAt, appVersion, settings, subjects, decks,
//            cards, revlog, images:[{ id, type, base64, created }] }
// Importar nunca deixa o banco pela metade: a validação roda antes e a gravação é uma transação só.

import { tx } from './store.js';
import { isoDay } from './local-api.js';
import { APP_VERSION } from './version.js';

export const FORMAT = 'lembra-backup';
export const VERSION = 1;
const DATA_STORES = ['subjects', 'decks', 'cards', 'revlog', 'images', 'settings'];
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
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => typeof v === 'string' && v.length > 0;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const B64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const IMG_REF_RE = /^\/media\/([0-9a-f-]{36})$/;

export function summarize(d) {
  return {
    subjects: d.subjects.length, decks: d.decks.length, cards: d.cards.length,
    images: d.images.length, revlog: d.revlog.length, exportedAt: d.exportedAt,
  };
}

/** Lê e confere o texto de um arquivo .lembra. Lança BackupError com mensagem clara se algo estiver errado. */
export function parseBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw bad(NOT_BACKUP); }
  if (!isObj(d) || d.format !== FORMAT) throw bad(NOT_BACKUP);
  if (!Number.isInteger(d.version) || d.version < 1) throw bad('Este backup está danificado (versão inválida).');
  if (d.version > VERSION) throw bad('Este backup foi feito por uma versão mais nova do Lembra. Atualize o app neste aparelho e tente de novo.');
  for (const k of ['subjects', 'decks', 'cards', 'revlog', 'images']) {
    if (!Array.isArray(d[k])) throw bad(`Backup danificado: falta a lista "${k}".`);
  }
  if (d.settings !== null && d.settings !== undefined && !isObj(d.settings)) throw bad('Backup danificado: configurações inválidas.');
  d.settings = d.settings ?? null;
  if (d.exportedAt !== undefined && typeof d.exportedAt !== 'string') throw bad('Backup danificado: data inválida.');

  const ids = (list, kind) => {
    const seen = new Set();
    for (const r of list) {
      if (!isObj(r) || !str(r.id)) throw bad(`Backup danificado: item sem identificador em ${kind}.`);
      if (seen.has(r.id)) throw bad(`Backup danificado: ${kind} repetido.`);
      seen.add(r.id);
    }
    return seen;
  };
  const subjectIds = ids(d.subjects, 'matérias'), deckIds = ids(d.decks, 'baralhos');
  const cardIds = ids(d.cards, 'cards'); ids(d.revlog, 'histórico');
  const imageIds = ids(d.images, 'imagens');

  for (const s of d.subjects) if (!str(s.name) || !str(s.color)) throw bad('Backup danificado: matéria inválida.');
  for (const k of d.decks) {
    if (!str(k.name) || !str(k.subjectId)) throw bad('Backup danificado: baralho inválido.');
    if (!subjectIds.has(k.subjectId)) throw bad('Backup danificado: baralho sem matéria.');
  }
  for (const c of d.cards) {
    if (!str(c.deckId) || !deckIds.has(c.deckId)) throw bad('Backup danificado: card sem baralho.');
    if (!STATES.has(c.state) || !['due', 'last', 's', 'd', 'reps', 'lapses', 'created'].every((f) => num(c[f]))) {
      throw bad('Backup danificado: card com dados inválidos.');
    }
    for (const side of [c.front, c.back]) {
      if (!isObj(side) || typeof side.t !== 'string' || !Array.isArray(side.imgs)) throw bad('Backup danificado: card inválido.');
      for (const u of side.imgs) {
        const m = typeof u === 'string' && u.match(IMG_REF_RE);
        if (!m) throw bad('Backup danificado: imagem inválida em um card.');
        if (!imageIds.has(m[1])) throw bad('Backup incompleto: falta uma imagem usada por um card.');
      }
    }
  }
  for (const r of d.revlog) {
    if (!str(r.cardId) || !cardIds.has(r.cardId) || !str(r.deckId) || !num(r.ts) || !Number.isInteger(r.g) || r.g < 1 || r.g > 4) {
      throw bad('Backup danificado: histórico inválido.');
    }
  }
  for (const im of d.images) {
    if (!['image/jpeg', 'image/png'].includes(im.type) || typeof im.base64 !== 'string' || !B64_RE.test(im.base64) || im.base64.length % 4) {
      throw bad('Backup danificado: imagem inválida.');
    }
  }
  if (d.settings) {
    const { newPerDay, retention } = d.settings;
    if (!Number.isInteger(newPerDay) || newPerDay < 0 || typeof retention !== 'number' || !(retention >= 0.8 && retention <= 0.95)) {
      throw bad('Backup danificado: configurações inválidas.');
    }
  }
  return { data: d, summary: summarize(d) };
}

// ---------- importar ----------
const ts = (r) => (typeof r.updated === 'number' ? r.updated : Math.max(r.created || 0, r.last || 0));

/**
 * Aplica um backup já validado (de parseBackup).
 *  - mode 'merge': união por id; se o registro existe dos dois lados, fica o de `updated` maior
 *    (empate: o que já está neste aparelho). Histórico e imagens: só entra o que falta.
 *    Excluir algo num aparelho NÃO exclui no outro.
 *  - mode 'replace': apaga tudo daqui e restaura o arquivo.
 * Tudo numa transação: se algo falhar, nada muda. Devolve um resumo do que aconteceu.
 */
export async function applyBackup(data, mode) {
  if (mode !== 'merge' && mode !== 'replace') throw new Error('Modo de importação desconhecido.');
  const blobs = new Map(data.images.map((im) => [im.id, base64ToBlob(im.base64, im.type)])); // antes da transação
  const now = Date.now();
  const stats = { added: 0, updated: 0, kept: 0 };

  await tx(DATA_STORES, 'readwrite', async (t) => {
    if (mode === 'replace') for (const s of DATA_STORES) await t.clear(s);

    for (const store of ['subjects', 'decks', 'cards']) {
      for (const rec of data[store]) {
        const cur = mode === 'merge' ? await t.get(store, rec.id) : undefined;
        if (!cur) { await t.put(store, { ...rec, updated: ts(rec) }, { raw: true }); stats.added++; }
        else if (ts(rec) > ts(cur)) { await t.put(store, { ...rec, updated: ts(rec) }, { raw: true }); stats.updated++; }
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
      await t.put('revlog', r, { raw: true });
    }
    for (const im of data.images) {
      if (mode === 'merge' && await t.get('images', im.id)) continue;
      await t.put('images', { id: im.id, blob: blobs.get(im.id), type: im.type, created: im.created ?? now }, { raw: true });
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

/** Precisa mostrar o lembrete? Só com cards, último backup há mais de 7 dias (ou nunca) e sem "Depois" ativo. */
export function reminderDue(info, cardCount, now = Date.now()) {
  if (!cardCount) return false;
  if (info.snoozeUntil && info.snoozeUntil > now) return false;
  return !info.last || now - info.last > 7 * 86_400_000;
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
