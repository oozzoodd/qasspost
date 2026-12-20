// Аккаунт владельца на этом устройстве: подключение кассы, сотрудники с сервера, проверка PIN.
// Касса подключается один раз (номер + пароль владельца), дальше сотрудники входят по PIN.
// PIN проверяется на сервере, а без интернета — на самом устройстве по сохранённым данным.
import bcrypt from 'bcryptjs';
import { api, ApiError, type ApiAccount, type ApiStaff, type ApiVenue, type DeviceRes, type PinLoginRes } from '@/lib/api';
import type { Staff, Tint } from '@/data/demo';

export type Session = {
  token: string; // вход владельца (30 дней, продлевается при запуске)
  account: ApiAccount;
  venue: ApiVenue;
  refreshedAt: number; // когда токен последний раз продлевали
};

// Почему касса не может обновиться с сервера: вход устарел, подписка закончилась, аккаунт заблокирован
export type AccountIssue = 'auth' | 'expired' | 'blocked' | null;

export function issueOf(e: unknown): AccountIssue | undefined {
  if (!(e instanceof ApiError) || e.offline) return undefined;
  if (e.status === 401) return 'auth';
  if (e.status === 402) return 'expired';
  if (e.status === 403 && /заблок/i.test(e.message)) return 'blocked';
  return undefined;
}

const tints: Tint[] = ['wrap', 'drink', 'snack', 'burger'];

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const s = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2);
  return s.toUpperCase();
}

// Сотрудник с сервера → сотрудник кассы. Имя одно на обоих языках — как его записал владелец.
export function toStaff(s: ApiStaff, i: number): Staff {
  const ini = initialsOf(s.name);
  return { id: s.id, name: { ru: s.name, uz: s.name }, initials: { ru: ini, uz: ini }, role: s.role, tint: tints[i % tints.length], pinHash: s.pinHash };
}

// Сначала владелец, потом админы, потом кассиры — так на экране входа порядок не прыгает
const roleOrder = { owner: 0, admin: 1, cashier: 2 } as const;
export function staffFromDevice(d: DeviceRes): Staff[] {
  return [...d.staff].sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || a.id - b.id).map(toStaff);
}

// PIN на самом устройстве: у демо-сотрудников он открытым текстом, у настоящих — хеш с сервера
export async function pinMatchesLocal(s: Staff, pin: string) {
  if (s.pin) return s.pin === pin;
  if (!s.pinHash) return false;
  try {
    return await bcrypt.compare(pin, s.pinHash);
  } catch {
    return false;
  }
}

// Проверка PIN выбранного сотрудника.
// С интернетом решает сервер (и выдаёт токен сотрудника для отправки чеков), без интернета — устройство.
export async function checkPin(s: Staff, pin: string, session: Session | null): Promise<{ ok: boolean; token?: string; serverSaysNo?: boolean }> {
  if (session) {
    try {
      const r = await api<PinLoginRes>('/auth/pin-login', { method: 'POST', body: { venueId: session.venue.id, pin }, timeout: 4000 });
      if (r.staff.id === s.id) return { ok: true, token: r.token };
      return { ok: false, serverSaysNo: true };
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return { ok: false, serverSaysNo: true };
      // нет интернета или сервер занят — проверяем на устройстве
    }
  }
  return { ok: await pinMatchesLocal(s, pin) };
}

// PIN любого сотрудника: сервер сам находит, чей это PIN. undefined — сервер недоступен, решаем на устройстве.
export async function whoseServerPin(pin: string, session: Session): Promise<number | null | undefined> {
  try {
    const r = await api<PinLoginRes>('/auth/pin-login', { method: 'POST', body: { venueId: session.venue.id, pin }, timeout: 4000 });
    return r.staff.id;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    return undefined;
  }
}

export async function fetchDevice(token: string) {
  return api<DeviceRes>('/auth/device', { token });
}
