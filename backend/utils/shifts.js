// Закрытие смены: итоги по чекам, расходам и приходам склада. Общее для веб-кассы и мобильной.

const COMPLETED_ORDER_SQL = "(status IS NULL OR status = 'completed')";

// db — клиент внутри транзакции; shift — строка из shifts; closedAt — время закрытия (из базы)
async function closeShiftRow(db, venueId, shift, closedAt, extra = {}) {
  const summaryRes = await db.query(
    `SELECT
       COALESCE(SUM(total), 0)::int AS total,
       COALESCE(SUM(CASE WHEN pay_method = 'cash' AND COALESCE(cash_amount, 0) = 0 THEN total ELSE COALESCE(cash_amount, 0) END), 0)::int AS cash,
       COALESCE(SUM(CASE WHEN pay_method = 'card' AND COALESCE(card_amount, 0) = 0 THEN total ELSE COALESCE(card_amount, 0) END), 0)::int AS card,
       COUNT(*)::int AS orders_count
     FROM orders
     WHERE venue_id = $1 AND shift_id = $2
       AND ${COMPLETED_ORDER_SQL}`,
    [venueId, shift.id]
  );
  const summary = summaryRes.rows[0];

  const expensesRes = await db.query(
    `SELECT COALESCE(SUM(amount), 0)::int AS total
     FROM cash_expenses
     WHERE venue_id = $1 AND shift_id = $2`,
    [venueId, shift.id]
  );

  const stockIncomeRes = await db.query(
    `SELECT COALESCE(SUM(total_amount), 0)::int AS total
     FROM stock_incomes
     WHERE venue_id = $1
       AND created_at >= $2
       AND created_at <= $3`,
    [venueId, shift.opened_at, closedAt]
  );

  const expensesTotal = expensesRes.rows[0].total || 0;
  const stockIncomeTotal = stockIncomeRes.rows[0].total || 0;
  const netProfit = summary.total - expensesTotal - stockIncomeTotal;
  const marginPercent = summary.total > 0
    ? Math.round((netProfit / summary.total * 100) * 100) / 100
    : 0;

  const r = await db.query(
    `UPDATE shifts
     SET closed_at = $1,
         revenue = $2,
         cash_total = $3,
         card_total = $4,
         orders_count = $5,
         expenses_total = $6,
         stock_income_total = $7,
         net_profit = $8,
         margin_percent = $9,
         cash_actual = COALESCE($12, cash_actual)
     WHERE id = $10 AND venue_id = $11
     RETURNING *`,
    [
      closedAt,
      summary.total,
      summary.cash,
      summary.card,
      summary.orders_count,
      expensesTotal,
      stockIncomeTotal,
      netProfit,
      marginPercent,
      shift.id,
      venueId,
      extra.cashActual ?? null,
    ]
  );
  return r.rows[0];
}

module.exports = { COMPLETED_ORDER_SQL, closeShiftRow };
