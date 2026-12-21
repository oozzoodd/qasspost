// Отчёт владельца для мобильного приложения Qasso: всё за период одним запросом.
// Выручка, средний чек, оплата по способам, по кассирам и по дням, популярные блюда,
// смены с пересчётом наличных, изменения и удаления чеков, продукты на минимуме.
//
// В приложении отчёт есть на всех тарифах (как и техкарты); в веб-кассе
// раздел аналитики по-прежнему выключен тарифами.

const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { COMPLETED_ORDER_SQL } = require('../utils/shifts');
const { partsOf } = require('../utils/pay');

const router = express.Router();
router.use(requireAuth);

const MAX_DAYS = 93;
const METHODS = ['cash', 'card', 'click', 'payme'];

// мс с кассы → TIMESTAMP в поясе базы (как у NOW()); обратно — мс
const TS = n => `(to_timestamp($${n}::double precision / 1000) AT TIME ZONE current_setting('TimeZone'))`;
const MS = col => `(EXTRACT(EPOCH FROM (${col} AT TIME ZONE current_setting('TimeZone'))) * 1000)::bigint`;
const LOCAL_DAY = col => `to_char((${col} AT TIME ZONE current_setting('TimeZone')) AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD')`;

const num = v => (v == null ? null : Number(v));

// GET /owner/report?from=<мс>&to=<мс> — период [from, to), не длиннее 93 дней
router.get('/report', requireRole('owner', 'admin'), async (req, res) => {
  const { venueId } = req.user;
  const from = Number(req.query.from);
  const to = Number(req.query.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || to - from > MAX_DAYS * 86400000) {
    return res.status(400).json({ error: 'Неверный период' });
  }
  const range = [venueId, from, to];

  const [ordersRes, shiftsRes, changesRes, lowRes, staffRes] = await Promise.all([
    pool.query(
      `SELECT id, staff_id, total, status, pay_method, cash_amount, card_amount, pay_parts, items_json,
         ${LOCAL_DAY('created_at')} AS day
       FROM orders
       WHERE venue_id = $1 AND created_at >= ${TS(2)} AND created_at < ${TS(3)}`,
      range
    ),
    // смены, которые хоть частью попали в период, и открытая сейчас
    pool.query(
      `SELECT s.id, s.staff_id, ${MS('s.opened_at')} AS opened_at, ${MS('s.closed_at')} AS closed_at,
         s.revenue, s.cash_total, s.card_total, s.orders_count, s.cash_start, s.cash_actual,
         (SELECT COALESCE(SUM(total), 0) FROM orders o WHERE o.shift_id = s.id AND ${COMPLETED_ORDER_SQL}) AS live_revenue,
         (SELECT COUNT(*) FROM orders o WHERE o.shift_id = s.id AND ${COMPLETED_ORDER_SQL}) AS live_count,
         (SELECT COALESCE(SUM(CASE WHEN COALESCE(cash_amount, 0) > 0 THEN cash_amount WHEN pay_method = 'cash' THEN total ELSE 0 END), 0)
            FROM orders o WHERE o.shift_id = s.id AND ${COMPLETED_ORDER_SQL}) AS live_cash
       FROM shifts s
       WHERE s.venue_id = $1 AND s.opened_at < ${TS(3)} AND (s.closed_at IS NULL OR s.closed_at >= ${TS(2)})
       ORDER BY s.opened_at DESC
       LIMIT 100`,
      range
    ),
    pool.query(
      `SELECT c.id, c.action, c.by_staff_id, c.before, c.after, ${MS('c.created_at')} AS at,
         o.order_no, o.staff_id AS cashier_id
       FROM order_changes c
       JOIN orders o ON o.id = c.order_id
       WHERE c.venue_id = $1 AND c.created_at >= ${TS(2)} AND c.created_at < ${TS(3)}
       ORDER BY c.created_at DESC
       LIMIT 200`,
      range
    ),
    pool.query(
      `SELECT id, name, name_uz, unit, stock_grams, min_grams FROM ingredients
       WHERE venue_id = $1 AND stock_grams <= min_grams
       ORDER BY (stock_grams / NULLIF(min_grams, 0)) NULLS FIRST, name
       LIMIT 50`,
      [venueId]
    ),
    pool.query('SELECT id, name, role FROM staff WHERE venue_id = $1', [venueId]),
  ]);

  // ── Чеки ──
  const byMethod = Object.fromEntries(METHODS.map(m => [m, 0]));
  const byDay = new Map();
  const byStaff = new Map();
  const dishes = new Map();
  let revenue = 0;
  let count = 0;
  let cancelledCount = 0;
  let cancelledAmount = 0;

  for (const o of ordersRes.rows) {
    if (o.status === 'cancelled') {
      cancelledCount++;
      cancelledAmount += o.total;
      continue;
    }
    revenue += o.total;
    count++;
    for (const p of partsOf(o)) if (p.method in byMethod) byMethod[p.method] += Number(p.amount) || 0;
    const day = byDay.get(o.day) || { date: o.day, revenue: 0, count: 0 };
    day.revenue += o.total;
    day.count++;
    byDay.set(o.day, day);
    const st = byStaff.get(o.staff_id) || { staffId: o.staff_id, revenue: 0, count: 0 };
    st.revenue += o.total;
    st.count++;
    byStaff.set(o.staff_id, st);
    for (const it of Array.isArray(o.items_json) ? o.items_json : []) {
      const key = it.name || '—';
      const d = dishes.get(key) || { name: it.name || '—', nameUz: it.name_uz || it.name || '—', qty: 0, revenue: 0 };
      d.qty += Number(it.qty) || 0;
      d.revenue += (Number(it.qty) || 0) * (Number(it.price) || 0);
      dishes.set(key, d);
    }
  }

  const staffName = new Map(staffRes.rows.map(s => [s.id, s.name]));

  res.json({
    from,
    to,
    revenue,
    count,
    avg: count ? Math.round(revenue / count) : 0,
    cancelled: { count: cancelledCount, amount: cancelledAmount },
    byMethod,
    byDay: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
    byStaff: [...byStaff.values()]
      .map(s => ({ ...s, name: staffName.get(s.staffId) || null }))
      .sort((a, b) => b.revenue - a.revenue),
    top: [...dishes.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 10),
    shifts: shiftsRes.rows.map(s => {
      const open = s.closed_at == null;
      const cash = open ? Number(s.live_cash) : s.cash_total;
      return {
        id: s.id,
        staffId: s.staff_id,
        staffName: staffName.get(s.staff_id) || null,
        openedAt: num(s.opened_at),
        closedAt: num(s.closed_at),
        revenue: open ? Number(s.live_revenue) : s.revenue,
        count: open ? Number(s.live_count) : s.orders_count,
        cashStart: s.cash_start,
        // сколько наличных должно быть в кассе и сколько насчитали при закрытии
        cashExpected: s.cash_start == null ? null : s.cash_start + cash,
        cashActual: s.cash_actual,
      };
    }),
    changes: changesRes.rows.map(c => ({
      id: c.id,
      action: c.action,
      at: num(c.at),
      orderNo: c.order_no,
      byId: c.by_staff_id,
      byName: staffName.get(c.by_staff_id) || null,
      cashierName: staffName.get(c.cashier_id) || null,
      before: c.before,
      after: c.after,
    })),
    lowStock: lowRes.rows.map(i => ({
      id: i.id,
      name: i.name,
      nameUz: i.name_uz || i.name,
      unit: i.unit,
      qty: Number(i.stock_grams),
      min: Number(i.min_grams),
    })),
  });
});

module.exports = router;
