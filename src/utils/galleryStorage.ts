import type { GalleryPhoto } from '../types/chat';

const DB_NAME = 'gmini2_gallery_db';
const STORE_NAME = 'photos';
const DB_VERSION = 1;

let memoryFallback: GalleryPhoto[] = [];

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open error'));
  });
}

export async function loadGalleryPhotos(): Promise<GalleryPhoto[]> {
  try {
    const db = await openDatabase();
    return await new Promise<GalleryPhoto[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as GalleryPhoto[]) ?? [];
        rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [...memoryFallback].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export async function saveGalleryPhoto(photo: GalleryPhoto): Promise<void> {
  memoryFallback = [photo, ...memoryFallback.filter((p) => p.id !== photo.id)];
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(photo);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Kept in memoryFallback
  }
}

export async function deleteGalleryPhoto(id: string): Promise<void> {
  memoryFallback = memoryFallback.filter((p) => p.id !== id);
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Removed from memoryFallback
  }
}
