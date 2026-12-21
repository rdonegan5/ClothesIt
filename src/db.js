// IndexedDB: the state object under one key, and photos (Blobs) in their own store.
// Safari keeps IndexedDB for home-screen apps; in a Safari tab it may clear it after 7 days
// without a visit, which is why the app asks for persistent storage and nudges for a backup.
const DB_NAME = 'clothingbook';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('The database is open in another tab'));
  });
  return dbPromise;
}

function run(store, mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req?.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Saving was stopped (is the phone full?)'));
      }),
  );
}

export const getState = () => run('kv', 'readonly', (s) => s.get('state'));
export const putState = (state) => run('kv', 'readwrite', (s) => s.put(JSON.parse(JSON.stringify(state)), 'state'));

// A photo record: { original: Blob, thumb: Blob, cutout: Blob | null, w, h }
export const getPhoto = (id) => run('photos', 'readonly', (s) => s.get(id));
export const putPhoto = (id, rec) => run('photos', 'readwrite', (s) => s.put(rec, id));
export const deletePhoto = (id) => run('photos', 'readwrite', (s) => s.delete(id));
export const photoKeys = () => run('photos', 'readonly', (s) => s.getAllKeys());

export async function clearAll() {
  await run('kv', 'readwrite', (s) => s.clear());
  await run('photos', 'readwrite', (s) => s.clear());
}
