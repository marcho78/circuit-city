/**
 * Bounded browser-local IndexedDB store for approved Omarchy theme wallpapers.
 *
 * Privacy & truthfulness rules:
 * - Stores ONLY local JPEG bytes of explicitly human-approved themes.
 * - Never persists unapproved captures, intent text, or private inputs.
 * - Keyed by `${createdAt}::${slug}` with bounded LRU/oldest-first eviction.
 */

const DB_NAME = 'cc_studio_wallpapers_v1';
const DB_VERSION = 1;
const STORE_NAME = 'approved_wallpapers';
export const MAX_APPROVED_WALLPAPERS = 8;

export function makeWallpaperKey(palette) {
  if (!palette || !palette.createdAt || !palette.slug) return null;
  return `${String(palette.createdAt)}::${String(palette.slug)}`;
}

function openDatabase(idbFactory) {
  if (!idbFactory || typeof idbFactory.open !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = idbFactory.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('savedAt', 'savedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function runTx(db, mode, fn) {
  return new Promise((resolve) => {
    if (!db) {
      resolve(null);
      return;
    }
    try {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      let result = null;
      fn(store, (val) => {
        result = val;
      });
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Creates a bounded approved-wallpaper store backed by IndexedDB (if available)
 * plus a bounded in-memory mirror for instant synchronous reuse within a session.
 */
export function createWallpaperStore({
  idbFactory = typeof indexedDB !== 'undefined' ? indexedDB : null,
  maxEntries = MAX_APPROVED_WALLPAPERS,
  now = () => Date.now(),
} = {}) {
  const mem = new Map(); // key -> { savedAt, bytes: Uint8Array }
  let dbPromise = null;

  function getDb() {
    if (!dbPromise) dbPromise = openDatabase(idbFactory);
    return dbPromise;
  }

  function pruneMem() {
    while (mem.size > maxEntries) {
      let oldestKey = null;
      let oldestTime = Infinity;
      for (const [k, rec] of mem.entries()) {
        if (rec.savedAt < oldestTime) {
          oldestTime = rec.savedAt;
          oldestKey = k;
        }
      }
      if (oldestKey === null) break;
      mem.delete(oldestKey);
    }
  }

  async function saveApproved(palette, jpegBytes) {
    const key = makeWallpaperKey(palette);
    if (!key || !(jpegBytes instanceof Uint8Array) || jpegBytes.length === 0) {
      return false;
    }
    const copy = new Uint8Array(jpegBytes);
    const savedAt = now();
    mem.set(key, { savedAt, bytes: copy });
    pruneMem();

    const db = await getDb();
    if (!db) return true;

    await runTx(db, 'readwrite', (store) => {
      store.put({
        key,
        slug: String(palette.slug),
        createdAt: String(palette.createdAt),
        savedAt,
        bytes: copy,
      });
      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const rows = Array.isArray(allReq.result) ? allReq.result : [];
        if (rows.length <= maxEntries) return;
        rows.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
        const toDelete = rows.length - maxEntries;
        for (let i = 0; i < toDelete; i += 1) {
          if (rows[i]?.key && rows[i].key !== key) {
            store.delete(rows[i].key);
          }
        }
      };
    });
    return true;
  }

  async function loadApproved(palette) {
    const key = makeWallpaperKey(palette);
    if (!key) return null;

    const cached = mem.get(key);
    if (cached && cached.bytes instanceof Uint8Array && cached.bytes.length > 0) {
      return new Uint8Array(cached.bytes);
    }

    const db = await getDb();
    if (!db) return null;

    const record = await runTx(db, 'readonly', (store, done) => {
      const req = store.get(key);
      req.onsuccess = () => done(req.result || null);
    });

    if (!record || !record.bytes) return null;
    const bytes = record.bytes instanceof Uint8Array ? new Uint8Array(record.bytes) : new Uint8Array(record.bytes);
    if (bytes.length === 0) return null;
    mem.set(key, { savedAt: record.savedAt || now(), bytes });
    pruneMem();
    return new Uint8Array(bytes);
  }

  async function clearAll() {
    mem.clear();
    const db = await getDb();
    if (!db) return;
    await runTx(db, 'readwrite', (store) => {
      store.clear();
    });
  }

  async function close() {
    if (!dbPromise) return;
    const db = await dbPromise;
    if (db && typeof db.close === 'function') {
      db.close();
    }
    dbPromise = null;
  }

  return {
    saveApproved,
    loadApproved,
    clearAll,
    close,
    getMemoryCount: () => mem.size,
  };
}
