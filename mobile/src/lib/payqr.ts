// QR-коды заведения для оплаты: общий (UzQR — платят из любого приложения) и, если есть, отдельные Click и Payme.
// Это картинка, которую владелец получил в банке, Click или Payme. Касса только показывает её покупателю:
// сумму покупатель вводит сам, а кассир проверяет, что оплата прошла.
import { useMemo, useSyncExternalStore } from 'react';
import { load, save } from '@/lib/storage';
import { dropPhoto } from '@/lib/photos';

export const QR_SLOTS = ['all', 'click', 'payme'] as const;
export type QrSlot = (typeof QR_SLOTS)[number];
export type PayQr = Partial<Record<QrSlot, string>>;
// venue — чьи это QR: если телефон подключат к другой точке, чужие коды не покажутся и деньги не уйдут не туда
type Saved = { venue: number | null; qr: PayQr };

let saved: Saved = { venue: null, qr: {} };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
load<Saved | null>('payQr', null).then((s) => {
  if (!s?.qr) return;
  saved = s;
  emit();
});

const NONE: PayQr = {};
export function usePayQr(venue: number | null): PayQr {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => saved,
    () => saved
  );
  return useMemo(() => (s.venue === venue ? s.qr : NONE), [s, venue]);
}

export function setPayQr(venue: number | null, slot: QrSlot, uri: string | undefined) {
  const same = saved.venue === venue;
  if (same) dropPhoto(saved.qr[slot]);
  else Object.values(saved.qr).forEach((u) => dropPhoto(u)); // коды прежней точки больше не нужны
  const qr = { ...(same ? saved.qr : {}), [slot]: uri };
  if (!uri) delete qr[slot];
  saved = { venue, qr };
  save('payQr', saved);
  emit();
}

// Что показать при оплате: свой QR этого способа, а если его нет — общий
export const qrFor = (qr: PayQr, method: 'click' | 'payme') => qr[method] ?? qr.all;
