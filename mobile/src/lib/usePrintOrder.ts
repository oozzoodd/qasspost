// Печать чека заказа с любого экрана: состояние кнопки и понятная ошибка.
import { useCallback, useRef, useState } from 'react';
import { useApp, type Order } from '@/state/app';
import type { StrKey } from '@/i18n/strings';
import { PrinterError, printRows } from '@/lib/printer';
import { buildReceipt } from '@/lib/receipt';

export function usePrintOrder() {
  const { t, name, staff, venueName, receiptText, lineName } = useApp();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<StrKey | null>(null);
  const running = useRef(false); // двойное нажатие не печатает два чека

  const print = useCallback(
    async (order: Order, copy = false): Promise<StrKey | null> => {
      if (running.current) return null;
      running.current = true;
      setState('busy');
      setError(null);
      const who = staff.find((s) => s.id === order.staffId);
      try {
        await printRows(buildReceipt({ order, venueName, ...receiptText, cashier: who ? name(who) : '', lineName, t, copy }));
        setState('done');
        return null;
      } catch (e) {
        const key: StrKey = e instanceof PrinterError ? e.key : 'prn.err.other';
        setState('idle');
        setError(key);
        return key;
      } finally {
        running.current = false;
      }
    },
    [t, name, staff, venueName, receiptText, lineName]
  );
  return { print, state, error };
}
