// Общее состояние приложения: язык, кассир, смена, текущий заказ и сохранённые заказы.
// Всё важное сразу записывается на устройство, поэтому касса работает и без интернета.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { load, save } from '@/lib/storage';
import { strings, type Lang, type StrKey } from '@/i18n/strings';
import { demoCategories, demoMenu, staff as staffList, type Category, type MenuItem, type Staff } from '@/data/demo';
import { dropPhoto } from '@/lib/photos';
import { applyTheme, type ThemeName } from '@/theme/tokens';

export type PayMethod = 'cash' | 'card' | 'click' | 'payme';
export type PayPart = { method: PayMethod; amount: number };
export type Shift = { openedAt: number; cashStart: number; staffId: number };
// name — название на момент продажи: чек остаётся читаемым, даже если блюдо потом переименуют или удалят
export type OrderLine = { id: number; qty: number; price: number; name?: Record<Lang, string> };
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
  shiftAt?: number; // к какой смене относится (время её открытия)
  deleted?: { by: number; at: number }; // удалён админом: кто и когда
  edited?: { by: number; at: number }; // последний раз изменён админом
};

// Запись в истории: каждое изменение и удаление чека. Владелец потом видит это в отчётах.
export type HistoryEntry = {
  at: number;
  by: number; // кто сделал (админ)
  cashier: number; // чья смена
  orderNo: number;
  action: 'delete' | 'edit';
  before: Pick<Order, 'lines' | 'total' | 'parts'>;
  after?: Pick<Order, 'lines' | 'total' | 'parts'>;
};

// Итог закрытой смены
export type ClosedShift = Shift & {
  closedAt: number;
  revenue: number;
  count: number;
  cashExpected: number;
  cashActual: number;
};

// Сводка по смене: выручка, число чеков, разбивка по способам оплаты, наличные в кассе
export type ShiftSummary = {
  orders: Order[]; // все чеки смены, включая удалённые
  active: Order[]; // без удалённых
  revenue: number;
  count: number;
  avg: number;
  byMethod: Record<PayMethod, number>;
  cashSales: number;
  cashExpected: number;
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

  // Меню: хранится на устройстве, владелец (админ) меняет его сам
  menu: MenuItem[];
  categories: Category[];
  lineName: (l: OrderLine) => string;
  saveDish: (d: Omit<MenuItem, 'id'> & { id?: number }) => MenuItem;
  deleteDish: (id: number) => void;
  toggleDish: (id: number) => void; // в продаже / в стоп-листе
  saveCategory: (c: Omit<Category, 'id'> & { id?: string }) => Category;
  deleteCategory: (id: string) => boolean; // false — в категории есть блюда

  user: Staff | null;
  login: (pin: string) => Staff | null;
  logout: () => void;

  shift: Shift | null;
  openShift: (cashStart: number) => void;
  summary: ShiftSummary | null;
  closeShift: (cashActual: number) => void;

  // Права админа на время работы с чеками (вход по PIN админа, не сохраняется)
  admin: Staff | null;
  adminLogin: (pin: string) => Staff | null;
  adminLogout: () => void;
  deleteOrder: (no: number) => void;
  editOrder: (no: number, lines: OrderLine[], parts: PayPart[]) => void;
  history: HistoryEntry[];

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
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>(demoMenu);
  const [categories, setCategories] = useState<Category[]>(demoCategories);
  const [adminId, setAdminId] = useState<number | null>(null);

  // Загружаем сохранённое с устройства при запуске
  useEffect(() => {
    (async () => {
      const [l, th, ob, u, s, n, o, h, m, c] = await Promise.all([
        load<Lang | null>('lang', null),
        load<ThemeName>('theme', 'light'),
        load<boolean>('onboarded', false),
        load<number | null>('user', null),
        load<Shift | null>('shift', null),
        load<number>('orderNo', 148),
        load<Order[]>('orders', []),
        load<HistoryEntry[]>('history', []),
        load<MenuItem[] | null>('menu', null),
        load<Category[] | null>('cats', null),
      ]);
      if (l) setLangState(l);
      applyTheme(th);
      setThemeState(th);
      setOnboarded(ob || !!l);
      setUserId(u);
      setShift(s);
      setOrderNo(n);
      setOrders(o);
      setHistory(h);
      if (m) setMenu(m);
      // у категорий из старых версий могло не быть иконки — берём из стартового меню
      if (c) setCategories(c.map((x) => ({ ...x, icon: x.icon ?? demoCategories.find((d) => d.id === x.id)?.icon ?? 'dish' })));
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
  const name = useCallback((item: { name: Record<Lang, string> }) => item.name[lang] || item.name.ru || item.name.uz, [lang]);
  const lineName = useCallback(
    (l: OrderLine) => {
      const src = l.name ?? menu.find((m) => m.id === l.id)?.name;
      return src ? src[lang] || src.ru || src.uz : '—';
    },
    [lang, menu]
  );

  const writeMenu = useCallback((next: MenuItem[]) => {
    setMenu(next);
    save('menu', next);
  }, []);
  const writeCats = useCallback((next: Category[]) => {
    setCategories(next);
    save('cats', next);
  }, []);

  const saveDish = useCallback(
    (d: Omit<MenuItem, 'id'> & { id?: number }) => {
      const old = d.id != null ? menu.find((m) => m.id === d.id) : undefined;
      const item: MenuItem = { ...d, id: d.id ?? Math.max(0, ...menu.map((m) => m.id)) + 1 };
      if (old?.photo && old.photo !== item.photo) dropPhoto(old.photo);
      writeMenu(old ? menu.map((m) => (m.id === item.id ? item : m)) : [...menu, item]);
      return item;
    },
    [menu, writeMenu]
  );
  const deleteDish = useCallback(
    (id: number) => {
      dropPhoto(menu.find((m) => m.id === id)?.photo);
      writeMenu(menu.filter((m) => m.id !== id));
      setCart((c) => {
        const next = { ...c };
        delete next[id];
        return next;
      });
    },
    [menu, writeMenu]
  );
  const toggleDish = useCallback(
    (id: number) => {
      writeMenu(menu.map((m) => (m.id === id ? { ...m, hidden: !m.hidden } : m)));
      setCart((c) => {
        const next = { ...c };
        delete next[id]; // скрытое блюдо убираем и из текущего заказа
        return next;
      });
    },
    [menu, writeMenu]
  );
  const saveCategory = useCallback(
    (c: Omit<Category, 'id'> & { id?: string }) => {
      const cat: Category = { ...c, id: c.id ?? `c${Date.now()}` };
      const exists = categories.some((x) => x.id === cat.id);
      writeCats(exists ? categories.map((x) => (x.id === cat.id ? cat : x)) : [...categories, cat]);
      // цвет категории меняет и цвет её блюд
      if (exists) writeMenu(menu.map((m) => (m.cat === cat.id ? { ...m, tint: cat.tint } : m)));
      return cat;
    },
    [categories, menu, writeCats, writeMenu]
  );
  const deleteCategory = useCallback(
    (id: string) => {
      if (menu.some((m) => m.cat === id)) return false;
      writeCats(categories.filter((x) => x.id !== id));
      return true;
    },
    [categories, menu, writeCats]
  );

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
    setAdminId(null);
    save('user', null);
  }, []);

  // Если на смене сам админ — права у него уже есть. Иначе нужен PIN админа.
  const admin = useMemo(() => {
    if (user?.role === 'admin') return user;
    return staffList.find((s) => s.id === adminId && s.role === 'admin') ?? null;
  }, [user, adminId]);
  const adminLogin = useCallback((pin: string) => {
    const found = staffList.find((s) => s.pin === pin && s.role === 'admin') ?? null;
    if (found) setAdminId(found.id);
    return found;
  }, []);
  const adminLogout = useCallback(() => setAdminId(null), []);

  const openShift = useCallback(
    (cashStart: number) => {
      const s = { openedAt: Date.now(), cashStart, staffId: userId ?? 0 };
      setShift(s);
      save('shift', s);
    },
    [userId]
  );

  // Чеки текущей смены и итоги по ним
  const summary = useMemo<ShiftSummary | null>(() => {
    if (!shift) return null;
    const list = orders.filter((o) => (o.shiftAt ?? o.createdAt) >= shift.openedAt && o.createdAt >= shift.openedAt);
    const active = list.filter((o) => !o.deleted);
    const byMethod: Record<PayMethod, number> = { cash: 0, card: 0, click: 0, payme: 0 };
    for (const o of active) for (const p of o.parts) byMethod[p.method] += p.amount;
    const revenue = active.reduce((s, o) => s + o.total, 0);
    return {
      orders: list,
      active,
      revenue,
      count: active.length,
      avg: active.length ? Math.round(revenue / active.length) : 0,
      byMethod,
      cashSales: byMethod.cash,
      cashExpected: shift.cashStart + byMethod.cash,
    };
  }, [orders, shift]);

  const closeShift = useCallback(
    async (cashActual: number) => {
      if (!shift || !summary) return;
      const closed: ClosedShift = {
        ...shift,
        closedAt: Date.now(),
        revenue: summary.revenue,
        count: summary.count,
        cashExpected: summary.cashExpected,
        cashActual,
      };
      const prev = await load<ClosedShift[]>('shifts', []);
      save('shifts', [closed, ...prev].slice(0, 200));
      setShift(null);
      save('shift', null);
      setAdminId(null);
      setCart({});
    },
    [shift, summary]
  );

  const writeOrders = useCallback((next: Order[]) => {
    setOrders(next);
    save('orders', next);
  }, []);
  const writeHistory = useCallback(
    (entry: HistoryEntry) => {
      const next = [entry, ...history].slice(0, 1000);
      setHistory(next);
      save('history', next);
    },
    [history]
  );

  const deleteOrder = useCallback(
    (no: number) => {
      const o = orders.find((x) => x.no === no);
      if (!admin || !o || o.deleted) return;
      const at = Date.now();
      writeOrders(orders.map((x) => (x.no === no ? { ...x, deleted: { by: admin.id, at }, synced: false } : x)));
      writeHistory({ at, by: admin.id, cashier: o.staffId, orderNo: no, action: 'delete', before: { lines: o.lines, total: o.total, parts: o.parts } });
    },
    [orders, admin, writeOrders, writeHistory]
  );

  const editOrder = useCallback(
    (no: number, lines: OrderLine[], parts: PayPart[]) => {
      const o = orders.find((x) => x.no === no);
      if (!admin || !o || o.deleted || lines.length === 0) return;
      const at = Date.now();
      const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
      const cash = parts.find((p) => p.method === 'cash')?.amount ?? 0;
      const next: Order = {
        ...o,
        lines,
        total,
        parts,
        // покупатель дал столько же наличных, сколько и раньше; сдача пересчитывается
        cashReceived: cash > 0 ? Math.max(o.cashReceived, cash) : 0,
        change: cash > 0 ? Math.max(o.cashReceived, cash) - cash : 0,
        edited: { by: admin.id, at },
        synced: false,
      };
      writeOrders(orders.map((x) => (x.no === no ? next : x)));
      writeHistory({
        at,
        by: admin.id,
        cashier: o.staffId,
        orderNo: no,
        action: 'edit',
        before: { lines: o.lines, total: o.total, parts: o.parts },
        after: { lines, total, parts },
      });
    },
    [orders, admin, writeOrders, writeHistory]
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
      Object.entries(cart).flatMap(([id, qty]) => {
        const item = menu.find((m) => m.id === Number(id));
        return item ? [{ id: item.id, qty, price: item.price, item }] : [];
      }),
    [cart, menu]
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
        lines: cartLines.map(({ id, qty, price, item }) => ({ id, qty, price, name: item.name })),
        total: cartTotal,
        parts,
        cashReceived,
        change: Math.max(0, cashReceived - cashPart),
        synced: false,
        shiftAt: shift?.openedAt,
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
    [orderNo, userId, orderType, cartLines, cartTotal, orders, shift]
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
    menu,
    categories,
    lineName,
    saveDish,
    deleteDish,
    toggleDish,
    saveCategory,
    deleteCategory,
    user,
    login,
    logout,
    shift,
    openShift,
    summary,
    closeShift,
    admin,
    adminLogin,
    adminLogout,
    deleteOrder,
    editOrder,
    history,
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
