// Поиск по названию сразу на двух языках: кассир может печатать по-русски, даже если приложение на узбекском.
import type { Lang } from '@/i18n/strings';

// апостроф в узбекских словах (go'sht) часто не набирают — не учитываем его; ё и е тоже не различаем
const norm = (s: string) => s.toLowerCase().replace(/['‘’ʻʼ`´]/g, '').replace(/ё/g, 'е');

export function finder(query: string) {
  const q = norm(query.trim());
  return (item: { name: Record<Lang, string> }) => !q || norm(item.name.ru ?? '').includes(q) || norm(item.name.uz ?? '').includes(q);
}
