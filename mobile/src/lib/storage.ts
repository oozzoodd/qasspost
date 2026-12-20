// Небольшое хранилище настроек и данных на самом устройстве.
// На телефоне — встроенная база SQLite (expo-sqlite/kv-store), в браузере — localStorage.
// Так касса помнит язык, кассира, смену и заказы даже без интернета.
import { Platform } from 'react-native';

type KV = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

let kv: KV;

if (Platform.OS === 'web') {
  kv = {
    async getItem(key) {
      try {
        return globalThis.localStorage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    async setItem(key, value) {
      try {
        globalThis.localStorage?.setItem(key, value);
      } catch {}
    },
    async removeItem(key) {
      try {
        globalThis.localStorage?.removeItem(key);
      } catch {}
    },
  };
} else {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Storage = require('expo-sqlite/kv-store').default;
  kv = {
    getItem: (k) => Storage.getItem(k),
    setItem: (k, v) => Storage.setItem(k, v),
    removeItem: (k) => Storage.removeItem(k),
  };
}

const PREFIX = 'qasso:';

export async function load<T>(key: string, fallback: T): Promise<T> {
  const raw = await kv.getItem(PREFIX + key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function save(key: string, value: unknown) {
  if (value === undefined || value === null) return kv.removeItem(PREFIX + key);
  return kv.setItem(PREFIX + key, JSON.stringify(value));
}
