-- Миграция: для мобильного приложения Qasso.
-- name_uz — название на узбекском (основное name остаётся как было, веб-версия его и показывает).
-- icon — иконка блюда или категории в приложении (wrap, burger, cola…); tint — цвет категории.
-- NULL — не задано: приложение подбирает иконку и цвет само.
-- Безопасно для многократного выполнения.

ALTER TABLE menu_categories ADD COLUMN IF NOT EXISTS name_uz VARCHAR(255);
ALTER TABLE menu_categories ADD COLUMN IF NOT EXISTS icon VARCHAR(30);
ALTER TABLE menu_categories ADD COLUMN IF NOT EXISTS tint VARCHAR(20);
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS name_uz VARCHAR(255);
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS icon VARCHAR(30);
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS name_uz VARCHAR(255);
