/**
 * kvStore.web.ts — device storage for offline data in the browser (localStorage).
 */
const hasStorage = () => {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
};

export const kvStore = {
  async get<T>(key: string): Promise<T | null> {
    if (!hasStorage()) throw new Error('Local storage is unavailable');
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  },
  async set(key: string, value: unknown): Promise<void> {
    if (!hasStorage()) throw new Error('Local storage is unavailable');
    localStorage.setItem(key, JSON.stringify(value));
  },
  async remove(key: string): Promise<void> {
    if (!hasStorage()) throw new Error('Local storage is unavailable');
    localStorage.removeItem(key);
  },
};
