// Единицы склада: показ количества и перевод для техкарты (кг → г, л → мл).
import type { Unit } from '@/data/demo';
import type { StrKey } from '@/i18n/strings';

type T = (k: StrKey) => string;

// 4.2 → «4,2», 120 → «120», 1234.5 → «1 234,5»
export function num(n: number, digits = 2) {
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  const [i, f] = String(Math.abs(r)).split('.');
  const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (r < 0 ? '−' : '') + int + (f ? ',' + f : '');
}

export const unitLabel = (u: Unit, t: T) => t(`st.u.${u}`);

export function fmtQty(q: number, u: Unit, t: T) {
  return `${num(q, u === 'pcs' ? 0 : 2)} ${unitLabel(u, t)}`;
}

// В техкарте вес и объём удобнее в граммах и миллилитрах
export const recipeFactor = (u: Unit) => (u === 'pcs' ? 1 : 1000);
export const recipeUnit = (u: Unit, t: T) => (u === 'kg' ? t('st.u.g') : u === 'l' ? t('st.u.ml') : t('st.u.pcs'));
export function fmtRecipe(amount: number, u: Unit, t: T) {
  return `${num(amount * recipeFactor(u), 1)} ${recipeUnit(u, t)}`;
}

// «4,2» или «4.2» → 4.2; пусто → null
export function parseNum(s: string): number | null {
  const v = s.replace(/\s/g, '').replace(',', '.');
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
