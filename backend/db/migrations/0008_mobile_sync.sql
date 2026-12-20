-- Миграция: отправка данных с мобильной кассы Qasso.
-- Касса копит действия без интернета (чеки, смены, приходы, правки меню) и отправляет их пачкой.
-- sync_log — какие действия уже приняты: повторная отправка той же пачки ничего не задвоит.
-- sync_ids — что касса создала у себя (новое блюдо, смена, чек) и какой id это получило на сервере.
-- orders.pay_parts — оплата по способам (наличные, карта, Click, Payme), как её видел кассир.
-- shifts.cash_start / cash_actual — наличные в кассе при открытии и пересчёт при закрытии.
-- Безопасно для многократного выполнения.

CREATE TABLE IF NOT EXISTS sync_log (
  venue_id INTEGER REFERENCES venues(id) ON DELETE CASCADE,
  uid VARCHAR(80) NOT NULL,
  ok BOOLEAN NOT NULL DEFAULT true,
  error TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (venue_id, uid)
);

CREATE TABLE IF NOT EXISTS sync_ids (
  venue_id INTEGER REFERENCES venues(id) ON DELETE CASCADE,
  kind VARCHAR(10) NOT NULL,          -- cat | dish | product | shift | order
  temp_id VARCHAR(80) NOT NULL,
  real_id INTEGER NOT NULL,
  PRIMARY KEY (venue_id, kind, temp_id)
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS pay_parts JSONB;
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS cash_start INTEGER;
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS cash_actual INTEGER;
