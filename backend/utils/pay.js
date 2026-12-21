// Оплата чека по способам. Мобильная касса присылает её сама (orders.pay_parts),
// у чеков из веб-кассы способов только два — наличные и карта.
function partsOf(order) {
  if (Array.isArray(order.pay_parts) && order.pay_parts.length) return order.pay_parts;
  const parts = [];
  if (order.cash_amount > 0) parts.push({ method: 'cash', amount: order.cash_amount });
  if (order.card_amount > 0) parts.push({ method: 'card', amount: order.card_amount });
  if (!parts.length) parts.push({ method: order.pay_method === 'card' ? 'card' : 'cash', amount: order.total });
  return parts;
}

module.exports = { partsOf };
