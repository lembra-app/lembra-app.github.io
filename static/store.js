// Acesso ao IndexedDB (banco "lembra"). Wrapper pequeno escrito à mão, sem dependências.
//
// Versões do banco: UPGRADES[0] cria a versão 1, UPGRADES[1] leva a 1 para a 2, e assim por diante
// (mesma ideia das MIGRATIONS de app/db.py). Para mudar o banco, ACRESCENTE uma função no fim;
// nunca edite uma que já foi publicada (quem já tem o banco não passaria pela mudança).

export const DB_NAME = 'lembra';

/** Stores cujos registros ganham `updated` a cada gravação. */
export const STAMPED = ['subjects', 'decks', 'cards', 'settings', 'folders'];
const isStamped = (store) => STAMPED.includes(store);

const UPGRADES = [
  // v1: os mesmos dados do servidor, no formato que a tela usa (camelCase)
  (db) => {
    db.createObjectStore('subjects', { keyPath: 'id' });
    const decks = db.createObjectStore('decks', { keyPath: 'id' });
    decks.createIndex('subjectId', 'subjectId');
    const cards = db.createObjectStore('cards', { keyPath: 'id' });
    cards.createIndex('deckId', 'deckId');
    const revlog = db.createObjectStore('revlog', { keyPath: 'id' });
    revlog.createIndex('cardId', 'cardId');
    revlog.createIndex('ts', 'ts');
    db.createObjectStore('images', { keyPath: 'id' });   // { id, blob, type, created }
    db.createObjectStore('settings', { keyPath: 'id' }); // { id: 'local', newPerDay, retention }
    db.createObjectStore('meta', { keyPath: 'k' });      // { k, v }
  },
  // v2: campo `updated` (ms) em matérias, baralhos, cards e configurações, para juntar backups
  // ("fica o modificado mais recentemente"). Nos dados que já existem, vale a data de criação/estudo.
  (db, transaction) => {
    for (const name of ['subjects', 'decks', 'cards', 'settings']) { // os STAMPED da época (folders veio na v4)
      const store = transaction.objectStore(name);
      store.openCursor().onsuccess = (e) => {
        const cur = e.target.result;
        if (!cur) return;
        const v = cur.value;
        if (typeof v.updated !== 'number') {
          v.updated = Math.max(v.created || 0, v.last || 0);
          cur.update(v);
        }
        cur.continue();
      };
    }
  },
  // v3: lixeira. `trash` guarda só os METADADOS de cada exclusão (o que a tela lista, conta e confere a
  // validade); `trash_data` guarda o retrato completo, com a mesma chave, lido só ao restaurar.
  (db) => {
    const trash = db.createObjectStore('trash', { keyPath: 'id' });
    trash.createIndex('deletedAt', 'deletedAt');
    db.createObjectStore('trash_data', { keyPath: 'id' });
  },
  // v4: pastas para agrupar matérias e pausa. Store `folders` ({ id, name, paused, created, updated }); toda
  // matéria ganha `folderId: null` (sem pasta) e `paused: false`. Nada mais muda (nem o `updated`).
  (db, transaction) => {
    db.createObjectStore('folders', { keyPath: 'id' });
    transaction.objectStore('subjects').openCursor().onsuccess = (e) => {
      const cur = e.target.result;
      if (!cur) return;
      const v = cur.value;
      if (!('folderId' in v) || !('paused' in v)) {
        // vindo direto da v1, o cursor da v2 corre junto neste mesmo upgrade e este pode ler a matéria antes
        // dele gravar: refaz aqui o mesmo `updated` da v2 para não perdê-lo
        const updated = typeof v.updated === 'number' ? v.updated : Math.max(v.created || 0, v.last || 0);
        cur.update({ ...v, updated, folderId: v.folderId ?? null, paused: v.paused === true });
      }
      cur.continue();
    };
  },
];
export const DB_VERSION = UPGRADES.length;

const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

let dbPromise = null;

/** Abre (uma vez) o banco, aplicando as versões que faltam. */
export function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = (e) => {
        for (let v = e.oldVersion; v < DB_VERSION; v++) UPGRADES[v](r.result, r.transaction);
      };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => { db.close(); dbPromise = null; }; // outra aba atualizou o banco
        res(db);
      };
      r.onerror = () => { dbPromise = null; rej(r.error); };
      r.onblocked = () => console.warn('Lembra: feche as outras abas do app para atualizar o banco.');
    });
  }
  return dbPromise;
}

/** Fecha a conexão (usado nos testes). */
export async function closeDB() {
  if (dbPromise) { (await dbPromise).close(); dbPromise = null; }
}

/**
 * Roda `fn(t)` numa transação só, como uma transação do SQLite no servidor: ou grava tudo, ou nada.
 * Dentro de `fn`, espere apenas operações do próprio `t` (nada de fetch/timers), senão o IndexedDB
 * fecha a transação no meio. Se `fn` lançar um erro, a transação é desfeita.
 */
export async function tx(stores, mode, fn) {
  const db = await openDB();
  const t = db.transaction(stores, mode);
  const done = new Promise((res, rej) => {
    t.oncomplete = () => res();
    t.onabort = () => rej(t.error || new Error('Transação desfeita.'));
    t.onerror = () => {}; // o erro aparece no onabort
  });
  const api = {
    get: (store, key) => req(t.objectStore(store).get(key)),
    all: (store) => req(t.objectStore(store).getAll()),
    byIndex: (store, index, query) => req(t.objectStore(store).index(index).getAll(query)),
    count: (store, query) => req(t.objectStore(store).count(query)),
    // `updated` é preenchido em toda gravação; `raw` guarda o registro como veio (importação de backup)
    put: (store, value, opts) => req(t.objectStore(store).put(
      isStamped(store) && !(opts && opts.raw) ? { ...value, updated: Date.now() } : value)),
    clear: (store) => req(t.objectStore(store).clear()),
    del: (store, key) => req(t.objectStore(store).delete(key)),
  };
  let result;
  try {
    result = await fn(api);
  } catch (err) {
    try { t.abort(); } catch (e) { /* já terminou */ }
    await done.catch(() => {});
    throw err;
  }
  await done;
  return result;
}

let persistAsked = false;
/** Pede ao navegador para não apagar os dados sozinho (sem bloquear se ele negar). */
export function askPersist() {
  if (persistAsked) return;
  persistAsked = true;
  try {
    const s = globalThis.navigator && navigator.storage;
    if (s && s.persist) {
      s.persisted().then(ok => ok || s.persist()).catch(() => {});
    }
  } catch (e) { /* sem suporte: segue normal */ }
}
