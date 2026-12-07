import { ENV_IDB_NAME } from './appEnv.ts';

const DB_NAME = ENV_IDB_NAME;
const DB_VERSION = 2;
const STORE_NAME = 'workspace_store';
const MEDIA_CACHE_STORE = 'media_cache';
const STATE_KEY = 'current_workspace_state';
const CHATS_KEY = 'system_chat_messages_v1';

export const MEDIA_CACHE_MAX_BYTES = 250 * 1024 * 1024; // 250MB total local video cache cap
export const MEDIA_CACHE_MAX_SINGLE_ITEM_BYTES = 150 * 1024 * 1024; // 150MB single video cache cap
export const MEDIA_CACHE_RAM_MAX_ITEM_BYTES = 30 * 1024 * 1024; // Keep >30MB clips in IndexedDB only to protect JS RAM
export const MEDIA_CACHE_MAX_ITEMS = 40;

export interface MediaCacheRecord {
  fileId: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  updatedAt: number;
  lastAccessedAt: number;
}

export interface MediaCacheEvictionCandidate {
  fileId: string;
  sizeBytes: number;
  lastAccessedAt: number;
}

// Fast in-memory L1 cache (also acts as clean fallback when IndexedDB is unavailable)
const memoryMediaCache = new Map<string, MediaCacheRecord>();

/**
 * פונקציית LRU טהורה הקובעת אילו מזהי קבצים יש לפנות מהקאש כדי לעמוד במגבלת הנפח והכמות.
 */
export function computeMediaCacheEvictions(
  entries: MediaCacheEvictionCandidate[],
  maxBytes: number = MEDIA_CACHE_MAX_BYTES,
  maxItems: number = MEDIA_CACHE_MAX_ITEMS
): string[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const sorted = [...entries].sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
  let totalBytes = sorted.reduce((acc, item) => acc + Math.max(0, Number(item.sizeBytes) || 0), 0);
  let remainingCount = sorted.length;
  const toEvict: string[] = [];

  for (const item of sorted) {
    if (totalBytes <= maxBytes && remainingCount <= maxItems) break;
    toEvict.push(item.fileId);
    totalBytes -= Math.max(0, Number(item.sizeBytes) || 0);
    remainingCount -= 1;
  }

  return toEvict;
}

function enforceMemoryCacheLru() {
  const candidates: MediaCacheEvictionCandidate[] = [];
  for (const rec of memoryMediaCache.values()) {
    candidates.push({
      fileId: rec.fileId,
      sizeBytes: rec.sizeBytes,
      lastAccessedAt: rec.lastAccessedAt
    });
  }
  // Keep L1 memory cache lean (max 10 items / 45MB in RAM; IndexedDB holds up to 120MB)
  const evictIds = computeMediaCacheEvictions(candidates, 45 * 1024 * 1024, 10);
  for (const id of evictIds) {
    memoryMediaCache.delete(id);
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(MEDIA_CACHE_STORE)) {
        const mediaStore = db.createObjectStore(MEDIA_CACHE_STORE, { keyPath: 'fileId' });
        mediaStore.createIndex('lastAccessedAt', 'lastAccessedAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function putKeyInIndexedDB(key: string, value: unknown): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Fallback handled by localStorage
  }
}

async function getKeyFromIndexedDB<T>(key: string): Promise<T | null> {
  try {
    const db = await openDatabase();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function saveWorkspaceToIndexedDB(state: unknown): Promise<void> {
  return putKeyInIndexedDB(STATE_KEY, state);
}

export async function loadWorkspaceFromIndexedDB<T>(): Promise<T | null> {
  return getKeyFromIndexedDB<T>(STATE_KEY);
}

export async function saveChatsToIndexedDB(chats: unknown): Promise<void> {
  return putKeyInIndexedDB(CHATS_KEY, chats);
}

export async function loadChatsFromIndexedDB<T>(): Promise<T | null> {
  return getKeyFromIndexedDB<T>(CHATS_KEY);
}

export async function clearWorkspaceAndChatsFromIndexedDB(): Promise<void> {
  await clearMediaBlobCache();
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(STATE_KEY);
      store.delete(CHATS_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // ignore IndexedDB cleanup error
  }
}

/**
 * שומר Blob מקורי של וידאו/מדיה בקאש המקומי (L1 RAM + IndexedDB עם ניקוי LRU אוטומטי).
 */
export async function saveMediaBlobToCache(
  fileId: string,
  blob: Blob,
  mimeType?: string
): Promise<void> {
  const cleanId = typeof fileId === 'string' ? fileId.trim() : '';
  if (!cleanId || !blob || blob.size <= 0 || blob.size > MEDIA_CACHE_MAX_SINGLE_ITEM_BYTES) return;

  const now = Date.now();
  const record: MediaCacheRecord = {
    fileId: cleanId,
    blob,
    mimeType: (mimeType || blob.type || 'video/mp4').split(';')[0].trim(),
    sizeBytes: blob.size,
    updatedAt: now,
    lastAccessedAt: now
  };

  if (blob.size <= MEDIA_CACHE_RAM_MAX_ITEM_BYTES) {
    memoryMediaCache.set(cleanId, record);
    enforceMemoryCacheLru();
  } else {
    memoryMediaCache.delete(cleanId);
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_CACHE_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_CACHE_STORE);
      store.put(record);

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const allRecords = (getAllReq.result as MediaCacheRecord[]) || [];
        const evictIds = computeMediaCacheEvictions(
          allRecords.map((r) => ({
            fileId: r.fileId,
            sizeBytes: r.sizeBytes,
            lastAccessedAt: r.lastAccessedAt || r.updatedAt || 0
          })),
          MEDIA_CACHE_MAX_BYTES,
          MEDIA_CACHE_MAX_ITEMS
        );
        for (const id of evictIds) {
          if (id !== cleanId) {
            store.delete(id);
          }
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // RAM cache still keeps it for current session even if IndexedDB is blocked
  }
}

/**
 * שולף Blob מקורי מקאש הווידאו המקומי (ב-0ms מ-RAM או מ-IndexedDB) ומעדכן חותמת LRU.
 */
export async function loadMediaBlobFromCache(
  fileId: string
): Promise<{ blob: Blob; mimeType: string } | null> {
  const cleanId = typeof fileId === 'string' ? fileId.trim() : '';
  if (!cleanId) return null;

  const now = Date.now();
  const memHit = memoryMediaCache.get(cleanId);
  if (memHit && memHit.blob && memHit.blob.size > 0) {
    memHit.lastAccessedAt = now;
    return { blob: memHit.blob, mimeType: memHit.mimeType };
  }

  try {
    const db = await openDatabase();
    const record = await new Promise<MediaCacheRecord | null>((resolve, reject) => {
      const tx = db.transaction(MEDIA_CACHE_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_CACHE_STORE);
      const req = store.get(cleanId);
      req.onsuccess = () => {
        const found = (req.result as MediaCacheRecord | undefined) || null;
        if (found && found.blob) {
          found.lastAccessedAt = now;
          try {
            store.put(found);
          } catch {
            // ignore touch error
          }
        }
        resolve(found);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    });

    if (record && record.blob && record.blob.size > 0) {
      if (record.blob.size <= MEDIA_CACHE_RAM_MAX_ITEM_BYTES) {
        memoryMediaCache.set(cleanId, record);
        enforceMemoryCacheLru();
      }
      return { blob: record.blob, mimeType: record.mimeType || record.blob.type || 'video/mp4' };
    }
  } catch {
    // ignore IndexedDB read error
  }

  return null;
}

export async function clearMediaBlobCache(): Promise<void> {
  memoryMediaCache.clear();
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_CACHE_STORE, 'readwrite');
      tx.objectStore(MEDIA_CACHE_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // ignore
  }
}
