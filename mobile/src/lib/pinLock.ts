// Пауза после неверных PIN: 5 ошибок подряд — 1 минута, ещё 5 — 5 минут, дальше по 15.
// Считается на самом устройстве, поэтому работает и без интернета, а перезапуск приложения её не сбрасывает.
// Сервер считает так же (backend/utils/pinGuard.js); если его пауза длиннее — берём её.
import { useEffect, useState } from 'react';
import { load, save } from './storage';

const TRIES = 5;
const LOCKS_SEC = [60, 5 * 60, 15 * 60];
const FORGET_MS = 24 * 3600 * 1000; // сутки без ошибок — счёт с нуля

type State = { fails: number; at: number; until: number; wait: number }; // wait — длина паузы в секундах
let all: Record<string, State> = {};
const ready = load<Record<string, State>>('pinLock', {}).then((v) => {
  all = v;
  notify();
});
const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((f) => f());
}

function secondsLeft(key: string) {
  const s = all[key];
  if (!s) return 0;
  // не дольше самой паузы: часы телефона могли перевести назад
  return Math.max(0, Math.min(s.wait, Math.ceil((s.until - Date.now()) / 1000)));
}

// Чей PIN вводят. В ключе — конец хеша: владелец сменил PIN, и прежняя пауза больше не действует.
export function pinLockKey(who: string, staff: { pinHash?: string | null }[]) {
  return `${who}:${staff.map((s) => (s.pinHash ?? '').slice(-4)).join('')}`;
}

// Начать попытку. null — идёт пауза. Попытка записывается до проверки: закрыть приложение, чтобы её «отменить», нельзя.
export async function beginPin(key: string) {
  await ready;
  if (secondsLeft(key)) return null;
  const now = Date.now();
  const prev = all[key];
  const fails = (prev && Math.abs(now - prev.at) < FORGET_MS ? prev.fails : 0) + 1;
  const wait = fails % TRIES === 0 ? LOCKS_SEC[Math.min(fails / TRIES, LOCKS_SEC.length) - 1] : 0;
  all = { ...all, [key]: { fails, at: now, until: now + wait * 1000, wait } };
  await save('pinLock', all);
  return {
    async ok() {
      const { [key]: _done, ...rest } = all;
      all = rest;
      await save('pinLock', all);
      notify();
    },
    // serverWait — сколько секунд велел ждать сервер
    async fail(serverWait = 0) {
      if (serverWait > secondsLeft(key)) {
        all = { ...all, [key]: { ...all[key], until: Date.now() + serverWait * 1000, wait: serverWait } };
        await save('pinLock', all);
      }
      notify();
    },
  };
}

// Сколько секунд осталось ждать; экран обновляется сам каждую секунду
export function usePinLock(key: string) {
  const [, tick] = useState(0);
  const left = secondsLeft(key);
  const waiting = left > 0;
  useEffect(() => {
    const update = () => tick((n) => n + 1);
    listeners.add(update);
    const timer = waiting ? setInterval(update, 1000) : undefined;
    return () => {
      listeners.delete(update);
      clearInterval(timer);
    };
  }, [waiting]);
  return left;
}

export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
