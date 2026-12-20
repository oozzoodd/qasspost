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
  recipe?: RecipeLine[]; // техкарта: что списывается со склада при продаже одной порции
};

// Склад. unit: pcs — штуки, kg — килограммы, l — литры. qty и min — в этих же единицах.
export type Unit = 'pcs' | 'kg' | 'l';
export type Product = { id: number; name: Record<Lang, string>; unit: Unit; qty: number; min: number };
// amount — сколько продукта уходит на одну порцию (в единицах продукта: 0.12 кг = 120 г)
export type RecipeLine = { productId: number; amount: number };
// pin — только у демо-сотрудников; у настоящих с сервера приходит pinHash (для входа без интернета)
export type Staff = { id: number; name: Record<Lang, string>; initials: Record<Lang, string>; pin?: string; pinHash?: string | null; role: 'cashier' | 'admin' | 'owner'; tint: Tint };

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

// Стартовый склад — для демо. Владелец потом заводит свои продукты.
export const demoProducts: Product[] = [
  { id: 1, name: { ru: 'Лаваш', uz: 'Lavash' }, unit: 'pcs', qty: 120, min: 40 },
  { id: 2, name: { ru: 'Булочка для бургера', uz: 'Burger bulochkasi' }, unit: 'pcs', qty: 6, min: 20 },
  { id: 3, name: { ru: 'Курица (филе)', uz: 'Tovuq filesi' }, unit: 'kg', qty: 4.2, min: 5 },
  { id: 4, name: { ru: 'Сыр моцарелла', uz: "Motsarella pishlog'i" }, unit: 'kg', qty: 0, min: 2 },
  { id: 5, name: { ru: 'Картофель фри', uz: 'Kartoshka fri' }, unit: 'kg', qty: 1.8, min: 4 },
  { id: 6, name: { ru: 'Помидоры', uz: 'Pomidor' }, unit: 'kg', qty: 7.5, min: 3 },
  { id: 7, name: { ru: 'Огурцы', uz: 'Bodring' }, unit: 'kg', qty: 5.1, min: 2 },
  { id: 8, name: { ru: 'Говяжий фарш', uz: "Mol go'shti qiymasi" }, unit: 'kg', qty: 6, min: 3 },
  { id: 9, name: { ru: 'Соус чесночный', uz: 'Sarimsoqli sous' }, unit: 'l', qty: 2.1, min: 1 },
  { id: 10, name: { ru: 'Кола 0,5 л', uz: 'Kola 0,5 l' }, unit: 'pcs', qty: 48, min: 12 },
];

// Техкарты стартового меню (по id блюда)
export const demoRecipes: Record<number, RecipeLine[]> = {
  1: [
    { productId: 1, amount: 1 },
    { productId: 3, amount: 0.12 },
    { productId: 6, amount: 0.04 },
    { productId: 7, amount: 0.03 },
    { productId: 9, amount: 0.025 },
  ],
  2: [
    { productId: 1, amount: 1 },
    { productId: 3, amount: 0.12 },
    { productId: 4, amount: 0.04 },
    { productId: 9, amount: 0.025 },
  ],
  4: [
    { productId: 2, amount: 1 },
    { productId: 8, amount: 0.15 },
    { productId: 6, amount: 0.03 },
  ],
  5: [
    { productId: 2, amount: 1 },
    { productId: 8, amount: 0.15 },
    { productId: 4, amount: 0.03 },
  ],
  7: [{ productId: 5, amount: 0.15 }],
  10: [{ productId: 10, amount: 1 }],
};
