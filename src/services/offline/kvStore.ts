/**
 * kvStore.ts — device storage for offline data (Android / iOS: AsyncStorage).
 * The web build uses kvStore.web.ts (localStorage).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const kvStore = {
  async get<T>(key: string): Promise<T | null> {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  },
  async set(key: string, value: unknown): Promise<void> {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  },
  async remove(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  },
};
