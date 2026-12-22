-- Миграция: исправления по аудиту приложения Qasso.
-- orders.order_type — «с собой» (takeaway) или «в зале» (inside); NULL — не указано (веб-касса, старые чеки).
-- orders.stock_used — сколько продуктов чек списал на самом деле: [{ ingredient_id, base }].
--   Отмена возвращает на склад ровно столько, а не всю техкарту. NULL — неизвестно (как раньше, по техкарте).
-- stock_moves — движения склада с мобильных касс. Нужны пересчёту: если он пришёл позже продаж,
--   сделанных после него, эти продажи вычитаются из пересчитанного остатка.
-- ingredients.counted_at — когда продукт последний раз пересчитали: опоздавшие движения до этого
--   времени остаток уже не меняют, они вошли в пересчёт.
-- Безопасно для многократного выполнения.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_type VARCHAR(10);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS stock_used JSONB;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS counted_at TIMESTAMP;

CREATE TABLE IF NOT EXISTS stock_moves (
  id SERIAL PRIMARY KEY,
  venue_id INTEGER REFERENCES venues(id) ON DELETE CASCADE,
  ingredient_id INTEGER REFERENCES ingredients(id) ON DELETE CASCADE,
  base NUMERIC(14,3) NOT NULL,               -- в граммах / мл / шт; + пришло, − ушло
  kind VARCHAR(10),                          -- in | sale | void
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_moves_ingredient_time ON stock_moves(ingredient_id, created_at);
