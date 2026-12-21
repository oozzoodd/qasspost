-- Миграция: телефоны владельца для уведомлений (закрыта смена, удалён или изменён чек,
-- продукт дошёл до минимума). token — адрес телефона в сервисе уведомлений Expo,
-- lang — на каком языке писать уведомления (ru | uz).
-- Безопасно для многократного выполнения.

CREATE TABLE IF NOT EXISTS push_tokens (
  token VARCHAR(255) PRIMARY KEY,
  venue_id INTEGER REFERENCES venues(id) ON DELETE CASCADE,
  account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE,
  lang VARCHAR(2) NOT NULL DEFAULT 'ru',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_venue ON push_tokens(venue_id);
