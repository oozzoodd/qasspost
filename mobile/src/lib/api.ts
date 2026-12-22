// Связь с сервером Qasso. Адрес сервера — EXPO_PUBLIC_API_URL (для проверки на своём компьютере),
// иначе боевой сервер. Если интернета нет — ошибка с offline: true, и касса работает дальше сама.

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://vzlyotpos.uz').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number; // 0 — сервер недоступен (нет интернета)
  code?: string;
  lockedFor?: number; // сколько секунд ждать после неверных PIN
  constructor(status: number, message: string, code?: string, lockedFor?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.lockedFor = lockedFor;
  }
  get offline() {
    return this.status === 0;
  }
}

type Opts = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; token?: string | null; timeout?: number };

export async function api<T>(path: string, { method = 'GET', body, token, timeout = 8000 }: Opts = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      signal: ctrl.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : null),
        ...(token ? { Authorization: `Bearer ${token}` } : null),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'offline');
  } finally {
    clearTimeout(timer);
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) throw new ApiError(res.status, data?.error || `HTTP ${res.status}`, data?.code, data?.lockedFor);
  return data as T;
}

// Ответы сервера
export type ApiAccount = { id: number; name: string; email: string | null; phone: string | null; plan: string; status: string; expires_at: string | null };
// receipt_* — текст сверху и снизу чека, общий с веб-кассой
export type ApiVenue = { id: number; name: string; receipt_header?: string | null; receipt_footer?: string | null };
export type ApiStaff = { id: number; name: string; role: 'owner' | 'admin' | 'cashier'; pinHash: string | null };
export type LoginRes = { token: string; account: ApiAccount; venue: ApiVenue };
export type DeviceRes = { account: ApiAccount; venue: ApiVenue; staff: ApiStaff[]; features: string[]; lastOrderNo?: number };
export type PinLoginRes = { token: string; staff: { id: number; name: string; role: ApiStaff['role'] } };
