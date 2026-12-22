// Аккаунт владельца на этом устройстве: подключение кассы, сотрудники с сервера, проверка PIN.
// Касса подключается один раз (номер + пароль владельца), дальше сотрудники входят по PIN.
// PIN проверяется на сервере, а без интернета — на самом устройстве по сохранённым данным.
import bcrypt from 'bcryptjs';
import { api, ApiError, type ApiAccount, type ApiStaff, type ApiVenue, type DeviceRes, type PinLoginRes } from '@/lib/api';
import { beginPin, pinLockKey } from '@/lib/pinLock';
import { load, save } from '@/lib/storage';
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

// Номер этого устройства: сервер считает неверные PIN отдельно для каждой кассы
let deviceId: Promise<string> | null = null;
function getDeviceId() {
  deviceId ??= load<string | null>('deviceId', null).then((id) => {
    if (id) return id;
    const fresh = Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    save('deviceId', fresh);
    return fresh;
  });
  return deviceId;
}

// PIN одного сотрудника ({ staffId }) или любого админа и владельца ({ admin: true }) на сервере.
// Сервер принимает PIN только вместе с ключом кассы. null — решаем на устройстве: нет интернета, сервер занят или вход устарел.
async function askServer(pin: string, who: { staffId: number } | { admin: true }, session: Session) {
  try {
    const body = { venueId: session.venue.id, pin, deviceId: await getDeviceId(), ...who };
    const r = await api<PinLoginRes>('/auth/pin-login', { method: 'POST', token: session.token, body, timeout: 4000 });
    return { staffId: r.staff.id as number | null, token: r.token as string | undefined, wait: 0 };
  } catch (e) {
    if (!(e instanceof ApiError)) return null;
    const no = (e.status === 401 && e.code !== 'DEVICE_AUTH') || e.code === 'PIN_LOCKED';
    return no ? { staffId: null, token: undefined, wait: e.lockedFor ?? 0 } : null;
  }
}

export type PinResult = { staff: Staff | null; token?: string; serverSaysNo?: boolean };

// Проверка PIN: с интернетом решает сервер (и выдаёт токен для отправки чеков), без него — устройство.
// staff — кому может принадлежать PIN: один выбранный сотрудник или все админы.
export async function checkPin(pin: string, who: { staffId: number } | { admin: true }, staff: Staff[], session: Session | null): Promise<PinResult> {
  const local = async () => {
    for (const s of staff) if (await pinMatchesLocal(s, pin)) return s;
    return null;
  };
  if (!session) return { staff: await local() }; // демо: PIN написаны на экране, пауза не нужна

  const attempt = await beginPin(pinLockKey('admin' in who ? 'admin' : `s${who.staffId}`, staff));
  if (!attempt) return { staff: null };
  const server = await askServer(pin, who, session);
  const found = server ? (staff.find((s) => s.id === server.staffId) ?? null) : await local();
  if (found) await attempt.ok();
  else await attempt.fail(server?.wait);
  return { staff: found, token: found ? server?.token : undefined, serverSaysNo: !!server && !found };
}

export async function fetchDevice(token: string) {
  return api<DeviceRes>('/auth/device', { token });
}
