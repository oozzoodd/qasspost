// Очередь отправки на сервер. Каждое действие на подключённой кассе (чек, смена, приход,
// правка меню) сразу ложится в очередь на устройстве и уходит на сервер, когда есть интернет.
// Порядок сохраняется; у каждого действия свой uid, поэтому повторная отправка ничего не задвоит.
import { api } from '@/lib/api';
import type { Lang } from '@/i18n/strings';
import type { Category, MenuItem, Product, RecipeLine, Unit } from '@/data/demo';

type Name = Record<Lang, string>;
type PayPart = { method: string; amount: number };
type SaleLine = { id: number; qty: number; price: number; name?: Name; stock?: boolean };

// Сколько продукта чек списал на самом деле
export type Used = { productId: number; amount: number };
// Действие, которое сервер не принял: показываем его кассиру, а не теряем
export type Rejected = { op: Op; error: string; at: number };

export type Op = { uid: string } & (
  | { type: 'cat.save'; id: string; name: Name; icon: string; tint: string }
  | { type: 'cat.delete'; id: string }
  | { type: 'dish.save'; id: number; cat: string; name: Name; price: number; icon: string; hidden: boolean; recipe: RecipeLine[] }
  | { type: 'dish.delete'; id: number }
  | { type: 'product.save'; id: number; name: Name; unit: Unit; min: number; qty: number }
  | { type: 'product.delete'; id: number }
  | { type: 'move'; productId: number; delta: number; kind: string; at: number; by: number; note?: string }
  | { type: 'shift.open'; shift: string; at: number; staffId: number; cashStart: number }
  | { type: 'count'; productId: number; actual: number; at: number; by: number } // пересчёт: сколько насчитали
  | { type: 'shift.close'; shift: string; at: number; cashActual: number | null } // null — закрыта без пересчёта
  | { type: 'order'; order: string; shift: string; shiftAt: number; no: number; at: number; staffId: number; lines: SaleLine[]; total: number; parts: PayPart[]; cashReceived: number; orderType: 'takeaway' | 'inside'; used: Used[] }
  | { type: 'order.cancel'; order: string; by: number; at: number }
  | { type: 'order.edit'; order: string; by: number; at: number; lines: SaleLine[]; total: number; parts: PayPart[]; cashReceived: number; used: Used[] }
);
// Действие без uid: uid ставит очередь (у движений склада он свой — тот же, что у движения)
export type NewOp = Op extends infer T ? (T extends Op ? Omit<T, 'uid'> & { uid?: string } : never) : never;

const CATALOG = new Set(['cat.save', 'cat.delete', 'dish.save', 'dish.delete', 'product.save', 'product.delete']);
export const isCatalogOp = (op: Op) => CATALOG.has(op.type);

let seq = 0;
export function newUid() {
  seq = (seq + 1) % 1e6;
  return `${Date.now().toString(36)}-${seq.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// uid смены и чека выводятся из их данных: так их не нужно отдельно хранить
export const shiftUid = (openedAt: number) => `shift-${openedAt}`;
export const orderUid = (o: { createdAt: number; no: number }) => `o-${o.createdAt}-${o.no}`;

// Временный id нового блюда или продукта: отрицательный, на сервере таких не бывает
export function tempId(taken: { id: number }[]) {
  let id = -Date.now();
  while (taken.some((x) => x.id === id)) id -= 1;
  return id;
}

export const dishOp = (m: MenuItem): NewOp => ({
  type: 'dish.save',
  id: m.id,
  cat: m.cat,
  name: m.name,
  price: m.price,
  icon: m.icon,
  hidden: !!m.hidden,
  recipe: m.recipe ?? [],
});
export const catOp = (c: Category): NewOp => ({ type: 'cat.save', id: c.id, name: c.name, icon: c.icon, tint: c.tint });
export const productOp = (p: Product): NewOp => ({ type: 'product.save', id: p.id, name: p.name, unit: p.unit, min: p.min, qty: p.qty });

export type IdMap = { cat: Record<string, number>; dish: Record<string, number>; product: Record<string, number> };
export type PushResult = { results: { uid: string; ok: boolean; error?: string }[]; ids: IdMap; stopped?: boolean };

export const BATCH = 100;
export function push(token: string, ops: Op[]) {
  return api<PushResult>('/sync/push', { method: 'POST', token, body: { ops }, timeout: 20000 });
}

// Замена временных id на настоящие во всём, что хранит касса
export function remapper(ids: IdMap) {
  const dish = new Map(Object.entries(ids.dish).map(([k, v]) => [Number(k), v]));
  const prod = new Map(Object.entries(ids.product).map(([k, v]) => [Number(k), v]));
  const cat = new Map(Object.entries(ids.cat).map(([k, v]) => [k, String(v)]));
  const empty = !dish.size && !prod.size && !cat.size;
  const d = (id: number) => dish.get(id) ?? id;
  const p = (id: number) => prod.get(id) ?? id;
  const c = (id: string) => cat.get(id) ?? id;
  return {
    empty,
    dish: d,
    product: p,
    menu: (list: MenuItem[]) =>
      list.map((m) => ({ ...m, id: d(m.id), cat: c(m.cat), ...(m.recipe ? { recipe: m.recipe.map((r) => ({ ...r, productId: p(r.productId) })) } : null) })),
    categories: (list: Category[]) => list.map((x) => ({ ...x, id: c(x.id) })),
    products: (list: Product[]) => list.map((x) => ({ ...x, id: p(x.id) })),
  };
}
