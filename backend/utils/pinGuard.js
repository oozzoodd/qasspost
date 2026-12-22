// Защита PIN от подбора: 5 ошибок подряд — пауза 1 минута, ещё 5 — 5 минут, дальше по 15 минут.
// Считаем отдельно для каждого устройства и для того, чей PIN вводят, чтобы ошибка кассира
// не останавливала другую кассу. Плюс общий предел на точку — если кто-то меняет номер устройства.
// Счётчики в памяти процесса: после перезапуска сервера начинаются заново.
const TRIES = 5;
const LOCKS_SEC = [60, 5 * 60, 15 * 60];
const FORGET_MS = 24 * 3600 * 1000; // сутки без ошибок — счёт с нуля
const VENUE_LIMIT = 60; // неверных PIN в час на всю точку
const VENUE_WINDOW_MS = 3600 * 1000;

const targets = new Map(); // `${venueId}|${устройство}|${чей PIN}` → { fails, until, at }
const venues = new Map(); // venueId → { count, resetAt }

function sweep(now) {
  if (targets.size > 5000) for (const [k, v] of targets) if (now - v.at > FORGET_MS) targets.delete(k);
  if (venues.size > 5000) for (const [k, v] of venues) if (v.resetAt <= now) venues.delete(k);
}

// Попытка считается неудачной сразу, до проверки PIN: иначе десяток одновременных запросов прошёл бы мимо паузы.
// Верный PIN потом снимает её через ok(). Возвращает { wait } — сколько секунд ждать, если пауза уже идёт.
function begin(venueId, device, target, now = Date.now()) {
  sweep(now);
  const key = `${venueId}|${device}|${target}`;
  let s = targets.get(key);
  if (!s || now - s.at > FORGET_MS) s = { fails: 0, until: 0, at: now };
  let v = venues.get(venueId);
  if (!v || v.resetAt <= now) v = { count: 0, resetAt: now + VENUE_WINDOW_MS };

  if (s.until > now) return { wait: Math.ceil((s.until - now) / 1000) };
  if (v.count >= VENUE_LIMIT) return { wait: Math.ceil((v.resetAt - now) / 1000) };

  s.fails += 1;
  s.at = now;
  let lockedFor = 0;
  if (s.fails % TRIES === 0) {
    lockedFor = LOCKS_SEC[Math.min(s.fails / TRIES, LOCKS_SEC.length) - 1];
    s.until = now + lockedFor * 1000;
  }
  v.count += 1;
  targets.set(key, s);
  venues.set(venueId, v);
  return {
    wait: 0,
    lockedFor, // пауза, которая начнётся, если PIN окажется неверным
    ok() {
      targets.delete(key);
      v.count = Math.max(0, v.count - 1);
    },
  };
}

// PIN сменили — прежние ошибки на этой точке больше не считаются
function clearVenue(venueId) {
  for (const k of targets.keys()) if (k.startsWith(`${venueId}|`)) targets.delete(k);
  venues.delete(venueId);
}

module.exports = { begin, clearVenue };
