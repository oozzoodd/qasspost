// Общее состояние приложения: язык, кассир, смена, текущий заказ и сохранённые заказы.
// Всё важное сразу записывается на устройство, поэтому касса работает и без интернета.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { load, save } from '@/lib/storage';
import { strings, type Lang, type StrKey } from '@/i18n/strings';
import { menu, staff as staffList, type MenuItem, type Staff } from '@/data/demo';
import { applyTheme, type ThemeName } from '@/theme/tokens';

export type PayMethod = 'cash' | 'card' | 'click' | 'payme';
export type PayPart = { method: PayMethod; amount: number };
export type Shift = { openedAt: number; cashStart: number; staffId: number };
export type OrderLine = { id: number; qty: number; price: number };
export type Order = {
  no: number;
  createdAt: number;
  staffId: number;
  type: 'takeaway' | 'inside';
  lines: OrderLine[];
  total: number;
  parts: PayPart[];
  cashReceived: number; // сколько наличных дал покупатель (для сдачи)
  change: number;
  synced: boolean; // false — ещё не отправлен на сервер
};

type Ctx = {
  hydrated: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
  onboarded: boolean; // язык и тема уже выбраны
  finishOnboarding: () => void;
  t: (key: StrKey, vars?: Record<string, string | number>) => string;
  name: (item: { name: Record<Lang, string> }) => string;

  user: Staff | null;
  login: (pin: string) => Staff | null;
  logout: () => void;

  shift: Shift | null;
  openShift: (cashStart: number) => void;

  cart: Record<number, number>;
  cartLines: (OrderLine & { item: MenuItem })[];
  cartCount: number;
  cartTotal: number;
  add: (id: number) => void;
  dec: (id: number) => void;
  clearCart: () => void;
  orderType: 'takeaway' | 'inside';
  setOrderType: (t: 'takeaway' | 'inside') => void;

  orderNo: number;
  orders: Order[];
  lastOrder: Order | null;
  completeOrder: (parts: PayPart[], cashReceived: number) => Order;
};

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [lang, setLangState] = useState<Lang>('uz');
  const [theme, setThemeState] = useState<ThemeName>('light');
  const [onboarded, setOnboarded] = useState(false);
  const [userId, setUserId] = useState<number | null>(null);
  const [shift, setShift] = useState<Shift | null>(null);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [orderType, setOrderType] = useState<'takeaway' | 'inside'>('takeaway');
  const [orderNo, setOrderNo] = useState(148);
  const [orders, setOrders] = useState<Order[]>([]);

  // Загружаем сохранённое с устройства при запуске
  useEffect(() => {
    (async () => {
      const [l, th, ob, u, s, n, o] = await Promise.all([
        load<Lang | null>('lang', null),
        load<ThemeName>('theme', 'light'),
        load<boolean>('onboarded', false),
        load<number | null>('user', null),
        load<Shift | null>('shift', null),
        load<number>('orderNo', 148),
        load<Order[]>('orders', []),
      ]);
      if (l) setLangState(l);
      applyTheme(th);
      setThemeState(th);
      setOnboarded(ob || !!l);
      setUserId(u);
      setShift(s);
      setOrderNo(n);
      setOrders(o);
      setHydrated(true);
    })();
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    save('lang', l);
  }, []);
  const setTheme = useCallback((th: ThemeName) => {
    applyTheme(th); // сначала меняем цвета, потом перерисовываем экраны
    setThemeState(th);
    save('theme', th);
  }, []);
  const finishOnboarding = useCallback(() => {
    setOnboarded(true);
    save('onboarded', true);
  }, []);

  const dict = strings[lang];
  const t = useCallback(
    (key: StrKey, vars?: Record<string, string | number>) => {
      let s = dict[key] ?? key;
      if (vars) for (const k of Object.keys(vars)) s = s.replace(`{${k}}`, String(vars[k]));
      return s;
    },
    [dict]
  );
  const name = useCallback((item: { name: Record<Lang, string> }) => item.name[lang], [lang]);

  const user = useMemo(() => staffList.find((s) => s.id === userId) ?? null, [userId]);
  const login = useCallback((pin: string) => {
    const found = staffList.find((s) => s.pin === pin) ?? null;
    if (found) {
      setUserId(found.id);
      save('user', found.id);
    }
    return found;
  }, []);
  const logout = useCallback(() => {
    setUserId(null);
    save('user', null);
  }, []);

  const openShift = useCallback(
    (cashStart: number) => {
      const s = { openedAt: Date.now(), cashStart, staffId: userId ?? 0 };
      setShift(s);
      save('shift', s);
    },
    [userId]
  );

  const add = useCallback((id: number) => setCart((c) => ({ ...c, [id]: Math.min((c[id] ?? 0) + 1, 99) })), []);
  const dec = useCallback(
    (id: number) =>
      setCart((c) => {
        const next = { ...c };
        if ((next[id] ?? 0) <= 1) delete next[id];
        else next[id] -= 1;
        return next;
      }),
    []
  );
  const clearCart = useCallback(() => setCart({}), []);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => {
          const item = menu.find((m) => m.id === Number(id))!;
          return { id: item.id, qty, price: item.price, item };
        })
        .filter((l) => l.item),
    [cart]
  );
  const cartCount = cartLines.reduce((s, l) => s + l.qty, 0);
  const cartTotal = cartLines.reduce((s, l) => s + l.qty * l.price, 0);

  const completeOrder = useCallback(
    (parts: PayPart[], cashReceived: number) => {
      const cashPart = parts.find((p) => p.method === 'cash')?.amount ?? 0;
      const order: Order = {
        no: orderNo,
        createdAt: Date.now(),
        staffId: userId ?? 0,
        type: orderType,
        lines: cartLines.map(({ id, qty, price }) => ({ id, qty, price })),
        total: cartTotal,
        parts,
        cashReceived,
        change: Math.max(0, cashReceived - cashPart),
        synced: false,
      };
      const nextOrders = [order, ...orders].slice(0, 500);
      setOrders(nextOrders);
      save('orders', nextOrders);
      setOrderNo(orderNo + 1);
      save('orderNo', orderNo + 1);
      setCart({});
      setOrderType('takeaway');
      return order;
    },
    [orderNo, userId, orderType, cartLines, cartTotal, orders]
  );

  const value: Ctx = {
    hydrated,
    lang,
    setLang,
    theme,
    setTheme,
    onboarded,
    finishOnboarding,
    t,
    name,
    user,
    login,
    logout,
    shift,
    openShift,
    cart,
    cartLines,
    cartCount,
    cartTotal,
    add,
    dec,
    clearCart,
    orderType,
    setOrderType,
    orderNo,
    orders,
    lastOrder: orders[0] ?? null,
    completeOrder,
  };

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error('useApp вызван вне AppProvider');
  return ctx;
}
