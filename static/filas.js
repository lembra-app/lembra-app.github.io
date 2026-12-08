// Pastas, pausa e filas de estudo (módulo puro, sem DOM e sem banco; testado no Node).
//
// Regra única de "ativa": uma matéria entra no estudo só se ela não está pausada E a pasta dela (se tiver)
// também não está. Pasta e matéria têm interruptores independentes: reativar a pasta devolve cada matéria ao
// estado que ela já tinha. Pausar nunca mexe nos cards: as filas só deixam de olhar para eles.

export const FOLDER_NAME_MAX = 80;
export const MAX_FOLDERS = 500;
const MIN = 60_000;

/** A matéria está ativa? `folder` é a pasta dela (ou null/undefined = sem pasta). */
export function subjectActive(subject, folder) {
  return !!subject && !subject.paused && !(folder && folder.paused);
}

/** Por que a matéria está fora do estudo: 'subject' (ela mesma), 'folder' (a pasta) ou null (ativa). */
export function pauseReason(subject, folder) {
  if (!subject) return null;
  if (subject.paused) return 'subject';
  if (folder && folder.paused) return 'folder';
  return null;
}

/** Ids das matérias ativas. */
export function activeSubjectIds(subjects, folders = []) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const out = new Set();
  for (const s of subjects) if (subjectActive(s, s.folderId ? byId.get(s.folderId) : null)) out.add(s.id);
  return out;
}

/** Ids dos baralhos de matérias ativas. */
export function activeDeckIds({ subjects, decks, folders = [] }) {
  const act = activeSubjectIds(subjects, folders);
  return new Set(decks.filter((d) => act.has(d.subjectId)).map((d) => d.id));
}

/** Só os cards de matérias ativas. */
export function activeCards(cards, data) {
  const ids = activeDeckIds(data);
  return cards.filter((c) => ids.has(c.deckId));
}

/** Ordem natural ("2º período" antes de "10º período"), sem diferenciar maiúsculas e acentos no empate. */
export const naturalCompare = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true, sensitivity: 'base' })
  || String(a).localeCompare(String(b), 'pt-BR', { numeric: true });

const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const endOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); return d.getTime() - 1; };

/**
 * Filas de estudo dos `cards` (já recortados por escopo: tudo, matéria ou baralho), ignorando matérias pausadas.
 * data = { subjects, decks, folders, revlog, newPerDay }. Novos: no máximo `newPerDay` por baralho por dia,
 * descontando os que já foram apresentados hoje (histórico com prev = 'new').
 * Devolve { learnNow, learnSoon, rev, news }.
 */
export function queues(cards, data, now = Date.now()) {
  const act = activeDeckIds(data);
  const eod = endOfDay(now), sod = startOfDay(now), lim = data.newPerDay;
  const learnNow = [], learnSoon = [], rev = [], byDeck = {};
  for (const c of cards) {
    if (!act.has(c.deckId)) continue;
    if (c.state === 'learning') { if (c.due <= now) learnNow.push(c); else if (c.due <= now + 20 * MIN) learnSoon.push(c); }
    else if (c.state === 'review') { if (c.due <= eod) rev.push(c); }
    else (byDeck[c.deckId] || (byDeck[c.deckId] = [])).push(c);
  }
  const intro = {};
  for (const r of data.revlog || []) if (r.ts >= sod && r.prev === 'new') intro[r.deckId] = (intro[r.deckId] || 0) + 1;
  const news = [];
  for (const k in byDeck) {
    byDeck[k].sort((a, b) => a.created - b.created);
    news.push(...byDeck[k].slice(0, Math.max(0, lim - (intro[k] || 0))));
  }
  const by = (f) => (a, b) => a[f] - b[f];
  learnNow.sort(by('due')); learnSoon.sort(by('due')); rev.sort(by('due')); news.sort(by('created'));
  return { learnNow, learnSoon, rev, news };
}

export const total = (q) => q.learnNow.length + q.learnSoon.length + q.rev.length + q.news.length;

/** Dia da agenda em que o card cai (0 = hoje, já com os atrasados). */
function bucket(c, now) {
  const d = (t) => Math.round((startOfDay(t) - startOfDay(now)) / 86_400_000);
  if (c.state === 'new') return 0;
  if (c.state === 'learning') return c.due <= endOfDay(now) ? 0 : Math.max(0, d(c.due));
  return Math.max(0, d(c.due));
}

/**
 * Agenda dos próximos 14 dias (só matérias ativas): cards em estudo + novos liberados hoje.
 * Devolve { cards, counts[14], later, newToday, waiting, studied }.
 */
export function agenda(cards, data, now = Date.now()) {
  const base = activeCards(cards, data);
  const studied = base.filter((c) => c.state === 'learning' || c.state === 'review');
  const newToday = queues(base, data, now).news;
  const waiting = base.filter((c) => c.state === 'new').length - newToday.length;
  const list = studied.concat(newToday);
  const counts = Array(14).fill(0);
  let later = 0;
  for (const c of list) { const b = bucket(c, now); if (b < 14) counts[b]++; else later++; }
  return { cards: list, counts, later, newToday, waiting, studied, bucket: (c) => bucket(c, now) };
}

/** Quantos cards já estudados estão vencidos até o fim de hoje (o que entra na revisão de hoje ao reativar). */
export function overdueCount(cards, now = Date.now()) {
  const eod = endOfDay(now);
  let n = 0;
  for (const c of cards) if (c.state !== 'new' && c.due <= eod) n++;
  return n;
}
