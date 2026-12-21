// Уведомления на телефон владельца через сервис Expo (бесплатный, без ключа доступа).
// Телефон владельца в режиме «мой телефон» присылает свой адрес (Expo push token) — он
// хранится в push_tokens вместе с языком. Здесь из событий точки собираются короткие
// уведомления на русском или узбекском и отправляются пачками до 100 штук.
//
// Отправка не мешает работе кассы: ошибки только пишутся в лог.
// PUSH_DRY_RUN=1 — ничего не отправлять, а печатать уведомления в лог (для проверки на компьютере).

const pool = require('../db/pool');

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100;

const sum = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function qty(base, unit, lang) {
  const pcs = unit === 'pcs';
  const v = pcs ? base : base / 1000;
  const r = Math.round(v * 100) / 100;
  const s = String(r).replace('.', ',');
  const u = pcs ? (lang === 'uz' ? 'dona' : 'шт') : unit === 'ml' || unit === 'l' ? (lang === 'uz' ? 'l' : 'л') : lang === 'uz' ? 'kg' : 'кг';
  return `${s} ${u}`;
}

const T = {
  ru: {
    shiftTitle: 'Смена закрыта',
    shiftBody: (e) => `${e.staffName || 'Кассир'} · выручка ${sum(e.revenue)} сум · чеков ${e.count}` +
      (e.diff == null || e.diff === 0 ? (e.diff === 0 ? ' · касса сходится' : '') : e.diff < 0 ? ` · недостача ${sum(-e.diff)} сум` : ` · излишек ${sum(e.diff)} сум`),
    cancelTitle: (e) => `Чек №${e.no ?? '—'} удалён`,
    cancelBody: (e) => `${e.byName || 'Админ'} · ${sum(e.total)} сум`,
    editTitle: (e) => `Чек №${e.no ?? '—'} изменён`,
    editBody: (e) => `${e.byName || 'Админ'} · ${sum(e.before)} → ${sum(e.after)} сум`,
    lowTitle: 'Заканчивается на складе',
  },
  uz: {
    shiftTitle: 'Smena yopildi',
    shiftBody: (e) => `${e.staffName || 'Kassir'} · tushum ${sum(e.revenue)} so'm · cheklar ${e.count}` +
      (e.diff == null || e.diff === 0 ? (e.diff === 0 ? " · kassa to'g'ri" : '') : e.diff < 0 ? ` · kamomad ${sum(-e.diff)} so'm` : ` · ortiqcha ${sum(e.diff)} so'm`),
    cancelTitle: (e) => `№${e.no ?? '—'} chek o'chirildi`,
    cancelBody: (e) => `${e.byName || 'Admin'} · ${sum(e.total)} so'm`,
    editTitle: (e) => `№${e.no ?? '—'} chek o'zgartirildi`,
    editBody: (e) => `${e.byName || 'Admin'} · ${sum(e.before)} → ${sum(e.after)} so'm`,
    lowTitle: 'Omborda tugayapti',
  },
};

// События → уведомления на одном языке. Продукты на минимуме собираются в одно уведомление.
function compose(events, lang) {
  const t = T[lang] || T.ru;
  const out = [];
  const low = [];
  for (const e of events) {
    if (e.type === 'shift_closed') out.push({ title: t.shiftTitle, body: t.shiftBody(e) });
    else if (e.type === 'order_cancelled') out.push({ title: t.cancelTitle(e), body: t.cancelBody(e) });
    else if (e.type === 'order_edited') out.push({ title: t.editTitle(e), body: t.editBody(e) });
    else if (e.type === 'low_stock') low.push(`${lang === 'uz' ? e.nameUz || e.name : e.name} ${qty(e.qty, e.unit, lang)}`);
  }
  if (low.length) out.push({ title: t.lowTitle, body: low.join(', ') });
  return out;
}

// Отправить владельцу точки уведомления о событиях. Не ждёт и не бросает ошибок.
function notifyOwner(venueId, events) {
  if (!events || !events.length) return;
  send(venueId, events).catch(err => console.warn('push:', err.message || err));
}

async function send(venueId, events) {
  const r = await pool.query('SELECT token, lang FROM push_tokens WHERE venue_id = $1', [venueId]);
  if (!r.rows.length) return;
  const messages = [];
  for (const { token, lang } of r.rows) {
    for (const m of compose(events, lang)) {
      messages.push({ to: token, title: m.title, body: m.body, data: { url: '/report' }, channelId: 'owner', priority: 'high', sound: 'default' });
    }
  }
  if (process.env.PUSH_DRY_RUN) {
    for (const m of messages) console.log(`push (проверка): ${m.to} | ${m.title} | ${m.body}`);
    return;
  }
  for (let i = 0; i < messages.length; i += CHUNK) {
    const chunk = messages.slice(i, i + CHUNK);
    const res = await fetch(EXPO_URL, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify(chunk),
      signal: AbortSignal.timeout(10000),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      console.warn('push: Expo ответил', res.status, JSON.stringify(json?.errors || json));
      continue;
    }
    // Телефон удалил приложение или отключил уведомления — больше туда не шлём
    const tickets = Array.isArray(json?.data) ? json.data : [];
    const gone = tickets.map((t, j) => (t?.details?.error === 'DeviceNotRegistered' ? chunk[j].to : null)).filter(Boolean);
    if (gone.length) await pool.query('DELETE FROM push_tokens WHERE token = ANY($1)', [gone]);
  }
}

// Продукт перешёл через минимум при списании: было выше минимума, стало на минимуме или ниже
function lowStockEvent(ing, base) {
  const before = Number(ing.stock_grams) || 0;
  const after = Math.max(0, before + base);
  const min = Number(ing.min_grams) || 0;
  if (base >= 0 || before <= min || after > min) return null;
  return { type: 'low_stock', name: ing.name, nameUz: ing.name_uz, qty: after, unit: ing.unit };
}

async function staffName(db, id) {
  if (!id) return null;
  const r = await db.query('SELECT name FROM staff WHERE id = $1', [id]);
  return r.rows[0]?.name ?? null;
}

// Событие «смена закрыта» по строке закрытой смены
async function shiftClosedEvent(db, row) {
  const diff = row.cash_actual != null && row.cash_start != null ? row.cash_actual - (row.cash_start + (row.cash_total || 0)) : null;
  return { type: 'shift_closed', staffName: await staffName(db, row.staff_id), revenue: row.revenue, count: row.orders_count, diff };
}

module.exports = { notifyOwner, compose, lowStockEvent, shiftClosedEvent, staffName };
