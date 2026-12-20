// Демо-данные для первой версии: меню и сотрудники.
// Позже эти данные будут приходить с сервера и храниться на устройстве для работы без интернета.
import type { IconName } from '@/ui/Icon';
import type { Lang } from '@/i18n/strings';

export type Tint = 'wrap' | 'burger' | 'drink' | 'snack';

// icon — иконка категории: её получают новые блюда, пока владелец не выбрал свою иконку или фото
export type Category = { id: string; name: Record<Lang, string>; tint: Tint; icon: IconName };
export type MenuItem = {
  id: number;
  cat: string;
  name: Record<Lang, string>;
  price: number;
  icon: IconName;
  tint: Tint;
  photo?: string; // фото блюда (если есть — на кассе показывается вместо иконки)
  hidden?: boolean; // в стоп-листе: на кассе не показывается
};
export type Staff = { id: number; name: Record<Lang, string>; initials: Record<Lang, string>; pin: string; role: 'cashier' | 'admin' | 'owner'; tint: Tint };

export const venue = { name: 'Burger Point', address: { ru: 'Чиланзар, 9 квартал', uz: 'Chilonzor, 9-kvartal' } };

// Стартовое меню: при первом запуске копируется на устройство, дальше владелец меняет его сам
export const demoCategories: Category[] = [
  { id: 'wrap', name: { ru: 'Лаваш', uz: 'Lavash' }, tint: 'wrap', icon: 'wrap' },
  { id: 'burger', name: { ru: 'Бургеры', uz: 'Burgerlar' }, tint: 'burger', icon: 'burger' },
  { id: 'snack', name: { ru: 'Снеки', uz: 'Sneklar' }, tint: 'snack', icon: 'fries' },
  { id: 'drink', name: { ru: 'Напитки', uz: 'Ichimliklar' }, tint: 'drink', icon: 'cola' },
  { id: 'sauce', name: { ru: 'Соусы', uz: 'Souslar' }, tint: 'snack', icon: 'sauce' },
];

export const demoMenu: MenuItem[] = [
  { id: 1, cat: 'wrap', name: { ru: 'Лаваш классик', uz: 'Lavash klassik' }, price: 32000, icon: 'wrap', tint: 'wrap' },
  { id: 2, cat: 'wrap', name: { ru: 'Лаваш с сыром', uz: 'Pishloqli lavash' }, price: 36000, icon: 'wrap', tint: 'wrap' },
  { id: 3, cat: 'wrap', name: { ru: 'Шаурма в пите', uz: 'Pitada shaurma' }, price: 30000, icon: 'wrap', tint: 'wrap' },
  { id: 4, cat: 'burger', name: { ru: 'Бургер Point', uz: 'Point burger' }, price: 35000, icon: 'burger', tint: 'burger' },
  { id: 5, cat: 'burger', name: { ru: 'Чизбургер', uz: 'Chizburger' }, price: 38000, icon: 'burger', tint: 'burger' },
  { id: 6, cat: 'burger', name: { ru: 'Хот-дог', uz: 'Xot-dog' }, price: 18000, icon: 'hotdog', tint: 'burger' },
  { id: 7, cat: 'snack', name: { ru: 'Картофель фри', uz: 'Kartoshka fri' }, price: 15000, icon: 'fries', tint: 'snack' },
  { id: 8, cat: 'snack', name: { ru: 'Наггетсы, 6 шт.', uz: 'Naggets, 6 dona' }, price: 22000, icon: 'fries', tint: 'snack' },
  { id: 9, cat: 'snack', name: { ru: 'Самса с мясом', uz: "Go'shtli somsa" }, price: 8000, icon: 'samsa', tint: 'snack' },
  { id: 10, cat: 'drink', name: { ru: 'Кола 0,5 л', uz: 'Kola 0,5 l' }, price: 9000, icon: 'cola', tint: 'drink' },
  { id: 11, cat: 'drink', name: { ru: 'Чай чёрный', uz: 'Qora choy' }, price: 4000, icon: 'tea', tint: 'drink' },
  { id: 12, cat: 'drink', name: { ru: 'Вода 0,5 л', uz: 'Suv 0,5 l' }, price: 5000, icon: 'cola', tint: 'drink' },
  { id: 13, cat: 'drink', name: { ru: 'Фанта 0,5 л', uz: 'Fanta 0,5 l' }, price: 9000, icon: 'cola', tint: 'drink' },
  { id: 14, cat: 'drink', name: { ru: 'Компот', uz: 'Kompot' }, price: 6000, icon: 'tea', tint: 'drink' },
  { id: 15, cat: 'sauce', name: { ru: 'Соус сырный', uz: 'Pishloqli sous' }, price: 3000, icon: 'sauce', tint: 'snack' },
  { id: 16, cat: 'sauce', name: { ru: 'Кетчуп', uz: 'Ketchup' }, price: 2000, icon: 'sauce', tint: 'snack' },
];

export const staff: Staff[] = [
  { id: 1, name: { ru: 'Азиз', uz: 'Aziz' }, initials: { ru: 'АЗ', uz: 'AZ' }, pin: '1111', role: 'cashier', tint: 'wrap' },
  { id: 2, name: { ru: 'Дилноза', uz: 'Dilnoza' }, initials: { ru: 'ДЛ', uz: 'DL' }, pin: '2222', role: 'cashier', tint: 'drink' },
  { id: 3, name: { ru: 'Тимур', uz: 'Temur' }, initials: { ru: 'ТМ', uz: 'TM' }, pin: '3333', role: 'cashier', tint: 'snack' },
  { id: 4, name: { ru: 'Мадина', uz: 'Madina' }, initials: { ru: 'МД', uz: 'MD' }, pin: '4444', role: 'admin', tint: 'burger' },
];
