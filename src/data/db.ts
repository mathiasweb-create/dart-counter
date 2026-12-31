/** Schmale IndexedDB-Schicht. Schreibvorgänge laufen in Aufrufreihenfolge. */

export type StoreName = 'games' | 'players' | 'kv';

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('dart-counter', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('games', { keyPath: 'id' });
      req.result.createObjectStore('players', { keyPath: 'id' });
      req.result.createObjectStore('kv', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // iOS trennt Verbindungen im Hintergrund; beim nächsten Zugriff neu öffnen
      db.onclose = () => (dbp = null);
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    req.onerror = () => { dbp = null; reject(req.error); };
  });
  return dbp;
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void, retry = true): Promise<T> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req ? req.result : (undefined as T));
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } catch (e) {
    if (!retry) throw e;
    dbp = null;
    return run(store, mode, fn, false);
  }
}

export const getAll = <T>(store: StoreName) => run<T[]>(store, 'readonly', (s) => s.getAll());
export const put = (store: StoreName, value: unknown) => run(store, 'readwrite', (s) => s.put(value));
export const putAll = (store: StoreName, values: unknown[]) =>
  run<void>(store, 'readwrite', (s) => { values.forEach((v) => s.put(v)); });
export const remove = (store: StoreName, id: string) => run(store, 'readwrite', (s) => s.delete(id));
export const clear = (store: StoreName) => run(store, 'readwrite', (s) => s.clear());
