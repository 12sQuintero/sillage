// Se puede seguir explorando en modo privado aunque el navegador deniegue el almacenamiento.
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('sillage.' + key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem('sillage.' + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
import type { Perfume } from '../../shared/perfume';

// El catálogo completo puede superar la cuota de localStorage.
export async function catalogCache(data?: Perfume[]): Promise<Perfume[]> {
  const db = await new Promise<IDBDatabase>((resolve,reject) => {
    const request = indexedDB.open('sillage', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('catalog');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<Perfume[]>((resolve,reject) => {
      const tx = db.transaction('catalog', data ? 'readwrite' : 'readonly');
      const store = tx.objectStore('catalog');
      const request = data ? store.put(data, 'all') : store.get('all');
      tx.oncomplete = () => resolve(data ?? request.result ?? []);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

