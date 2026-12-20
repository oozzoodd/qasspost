// Меню, склад и техкарты с сервера → в формат кассы.
// На сервере у блюда одно название (+ узбекское, если задано), склад хранится в граммах, миллилитрах или штуках.
// В кассе: название на двух языках, иконка и цвет, склад в кг / л / шт.
import { api } from '@/lib/api';
import { foodIcons, type IconName } from '@/ui/Icon';
import type { Category, MenuItem, Product, RecipeLine, Tint, Unit } from '@/data/demo';

type ApiCategory = { id: number; name: string; name_uz: string | null; icon: string | null; tint: string | null; sort_order: number };
type ApiItem = {
  id: number;
  category_id: number | null;
  name: string;
  name_uz: string | null;
  icon: string | null;
  price: number;
  active: boolean;
  item_type: 'dish' | 'stock_item';
  stock_ingredient_id: number | null;
  stock_qty: string | number | null;
};
type ApiIngredient = { id: number; name: string; name_uz: string | null; unit: string; stock_grams: string | number; min_grams: string | number };
type ApiRecipe = { menu_item_id: number; ingredient_id: number; grams: string | number };

export type Catalog = { categories: Category[]; menu: MenuItem[]; products: Product[] };

const tints: Tint[] = ['wrap', 'burger', 'snack', 'drink'];
const isIcon = (v: string | null): v is IconName => !!v && (foodIcons as string[]).includes(v);
const isTint = (v: string | null): v is Tint => !!v && (tints as string[]).includes(v);

// Иконка по названию, пока владелец не выбрал свою
const guesses: [RegExp, IconName][] = [
  [/лаваш|шаурм|lavash|shaurm|ролл|wrap/i, 'wrap'],
  [/хот.?дог|xot.?dog|hot.?dog/i, 'hotdog'],
  [/бургер|burger/i, 'burger'],
  [/пицц|pitsa|pizza/i, 'pizza'],
  [/фри|fri\b|картоф|kartosh|наггет|nagget|снек|snek/i, 'fries'],
  [/самс|soms/i, 'samsa'],
  [/шашлык|кебаб|kabob|kebab|shashlik/i, 'kebab'],
  [/курин|куриц|крыл|tovuq|chicken/i, 'chicken'],
  [/салат|salat/i, 'salad'],
  [/суп|шурп|лагман|плов|sho'rva|lag'mon|osh\b|bowl/i, 'bowl'],
  [/хлеб|лепёш|лепеш|non\b|bread/i, 'bread'],
  [/торт|десерт|пирож|tort|desert|cake/i, 'cake'],
  [/морожен|muzqaymoq/i, 'icecream'],
  [/кофе|капучин|латте|эспрессо|qahva|coffee/i, 'coffee'],
  [/чай|choy|tea/i, 'tea'],
  [/сок|компот|морс|sharbat|kompot|juice/i, 'juice'],
  [/кола|фанта|спрайт|вода|напит|лимонад|kola|fanta|suv\b|ichimlik|drink/i, 'cola'],
  [/соус|кетчуп|майонез|sous|ketchup/i, 'sauce'],
];
export function guessIcon(name: string): IconName | null {
  for (const [re, icon] of guesses) if (re.test(name)) return icon;
  return null;
}

// Цвет категории по её иконке: лаваш — свой, бургеры и горячее — свой, напитки — свой, остальное — снеки
function tintOf(icon: IconName): Tint | null {
  if (icon === 'wrap' || icon === 'kebab') return 'wrap';
  if (icon === 'burger' || icon === 'hotdog' || icon === 'pizza' || icon === 'chicken') return 'burger';
  if (icon === 'cola' || icon === 'tea' || icon === 'coffee' || icon === 'juice') return 'drink';
  if (icon === 'dish') return null;
  return 'snack';
}

// Склад: сервер хранит в граммах / мл / шт, касса — в кг / л / шт
function unitOf(serverUnit: string): Unit {
  if (serverUnit === 'pcs') return 'pcs';
  if (serverUnit === 'ml' || serverUnit === 'l') return 'l';
  return 'kg';
}
const toUnit = (base: number, unit: Unit) => (unit === 'pcs' ? base : base / 1000);
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export async function fetchCatalog(token: string): Promise<Catalog> {
  const [menuRes, stockRes, recipesRes] = await Promise.all([
    api<{ categories: ApiCategory[]; items: ApiItem[] }>('/menu', { token }),
    api<ApiIngredient[]>('/stock', { token }),
    api<ApiRecipe[]>('/stock/recipes', { token }),
  ]);

  const products: Product[] = stockRes.map((i) => {
    const unit = unitOf(i.unit);
    return {
      id: i.id,
      name: { ru: i.name, uz: i.name_uz || i.name },
      unit,
      qty: round3(toUnit(Number(i.stock_grams) || 0, unit)),
      min: round3(toUnit(Number(i.min_grams) || 0, unit)),
    };
  });
  const unitById = new Map(products.map((p) => [p.id, p.unit]));

  const categories: Category[] = menuRes.categories.map((c, i) => {
    const icon = isIcon(c.icon) ? c.icon : (guessIcon(c.name) ?? guessIcon(c.name_uz ?? '') ?? 'dish');
    return {
      id: String(c.id),
      name: { ru: c.name, uz: c.name_uz || c.name },
      tint: isTint(c.tint) ? c.tint : (tintOf(icon) ?? tints[i % tints.length]),
      icon,
    };
  });
  const catById = new Map(categories.map((c) => [c.id, c]));

  // Техкарта блюда: граммы → единицы продукта. Товар «со склада» списывает себя же.
  const recipes = new Map<number, RecipeLine[]>();
  const addLine = (itemId: number, productId: number, base: number) => {
    const unit = unitById.get(productId);
    if (!unit || !(base > 0)) return;
    const list = recipes.get(itemId) ?? [];
    list.push({ productId, amount: round3(toUnit(base, unit)) });
    recipes.set(itemId, list);
  };
  for (const r of recipesRes) addLine(r.menu_item_id, r.ingredient_id, Number(r.grams));
  for (const it of menuRes.items) {
    if (it.item_type === 'stock_item' && it.stock_ingredient_id) addLine(it.id, it.stock_ingredient_id, Number(it.stock_qty) || 1);
  }

  const menu: MenuItem[] = menuRes.items.map((it) => {
    const cat = it.category_id != null ? catById.get(String(it.category_id)) : undefined;
    return {
      id: it.id,
      cat: cat?.id ?? '',
      name: { ru: it.name, uz: it.name_uz || it.name },
      price: it.price,
      icon: isIcon(it.icon) ? it.icon : (guessIcon(it.name) ?? cat?.icon ?? 'dish'),
      tint: cat?.tint ?? 'snack',
      hidden: !it.active,
      recipe: recipes.get(it.id),
    };
  });

  return { categories, menu, products };
}
