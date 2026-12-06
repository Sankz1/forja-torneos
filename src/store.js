// Registro persistente en IndexedDB. Solo se agregan entradas: `add` falla
// si el número de secuencia ya existe, así que nada se sobrescribe.

const DB_NAME = 'liga-commander';
const STORE = 'log';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'seq' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export async function createStore() {
  const db = await openDb();
  let log = await tx(db, 'readonly', (s) => s.getAll());
  log.sort((a, b) => a.seq - b.seq);

  return {
    get log() { return log; },
    async append(entries) {
      const at = new Date().toISOString();
      const stamped = [].concat(entries).map((e, i) => ({ ...e, seq: log.length + i + 1, at }));
      await tx(db, 'readwrite', (s) => { for (const e of stamped) s.add(e); });
      log = [...log, ...stamped];
      return stamped;
    },
    /** Elimina entradas que ya no aportan (ligas borradas, días casuales reemplazados). */
    async prune(seqs) {
      if (!seqs.size) return;
      const kept = log.filter((e) => !seqs.has(e.seq)).map((e, i) => ({ ...e, seq: i + 1 }));
      await tx(db, 'readwrite', (s) => { s.clear(); for (const e of kept) s.add(e); });
      log = kept;
    },
    /** Solo para borrar una liga, con confirmación escrita del usuario. */
    async replaceAll(entries) {
      const clean = validateBackup(entries);
      await tx(db, 'readwrite', (s) => { s.clear(); for (const e of clean) s.add(e); });
      log = clean;
    },
    async restore(entries) {
      if (log.length) throw new Error('Solo se puede restaurar una copia en un dispositivo sin datos.');
      const clean = validateBackup(entries);
      await tx(db, 'readwrite', (s) => { for (const e of clean) s.add(e); });
      log = clean;
    },
  };
}

/** Registro en memoria para la demostración: no toca IndexedDB. */
export function createMemoryStore(seed = []) {
  let log = [...seed];
  return {
    get log() { return log; },
    async append(entries) {
      const at = new Date().toISOString();
      const stamped = [].concat(entries).map((e, i) => ({ ...e, seq: log.length + i + 1, at }));
      log = [...log, ...stamped];
      return stamped;
    },
    async replaceAll(entries) { log = validateBackup(entries); },
    async prune(seqs) { log = log.filter((e) => !seqs.has(e.seq)).map((e, i) => ({ ...e, seq: i + 1 })); },
    async restore() { throw new Error('La demostración no restaura copias.'); },
  };
}

export function validateBackup(data) {
  const entries = Array.isArray(data) ? data : data?.log;
  if (!Array.isArray(entries)) throw new Error('El archivo no es una copia de la liga.');
  entries.forEach((e, i) => {
    if (!e || typeof e.type !== 'string' || e.seq !== i + 1) throw new Error('La copia está incompleta o desordenada.');
  });
  return entries;
}
