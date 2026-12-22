// Из чего состоит печатный чек. Строки рисует модуль печати (modules/qasso-printer),
// а на экране настройки принтера — ui/ReceiptPaper.tsx.
import { money } from '@/theme/tokens';
import type { StrKey } from '@/i18n/strings';
import type { Order, OrderLine } from '@/state/app';

export type Row =
  | { t: 'text'; s: string; size?: Size; bold?: boolean; align?: 'l' | 'c' | 'r' }
  | { t: 'pair'; l: string; r: string; size?: Size; bold?: boolean }
  | { t: 'line' }
  | { t: 'gap'; h: number };
export type Size = 's' | 'm' | 'l' | 'xl';

type Input = {
  order: Pick<Order, 'no' | 'createdAt' | 'type' | 'lines' | 'total' | 'parts' | 'cashReceived' | 'change'>;
  venueName: string;
  header?: string | null; // текст сверху (адрес, телефон) — из настроек точки
  footer?: string | null; // текст снизу («Спасибо!»)
  cashier: string;
  lineName: (l: OrderLine) => string;
  t: (key: StrKey, vars?: Record<string, string | number>) => string;
  copy?: boolean; // повторная печать из списка чеков
};

const pad = (n: number) => String(n).padStart(2, '0');

export function buildReceipt({ order, venueName, header, footer, cashier, lineName, t, copy }: Input): Row[] {
  const d = new Date(order.createdAt);
  const rows: Row[] = [{ t: 'text', s: venueName, size: 'l', bold: true, align: 'c' }];
  if (header?.trim()) rows.push({ t: 'text', s: header.trim(), size: 's', align: 'c' });
  rows.push({ t: 'gap', h: 8 });
  // Номер крупно: по нему гость забирает заказ
  rows.push({ t: 'text', s: `№${order.no}`, size: 'xl', bold: true, align: 'c' });
  rows.push({ t: 'text', s: t(order.type === 'inside' ? 'pos.inside' : 'pos.takeaway'), bold: true, align: 'c' });
  if (copy) rows.push({ t: 'text', s: t('prn.copy'), size: 's', align: 'c' });
  rows.push({ t: 'gap', h: 6 });
  rows.push({ t: 'text', s: `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`, size: 's' });
  if (cashier) rows.push({ t: 'text', s: t('prn.cashier', { name: cashier }), size: 's' });
  rows.push({ t: 'line' });
  for (const l of order.lines) {
    rows.push({ t: 'pair', l: lineName(l), r: money(l.qty * l.price), bold: true });
    if (l.qty > 1) rows.push({ t: 'text', s: `${l.qty} × ${money(l.price)}`, size: 's' });
  }
  rows.push({ t: 'line' });
  rows.push({ t: 'pair', l: t('paid.total'), r: `${money(order.total)} ${t('sum')}`, size: 'l', bold: true });
  for (const p of order.parts) rows.push({ t: 'pair', l: t(`pay.${p.method}`), r: money(p.amount) });
  if (order.change > 0) {
    rows.push({ t: 'pair', l: t('prn.received'), r: money(order.cashReceived) });
    rows.push({ t: 'pair', l: t('pay.change'), r: money(order.change), bold: true });
  }
  rows.push({ t: 'line' });
  rows.push({ t: 'text', s: footer?.trim() || t('prn.thanks'), align: 'c' });
  return rows;
}
