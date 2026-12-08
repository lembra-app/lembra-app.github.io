// "Servidor local": responde às mesmas rotas /api/... e com os mesmos formatos de JSON que
// app/main.py, mas com os dados no IndexedDB do aparelho. As regras são as mesmas do servidor:
// se mudar uma regra lá, mude aqui (e nos testes dos dois lados).
//
// Uso: const r = await handle('POST', '/api/cards', corpo)  ->  { status, body }
// Erros de validação voltam como no FastAPI: { status: 422, body: { detail: 'mensagem' } }.

import { DAY, schedule } from './scheduler.js';
import { tx, askPersist } from './store.js';
import { subjectActive, overdueCount, FOLDER_NAME_MAX } from './filas.js';

const ALL = ['subjects', 'decks', 'cards', 'revlog', 'images', 'settings', 'trash', 'trash_data', 'folders'];
const LOCAL_EMAIL = 'modo local';
const EXAM_RETENTION = 1.0;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMG_URL_RE = /^\/media\/[0-9a-f-]{36}$/;
const ID_RE = /^[0-9a-f-]{36}$/; // mesmo formato do newId()
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- utilidades ----------
export class HttpError extends Error {
  constructor(status, detail) { super(detail); this.status = status; this.detail = detail; }
}
const invalid = (msg = 'Dados inválidos.') => new HttpError(422, msg);

export const nowMs = () => Date.now();

export function newId() {
  const c = globalThis.crypto;
  if (c && c.randomUUID) return c.randomUUID();
  // fora de contexto seguro (ex.: http://IP-do-Mac na rede) não há randomUUID: UUID v4 à mão
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const pad2 = n => String(n).padStart(2, '0');
/** Data local do aparelho, "AAAA-MM-DD". */
export function isoDay(t = nowMs()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/** Último milissegundo de hoje no fuso do aparelho. */
export function endOfTodayMs(t = nowMs()) {
  const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1);
  return d.getTime() - 1;
}

export function validDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// ---------- validação (igual aos modelos pydantic de app/main.py) ----------
// Ícone da matéria: exatamente UM emoji (um só grafema), inclusive sequências com ZWJ (👩‍⚕️), tom de
// pele e seletor de variação (⚖️), ou uma bandeira (🇧🇷). Até 16 unidades UTF-16.
// (Só no app; o backend Python guardado ainda não tem este campo.)
const MAX_ICON = 16;
const EMOJI_CHARS_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f|\u20e3|[\u{E0020}-\u{E007F}])+$/u;
const PICTO_RE = /\p{Extended_Pictographic}/u;
const FLAG_RE = /^\p{Regional_Indicator}{2}$/u;
// sem Intl.Segmenter (Safari < 14.1): conta os emojis que não vêm logo depois de um ZWJ, e bandeiras de 2 em 2
function graphemesFallback(s) {
  let n = 0, afterZwj = false, ri = 0;
  for (const c of s) {
    if (c === '\u200d') { afterZwj = true; continue; }
    if (PICTO_RE.test(c)) { if (!afterZwj) n++; } else if (/\p{Regional_Indicator}/u.test(c)) { if (ri++ % 2 === 0) n++; }
    afterZwj = false;
  }
  return n;
}
const graphemes = s => (typeof Intl !== 'undefined' && Intl.Segmenter
  ? [...new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(s)].length
  : graphemesFallback(s));
export const _graphemesFallback = graphemesFallback; // para os testes
/** true se `v` é exatamente um emoji (sem espaços em volta). */
export function validIcon(v) {
  if (typeof v !== 'string' || v.length < 1 || v.length > MAX_ICON) return false;
  if (!EMOJI_CHARS_RE.test(v) || !(PICTO_RE.test(v) || FLAG_RE.test(v))) return false;
  return graphemes(v) === 1;
}
/** Campo `icon` vindo da tela: ausente/nulo/vazio = sem ícone; senão precisa ser um emoji. */
function iconField(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw invalid();
  const t = v.trim();
  if (!t) return null;
  if (!validIcon(t)) throw invalid();
  return t;
}

function nameField(v) {
  if (typeof v !== 'string' || v.length < 1 || v.length > 60) throw invalid();
  return v;
}

function parseSubject(b) {
  if (!isObj(b)) throw invalid();
  const name = nameField(b.name);
  const color = b.color === undefined ? '#4c5fd5' : b.color;
  if (typeof color !== 'string' || !COLOR_RE.test(color)) throw invalid();
  const examMode = b.examMode;
  if (examMode !== undefined && examMode !== null && typeof examMode !== 'boolean') throw invalid();
  const examUntil = b.examUntil;
  if (examUntil !== undefined && examUntil !== null && typeof examUntil !== 'string') throw invalid();
  if (examUntil !== undefined && examUntil !== null) {
    if (!validDate(examUntil)) throw invalid('Data da prova inválida.');
    if (examMode && examUntil < isoDay()) throw invalid('A data da prova já passou.');
  }
  const icon = iconField(b.icon);
  const folderId = b.folderId === undefined ? undefined : b.folderId;
  if (folderId !== undefined && folderId !== null && (typeof folderId !== 'string' || !ID_RE.test(folderId))) throw invalid();
  if (b.paused !== undefined && typeof b.paused !== 'boolean') throw invalid();
  return { name, color, examMode, examUntil, icon, folderId, paused: b.paused, sent: new Set(Object.keys(b)) };
}

function parseFolder(b, partial = false) {
  if (!isObj(b)) throw invalid();
  const out = {};
  if (!partial || b.name !== undefined) {
    if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > FOLDER_NAME_MAX) throw invalid();
    out.name = b.name.trim();
  }
  if (b.paused !== undefined) { if (typeof b.paused !== 'boolean') throw invalid(); out.paused = b.paused; }
  return out;
}

function parseSide(s) {
  if (!isObj(s)) throw invalid();
  const t = s.t === undefined ? '' : s.t;
  const imgs = s.imgs === undefined ? [] : s.imgs;
  if (typeof t !== 'string' || t.length > 5000) throw invalid();
  if (!Array.isArray(imgs) || imgs.length > 6) throw invalid();
  for (const u of imgs) if (typeof u !== 'string' || !IMG_URL_RE.test(u)) throw invalid();
  return { t, imgs: [...imgs] };
}

function parseCard(b) {
  if (!isObj(b) || typeof b.deckId !== 'string') throw invalid();
  const front = parseSide(b.front), back = parseSide(b.back);
  if (!front.t.trim() && !front.imgs.length) throw invalid('A frente precisa de texto ou imagem.');
  if (!back.t.trim() && !back.imgs.length) throw invalid('O verso precisa de texto ou imagem.');
  return { deckId: b.deckId, front, back };
}

function parseSettings(b) {
  if (!isObj(b)) throw invalid();
  const { newPerDay, retention } = b;
  if (!Number.isInteger(newPerDay) || newPerDay < 0 || newPerDay > 100_000) throw invalid();
  if (typeof retention !== 'number' || !(retention >= 0.8 && retention <= 0.95)) throw invalid();
  return { newPerDay, retention };
}

// ---------- linhas -> JSON ----------
export function examActive(mode, until) {
  return !!mode && (until === null || until === undefined || isoDay() <= until);
}
const subjectOut = s => ({
  id: s.id, name: s.name, color: s.color, icon: s.icon ?? null, created: s.created,
  examMode: !!s.examMode, examUntil: s.examUntil ?? null, examActive: examActive(s.examMode, s.examUntil),
  folderId: s.folderId ?? null, paused: s.paused === true,
});
const folderOut = f => ({ id: f.id, name: f.name, paused: f.paused === true, created: f.created });
const deckOut = d => ({ id: d.id, subjectId: d.subjectId, name: d.name, created: d.created });
const cardOut = c => ({
  id: c.id, deckId: c.deckId,
  front: { t: c.front.t, imgs: [...c.front.imgs] }, back: { t: c.back.t, imgs: [...c.back.imgs] },
  state: c.state, due: c.due, last: c.last, s: c.s, d: c.d, reps: c.reps, lapses: c.lapses, created: c.created,
});

async function getSettings(t) {
  const r = await t.get('settings', 'local');
  return { newPerDay: r ? r.newPerDay : 20, retention: r ? r.retention : 0.9 };
}

async function ownSubject(t, id) {
  const r = await t.get('subjects', id);
  if (!r) throw new HttpError(404, 'Matéria não encontrada.');
  return r;
}
async function ownDeck(t, id) {
  const r = await t.get('decks', id);
  if (!r) throw new HttpError(404, 'Baralho não encontrado.');
  return r;
}
async function ownFolder(t, id) {
  const r = await t.get('folders', id);
  if (!r) throw new HttpError(404, 'Pasta não encontrada.');
  return r;
}
async function ownCard(t, id) {
  const r = await t.get('cards', id);
  if (!r) throw new HttpError(404, 'Card não encontrado.');
  return r;
}

const imageIds = (...sides) => new Set(sides.flatMap(imgs => imgs.map(u => u.split('/').pop())));

/** Um card só pode usar imagens que existem neste aparelho. */
async function checkImages(t, ids) {
  for (const id of ids) {
    if (!await t.get('images', id)) throw invalid('Imagem não encontrada. Envie de novo.');
  }
}

/** Ids de imagens usadas por cards vivos. */
async function liveImageIds(t) {
  const used = new Set();
  for (const c of await t.all('cards')) for (const id of imageIds(c.front.imgs, c.back.imgs)) used.add(id);
  return used;
}
/** Ids de imagens citadas por alguma entrada da lixeira (só os METADADOS; os retratos não são lidos). */
async function trashImageIds(t) {
  const cited = new Set();
  for (const e of await t.all('trash')) for (const id of e.imageIds || []) cited.add(id);
  return cited;
}

/**
 * Apaga imagens que nenhum card usa e nenhuma entrada da lixeira cita (com 1h de folga para envios de um
 * card em edição). Precisa de 'cards', 'images' e 'trash' na transação.
 */
async function gcImages(t) {
  const cutoff = nowMs() - 3_600_000;
  const used = await liveImageIds(t);
  for (const id of await trashImageIds(t)) used.add(id);
  const removed = [];
  for (const im of await t.all('images')) {
    if (im.created < cutoff && !used.has(im.id)) { await t.del('images', im.id); removed.push(im.id); }
  }
  return removed;
}

/** Depois de apagar entradas da lixeira de vez: apaga JÁ (sem a folga) as imagens delas que ninguém mais usa. */
async function dropImagesIfUnused(t, candidates) {
  if (!candidates.size) return [];
  const used = await liveImageIds(t);
  for (const id of await trashImageIds(t)) used.add(id);
  const removed = [];
  for (const id of candidates) {
    if (!used.has(id) && await t.get('images', id)) { await t.del('images', id); removed.push(id); }
  }
  return removed;
}

// ---------- lixeira ----------
// Excluir move para a lixeira: o registro sai dos stores normais (filas, agenda, busca, estatísticas e backup
// não veem nada) e fica guardado por TRASH_DAYS dias. `trash` = metadados (listar/contar/validade);
// `trash_data` = retrato completo, mesma chave, lido só ao restaurar. Criar/remover mexe nos dois juntos.
export const TRASH_DAYS = 30;
export const TRASH_MS = TRASH_DAYS * DAY;
const KIND_LABEL = { subject: 'a matéria', deck: 'o baralho', card: 'o card', folder: 'a pasta' };
const cardTitle = c => {
  const t = (c.front && c.front.t || '').replace(/\s+/g, ' ').trim();
  return t ? (t.length > 80 ? t.slice(0, 79) + '…' : t) : '(imagem)';
};

/**
 * Move uma matéria, um baralho ou um card (com tudo o que está dentro e o histórico) para a lixeira, dentro da
 * transação `t` (precisa de subjects, decks, cards, revlog, trash e trash_data). Guarda os registros inteiros.
 */
export async function moveToTrash(t, kind, rec, now = nowMs()) {
  let subject = null, decks = [], cards = [];
  if (kind === 'subject') { subject = rec; decks = await t.byIndex('decks', 'subjectId', rec.id); }
  else if (kind === 'deck') decks = [rec];
  else cards = [rec];
  for (const d of kind === 'card' ? [] : decks) cards.push(...await t.byIndex('cards', 'deckId', d.id));
  const revlog = [];
  for (const c of cards) revlog.push(...await t.byIndex('revlog', 'cardId', c.id));

  // de onde veio (nomes e ids dos pais, para a tela e para conferir antes de restaurar)
  const deck = kind === 'card' ? await t.get('decks', rec.deckId) : null;
  const subjOfDeck = kind === 'deck' ? await t.get('subjects', rec.subjectId) : deck ? await t.get('subjects', deck.subjectId) : null;
  const imgs = new Set();
  for (const c of cards) for (const id of imageIds(c.front.imgs, c.back.imgs)) imgs.add(id);

  const id = newId();
  const meta = {
    id, kind, targetId: rec.id, deletedAt: now,
    title: kind === 'card' ? cardTitle(rec) : rec.name,
    icon: kind === 'subject' ? rec.icon ?? null : null,
    origin: {
      subjectId: kind === 'deck' ? rec.subjectId : deck ? deck.subjectId : null,
      subject: subjOfDeck ? subjOfDeck.name : null,
      deckId: kind === 'card' ? rec.deckId : null,
      deck: deck ? deck.name : null,
    },
    counts: { decks: kind === 'card' ? 0 : decks.length, cards: cards.length },
    imageIds: [...imgs],
  };
  await t.put('trash', meta);
  await t.put('trash_data', { id, subject, decks, cards, revlog });
  for (const r of revlog) await t.del('revlog', r.id);
  for (const c of cards) await t.del('cards', c.id);
  for (const d of decks) await t.del('decks', d.id);
  if (subject) await t.del('subjects', subject.id);
  return meta;
}

/**
 * Move uma pasta para a lixeira (transação com subjects, trash e trash_data). As matérias NÃO são excluídas:
 * passam para "Sem pasta". Os metadados guardam a lista `subjectIds` delas, para voltarem ao restaurar.
 * `subjectIds` pode vir pronta (no "Substituir tudo" as matérias já saíram antes).
 */
export async function moveFolderToTrash(t, folder, now = nowMs(), subjectIds = null) {
  let ids = subjectIds;
  if (!ids) {
    ids = [];
    for (const s of await t.all('subjects')) {
      if (s.folderId === folder.id) { ids.push(s.id); await t.put('subjects', { ...s, folderId: null }); }
    }
  }
  const id = newId();
  const meta = {
    id, kind: 'folder', targetId: folder.id, deletedAt: now, title: folder.name, icon: null,
    origin: { subjectId: null, subject: null, deckId: null, deck: null },
    counts: { decks: 0, cards: 0, subjects: ids.length }, imageIds: [], subjectIds: ids,
  };
  await t.put('trash', meta);
  await t.put('trash_data', { id, folder, subject: null, decks: [], cards: [], revlog: [] });
  await t.del('folders', folder.id);
  return meta;
}

const trashOut = e => ({
  id: e.id, kind: e.kind, targetId: e.targetId, title: e.title, icon: e.icon ?? null, origin: e.origin,
  deletedAt: e.deletedAt, expiresAt: e.deletedAt + TRASH_MS, counts: e.counts,
});

/** Apaga entradas da lixeira de vez (os dois stores) e as imagens delas que ninguém mais usa. */
async function purgeEntries(t, entries) {
  const candidates = new Set();
  for (const e of entries) {
    for (const id of e.imageIds || []) candidates.add(id);
    await t.del('trash', e.id);
    await t.del('trash_data', e.id);
  }
  return dropImagesIfUnused(t, candidates);
}

/** Quantas entradas há na lixeira (lê só o store `trash`). */
export function trashCount() {
  return tx(['trash'], 'readonly', t => t.count('trash'));
}

/**
 * Apaga de vez as entradas vencidas (deletedAt + 30 dias <= agora). Decide só pelos metadados: a checagem
 * abre apenas o store `trash`; só se houver algo vencido abre os outros. Depois avisa a tela das imagens.
 */
export async function purgeExpiredTrash(now = nowMs()) {
  const cutoff = now - TRASH_MS;
  const due = await tx(['trash'], 'readonly', t => t.byIndex('trash', 'deletedAt', IDBKeyRange.upperBound(cutoff)));
  if (!due.length) return { removed: 0, images: [] };
  let removed = 0;
  const images = await tx(['trash', 'trash_data', 'cards', 'images'], 'readwrite', async t => {
    const still = [];
    for (const e of due) { const cur = await t.get('trash', e.id); if (cur && cur.deletedAt <= cutoff) still.push(cur); }
    removed = still.length;
    return purgeEntries(t, still);
  });
  notifyImages(images);
  return { removed, images };
}

// ---------- modo prova ----------
/** Desliga (gravando) o modo prova das matérias cuja data já passou, para a tela refletir. */
async function expireExams(t, subjects) {
  const today = isoDay();
  for (const s of subjects) {
    if (s.examMode && s.examUntil && s.examUntil < today) { s.examMode = false; await t.put('subjects', s); }
  }
}

async function cardInExam(t, card) {
  const deck = await t.get('decks', card.deckId);
  const subj = deck && await t.get('subjects', deck.subjectId);
  return !!subj && examActive(subj.examMode, subj.examUntil);
}

/** Retenção usada para agendar/prever este card: 100% no Modo prova, senão a geral. */
async function effectiveRetention(t, card) {
  if (await cardInExam(t, card)) return EXAM_RETENTION;
  return (await getSettings(t)).retention;
}

/** Card reagendado após a nota g; no Modo prova a próxima data fica em no máximo 1 dia. */
async function plan(t, card, g, now) {
  const n = schedule(card, g, now, await effectiveRetention(t, card));
  if (await cardInExam(t, card)) n.due = Math.min(n.due, now + DAY);
  return n;
}

/**
 * Traz para hoje os cards em revisão da matéria marcados para depois de hoje (vencem agora). Usado ao LIGAR o
 * Modo prova e no "Revisar a matéria toda hoje" depois de reativar. Cards novos e em aprendizado não mudam.
 */
async function pullForwardForExam(t, subjectId) {
  const eod = endOfTodayMs(), now = nowMs();
  let n = 0;
  for (const d of await t.byIndex('decks', 'subjectId', subjectId)) {
    for (const c of await t.byIndex('cards', 'deckId', d.id)) {
      if (c.state === 'review' && c.due > eod) { c.due = now; await t.put('cards', c); n++; }
    }
  }
  return n;
}

// ---------- pastas e pausa ----------
const folderOf = (t, s) => (s && s.folderId ? t.get('folders', s.folderId) : null);
async function isActive(t, s) { return subjectActive(s, await folderOf(t, s)); }
async function subjectCards(t, subjectId) {
  const out = [];
  for (const d of await t.byIndex('decks', 'subjectId', subjectId)) out.push(...await t.byIndex('cards', 'deckId', d.id));
  return out;
}

// ---------- imagens: avisos para a tela liberar as URLs ----------
const imageListeners = new Set();
/** A tela se inscreve para revogar URL.createObjectURL das imagens apagadas. */
export function onImagesDeleted(fn) { imageListeners.add(fn); return () => imageListeners.delete(fn); }
function notifyImages(ids) { if (ids && ids.length) for (const fn of imageListeners) fn(ids); }

/** Blob de uma imagem (para a tela mostrar). */
export async function getImageBlob(id) {
  const r = await tx(['images'], 'readonly', t => t.get('images', id));
  return r ? r.blob : null;
}

async function sniffImage(blob) {
  const b = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  return null;
}

// ---------- rotas ----------
const routes = [];
const route = (method, pattern, fn) => routes.push({ method, re: new RegExp(`^${pattern}$`), fn });

route('GET', '/api/state', () => tx(ALL, 'readwrite', async t => {
  const since = nowMs() - 48 * 3_600_000;
  const subjects = await t.all('subjects');
  await expireExams(t, subjects);
  const revlog = await t.byIndex('revlog', 'ts', IDBKeyRange.lowerBound(since));
  return {
    email: LOCAL_EMAIL, auth: false,
    subjects: subjects.map(subjectOut),
    decks: (await t.all('decks')).map(deckOut),
    cards: (await t.all('cards')).map(cardOut),
    revlog: revlog.map(r => ({ cardId: r.cardId, deckId: r.deckId, ts: r.ts, g: r.g, prev: r.prev })),
    settings: await getSettings(t),
    folders: (await t.all('folders')).map(folderOut),
  };
}));

route('PUT', '/api/settings', (_, body) => {
  const s = parseSettings(body);
  return tx(['settings'], 'readwrite', async t => {
    await t.put('settings', { id: 'local', ...s });
    return getSettings(t);
  });
});

// matérias
route('POST', '/api/subjects', (_, body) => {
  const b = parseSubject(body);
  return tx(ALL, 'readwrite', async t => {
    const folderId = b.folderId ?? null;
    if (folderId) await ownFolder(t, folderId);
    const s = { id: newId(), name: b.name.trim(), color: b.color, icon: b.icon, created: nowMs(),
      examMode: !!b.examMode, examUntil: b.examUntil ?? null, folderId, paused: b.paused === true };
    if (!await isActive(t, s)) s.examMode = false; // pausada (ou em pasta pausada) não fica em Modo prova
    await t.put('subjects', s);
    const pulled = examActive(s.examMode, s.examUntil) ? await pullForwardForExam(t, s.id) : 0;
    return { ...subjectOut(s), pulledForward: pulled };
  });
});

route('PUT', '/api/subjects/([^/]+)', ([sid], body) => {
  const b = parseSubject(body);
  return tx(ALL, 'readwrite', async t => {
    const row = await ownSubject(t, sid);
    const mode = b.sent.has('examMode') && b.examMode !== null && b.examMode !== undefined ? !!b.examMode : !!row.examMode;
    const until = b.sent.has('examUntil') ? (b.examUntil ?? null) : (row.examUntil ?? null);
    if (mode && until !== null && until < isoDay()) throw invalid('A data da prova já passou.');
    const wasActive = examActive(row.examMode, row.examUntil);
    const icon = b.sent.has('icon') ? b.icon : (row.icon ?? null); // sem `icon` no corpo: mantém o atual
    const folderId = b.sent.has('folderId') ? (b.folderId ?? null) : (row.folderId ?? null);
    if (folderId) await ownFolder(t, folderId);
    const paused = typeof b.paused === 'boolean' ? b.paused : row.paused === true;
    const s = { ...row, name: b.name.trim(), color: b.color, icon, examMode: mode, examUntil: until, folderId, paused };
    const was = await isActive(t, row), now = await isActive(t, s);
    // pausar (a matéria ou mudando para uma pasta pausada) desliga o Modo prova; a tela avisa antes
    const examOff = !now && s.examMode;
    if (examOff) s.examMode = false;
    await t.put('subjects', s);
    // só ao passar de inativo para ativo; renomear ou mudar a data com o modo já ativo não antecipa de novo
    const pulled = examActive(s.examMode, until) && !wasActive ? await pullForwardForExam(t, sid) : 0;
    // ao reativar, nenhuma data muda: só conta o que já está vencido e entra na revisão de hoje
    const reactivated = !was && now ? { overdue: overdueCount(await subjectCards(t, sid)) } : null;
    return { ...subjectOut(s), pulledForward: pulled, examOff, reactivated };
  });
});

route('DELETE', '/api/subjects/([^/]+)', ([sid]) =>
  tx(ALL, 'readwrite', async t => trashOut(await moveToTrash(t, 'subject', await ownSubject(t, sid)))));

// "Revisar a matéria toda hoje" (depois de reativar): só matéria ativa
route('POST', '/api/subjects/([^/]+)/pull-forward', ([sid]) => tx(ALL, 'readwrite', async t => {
  const s = await ownSubject(t, sid);
  if (!await isActive(t, s)) throw new HttpError(409, 'Reative a matéria primeiro.');
  return { pulled: await pullForwardForExam(t, sid) };
}));

// pastas (um nível só: pasta não tem pasta dentro)
route('POST', '/api/folders', (_, body) => {
  const b = parseFolder(body);
  return tx(ALL, 'readwrite', async t => {
    const f = { id: newId(), name: b.name, paused: b.paused === true, created: nowMs() };
    await t.put('folders', f);
    return folderOut(f);
  });
});

route('PUT', '/api/folders/([^/]+)', ([fid], body) => {
  const b = parseFolder(body, true);
  return tx(ALL, 'readwrite', async t => {
    const row = await ownFolder(t, fid);
    const f = { ...row, ...b };
    const subjects = (await t.all('subjects')).filter(s => s.folderId === fid);
    const wasActive = new Map(subjects.map(s => [s.id, subjectActive(s, row)]));
    await t.put('folders', f);
    let examOff = 0, overdue = 0, back = 0;
    for (const s of subjects) {
      const act = subjectActive(s, f);
      if (!act && s.examMode) { await t.put('subjects', { ...s, examMode: false }); examOff++; }
      if (act && !wasActive.get(s.id)) { back++; overdue += overdueCount(await subjectCards(t, s.id)); }
    }
    const reactivated = row.paused && !f.paused ? { subjects: back, overdue } : null;
    return { ...folderOut(f), examOff, reactivated };
  });
});

route('DELETE', '/api/folders/([^/]+)', ([fid]) =>
  tx(ALL, 'readwrite', async t => trashOut(await moveFolderToTrash(t, await ownFolder(t, fid)))));

// "Revisar a pasta toda hoje": cada matéria ativa da pasta
route('POST', '/api/folders/([^/]+)/pull-forward', ([fid]) => tx(ALL, 'readwrite', async t => {
  const f = await ownFolder(t, fid);
  let pulled = 0;
  for (const s of await t.all('subjects')) if (s.folderId === fid && subjectActive(s, f)) pulled += await pullForwardForExam(t, s.id);
  return { pulled };
}));

// baralhos
route('POST', '/api/decks', (_, body) => {
  if (!isObj(body) || typeof body.subjectId !== 'string') throw invalid();
  const name = nameField(body.name);
  return tx(ALL, 'readwrite', async t => {
    await ownSubject(t, body.subjectId);
    const d = { id: newId(), subjectId: body.subjectId, name: name.trim(), created: nowMs() };
    await t.put('decks', d);
    return deckOut(d);
  });
});

route('PUT', '/api/decks/([^/]+)', ([did], body) => {
  if (!isObj(body)) throw invalid();
  const name = nameField(body.name);
  return tx(ALL, 'readwrite', async t => {
    const d = { ...await ownDeck(t, did), name: name.trim() };
    await t.put('decks', d);
    return deckOut(d);
  });
});

route('DELETE', '/api/decks/([^/]+)', ([did]) =>
  tx(ALL, 'readwrite', async t => trashOut(await moveToTrash(t, 'deck', await ownDeck(t, did)))));

// cards
route('POST', '/api/cards', (_, body) => {
  const b = parseCard(body);
  return tx(ALL, 'readwrite', async t => {
    await ownDeck(t, b.deckId);
    await checkImages(t, imageIds(b.front.imgs, b.back.imgs));
    const now = nowMs();
    const c = { id: newId(), deckId: b.deckId,
      front: { t: b.front.t.trim(), imgs: b.front.imgs }, back: { t: b.back.t.trim(), imgs: b.back.imgs },
      state: 'new', due: now, last: 0, s: 0, d: 0, reps: 0, lapses: 0, created: now };
    await t.put('cards', c);
    return cardOut(c);
  });
});

route('PUT', '/api/cards/([^/]+)', async ([cid], body) => {
  const b = parseCard(body);
  let out;
  const removed = await tx(ALL, 'readwrite', async t => {
    const row = await ownCard(t, cid);
    await ownDeck(t, b.deckId);
    await checkImages(t, imageIds(b.front.imgs, b.back.imgs));
    const c = { ...row, deckId: b.deckId,
      front: { t: b.front.t.trim(), imgs: b.front.imgs }, back: { t: b.back.t.trim(), imgs: b.back.imgs } };
    await t.put('cards', c);
    // mover o card de baralho leva o histórico junto (a contagem de "novos de hoje" é por baralho)
    for (const r of await t.byIndex('revlog', 'cardId', cid)) {
      if (r.deckId !== b.deckId) await t.put('revlog', { ...r, deckId: b.deckId });
    }
    out = cardOut(c);
    return gcImages(t);
  });
  notifyImages(removed);
  return out;
});

route('DELETE', '/api/cards/([^/]+)', ([cid]) =>
  tx(ALL, 'readwrite', async t => trashOut(await moveToTrash(t, 'card', await ownCard(t, cid)))));

route('GET', '/api/cards/([^/]+)/preview', ([cid]) => tx(ALL, 'readonly', async t => {
  const card = cardOut(await ownCard(t, cid));
  const now = nowMs(), out = {};
  for (const g of [1, 2, 3, 4]) out[g] = (await plan(t, card, g, now)).due - now;
  return out;
}));

route('POST', '/api/cards/([^/]+)/review', ([cid], body) => {
  if (!isObj(body) || !Number.isInteger(body.rating) || body.rating < 1 || body.rating > 4) throw invalid();
  const g = body.rating;
  return tx(ALL, 'readwrite', async t => {
    const card = cardOut(await ownCard(t, cid));
    const now = nowMs();
    const n = await plan(t, card, g, now);
    await t.put('cards', n);
    const elapsed = card.last ? (now - card.last) / DAY : 0;
    await t.put('revlog', { id: newId(), cardId: cid, deckId: card.deckId, ts: now, g,
      prev: card.state, s: card.s, elapsed });
    return { card: cardOut(n), log: { cardId: cid, deckId: card.deckId, ts: now, g, prev: card.state } };
  });
});

// imagens (o corpo é o Blob já redimensionado pela tela)
route('POST', '/api/images', async (_, blob) => {
  if (!blob || typeof blob.arrayBuffer !== 'function' || !blob.size) throw invalid('Envie uma imagem.');
  if (blob.size > MAX_IMAGE_BYTES) throw new HttpError(413, 'Imagem grande demais.');
  const type = await sniffImage(blob);
  if (!type) throw new HttpError(415, 'Envie a imagem em JPEG ou PNG.');
  const id = newId();
  const stored = blob.type === type ? blob : new Blob([blob], { type });
  await tx(['images'], 'readwrite', t => t.put('images', { id, blob: stored, type, created: nowMs() }));
  return { url: `/media/${id}` };
});

// ---------- lixeira: rotas ----------
const q = s => `“${s}”`;

// lista (só metadados) + espaço aproximado das imagens que só existem por causa da lixeira
route('GET', '/api/trash', () => tx(['trash', 'cards', 'images'], 'readonly', async t => {
  const entries = (await t.byIndex('trash', 'deletedAt')).reverse(); // mais recentes primeiro
  const live = await liveImageIds(t);
  const only = new Set();
  for (const e of entries) for (const id of e.imageIds || []) if (!live.has(id)) only.add(id);
  let imageBytes = 0;
  for (const id of only) { const im = await t.get('images', id); if (im && im.blob) imageBytes += im.blob.size || 0; }
  return { items: entries.map(trashOut), count: entries.length, imageBytes, days: TRASH_DAYS };
}));

/** Por que esta entrada não pode voltar agora (pai ausente)? Usa só metadados. null = pode. */
async function missingParent(t, e) {
  const o = e.origin || {};
  const inTrash = async (kind, targetId) => (await t.all('trash')).some(x => x.kind === kind && x.targetId === targetId);
  if (e.kind === 'deck' && !await t.get('subjects', o.subjectId)) {
    return await inTrash('subject', o.subjectId)
      ? `Restaure primeiro a matéria ${q(o.subject)}.`
      : `A matéria ${q(o.subject)} foi apagada de vez; este baralho não tem mais para onde voltar.`;
  }
  if (e.kind === 'card' && !await t.get('decks', o.deckId)) {
    if (!await t.get('subjects', o.subjectId) && await inTrash('subject', o.subjectId)) return `Restaure primeiro a matéria ${q(o.subject)}.`;
    return await inTrash('deck', o.deckId)
      ? `Restaure primeiro o baralho ${q(o.deck)}.`
      : `O baralho ${q(o.deck)} foi apagado de vez; este card não tem mais para onde voltar.`;
  }
  return null;
}

route('POST', '/api/trash/([^/]+)/restore', ([id]) => tx(ALL, 'readwrite', async t => {
  const e = await t.get('trash', id);
  if (!e) throw new HttpError(404, 'Este item não está mais na lixeira.');
  const main = { subject: 'subjects', deck: 'decks', card: 'cards', folder: 'folders' }[e.kind];
  if (await t.get(main, e.targetId)) throw new HttpError(409, 'Este item já existe (voltou por um backup). Pode apagar da lixeira.');
  const why = await missingParent(t, e);
  if (why) throw new HttpError(409, why);
  const snap = await t.get('trash_data', id);
  if (!snap) throw new HttpError(500, 'A lixeira está incompleta; não consegui restaurar.');
  // devolve como estava (raw: sem mexer em `updated`), sem nunca sobrescrever o que já existe
  if (e.kind === 'folder') {
    const n = { subjects: 0 };
    // a pasta volta e leva de volta só as matérias da lista que ainda existem E ainda estão sem pasta
    await t.put('folders', snap.folder, { raw: true });
    for (const sid of e.subjectIds || []) {
      const s = await t.get('subjects', sid);
      if (s && !s.folderId) { await t.put('subjects', { ...s, folderId: snap.folder.id }); n.subjects++; }
    }
    await t.del('trash', id);
    await t.del('trash_data', id);
    return { kind: e.kind, targetId: e.targetId, title: e.title, restored: n };
  }
  const n = { decks: 0, cards: 0, revlog: 0 };
  const putMissing = async (store, rec, k) => { if (!await t.get(store, rec.id)) { await t.put(store, rec, { raw: true }); if (k) n[k]++; } };
  if (snap.subject) {
    // a pasta é só visual: se ela não existe mais, a matéria volta em "Sem pasta"
    const s = { ...snap.subject, folderId: snap.subject.folderId ?? null, paused: snap.subject.paused === true };
    if (s.folderId && !await t.get('folders', s.folderId)) s.folderId = null;
    await putMissing('subjects', s);
  }
  for (const d of snap.decks) await putMissing('decks', d, 'decks');
  for (const c of snap.cards) await putMissing('cards', c, 'cards');
  for (const r of snap.revlog) await putMissing('revlog', r, 'revlog');
  await t.del('trash', id);
  await t.del('trash_data', id);
  return { kind: e.kind, targetId: e.targetId, title: e.title, restored: n };
}));

route('DELETE', '/api/trash/([^/]+)', async ([id]) => {
  const images = await tx(['trash', 'trash_data', 'cards', 'images'], 'readwrite', async t => {
    const e = await t.get('trash', id);
    if (!e) throw new HttpError(404, 'Este item não está mais na lixeira.');
    return purgeEntries(t, [e]);
  });
  notifyImages(images);
  return null;
});

route('DELETE', '/api/trash', async () => {
  let n = 0;
  const images = await tx(['trash', 'trash_data', 'cards', 'images'], 'readwrite', async t => {
    const all = await t.all('trash');
    n = all.length;
    return purgeEntries(t, all);
  });
  notifyImages(images);
  return { removed: n };
});

// ---------- estatísticas ----------
// Só no app (o backend Python não tem esta rota). Tudo é calculado no aparelho, a partir do histórico.
// Dia = dia local do aparelho (isoDay). Acerto = nota 2, 3 ou 4 (só "Errei" = 1 é erro). Maduro = S >= 21 dias.
export const STATS_DAYS = 30;
export const MATURE_DAYS = 21;
// número do dia "AAAA-MM-DD" (dias desde 1970 no calendário, sem fuso nem horário de verão): consecutivos diferem de 1
const dayNum = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY;
const numIso = n => new Date(n * DAY).toISOString().slice(0, 10);
const rate = (ok, n) => (n ? ok / n : null);

/**
 * Calcula as estatísticas. `revlog` precisa vir em ordem de `ts` (é como o índice `ts` devolve).
 * `filter` = conjunto de cardIds da matéria filtrada, ou null para tudo.
 */
export function computeStats({ revlog, cards, decks, subjects }, now = nowMs(), subjectId = null) {
  const deckSubject = new Map(decks.map(d => [d.id, d.subjectId]));
  const cardSubject = new Map(cards.map(c => [c.id, deckSubject.get(c.deckId)]));
  const subjOf = r => cardSubject.get(r.cardId) ?? deckSubject.get(r.deckId);
  const myCards = subjectId ? cards.filter(c => cardSubject.get(c.id) === subjectId) : cards;

  const today = dayNum(isoDay(now)), first30 = today - (STATS_DAYS - 1);
  const per = new Map(subjects.map(s => [s.id, { reviews: 0, ok: 0 }]));
  const days30 = Array.from({ length: STATS_DAYS }, () => ({ n: 0, ok: 0 }));
  const active = [];                 // dias com revisão, em ordem (o revlog vem por ts)
  const todayCards = new Set();
  let n = 0, ok = 0, n30 = 0, ok30 = 0, todayN = 0;
  let dayStart = Infinity, dayEnd = -Infinity, cur = 0; // dia da linha anterior: isoDay só roda uma vez por dia, não por linha
  for (const r of revlog) {
    const sid = subjOf(r);
    if (subjectId && sid !== subjectId) continue;
    const good = r.g >= 2 ? 1 : 0;
    n++; ok += good;
    if (!subjectId && per.has(sid)) { const x = per.get(sid); x.reviews++; x.ok += good; }
    if (r.ts >= dayEnd || r.ts < dayStart) {
      const iso = isoDay(r.ts);
      cur = dayNum(iso);
      const [y, m, d] = iso.split('-').map(Number);
      dayStart = new Date(y, m - 1, d).getTime();
      dayEnd = new Date(y, m - 1, d + 1).getTime(); // meias-noites locais (dias de 23 h ou 25 h no horário de verão)
      if (active[active.length - 1] !== cur) active.push(cur);
    }
    if (cur >= first30 && cur <= today) { const x = days30[cur - first30]; x.n++; x.ok += good; n30++; ok30 += good; }
    if (cur === today) { todayN++; todayCards.add(r.cardId); }
  }

  // sequências: dias seguidos com pelo menos 1 revisão. Se hoje ainda não teve, conta até ontem.
  const set = new Set(active);
  let current = 0;
  for (let d = set.has(today) ? today : today - 1; set.has(d); d--) current++;
  let best = 0, run = 0, prev = null;
  for (const d of [...set].sort((a, b) => a - b)) { run = prev !== null && d === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }

  const states = { new: 0, learning: 0, review: 0, mature: 0 };
  for (const c of myCards) {
    if (c.state === 'new') states.new++;
    else if (c.state === 'review') states.review++;
    else states.learning++; // learning e relearning
    if (c.state !== 'new' && c.s >= MATURE_DAYS) states.mature++;
  }

  let bySubject = null;
  if (!subjectId) {
    const count = new Map();
    for (const c of cards) count.set(cardSubject.get(c.id), (count.get(cardSubject.get(c.id)) || 0) + 1);
    bySubject = subjects.map(s => {
      const x = per.get(s.id);
      return { id: s.id, name: s.name, color: s.color, icon: s.icon ?? null, cards: count.get(s.id) || 0,
        reviews: x.reviews, ok: x.ok, rate: rate(x.ok, x.reviews) };
    }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  return {
    subjectId, day: numIso(today),
    today: { reviews: todayN, cards: todayCards.size },
    streak: { current, best, todayDone: set.has(today) },
    days: days30.map((x, i) => ({ day: numIso(first30 + i), reviews: x.n, ok: x.ok })),
    accuracy: { all: { reviews: n, ok, rate: rate(ok, n) }, last30: { reviews: n30, ok: ok30, rate: rate(ok30, n30) } },
    states, cards: myCards.length, activeDays: set.size, subjects: bySubject,
  };
}

route('GET', '/api/stats', (_, __, query) => tx(['revlog', 'cards', 'decks', 'subjects'], 'readonly', async t => {
  const subjectId = query.get('subjectId') || null;
  if (subjectId) await ownSubject(t, subjectId);
  // nenhuma imagem é lida. O histórico é lido do store inteiro e ordenado aqui: medido com 50.000 revisões, no
  // WebKit (iPad/iPhone) isso leva ~90 ms, contra ~220 ms pelo índice `ts`; o cálculo em si leva ~3 ms
  const [revlog, cards, decks, subjects] = await Promise.all([
    t.all('revlog'), t.all('cards'), t.all('decks'), t.all('subjects')]);
  revlog.sort((x, y) => x.ts - y.ts);
  return computeStats({ revlog, cards, decks, subjects }, nowMs(), subjectId);
}));

/** Atende uma chamada como o servidor atenderia. Devolve { status, body }. */
export async function handle(method, path, body) {
  const [p, qs] = path.split('?');
  const query = new URLSearchParams(qs || '');
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = p.match(r.re);
    if (!m) continue;
    if (method !== 'GET') askPersist();
    try {
      const out = await r.fn(m.slice(1).map(decodeURIComponent), body, query);
      return out === null ? { status: 204, body: null } : { status: 200, body: out };
    } catch (err) {
      if (err instanceof HttpError) return { status: err.status, body: { detail: err.detail } };
      throw err;
    }
  }
  return { status: 404, body: { detail: 'Não encontrado.' } };
}
