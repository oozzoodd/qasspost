// Небольшое хранилище настроек и данных на самом устройстве.
// На телефоне — встроенная база SQLite (expo-sqlite/kv-store), в браузере — localStorage.
// Так касса помнит язык, кассира, смену и заказы даже без интернета.
import { requireOptionalNativeModule } from 'expo';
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

// Ключи входа и хеши PIN лежат отдельно — в защищённом хранилище телефона (Android Keystore / iOS Keychain).
// В браузере и в сборке без этого модуля остаются в обычном хранилище.
type Secrets = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const secrets: Secrets | null = Platform.OS !== 'web' && requireOptionalNativeModule('ExpoSecureStore') ? require('expo-secure-store') : null;
const secretKey = (key: string) => 'qasso.' + key;

// Как разделить запись на открытую часть и секрет и собрать обратно.
// Секрет пропал (данные перенесли на другой телефон) — касса попросит войти заново, но данные точки останутся.
type Split = { out(v: any): { open: unknown; secret: unknown }; back(open: any, secret: any): unknown; has(open: any): boolean };
const SPLIT: Record<string, Split> = {
  session: {
    out: ({ token, ...open }) => ({ open, secret: token }),
    back: (open, token) => ({ ...open, token: token ?? '' }),
    has: (open) => typeof open?.token === 'string',
  },
  staff: {
    out: (list: any[]) => ({
      open: list.map(({ pinHash: _hash, ...s }) => s),
      secret: Object.fromEntries(list.map((s) => [s.id, s.pinHash ?? null])),
    }),
    back: (open: any[], hashes) => open.map((s) => ({ ...s, pinHash: hashes?.[s.id] ?? null })),
    has: (open) => Array.isArray(open) && open.some((s) => s.pinHash),
  },
  staffToken: {
    out: ({ token, ...open }) => ({ open, secret: token }),
    back: (open, token) => (token ? { ...open, token } : null),
    has: (open) => typeof open?.token === 'string',
  },
};

function parse(raw: string | null) {
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function load<T>(key: string, fallback: T): Promise<T> {
  const open = parse(await kv.getItem(PREFIX + key));
  if (open == null) return fallback;
  const split = secrets && SPLIT[key];
  if (!secrets || !split) return open as T;
  if (split.has(open)) {
    save(key, open); // запись из прошлой версии — переносим секрет в защищённое хранилище
    return open as T;
  }
  const secret = parse(await secrets.getItemAsync(secretKey(key)).catch(() => null));
  return (split.back(open, secret) ?? fallback) as T;
}

// Записи с секретом идут строго по очереди, чтобы открытая часть и секрет не разошлись
let queue: Promise<unknown> = Promise.resolve();

export async function save(key: string, value: unknown) {
  const split = secrets && SPLIT[key];
  if (!secrets || !split) return write(key, value);
  const job = queue.then(async () => {
    if (value === undefined || value === null) {
      await write(key, null);
      await secrets.deleteItemAsync(secretKey(key)).catch(() => {});
      return;
    }
    const { open, secret } = split.out(value);
    try {
      await secrets.setItemAsync(secretKey(key), JSON.stringify(secret ?? null));
    } catch {
      return write(key, value); // защищённое хранилище не сработало — касса важнее, сохраняем как раньше
    }
    await write(key, open);
  });
  queue = job.catch(() => {});
  return job;
}

async function write(key: string, value: unknown) {
  if (value === undefined || value === null) return kv.removeItem(PREFIX + key);
  return kv.setItem(PREFIX + key, JSON.stringify(value));
}
