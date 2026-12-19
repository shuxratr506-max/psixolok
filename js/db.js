// Ma'lumot ombori: xom IndexedDB, kutubxonasiz. Hamma narsa shu qurilmada qoladi.

const DB_NAME = 'psixolok';
const DB_VERSION = 1;
const APP_ID = 'psixolok';
const BACKUP_VERSION = 1;

// Kalitli omborlar `key` maydonidan foydalanadi, avtoraqamli omborlar `id` yaratadi.
const STORES = {
  checkins: { keyPath: 'key' },
  sessions: { keyPath: 'key' },
  wins: { keyPath: 'id', autoIncrement: true },
  money: { keyPath: 'id', autoIncrement: true },
  settings: { keyPath: 'key' },
};
const STORE_NAMES = Object.keys(STORES);

const badStore = (name) => new Error(`bad-store: ${name}`);
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('tx-aborted'));
  });
}

export function openDb(name = DB_NAME) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [store, opts] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, opts);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function put(db, store, record) {
  if (!STORE_NAMES.includes(store)) throw badStore(store);
  const tx = db.transaction(store, 'readwrite');
  const key = request(tx.objectStore(store).put(record));
  await done(tx);
  return key;
}

export async function all(db, store) {
  if (!STORE_NAMES.includes(store)) throw badStore(store);
  const tx = db.transaction(store, 'readonly');
  return request(tx.objectStore(store).getAll());
}

export async function getSetting(db, key, fallback) {
  const tx = db.transaction('settings', 'readonly');
  const row = await request(tx.objectStore('settings').get(key));
  return row === undefined ? fallback : row.value;
}

export async function setSetting(db, key, value) {
  await put(db, 'settings', { key, value });
}

export async function exportAll(db) {
  const tx = db.transaction(STORE_NAMES, 'readonly');
  const data = {};
  await Promise.all(
    STORE_NAMES.map(async (s) => {
      data[s] = await request(tx.objectStore(s).getAll());
    }),
  );
  return { app: APP_ID, version: BACKUP_VERSION, exportedAt: Date.now(), data };
}

// Yozishdan oldin butun zaxirani tekshiradi: bitta xato bo'lsa, hech narsa o'zgarmaydi.
function validateDump(dump) {
  const fail = () => {
    throw new Error('bad-backup');
  };
  if (!isPlainObject(dump)) fail();
  if (dump.app !== APP_ID || dump.version !== BACKUP_VERSION) fail();
  if (typeof dump.exportedAt !== 'number' || !Number.isFinite(dump.exportedAt)) fail();
  if (!isPlainObject(dump.data)) fail();
  for (const [store, rows] of Object.entries(dump.data)) {
    if (!STORE_NAMES.includes(store) || !Array.isArray(rows)) fail();
    const keyPath = STORES[store].keyPath;
    for (const row of rows) {
      if (!isPlainObject(row)) fail();
      if (keyPath === 'key' && (typeof row.key !== 'string' || row.key === '')) fail();
      if (keyPath === 'id' && row.id !== undefined && !Number.isInteger(row.id)) fail();
    }
  }
}

// Tiklash: mavjud ma'lumot zaxiradagisiga almashtiriladi, hammasi bitta tranzaksiyada.
export async function importAll(db, dump) {
  validateDump(dump);
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  const finished = done(tx);
  try {
    for (const store of STORE_NAMES) {
      const os = tx.objectStore(store);
      os.clear();
      for (const row of dump.data[store] ?? []) os.put(row);
    }
  } catch {
    tx.abort();
    await finished.catch(() => {});
    throw new Error('bad-backup');
  }
  await finished.catch((e) => {
    throw e instanceof Error && e.name === 'AbortError' ? new Error('bad-backup') : e;
  });
}

export async function clearAll(db) {
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  for (const s of STORE_NAMES) tx.objectStore(s).clear();
  await done(tx);
}

export async function requestPersist() {
  const storage = globalThis.navigator?.storage;
  if (!storage || typeof storage.persist !== 'function') return false;
  try {
    return Boolean(await storage.persist());
  } catch {
    return false;
  }
}
