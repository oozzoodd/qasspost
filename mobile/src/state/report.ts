// Отчёт владельца с сервера (GET /owner/report) за выбранный период.
// Последний полученный отчёт каждого периода хранится на устройстве: без интернета
// владелец видит его с пометкой, когда он обновлялся.
import { api } from '@/lib/api';
import { load, save } from '@/lib/storage';
import type { Unit } from '@/data/demo';

export type Period = 'today' | 'yesterday' | 'week' | 'month';
export const PERIODS: Period[] = ['today', 'yesterday', 'week', 'month'];

type Parts = { method: string; amount: number }[];
type Item = { name: string; name_uz?: string; qty: number; price: number };
type Snapshot = { items: Item[]; total: number; parts: Parts };

export type Report = {
  from: number;
  to: number;
  revenue: number;
  count: number;
  avg: number;
  cancelled: { count: number; amount: number };
  byMethod: Record<'cash' | 'card' | 'click' | 'payme', number>;
  byType?: Record<'takeaway' | 'inside', { revenue: number; count: number }>;
  byDay: { date: string; revenue: number; count: number }[];
  byStaff: { staffId: number | null; name: string | null; revenue: number; count: number }[];
  top: { name: string; nameUz: string; qty: number; revenue: number }[];
  shifts: {
    id: number;
    staffName: string | null;
    openedAt: number;
    closedAt: number | null;
    revenue: number;
    count: number;
    cashStart: number | null;
    cashExpected: number | null;
    cashActual: number | null;
  }[];
  changes: {
    id: number;
    action: 'edit' | 'cancel';
    at: number;
    orderNo: number | null;
    byName: string | null;
    cashierName: string | null;
    before: Snapshot;
    after: Snapshot | null;
  }[];
  lowStock: { id: number; name: string; nameUz: string; unit: string; qty: number; min: number }[];
};

export type Cached = { at: number; data: Report };

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// Границы периода по часам телефона: сегодня, вчера, последние 7 дней, текущий месяц
export function rangeOf(p: Period, now = new Date()) {
  const today = day(now);
  const tomorrow = addDays(today, 1);
  if (p === 'yesterday') return { from: addDays(today, -1).getTime(), to: today.getTime() };
  if (p === 'week') return { from: addDays(today, -6).getTime(), to: tomorrow.getTime() };
  if (p === 'month') return { from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), to: tomorrow.getTime() };
  return { from: today.getTime(), to: tomorrow.getTime() };
}

// Сохранённые отчёты — свои у каждой точки: после смены аккаунта чужие цифры не покажутся
const reportKey = (venueId: number, p: Period) => `report:${venueId}:${p}`;
const shiftKey = (venueId: number, id: number) => `shift:${venueId}:${id}`;
const KEEP_SHIFTS = 30; // сколько просмотренных смен хранить на устройстве

export async function fetchReport(token: string, venueId: number, p: Period): Promise<Cached> {
  const { from, to } = rangeOf(p);
  const data = await api<Report>(`/owner/report?from=${from}&to=${to}`, { token, timeout: 15000 });
  const cached = { at: Date.now(), data };
  save(reportKey(venueId, p), cached);
  return cached;
}

// Сохранённый отчёт годится, только если он за те же дни: вчерашний не показываем как «Сегодня»
export async function cachedReport(venueId: number, p: Period) {
  const c = await load<Cached | null>(reportKey(venueId, p), null);
  return c && c.data.from === rangeOf(p).from ? c : null;
}

// Склад на сервере: граммы / мл / штуки → кг / л / штуки, как на кассе
export function stockQty(serverUnit: string, base: number): { qty: number; unit: Unit } {
  if (serverUnit === 'pcs') return { qty: base, unit: 'pcs' };
  return { qty: base / 1000, unit: serverUnit === 'ml' || serverUnit === 'l' ? 'l' : 'kg' };
}

// Одна смена целиком: время, итоги, наличные и все чеки (GET /owner/shifts/:id)
export type ShiftOrder = {
  id: number;
  no: number | null;
  at: number;
  staffName: string | null;
  total: number;
  type?: 'takeaway' | 'inside' | null;
  parts: { method: string; amount: number }[];
  cashReceived: number | null;
  items: { name: string; nameUz: string; qty: number; price: number }[];
  cancelled: { at: number | null; byName: string | null; reason: string | null } | null;
  changes: { action: 'edit' | 'cancel'; at: number; byName: string | null; before: { total: number }; after: { total: number } | null }[];
};
export type ShiftDetail = {
  id: number;
  staffName: string | null;
  openedAt: number;
  closedAt: number | null;
  revenue: number;
  count: number;
  avg: number;
  byMethod: Record<'cash' | 'card' | 'click' | 'payme', number>;
  cancelled: number;
  edited: number;
  cash: { start: number | null; sales: number; expected: number | null; actual: number | null };
  orders: ShiftOrder[];
};

export async function fetchShift(token: string, venueId: number, id: number): Promise<ShiftDetail> {
  const data = await api<ShiftDetail>(`/owner/shifts/${id}`, { token, timeout: 15000 });
  await save(shiftKey(venueId, id), data);
  // храним только последние просмотренные смены
  const seen = [id, ...(await load<number[]>(`shiftsSeen:${venueId}`, [])).filter((x) => x !== id)];
  for (const old of seen.slice(KEEP_SHIFTS)) save(shiftKey(venueId, old), null);
  save(`shiftsSeen:${venueId}`, seen.slice(0, KEEP_SHIFTS));
  return data;
}
export const cachedShift = (venueId: number, id: number) => load<ShiftDetail | null>(shiftKey(venueId, id), null);
