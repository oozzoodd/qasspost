// Отправка данных с мобильной кассы Qasso.
//
// Касса работает и без интернета: каждое действие (чек, смена, приход, правка меню) она
// записывает в очередь и отправляет сюда пачкой, по порядку. У каждого действия свой uid:
// если ответ потерялся и касса отправила пачку снова, принятое второй раз не применяется.
//
// Что касса создала у себя без интернета (новое блюдо, категория, продукт, смена, чек),
// получает id на сервере; связка «id на кассе → id на сервере» хранится в sync_ids,
// поэтому следующие действия с тем же блюдом или сменой попадают куда нужно.
//
// Склад: касса сама считает, сколько списать по техкартам, и присылает готовые движения
// (продажа, возврат, приход, пересчёт). Сервер их применяет как есть: продажа, которая уже
// случилась, принимается, даже если на сервере остаток меньше (он просто станет нулём).
// Техкарты приложение сохраняет на всех тарифах; в веб-кассе раздел по-прежнему скрыт.

const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { COMPLETED_ORDER_SQL, closeShiftRow } = require('../utils/shifts');
const { partsOf } = require('../utils/pay');
const { notifyOwner, lowStockEvent, shiftClosedEvent, staffName } = require('../utils/push');

const router = express.Router();
router.use(requireAuth);

const MAX_OPS = 200;
const ICONS_MAX = 30;
const TINTS = new Set(['wrap', 'burger', 'snack', 'drink']);
const ORDER_TYPES = new Set(['takeaway', 'inside']);

// Ошибка в самих данных действия: оно отмечается как отклонённое и не задерживает очередь
class OpError extends Error {}

// Время с кассы (мс) → TIMESTAMP в поясе базы, как у NOW(). Будущее время (сбитые часы) — NOW().
const TS = n => `(LEAST(to_timestamp($${n}::double precision / 1000), NOW()) AT TIME ZONE current_setting('TimeZone'))`;
function ms(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 1e12 ? n : Date.now();
}

function text(value, max = 120) {
  const s = String(value ?? '').trim();
  return s.slice(0, max);
}
function names(name) {
  const ru = text(name?.ru) || text(name?.uz);
  const uz = text(name?.uz) || ru;
  if (!ru) throw new OpError('Пустое название');
  return { ru, uz };
}
function money(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > 1000000000) throw new OpError('Неверная сумма');
  return n;
}
function amount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n) > 1e9) throw new OpError('Неверное количество');
  return n;
}
// Касса хранит склад в кг / л / шт, сервер — в граммах / мл / шт
const factor = serverUnit => (serverUnit === 'pcs' ? 1 : 1000);
const appUnitClass = serverUnit => (serverUnit === 'pcs' ? 'pcs' : serverUnit === 'ml' || serverUnit === 'l' ? 'l' : 'kg');
const r3 = n => Math.round(n * 1000) / 1000;

// ── Связка id кассы и сервера ────────────────────────────────

// У новых записей касса ставит временный id: отрицательное число (блюдо, продукт)
// или нечисловую строку (категория). Смены и чеки всегда идут по uid.
function isTemp(kind, id) {
  if (kind === 'cat') return !/^\d+$/.test(String(id));
  if (kind === 'dish' || kind === 'product') return !(Number(id) > 0);
  return true;
}
async function lookup(db, venueId, kind, id) {
  if (id === undefined || id === null || id === '') return null;
  if (!isTemp(kind, id)) return Number(id);
  const r = await db.query(
    'SELECT real_id FROM sync_ids WHERE venue_id = $1 AND kind = $2 AND temp_id = $3',
    [venueId, kind, String(id)]
  );
  return r.rows[0]?.real_id ?? null;
}
async function remember(db, venueId, kind, id, realId) {
  if (String(id) === String(realId) && !isTemp(kind, id)) return;
  await db.query(
    `INSERT INTO sync_ids (venue_id, kind, temp_id, real_id) VALUES ($1,$2,$3,$4)
     ON CONFLICT (venue_id, kind, temp_id) DO UPDATE SET real_id = EXCLUDED.real_id`,
    [venueId, kind, String(id), realId]
  );
}
async function rowOf(db, table, venueId, id) {
  if (!id) return null;
  const r = await db.query(`SELECT * FROM ${table} WHERE id = $1 AND venue_id = $2 FOR UPDATE`, [id, venueId]);
  return r.rows[0] || null;
}
async function staffId(db, venueId, id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return null;
  const r = await db.query('SELECT id FROM staff WHERE id = $1 AND venue_id = $2', [n, venueId]);
  return r.rows[0]?.id ?? null;
}

// ── Действия ─────────────────────────────────────────────────

const handlers = {
  // Категория: создать или изменить (название на двух языках, иконка, цвет)
  async 'cat.save'(db, venueId, op) {
    const name = names(op.name);
    const icon = op.icon ? text(op.icon, ICONS_MAX) : null;
    const tint = TINTS.has(op.tint) ? op.tint : null;
    const existing = await rowOf(db, 'menu_categories', venueId, await lookup(db, venueId, 'cat', op.id));
    if (existing) {
      await db.query(
        'UPDATE menu_categories SET name = $1, name_uz = $2, icon = $3, tint = $4 WHERE id = $5',
        [name.ru, name.uz, icon, tint, existing.id]
      );
      return;
    }
    const sort = await db.query('SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM menu_categories WHERE venue_id = $1', [venueId]);
    const r = await db.query(
      'INSERT INTO menu_categories (venue_id, name, name_uz, icon, tint, sort_order) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [venueId, name.ru, name.uz, icon, tint, sort.rows[0].n]
    );
    await remember(db, venueId, 'cat', op.id, r.rows[0].id);
  },

  async 'cat.delete'(db, venueId, op) {
    const id = await lookup(db, venueId, 'cat', op.id);
    if (id) await db.query('DELETE FROM menu_categories WHERE id = $1 AND venue_id = $2', [id, venueId]);
  },

  // Блюдо целиком: название, цена, категория, стоп-лист, иконка и техкарта
  async 'dish.save'(db, venueId, op) {
    const name = names(op.name);
    const price = money(op.price);
    const catId = await lookup(db, venueId, 'cat', op.cat);
    const cat = await rowOf(db, 'menu_categories', venueId, catId);
    const icon = op.icon ? text(op.icon, ICONS_MAX) : null;
    const active = !op.hidden;

    // Техкарта: продукты кассы → ингредиенты сервера, количество → граммы / мл / шт
    const recipe = [];
    for (const line of Array.isArray(op.recipe) ? op.recipe : []) {
      const ing = await rowOf(db, 'ingredients', venueId, await lookup(db, venueId, 'product', line.productId));
      const qty = amount(line.amount);
      if (!ing || !(qty > 0)) continue;
      const base = r3(qty * factor(ing.unit));
      if (base > 0) recipe.push({ ingredientId: ing.id, base });
    }

    let item = await rowOf(db, 'menu_items', venueId, await lookup(db, venueId, 'dish', op.id));
    // Товар «со склада» (кола, вода) списывает сам себя: пока в техкарте только он — тип не меняем
    const keepStockItem = item && item.item_type === 'stock_item' && recipe.length === 1 && recipe[0].ingredientId === item.stock_ingredient_id;
    if (item) {
      await db.query(
        `UPDATE menu_items SET name = $1, name_uz = $2, price = $3, category_id = $4, active = $5, icon = $6,
           item_type = $7, stock_ingredient_id = $8, stock_qty = $9
         WHERE id = $10`,
        [name.ru, name.uz, price, cat?.id ?? null, active, icon,
          keepStockItem ? 'stock_item' : 'dish',
          keepStockItem ? item.stock_ingredient_id : null,
          keepStockItem ? recipe[0].base : 1,
          item.id]
      );
    } else {
      const r = await db.query(
        `INSERT INTO menu_items (venue_id, category_id, name, name_uz, price, active, icon, item_type)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'dish') RETURNING *`,
        [venueId, cat?.id ?? null, name.ru, name.uz, price, active, icon]
      );
      item = r.rows[0];
      await remember(db, venueId, 'dish', op.id, item.id);
    }

    await db.query('DELETE FROM recipes WHERE menu_item_id = $1', [item.id]);
    if (!keepStockItem) {
      for (const line of recipe) {
        await db.query('INSERT INTO recipes (menu_item_id, ingredient_id, grams) VALUES ($1,$2,$3)', [item.id, line.ingredientId, line.base]);
      }
    }
  },

  async 'dish.delete'(db, venueId, op) {
    const id = await lookup(db, venueId, 'dish', op.id);
    if (id) await db.query('DELETE FROM menu_items WHERE id = $1 AND venue_id = $2', [id, venueId]);
  },

  // Продукт склада. Остаток меняется только движениями; qty берётся лишь у нового продукта.
  async 'product.save'(db, venueId, op) {
    const name = names(op.name);
    const unit = ['pcs', 'kg', 'l'].includes(op.unit) ? op.unit : 'pcs';
    const min = Math.max(0, amount(op.min ?? 0));
    const ing = await rowOf(db, 'ingredients', venueId, await lookup(db, venueId, 'product', op.id));
    if (ing) {
      // поменяли штуки на кг (или наоборот) — пересчитываем хранимый остаток
      const sameClass = appUnitClass(ing.unit) === unit;
      const nextUnit = sameClass ? ing.unit : unit;
      const stock = sameClass ? Number(ing.stock_grams) : r3(Number(ing.stock_grams) / factor(ing.unit) * factor(unit));
      await db.query(
        `UPDATE ingredients SET name = $1, name_uz = $2, unit = $3, stock_grams = $4, min_grams = $5, updated_at = NOW()
         WHERE id = $6`,
        [name.ru, name.uz, nextUnit, stock, r3(min * factor(nextUnit)), ing.id]
      );
      return;
    }
    const qty = Math.max(0, amount(op.qty ?? 0));
    const r = await db.query(
      `INSERT INTO ingredients (venue_id, name, name_uz, category, unit, stock_grams, min_grams)
       VALUES ($1,$2,$3,'kitchen',$4,$5,$6) RETURNING id`,
      [venueId, name.ru, name.uz, unit, r3(qty * factor(unit)), r3(min * factor(unit))]
    );
    await remember(db, venueId, 'product', op.id, r.rows[0].id);
    await db.query('UPDATE venues SET last_inventory_at = NOW() WHERE id = $1 AND last_inventory_at IS NULL', [venueId]);
  },

  async 'product.delete'(db, venueId, op) {
    const id = await lookup(db, venueId, 'product', op.id);
    if (!id) return;
    // позиции меню, которые продавались «со склада» этим товаром, становятся обычными блюдами
    await db.query(
      `UPDATE menu_items SET item_type = 'dish', stock_ingredient_id = NULL, stock_qty = 1
       WHERE venue_id = $1 AND stock_ingredient_id = $2`,
      [venueId, id]
    );
    await db.query('DELETE FROM ingredients WHERE id = $1 AND venue_id = $2', [id, venueId]);
  },

  // Движение склада: продажа, возврат, приход или пересчёт. Остаток не уходит ниже нуля.
  async move(db, venueId, op, events) {
    const ing = await rowOf(db, 'ingredients', venueId, await lookup(db, venueId, 'product', op.productId));
    if (!ing) return; // продукт уже удалили — двигать нечего
    const delta = amount(op.delta);
    const base = r3(delta * factor(ing.unit));
    if (base === 0) return;
    const at = ms(op.at);
    // Продукт пересчитали позже этого движения — оно уже вошло в пересчитанный остаток
    const counted = await db.query(`SELECT COALESCE(counted_at >= ${TS(1)}, false) AS yes FROM ingredients WHERE id = $2`, [at, ing.id]);
    if (op.kind === 'count' || !counted.rows[0].yes) {
      await db.query(
        'UPDATE ingredients SET stock_grams = GREATEST(stock_grams + $1, 0), updated_at = NOW() WHERE id = $2',
        [base, ing.id]
      );
      const low = lowStockEvent(ing, base);
      if (low) events.push(low);
      await db.query(
        `INSERT INTO stock_moves (venue_id, ingredient_id, base, kind, created_at) VALUES ($1,$2,$3,$4,${TS(5)})`,
        [venueId, ing.id, base, text(op.kind, 10) || null, at]
      );
    }
    if (op.kind === 'in' && base > 0) {
      const unit = ing.unit === 'pcs' ? 'pcs' : appUnitClass(ing.unit);
      await db.query(
        `INSERT INTO stock_incomes (venue_id, ingredient_id, staff_id, quantity, unit, stock_delta_grams, comment, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,${TS(8)})`,
        [venueId, ing.id, await staffId(db, venueId, op.by), r3(delta), unit, base, text(op.note, 500) || null, at]
      );
    }
    if (op.kind === 'count') {
      await db.query(
        `UPDATE venues SET last_inventory_at = GREATEST(COALESCE(last_inventory_at, ${TS(2)}), ${TS(2)}) WHERE id = $1`,
        [venueId, at]
      );
    }
  },

  // Пересчёт склада: сколько продукта насчитали на самом деле. Приходит итог, а не разница,
  // поэтому продажи другой кассы, о которых эта ещё не знала, остаток не собьют.
  async count(db, venueId, op, events) {
    const ing = await rowOf(db, 'ingredients', venueId, await lookup(db, venueId, 'product', op.productId));
    if (!ing) return;
    const actual = r3(Math.max(0, amount(op.actual)) * factor(ing.unit));
    const at = ms(op.at);
    const newer = await db.query(`SELECT COALESCE(counted_at > ${TS(1)}, false) AS yes FROM ingredients WHERE id = $2`, [at, ing.id]);
    if (!newer.rows[0].yes) {
      // продажи и приходы после пересчёта, которые дошли до сервера раньше него
      const later = await db.query(
        `SELECT COALESCE(SUM(base), 0) AS base FROM stock_moves WHERE ingredient_id = $1 AND created_at > ${TS(2)}`,
        [ing.id, at]
      );
      const stock = Math.max(0, r3(actual + Number(later.rows[0].base)));
      await db.query(
        `UPDATE ingredients SET stock_grams = $1, counted_at = ${TS(2)}, updated_at = NOW() WHERE id = $3`,
        [stock, at, ing.id]
      );
      const low = lowStockEvent(ing, stock - Number(ing.stock_grams));
      if (low) events.push(low);
    }
    await db.query(
      `UPDATE venues SET last_inventory_at = GREATEST(COALESCE(last_inventory_at, ${TS(2)}), ${TS(2)}) WHERE id = $1`,
      [venueId, at]
    );
  },

  // Смена открыта на кассе. Если на сервере уже есть открытая смена (например, из веб-кассы),
  // чеки идут в неё — две открытые смены у точки сервер не допускает.
  async 'shift.open'(db, venueId, op) {
    await shiftFor(db, venueId, op.shift, op.at, op.staffId, op.cashStart);
  },

  async 'shift.close'(db, venueId, op, events) {
    const shift = await rowOf(db, 'shifts', venueId, await lookup(db, venueId, 'shift', op.shift));
    if (!shift) return;
    const cashActual = op.cashActual == null ? null : money(op.cashActual);
    if (shift.closed_at) {
      // смену уже закрыли в веб-кассе — сохраняем пересчёт кассира, он не должен пропасть
      if (cashActual != null) await db.query('UPDATE shifts SET cash_actual = COALESCE(cash_actual, $1) WHERE id = $2', [cashActual, shift.id]);
      return;
    }
    const t = await db.query(`SELECT GREATEST(${TS(1)}, $2::timestamp) AS closed_at`, [ms(op.at), shift.opened_at]);
    const closed = await closeShiftRow(db, venueId, shift, t.rows[0].closed_at, { cashActual });
    events.push(await shiftClosedEvent(db, closed));
  },

  // Чек. Цены — те, по которым продали на кассе; склад списан отдельными движениями.
  async order(db, venueId, op) {
    if (await lookup(db, venueId, 'order', op.order)) return; // уже есть (повтор)
    const shiftId = await shiftFor(db, venueId, op.shift, op.shiftAt ?? op.at, op.staffId, null, op.at);
    const sale = await orderFields(db, venueId, op);
    const r = await db.query(
      `INSERT INTO orders (venue_id, shift_id, staff_id, total, pay_method, cash_amount, card_amount, status,
         items_json, order_no, cash_received, pay_parts, created_at, order_type, stock_used)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'completed',$8,$9,$10,$11,${TS(12)},$13,$14) RETURNING id`,
      [venueId, shiftId, await staffId(db, venueId, op.staffId), sale.total, sale.payMethod, sale.cash, sale.card,
        JSON.stringify(sale.items), Number.isInteger(op.no) ? op.no : null, sale.cashReceived, JSON.stringify(sale.parts), ms(op.at),
        ORDER_TYPES.has(op.orderType) ? op.orderType : null, await stockUsed(db, venueId, op.used)]
    );
    await refreshShift(db, venueId, shiftId);
    await remember(db, venueId, 'order', op.order, r.rows[0].id);
  },

  // Админ удалил чек на кассе. Склад касса вернула сама движением «возврат».
  async 'order.cancel'(db, venueId, op, events) {
    const order = await rowOf(db, 'orders', venueId, await lookup(db, venueId, 'order', op.order));
    if (!order || order.status === 'cancelled') return;
    const by = await staffId(db, venueId, op.by);
    await db.query(
      `UPDATE orders SET status = 'cancelled', cancelled_at = ${TS(1)}, cancelled_by = $2,
         cancel_reason = COALESCE(cancel_reason, 'Удалён на кассе'), cancel_food_prepared = false
       WHERE id = $3`,
      [ms(op.at), by, order.id]
    );
    await logChange(db, venueId, order, 'cancel', by, null, op.at);
    await refreshShift(db, venueId, order.shift_id);
    events.push({ type: 'order_cancelled', no: order.order_no, total: order.total, byName: await staffName(db, by) });
  },

  // Админ изменил чек на кассе: новые позиции и оплата
  async 'order.edit'(db, venueId, op, events) {
    const order = await rowOf(db, 'orders', venueId, await lookup(db, venueId, 'order', op.order));
    if (!order) return;
    const id = order.id;
    const sale = await orderFields(db, venueId, op);
    const by = await staffId(db, venueId, op.by);
    await logChange(db, venueId, order, 'edit', by, { items: sale.items, total: sale.total, parts: sale.parts }, op.at);
    if (sale.total !== order.total) events.push({ type: 'order_edited', no: order.order_no, before: order.total, after: sale.total, byName: await staffName(db, by) });
    await db.query(
      `UPDATE orders SET total = $1, pay_method = $2, cash_amount = $3, card_amount = $4, items_json = $5,
         cash_received = $6, pay_parts = $7, stock_used = COALESCE($10, stock_used)
       WHERE id = $8 AND venue_id = $9`,
      [sale.total, sale.payMethod, sale.cash, sale.card, JSON.stringify(sale.items), sale.cashReceived, JSON.stringify(sale.parts), id, venueId,
        await stockUsed(db, venueId, op.used)]
    );
    await refreshShift(db, venueId, order.shift_id);
  },
};

// История изменений чека для отчёта владельца
async function logChange(db, venueId, order, action, by, after, at) {
  const before = { items: order.items_json, total: order.total, parts: partsOf(order) };
  await db.query(
    `INSERT INTO order_changes (venue_id, order_id, action, by_staff_id, before, after, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,${TS(7)})`,
    [venueId, order.id, action, by, JSON.stringify(before), after ? JSON.stringify(after) : null, ms(at)]
  );
}

// Сколько продуктов чек списал на самом деле: касса присылает [{ productId, amount }] в кг / л / шт
async function stockUsed(db, venueId, used) {
  if (!Array.isArray(used)) return null;
  const out = [];
  for (const u of used) {
    const ing = await rowOf(db, 'ingredients', venueId, await lookup(db, venueId, 'product', u.productId));
    const base = ing ? r3(amount(u.amount) * factor(ing.unit)) : 0;
    if (base > 0) out.push({ ingredient_id: ing.id, base });
  }
  return JSON.stringify(out);
}

// Чек добавили, изменили или удалили — итог его смены пересчитываем. Чек мог дойти до сервера
// и после закрытия смены (касса была без интернета), тогда обновляется уже закрытая смена.
async function refreshShift(db, venueId, shiftId) {
  const shift = await rowOf(db, 'shifts', venueId, shiftId);
  if (!shift) return;
  if (shift.closed_at) {
    await closeShiftRow(db, venueId, shift, shift.closed_at);
    return;
  }
  await db.query(
    `UPDATE shifts SET revenue = (SELECT COALESCE(SUM(total), 0) FROM orders WHERE shift_id = $1 AND ${COMPLETED_ORDER_SQL}) WHERE id = $1`,
    [shiftId]
  );
}

// Смена по uid кассы: найденная, текущая открытая или новая. saleAt — время чека, если смена нужна для чека.
async function shiftFor(db, venueId, uid, at, staff, cashStart, saleAt) {
  if (!uid) throw new OpError('Нет смены');
  const known = await rowOf(db, 'shifts', venueId, await lookup(db, venueId, 'shift', uid));
  if (known) {
    if (!known.closed_at || saleAt == null) return known.id;
    const after = await db.query(`SELECT closed_at < ${TS(1)} AS yes FROM shifts WHERE id = $2`, [ms(saleAt), known.id]);
    if (!after.rows[0].yes) return known.id; // продали до закрытия, чек просто дошёл позже
    // Смену закрыли в веб-кассе, а касса продолжает продавать: дальше идёт новая смена.
    // Наличные на её начало — те, что остались в ящике после закрытой.
    at = saleAt;
    cashStart = known.cash_actual ?? (known.cash_start == null ? null : known.cash_start + (known.cash_total || 0));
  }
  const open = await db.query(
    'SELECT id FROM shifts WHERE venue_id = $1 AND closed_at IS NULL ORDER BY opened_at DESC LIMIT 1 FOR UPDATE',
    [venueId]
  );
  let id = open.rows[0]?.id;
  if (id && cashStart != null) {
    // касса подключилась к уже открытой смене — запоминаем, сколько наличных было на начало
    await db.query('UPDATE shifts SET cash_start = COALESCE(cash_start, $1) WHERE id = $2', [money(cashStart), id]);
  }
  if (!id) {
    const r = await db.query(
      `INSERT INTO shifts (venue_id, staff_id, opened_at, cash_start) VALUES ($1,$2,${TS(3)},$4) RETURNING id`,
      [venueId, await staffId(db, venueId, staff), ms(at), cashStart == null ? null : money(cashStart)]
    );
    id = r.rows[0].id;
  }
  await remember(db, venueId, 'shift', uid, id);
  return id;
}

// Позиции и оплата чека в том виде, в каком их хранит веб-касса
async function orderFields(db, venueId, op) {
  const lines = Array.isArray(op.lines) ? op.lines : [];
  if (!lines.length) throw new OpError('Пустой чек');
  const items = [];
  let total = 0;
  for (const l of lines) {
    const qty = Number(l.qty);
    const price = money(l.price);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 999) throw new OpError('Неверное количество в чеке');
    total += qty * price;
    const menuId = await lookup(db, venueId, 'dish', l.id);
    const item = await rowOf(db, 'menu_items', venueId, menuId);
    const name = l.name ? names(l.name) : { ru: item?.name || '—', uz: item?.name_uz || item?.name || '—' };
    const stockItem = item?.item_type === 'stock_item' && item.stock_ingredient_id;
    items.push({
      id: item?.id ?? null,
      name: name.ru,
      name_uz: name.uz,
      qty,
      price,
      item_type: stockItem ? 'stock_item' : 'dish',
      stock_ingredient_id: stockItem ? item.stock_ingredient_id : null,
      stock_qty: stockItem ? Number(item.stock_qty) : 1,
      // по этому флагу отмена чека в веб-кассе возвращает склад
      stock_deducted: Boolean(l.stock),
    });
  }
  const parts = (Array.isArray(op.parts) ? op.parts : [])
    .filter(p => ['cash', 'card', 'click', 'payme'].includes(p.method))
    .map(p => ({ method: p.method, amount: money(p.amount) }))
    .filter(p => p.amount > 0);
  const cash = parts.filter(p => p.method === 'cash').reduce((s, p) => s + p.amount, 0);
  const card = total - Math.min(cash, total); // карта, Click и Payme — безналичные
  const payMethod = cash >= total ? 'cash' : cash > 0 ? 'mixed' : 'card';
  const received = Number(op.cashReceived);
  const cashReceived = cash > 0 && Number.isInteger(received) && received >= cash ? received : null;
  return { items, total, parts, cash: Math.min(cash, total), card, payMethod, cashReceived };
}

// POST /sync/push — пачка действий с кассы. body: { ops: [{ uid, type, ... }] }
// Ответ: { results: [{ uid, ok, error? }], ids: { cat|dish|product: { idНаКассе: idНаСервере } } }
// Если база недоступна, обработка останавливается: принятое отмечено в results, остальное касса пришлёт позже.
router.post('/push', requireRole('owner'), async (req, res) => {
  const { venueId } = req.user;
  const ops = Array.isArray(req.body?.ops) ? req.body.ops.slice(0, MAX_OPS) : [];
  const results = [];
  const events = []; // для уведомлений владельцу — только из принятых действий
  let stopped = false;

  for (const op of ops) {
    const uid = text(op?.uid, 80);
    const handler = handlers[op?.type];
    if (!uid) continue;
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      const seen = await db.query('SELECT ok, error FROM sync_log WHERE venue_id = $1 AND uid = $2', [venueId, uid]);
      if (seen.rows.length) {
        await db.query('ROLLBACK');
        results.push({ uid, ok: seen.rows[0].ok, ...(seen.rows[0].error ? { error: seen.rows[0].error } : {}) });
        continue;
      }
      if (!handler) throw new OpError('Неизвестное действие');
      const opEvents = [];
      await handler(db, venueId, op, opEvents);
      await db.query('INSERT INTO sync_log (venue_id, uid) VALUES ($1,$2)', [venueId, uid]);
      await db.query('COMMIT');
      events.push(...opEvents);
      results.push({ uid, ok: true });
    } catch (err) {
      await db.query('ROLLBACK').catch(() => {});
      // Ошибка в данных — отклоняем это действие и идём дальше; иначе (база, сеть) — стоп
      const bad = err instanceof OpError || ['22P02', '22003', '23502', '23503', '23514', '22007', '22008'].includes(err.code);
      if (!bad) {
        console.error('sync:', err);
        stopped = true;
        break;
      }
      const message = err instanceof OpError ? err.message : 'Неверные данные';
      await pool.query(
        'INSERT INTO sync_log (venue_id, uid, ok, error) VALUES ($1,$2,false,$3) ON CONFLICT DO NOTHING',
        [venueId, uid, message]
      ).catch(() => {});
      console.warn(`sync: действие ${op?.type} отклонено: ${message}`);
      results.push({ uid, ok: false, error: message });
    } finally {
      db.release();
    }
  }

  // Какие id получили новые записи кассы — касса заменит у себя временные id на настоящие
  const ids = { cat: {}, dish: {}, product: {} };
  const temps = { cat: new Set(), dish: new Set(), product: new Set() };
  for (const op of ops) {
    const add = (kind, id) => { if (id !== undefined && id !== null && isTemp(kind, id)) temps[kind].add(String(id)); };
    if (op?.type === 'cat.save') add('cat', op.id);
    if (op?.type === 'dish.save') add('dish', op.id);
    if (op?.type === 'product.save') add('product', op.id);
  }
  for (const kind of Object.keys(temps)) {
    if (!temps[kind].size) continue;
    const r = await pool.query(
      'SELECT temp_id, real_id FROM sync_ids WHERE venue_id = $1 AND kind = $2 AND temp_id = ANY($3)',
      [venueId, kind, [...temps[kind]]]
    );
    for (const row of r.rows) ids[kind][row.temp_id] = row.real_id;
  }

  res.json({ results, ids, ...(stopped ? { stopped: true } : {}) });
  notifyOwner(venueId, events);
});

module.exports = router;
