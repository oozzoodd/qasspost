-- Миграция: история изменений чеков для отчёта владельца.
-- Каждое удаление и изменение чека (на мобильной кассе или в веб-кассе) пишется сюда:
-- кто сделал, чья была смена, каким чек был до и каким стал.
-- Безопасно для многократного выполнения.

CREATE TABLE IF NOT EXISTS order_changes (
  id SERIAL PRIMARY KEY,
  venue_id INTEGER REFERENCES venues(id) ON DELETE CASCADE,
  order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
  action VARCHAR(10) NOT NULL,                -- edit | cancel
  by_staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  before JSONB,                               -- { items, total, parts }
  after JSONB,                                -- то же после изменения; у отмены NULL
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_changes_venue_time ON order_changes(venue_id, created_at);
