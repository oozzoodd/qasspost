// Общее состояние приложения: язык, кассир, смена, текущий заказ и сохранённые заказы.
// Всё важное сразу записывается на устройство, поэтому касса работает и без интернета.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { load, save } from '@/lib/storage';
import { fill, strings, type Lang, type StrKey } from '@/i18n/strings';
import { demoCategories, demoMenu, demoProducts, demoRecipes, staff as demoStaff, venue as demoVenue, type Category, type MenuItem, type Product, type RecipeLine, type Staff } from '@/data/demo';
import { api, ApiError, type ApiVenue, type LoginRes } from '@/lib/api';
import { fetchCatalog, type Catalog } from './catalog';
import { checkPin, fetchDevice, issueOf, staffFromDevice, type AccountIssue, type Session } from './account';
import { BATCH, catOp, dishOp, isCatalogOp, newUid, orderUid, productOp, push, remapper, shiftUid, tempId, type IdMap, type NewOp, type Op, type Rejected, type Used } from './sync';
import { notifyNow, remindCount } from '@/lib/notify';
import { dropPhoto } from '@/lib/photos';
import { applyTheme, type ThemeName } from '@/theme/tokens';

export type PayMethod = 'cash' | 'card' | 'click' | 'payme';
export type PayPart = { method: PayMethod; amount: number };
export type Shift = { openedAt: number; cashStart: number; staffId: number };
// name — название на момент продажи: чек остаётся читаемым, даже если блюдо потом переименуют или удалят
// recipe — техкарта на тот же момент: по ней чек изменяют, даже если рецепт потом поменяли
export type OrderLine = { id: number; qty: number; price: number; name?: Record<Lang, string>; recipe?: RecipeLine[] };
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
  used?: Used[]; // сколько продуктов чек списал на самом деле: столько же вернётся при удалении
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

// Движение по складу: приход, продажа, возврат (удалённый/изменённый чек), пересчёт
export type StockMove = {
  at: number;
  productId: number;
  delta: number; // + пришло, − ушло
  kind: 'in' | 'sale' | 'void' | 'count';
  by: number; // кто
  orderNo?: number;
  note?: string;
  synced?: boolean; // true — уже учтено на сервере; пока нет — прибавляется к остаткам с сервера
  uid?: string; // id в очереди отправки (только на подключённой кассе)
  actual?: number; // пересчёт: сколько насчитали
};
export type StockPeriod = 'day' | 'week' | 'month';
export type StockSettings = { period: StockPeriod; lastCount: number | null; notify: boolean };

const DEFAULT_STOCK: StockSettings = { period: 'week', lastCount: null, notify: true };
const DEMO_ORDER_NO = 148; // в демо нумерация начинается не с единицы, чтобы касса выглядела живой

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// На устройстве храним последние 500 чеков и все чеки текущей смены, сколько бы их ни было:
// по ним считаются выручка и наличные
const ORDERS_MAX = 500;
const keepOrders = (list: Order[], since?: number) => (list.length <= ORDERS_MAX ? list : list.filter((o, i) => i < ORDERS_MAX || (since != null && o.createdAt >= since)));

const mapOf = (used: Used[]) => new Map(used.map((u) => [u.productId, u.amount]));
const listOf = (m: Map<number, number>): Used[] => [...m].filter(([, amount]) => amount > 0).map(([productId, amount]) => ({ productId, amount: round3(amount) }));

// Данные точки, которые касса откладывает при отключении. Подключат ту же точку снова — всё вернётся,
// и неотправленные чеки уйдут на сервер. Подключат другую — чужие данные ей не покажутся.
type Kept = {
  outbox: Op[];
  rejected?: Rejected[];
  menu?: MenuItem[];
  categories?: Category[];
  products?: Product[];
  moves?: StockMove[];
  orders?: Order[];
  history?: HistoryEntry[];
  stock?: StockSettings;
  orderNo?: number;
};
const keptKey = (venueId: number) => `kept:${venueId}`;

const withDemoRecipes = (list: MenuItem[]) =>
  list.map((x) => {
    const demo = demoMenu.find((d) => d.id === x.id);
    return !x.recipe && demoRecipes[x.id] && demo && demo.name.ru === x.name.ru ? { ...x, recipe: demoRecipes[x.id] } : x;
  });
const isAdmin = (s: Staff) => s.role === 'admin' || s.role === 'owner';

// Следующий пересчёт: через выбранный период после прошлого, в 9:00
export function nextCountDate(st: StockSettings): Date | null {
  if (!st.lastCount) return null;
  const d = new Date(st.lastCount);
  if (st.period === 'day') d.setDate(d.getDate() + 1);
  else if (st.period === 'week') d.setDate(d.getDate() + 7);
  else d.setMonth(d.getMonth() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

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

  // Склад
  products: Product[];
  moves: StockMove[];
  stock: StockSettings;
  lowProducts: Product[]; // на минимуме или меньше
  saveProduct: (p: Omit<Product, 'id'> & { id?: number }) => Product;
  deleteProduct: (id: number) => void;
  receive: (productId: number, amount: number, note?: string) => void;
  applyCount: (actual: Record<number, number>) => void;
  setStock: (patch: Partial<StockSettings>) => void;

  // Аккаунт: касса подключена к аккаунту владельца (cloud) или работает в демо-режиме
  mode: 'cloud' | 'demo' | null;
  // Подключённое устройство: касса точки или телефон владельца (только отчёт). null — ещё не выбрали.
  device: 'pos' | 'owner' | null;
  setDevice: (d: 'pos' | 'owner') => void;
  session: Session | null;
  accountIssue: AccountIssue;
  online: boolean | null; // null — ещё не проверяли
  pending: number; // сколько действий ещё не отправлено на сервер
  netLabel: string; // «Онлайн» / «Офлайн» и сколько ждёт отправки
  venueName: string;
  receiptText: { header: string | null; footer: string | null }; // текст сверху и снизу печатного чека
  staff: Staff[];
  connect: (login: string, password: string) => Promise<void>;
  register: (p: { name: string; venueName: string; phone: string; password: string; pin: string }) => Promise<void>;
  startDemo: () => Promise<void>;
  disconnect: () => Promise<void>;
  disconnecting: boolean; // отправляем последние чеки перед отключением
  renameVenue: (name: string) => Promise<void>;
  catalogAt: number | null; // когда меню последний раз обновилось с сервера
  rejected: Rejected[]; // что сервер не принял
  retryRejected: () => void;
  dismissRejected: () => void;
  refreshAccount: () => Promise<void>;

  user: Staff | null;
  login: (staffId: number, pin: string) => Promise<boolean>;
  logout: () => void;

  shift: Shift | null;
  lastCash: number | null; // сколько наличных насчитали при закрытии прошлой смены
  openShift: (cashStart: number) => void;
  summary: ShiftSummary | null;
  closeShift: (cashActual: number) => void;

  // Права админа на время работы с чеками (вход по PIN админа, не сохраняется)
  admin: Staff | null;
  adminLogin: (pin: string) => Promise<Staff | null>;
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
  const [orderNo, setOrderNo] = useState(DEMO_ORDER_NO);
  const [orders, setOrders] = useState<Order[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>(demoMenu);
  const [categories, setCategories] = useState<Category[]>(demoCategories);
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [moves, setMoves] = useState<StockMove[]>([]);
  const [stock, setStockState] = useState<StockSettings>(DEFAULT_STOCK);
  const [adminId, setAdminId] = useState<number | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(false);
  const [device, setDeviceState] = useState<'pos' | 'owner' | null>(null);
  const [cloudStaff, setCloudStaff] = useState<Staff[]>([]);
  const [accountIssue, setAccountIssue] = useState<AccountIssue>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const sessionRef = useRef<Session | null>(null); // свежая сессия для асинхронных запросов
  // Очередь отправки на сервер. Пока в ней есть правки меню или склада,
  // меню с сервера не загружаем поверх, чтобы не потерять их.
  const outboxRef = useRef<Op[]>([]);
  const [pending, setPending] = useState(0);
  const [rejected, setRejected] = useState<Rejected[]>([]);
  const [catalogAt, setCatalogAt] = useState<number | null>(null);
  const [lastCash, setLastCash] = useState<number | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const latest = useRef({ menu, categories, products, moves, orders, history, stock, orderNo, shift, rejected });
  useEffect(() => {
    latest.current = { menu, categories, products, moves, orders, history, stock, orderNo, shift, rejected };
  }, [menu, categories, products, moves, orders, history, stock, orderNo, shift, rejected]);

  // Загружаем сохранённое с устройства при запуске
  useEffect(() => {
    (async () => {
      const [ses, dm, cs, queue, dev] = await Promise.all([
        load<Session | null>('session', null),
        load<boolean | null>('demo', null),
        load<Staff[]>('staff', []),
        load<Op[]>('outbox', []),
        load<'pos' | 'owner' | null>('device', null),
      ]);
      // касса, подключённая до выбора режима, остаётся кассой
      setDeviceState(dev ?? (ses ? 'pos' : null));
      sessionRef.current = ses;
      setSession(ses);
      setCloudStaff(cs);
      outboxRef.current = queue;
      setPending(queue.length);
      setRejected(await load<Rejected[]>('rejected', []));
      setLastCash(await load<number | null>('lastCash', null));
      const [l, th, ob, u, s, n, o, h, m, c, pr, mv, st, seeded] = await Promise.all([
        load<Lang | null>('lang', null),
        load<ThemeName>('theme', 'light'),
        load<boolean>('onboarded', false),
        load<number | null>('user', null),
        load<Shift | null>('shift', null),
        load<number>('orderNo', ses ? 1 : DEMO_ORDER_NO),
        load<Order[]>('orders', []),
        load<HistoryEntry[]>('history', []),
        load<MenuItem[] | null>('menu', null),
        load<Category[] | null>('cats', null),
        load<Product[] | null>('products', null),
        load<StockMove[]>('moves', []),
        load<StockSettings | null>('stock', null),
        load<boolean>('recipesSeeded', false),
      ]);
      if (l) setLangState(l);
      applyTheme(th);
      setThemeState(th);
      setOnboarded(ob || !!l);
      // Касса из прошлых версий (до входа по аккаунту) продолжает работать в демо-режиме
      setDemo(dm ?? (!ses && (ob || !!l)));
      setUserId(u);
      setShift(s);
      setOrderNo(n);
      setOrders(o);
      setHistory(h);
      // Склад впервые: подставляем демо-продукты и техкарты к блюдам стартового меню
      if (pr) setProducts(pr);
      if (seeded) setMenu(m ?? demoMenu);
      else {
        // один раз: техкарты стартового меню сохраняем на устройство
        const seededMenu = withDemoRecipes(m ?? demoMenu);
        setMenu(seededMenu);
        save('menu', seededMenu);
        save('recipesSeeded', true);
      }
      setMoves(mv);
      if (st) setStockState(st);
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
      return fill(dict[key] ?? key, vars);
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

  // ---------- Очередь отправки ----------
  const writeOutbox = useCallback((next: Op[]) => {
    outboxRef.current = next;
    setPending(next.length);
    save('outbox', next);
  }, []);
  const syncRef = useRef<(opts?: { pull?: boolean }) => Promise<void>>(async () => {});
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Действие на подключённой кассе: в очередь и через пару секунд — на сервер
  const enqueue = useCallback(
    (ops: NewOp[]) => {
      if (!sessionRef.current || !ops.length) return;
      writeOutbox([...outboxRef.current, ...ops.map((o) => ({ ...o, uid: o.uid ?? newUid() }) as Op)]);
      if (syncTimer.current) clearTimeout(syncTimer.current);
      syncTimer.current = setTimeout(() => syncRef.current(), 1500);
    },
    [writeOutbox]
  );

  const writeRejected = useCallback((next: Rejected[]) => {
    latest.current.rejected = next;
    setRejected(next);
    save('rejected', next.length ? next : null);
  }, []);
  // Отправить непринятое ещё раз: с новым uid, ведь прежний сервер уже запомнил как отклонённый
  const retryRejected = useCallback(() => {
    const ops = latest.current.rejected.map((r) => ({ ...r.op, uid: newUid() }));
    writeRejected([]);
    enqueue(ops);
  }, [enqueue, writeRejected]);
  const dismissRejected = useCallback(() => writeRejected([]), [writeRejected]);

  // Меню, категории и склад с сервера
  const applyCatalog = useCallback((c: Catalog) => {
    const { menu: old, moves: mv } = latest.current;
    // фото блюд хранятся только на этом телефоне — оставляем их у тех же блюд
    const photos = new Map(old.filter((m) => m.photo).map((m) => [m.id, m.photo!] as const));
    for (const m of old) if (m.photo && !c.menu.some((x) => x.id === m.id)) dropPhoto(m.photo);
    const nextMenu = c.menu.map((m) => (photos.has(m.id) ? { ...m, photo: photos.get(m.id) } : m));
    // к остаткам с сервера прибавляем движения, которые сервер ещё не видел (продажи без интернета и т.п.)
    // (moves — новые сверху, поэтому идём с конца; пересчёт заменяет остаток целиком)
    const pending = new Map<number, { counted?: number; delta: number }>();
    for (let i = mv.length - 1; i >= 0; i--) {
      const m = mv[i];
      if (m.synced || !m.uid) continue;
      if (m.actual != null) pending.set(m.productId, { counted: m.actual, delta: 0 });
      else {
        const x = pending.get(m.productId) ?? { delta: 0 };
        pending.set(m.productId, { ...x, delta: x.delta + m.delta });
      }
    }
    const nextProducts = c.products.map((p) => {
      const x = pending.get(p.id);
      return x ? { ...p, qty: Math.max(0, round3((x.counted ?? p.qty) + x.delta)) } : p;
    });
    setCatalogAt(Date.now());
    setMenu(nextMenu);
    save('menu', nextMenu);
    setCategories(c.categories);
    save('cats', c.categories);
    setProducts(nextProducts);
    save('products', nextProducts);
  }, []);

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
      // новое блюдо на подключённой кассе получает временный id, настоящий даст сервер
      const id = d.id ?? (sessionRef.current ? tempId(menu) : Math.max(0, ...menu.map((m) => m.id)) + 1);
      const item: MenuItem = { ...d, id };
      if (old?.photo && old.photo !== item.photo) dropPhoto(old.photo);
      writeMenu(old ? menu.map((m) => (m.id === item.id ? item : m)) : [...menu, item]);
      enqueue([dishOp(item)]);
      return item;
    },
    [menu, writeMenu, enqueue]
  );
  const deleteDish = useCallback(
    (id: number) => {
      dropPhoto(menu.find((m) => m.id === id)?.photo);
      writeMenu(menu.filter((m) => m.id !== id));
      enqueue([{ type: 'dish.delete', id }]);
      setCart((c) => {
        const next = { ...c };
        delete next[id];
        return next;
      });
    },
    [menu, writeMenu, enqueue]
  );
  const toggleDish = useCallback(
    (id: number) => {
      const next = menu.map((m) => (m.id === id ? { ...m, hidden: !m.hidden } : m));
      writeMenu(next);
      const item = next.find((m) => m.id === id);
      if (item) enqueue([dishOp(item)]);
      setCart((c) => {
        const next = { ...c };
        delete next[id]; // скрытое блюдо убираем и из текущего заказа
        return next;
      });
    },
    [menu, writeMenu, enqueue]
  );
  const saveCategory = useCallback(
    (c: Omit<Category, 'id'> & { id?: string }) => {
      const cat: Category = { ...c, id: c.id ?? `c${Date.now()}` };
      const exists = categories.some((x) => x.id === cat.id);
      writeCats(exists ? categories.map((x) => (x.id === cat.id ? cat : x)) : [...categories, cat]);
      enqueue([catOp(cat)]);
      // цвет категории меняет и цвет её блюд
      if (exists) writeMenu(menu.map((m) => (m.cat === cat.id ? { ...m, tint: cat.tint } : m)));
      return cat;
    },
    [categories, menu, writeCats, writeMenu, enqueue]
  );
  const deleteCategory = useCallback(
    (id: string) => {
      if (menu.some((m) => m.cat === id)) return false;
      writeCats(categories.filter((x) => x.id !== id));
      enqueue([{ type: 'cat.delete', id }]);
      return true;
    },
    [categories, menu, writeCats, enqueue]
  );

  // ---------- Аккаунт ----------
  const mode: Ctx['mode'] = session ? 'cloud' : demo ? 'demo' : null;
  const staffList = session ? cloudStaff : demoStaff;
  const venueName = session ? session.venue.name : demoVenue.name;
  const receiptText = useMemo(
    () => (session ? { header: session.venue.receipt_header ?? null, footer: session.venue.receipt_footer ?? null } : { header: demoVenue.address[lang], footer: null }),
    [session, lang]
  );

  const writeSession = useCallback((s: Session | null) => {
    sessionRef.current = s;
    setSession(s);
    save('session', s);
  }, []);

  // Свежие данные с сервера: точка, сотрудники, состояние подписки. Раз в сутки продлеваем вход.
  const refreshAccount = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    try {
      const d = await fetchDevice(s.token);
      let token = s.token;
      let refreshedAt = s.refreshedAt;
      if (Date.now() - s.refreshedAt > 24 * 3600 * 1000) {
        token = (await api<{ token: string }>('/auth/refresh', { method: 'POST', token: s.token })).token;
        refreshedAt = Date.now();
      }
      if (sessionRef.current?.token !== s.token) return; // пока ждали ответа, кассу отключили
      writeSession({ token, account: d.account, venue: d.venue, refreshedAt });
      const list = staffFromDevice(d);
      setCloudStaff(list);
      save('staff', list);
      setAccountIssue(null);
      setOnline(true);
    } catch (e) {
      if (e instanceof ApiError && e.offline) return setOnline(false);
      setOnline(true);
      const issue = issueOf(e);
      if (issue) setAccountIssue(issue);
      return;
    }
    // отправляем накопленное и забираем свежее меню и склад
    await syncRef.current({ pull: true });
  }, [writeSession]);

  useEffect(() => {
    if (hydrated && session) refreshAccount();
    // только при запуске и после подключения кассы
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, session?.venue.id]);

  // Сервер принял действия: убираем их из очереди, отмечаем движения и чеки отправленными,
  // временные id новых блюд, категорий и продуктов меняем на настоящие
  const afterPush = useCallback((acked: Op[], ids: IdMap, refused: Set<string>) => {
    const done = new Set(acked.map((o) => o.uid));
    const rest = outboxRef.current.filter((o) => !done.has(o.uid));
    writeOutbox(rest);

    const movesDone = new Set(acked.filter((o) => o.type === 'move' || o.type === 'count').map((o) => o.uid));
    const orderOf = (o: Op) => (o.type === 'order' || o.type === 'order.cancel' || o.type === 'order.edit' ? [o.order] : []);
    const ordersDone = new Set(acked.flatMap(orderOf));
    // чек, который сервер не принял, отправленным не считается
    const ordersLeft = new Set([...rest, ...acked.filter((o) => refused.has(o.uid))].flatMap(orderOf));
    const rm = remapper(ids);

    setMoves((old) => {
      if (!movesDone.size && rm.empty) return old;
      const next = old.map((m) => ({ ...m, productId: rm.product(m.productId), ...(m.uid && movesDone.has(m.uid) ? { synced: true } : null) }));
      save('moves', next);
      return next;
    });
    setOrders((old) => {
      if (!ordersDone.size && rm.empty) return old;
      const next = old.map((o) => {
        const u = orderUid(o);
        const synced = ordersDone.has(u) && !ordersLeft.has(u) ? true : o.synced;
        if (rm.empty) return { ...o, synced };
        const prod = <T extends { productId: number }>(x: T) => ({ ...x, productId: rm.product(x.productId) });
        return {
          ...o,
          synced,
          lines: o.lines.map((l) => ({ ...l, id: rm.dish(l.id), ...(l.recipe ? { recipe: l.recipe.map(prod) } : null) })),
          ...(o.used ? { used: o.used.map(prod) } : null),
        };
      });
      save('orders', next);
      return next;
    });
    if (rm.empty) return;
    setMenu((old) => {
      const next = rm.menu(old);
      save('menu', next);
      return next;
    });
    setCategories((old) => {
      const next = rm.categories(old);
      save('cats', next);
      return next;
    });
    setProducts((old) => {
      const next = rm.products(old);
      save('products', next);
      return next;
    });
    setCart((old) => Object.fromEntries(Object.entries(old).map(([id, q]) => [rm.dish(Number(id)), q])));
  }, [writeOutbox]);

  // Отправка очереди пачками и, если нужно, загрузка свежего меню и склада.
  // Одновременно идёт только одна отправка: так остатки с сервера не смешаются с ещё не учтёнными движениями.
  const syncing = useRef<Promise<void> | null>(null);
  const rerun = useRef<{ pull: boolean } | null>(null);
  const lastPull = useRef(0);
  const syncNow = useCallback(
    (opts: { pull?: boolean } = {}): Promise<void> => {
      if (syncing.current) {
        rerun.current = { pull: !!opts.pull || !!rerun.current?.pull };
        return syncing.current;
      }
      const run = async (pull: boolean) => {
        const s = sessionRef.current;
        if (!s) return;
        const same = () => sessionRef.current?.venue.id === s.venue.id;
        let sentCatalog = false;
        try {
          while (outboxRef.current.length) {
            const batch = outboxRef.current.slice(0, BATCH);
            const r = await push(sessionRef.current?.token ?? s.token, batch);
            if (!same()) return;
            setOnline(true);
            const ok = new Set(r.results.map((x) => x.uid));
            const acked = batch.filter((o) => ok.has(o.uid));
            const errors = new Map(r.results.filter((x) => !x.ok).map((x) => [x.uid, x.error ?? '']));
            if (errors.size) {
              const bad = acked.filter((o) => errors.has(o.uid)).map((op) => ({ op, error: errors.get(op.uid)!, at: Date.now() }));
              writeRejected([...bad, ...latest.current.rejected].slice(0, 200));
            }
            if (acked.some(isCatalogOp)) sentCatalog = true;
            afterPush(acked, r.ids, new Set(errors.keys()));
            if (r.stopped || !acked.length) break;
          }
          if (outboxRef.current.some(isCatalogOp)) return; // правки ещё не ушли — меню поверх не грузим
          if (pull || sentCatalog || Date.now() - lastPull.current > 5 * 60 * 1000) {
            const c = await fetchCatalog(sessionRef.current?.token ?? s.token);
            if (!same() || outboxRef.current.some(isCatalogOp)) return;
            applyCatalog(c);
            lastPull.current = Date.now();
          }
        } catch (e) {
          if (e instanceof ApiError && e.offline) return setOnline(false);
          const issue = issueOf(e);
          if (issue) setAccountIssue(issue);
          else console.warn('Отправка на сервер не удалась', e);
        }
      };
      const p = (async () => {
        let pull = !!opts.pull;
        for (;;) {
          await run(pull);
          if (!rerun.current) break;
          pull = rerun.current.pull;
          rerun.current = null;
        }
      })().finally(() => {
        syncing.current = null;
      });
      syncing.current = p;
      return p;
    },
    [afterPush, applyCatalog, writeRejected]
  );
  useEffect(() => {
    syncRef.current = syncNow;
  }, [syncNow]);
  // Раз в минуту пробуем отправить то, что накопилось без интернета
  useEffect(() => {
    if (!hydrated || !session) return;
    const timer = setInterval(() => syncRef.current(), 60 * 1000);
    return () => clearInterval(timer);
  }, [hydrated, session]);

  // Поставить на кассу набор данных целиком: точки (при подключении) или демо
  const putData = useCallback((d: Required<Omit<Kept, 'outbox' | 'rejected'>>) => {
    latest.current = { ...latest.current, ...d, shift: null };
    setMenu(d.menu);
    save('menu', d.menu);
    setCategories(d.categories);
    save('cats', d.categories);
    setProducts(d.products);
    save('products', d.products);
    setMoves(d.moves);
    save('moves', d.moves);
    setOrders(d.orders);
    save('orders', d.orders);
    setHistory(d.history);
    save('history', d.history);
    setStockState(d.stock);
    save('stock', d.stock);
    setOrderNo(d.orderNo);
    save('orderNo', d.orderNo);
    setShift(null);
    save('shift', null);
    setLastCash(null);
    save('lastCash', null);
    setCart({});
    setCatalogAt(null);
  }, []);
  const putDemo = useCallback(
    () => putData({ menu: withDemoRecipes(demoMenu), categories: demoCategories, products: demoProducts, moves: [], orders: [], history: [], stock: DEFAULT_STOCK, orderNo: DEMO_ORDER_NO }),
    [putData]
  );

  // Отложить данные точки на этом устройстве. full = false — только неотправленную очередь.
  const keepVenue = useCallback(
    async (venueId: number, full: boolean) => {
      const old = await load<Kept | null>(keptKey(venueId), null);
      const outbox = [...(old?.outbox ?? []), ...outboxRef.current];
      if (full) {
        const { menu, categories, products, moves, orders, history, stock, orderNo, rejected } = latest.current;
        await save(keptKey(venueId), { outbox, rejected, menu, categories, products, moves, orders, history, stock, orderNo } satisfies Kept);
      } else if (outboxRef.current.length) await save(keptKey(venueId), { ...old, outbox });
      writeOutbox([]);
      writeRejected([]);
    },
    [writeOutbox, writeRejected]
  );

  // Касса подключается к аккаунту: демо-чеки, смена и движения склада не должны попасть в отчёты владельца
  const link = useCallback(
    async (token: string) => {
      const d = await fetchDevice(token);
      const prev = sessionRef.current;
      const same = prev?.venue.id === d.venue.id; // та же точка, просто вошли заново
      if (!same) {
        // данные прежней точки откладываем, а не удаляем: в них могут быть неотправленные чеки
        const venueId = prev?.venue.id ?? (await load<number | null>('dataOf', null));
        const open = latest.current.shift;
        if (prev && open) enqueue([{ type: 'shift.close', shift: shiftUid(open.openedAt), at: Date.now(), cashActual: null }]);
        if (venueId != null) await keepVenue(venueId, !!prev);
        else for (const m of latest.current.menu) dropPhoto(m.photo); // фото, добавленные в демо
        const kept = await load<Kept | null>(keptKey(d.venue.id), null);
        writeOutbox(kept?.outbox ?? []);
        writeRejected(kept?.rejected ?? []);
        putData({
          menu: kept?.menu ?? [],
          categories: kept?.categories ?? [],
          products: kept?.products ?? [],
          moves: kept?.moves ?? [],
          orders: kept?.orders ?? [],
          history: kept?.history ?? [],
          stock: kept?.stock ?? DEFAULT_STOCK,
          // продолжаем нумерацию точки: у новой — с единицы, после переустановки — с последнего чека
          orderNo: Math.max(kept?.orderNo ?? 1, (d.lastOrderNo ?? 0) + 1),
        });
        save(keptKey(d.venue.id), null);
        lastPull.current = 0;
      }
      const list = staffFromDevice(d);
      setCloudStaff(list);
      save('staff', list);
      writeSession({ token, account: d.account, venue: d.venue, refreshedAt: Date.now() });
      save('dataOf', d.venue.id);
      setDemo(false);
      save('demo', false);
      setAccountIssue(null);
      setOnline(true);
      setUserId(null);
      save('user', null);
      setAdminId(null);
      setCart({});
      save('staffToken', null);
      // неотправленное уходит на сервер, потом подтягиваем свежее меню; связь плохая — касса не ждёт
      const synced = syncRef.current({ pull: true });
      if (!same) await Promise.race([synced, wait(15000)]);
    },
    [writeSession, writeOutbox, writeRejected, keepVenue, putData, enqueue]
  );

  const connect = useCallback(
    async (loginValue: string, password: string) => {
      const r = await api<LoginRes>('/auth/login', { method: 'POST', body: { login: loginValue, password } });
      await link(r.token);
    },
    [link]
  );
  const register = useCallback(
    async (p: { name: string; venueName: string; phone: string; password: string; pin: string }) => {
      const r = await api<{ token: string }>('/auth/register', { method: 'POST', body: p });
      await link(r.token);
    },
    [link]
  );
  const setDevice = useCallback((d: 'pos' | 'owner') => {
    setDeviceState(d);
    save('device', d);
  }, []);
  const startDemo = useCallback(async () => {
    // на устройстве остались данные отключённой точки (из прошлых версий) — в демо им не место
    const venueId = await load<number | null>('dataOf', null);
    if (venueId != null) {
      await keepVenue(venueId, true);
      save('dataOf', null);
      putDemo();
    }
    setDemo(true);
    save('demo', true);
  }, [keepVenue, putDemo]);
  // Отключить кассу от аккаунта (например, отдать телефон другой точке).
  // Смена закрывается и на сервере, последние чеки отправляются, а что не успело уйти — ждёт этой же точки.
  const disconnect = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    setDisconnecting(true);
    try {
      const open = latest.current.shift;
      if (open) enqueue([{ type: 'shift.close', shift: shiftUid(open.openedAt), at: Date.now(), cashActual: null }]);
      if (outboxRef.current.length) await Promise.race([syncRef.current(), wait(8000)]);
      await wait(50); // последние ответы сервера успевают попасть в данные
      writeSession(null);
      await keepVenue(s.venue.id, true);
      save('dataOf', null);
      putDemo();
      setDeviceState(null);
      save('device', null);
      setCloudStaff([]);
      save('staff', null);
      setDemo(false);
      save('demo', false);
      setUserId(null);
      save('user', null);
      setAdminId(null);
      save('staffToken', null);
      setAccountIssue(null);
    } finally {
      setDisconnecting(false);
    }
  }, [writeSession, enqueue, keepVenue, putDemo]);

  const renameVenue = useCallback(
    async (venue: string) => {
      const s = sessionRef.current;
      if (!s) return;
      const r = await api<{ venue: ApiVenue }>('/auth/venue', { method: 'PUT', token: s.token, body: { name: venue } });
      const cur = sessionRef.current;
      if (cur?.venue.id === r.venue.id) writeSession({ ...cur, venue: { ...cur.venue, ...r.venue } });
    },
    [writeSession]
  );

  const user = useMemo(() => staffList.find((s) => s.id === userId) ?? null, [staffList, userId]);
  const login = useCallback(
    async (staffId: number, pin: string) => {
      const s = staffList.find((x) => x.id === staffId);
      if (!s) return false;
      const r = await checkPin(pin, { staffId: s.id }, [s], sessionRef.current);
      if (r.serverSaysNo) refreshAccount(); // PIN могли поменять в веб-версии — обновим список
      if (!r.staff) return false;
      setUserId(s.id);
      save('user', s.id);
      // токен сотрудника пригодится для отправки его чеков на сервер
      save('staffToken', r.token ? { staffId: s.id, token: r.token } : null);
      return true;
    },
    [staffList, refreshAccount]
  );
  const logout = useCallback(() => {
    setUserId(null);
    setAdminId(null);
    save('user', null);
    save('staffToken', null);
  }, []);

  // Если на смене сам админ или владелец — права у него уже есть. Иначе нужен PIN админа.
  const admin = useMemo(() => {
    if (user && isAdmin(user)) return user;
    return staffList.find((s) => s.id === adminId && isAdmin(s)) ?? null;
  }, [user, adminId, staffList]);
  // PIN админа: с интернетом проверяет сервер (быстро), без интернета — само устройство
  const adminLogin = useCallback(
    async (pin: string) => {
      const r = await checkPin(pin, { admin: true }, staffList.filter(isAdmin), sessionRef.current);
      if (r.serverSaysNo) refreshAccount();
      if (r.staff) setAdminId(r.staff.id);
      return r.staff;
    },
    [staffList, refreshAccount]
  );
  const adminLogout = useCallback(() => setAdminId(null), []);
  // Права админа не остаются на кассе, если приложение надолго свернули (фото с камеры — это быстро)
  useEffect(() => {
    let left = 0;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') left = Date.now();
      else if (st === 'active' && left && Date.now() - left > 5 * 60 * 1000) setAdminId(null);
    });
    return () => sub.remove();
  }, []);

  const openShift = useCallback(
    (cashStart: number) => {
      const s = { openedAt: Date.now(), cashStart, staffId: userId ?? 0 };
      setShift(s);
      save('shift', s);
      enqueue([{ type: 'shift.open', shift: shiftUid(s.openedAt), at: s.openedAt, staffId: s.staffId, cashStart }]);
    },
    [userId, enqueue]
  );

  // ---------- Склад ----------
  const writeProducts = useCallback((next: Product[]) => {
    setProducts(next);
    save('products', next);
  }, []);
  const lowProducts = useMemo(() => products.filter((p) => p.qty <= p.min), [products]);

  // Сколько продуктов уходит на эти строки заказа (по техкартам блюд)
  const consumption = useCallback(
    (lines: OrderLine[]) => {
      const need = new Map<number, number>();
      for (const l of lines) {
        const recipe = l.recipe ?? menu.find((m) => m.id === l.id)?.recipe;
        for (const r of recipe ?? []) need.set(r.productId, (need.get(r.productId) ?? 0) + r.amount * l.qty);
      }
      return need;
    },
    [menu]
  );

  // Что станет с остатками: меньше нуля на складе быть не может, поэтому списаться может меньше, чем просили.
  // done — на сколько остаток изменится на самом деле.
  const planDeltas = useCallback(
    (deltas: Map<number, number>) => {
      const done = new Map<number, number>();
      const next = products.map((p) => {
        const d = deltas.get(p.id);
        if (!d) return p;
        const qty = Math.max(0, round3(p.qty + d));
        const delta = round3(qty - p.qty);
        if (delta === 0) return p;
        done.set(p.id, delta);
        return { ...p, qty };
      });
      return { next, done };
    },
    [products]
  );

  // Записать остатки и движения и предупредить, если продукт дошёл до минимума.
  // counted — пересчёт: на сервер уходит не разница, а сколько насчитали.
  const commitDeltas = useCallback(
    ({ next, done }: { next: Product[]; done: Map<number, number> }, kind: StockMove['kind'], extra?: { orderNo?: number; note?: string }, counted?: Map<number, number>) => {
      const at = Date.now();
      const by = userId ?? 0;
      const cloud = !!sessionRef.current;
      const newMoves: StockMove[] = [];
      const ops: NewOp[] = [];
      for (const [productId, delta] of done) {
        const actual = counted?.get(productId);
        const uid = cloud ? newUid() : undefined;
        newMoves.push({ at, productId, delta, kind, by, ...extra, ...(uid ? { uid } : null), ...(actual != null ? { actual } : null) });
        if (actual == null) ops.push({ type: 'move', uid, productId, delta, kind, at, by, ...(extra?.note ? { note: extra.note } : null) });
        else ops.push({ type: 'count', uid, productId, actual, at, by });
      }
      // «совпадает» тоже отправляем: сервер запомнит, что продукт пересчитан
      if (counted) for (const [productId, actual] of counted) if (!done.has(productId)) ops.push({ type: 'count', productId, actual, at, by });
      if (newMoves.length) {
        writeProducts(next);
        setMoves((old) => {
          const all = [...newMoves, ...old].filter((m, i) => i < 2000 || (m.uid && !m.synced));
          save('moves', all);
          return all;
        });
      }
      enqueue(ops);
      const crossed = next.filter((p) => {
        const was = products.find((x) => x.id === p.id);
        return was && was.qty > was.min && p.qty <= p.min;
      });
      if (crossed.length && stock.notify) {
        const names = crossed.map((p) => p.name[lang] || p.name.ru).join(', ');
        notifyNow(strings[lang]['st.notifyTitle'], strings[lang]['st.notifyBody'].replace('{names}', names));
      }
    },
    [products, userId, writeProducts, stock.notify, lang, enqueue]
  );
  const applyDeltas = useCallback(
    (deltas: Map<number, number>, kind: StockMove['kind'], extra?: { orderNo?: number; note?: string }) => commitDeltas(planDeltas(deltas), kind, extra),
    [planDeltas, commitDeltas]
  );

  const saveProduct = useCallback(
    (p: Omit<Product, 'id'> & { id?: number }) => {
      const old = p.id != null ? products.find((x) => x.id === p.id) : undefined;
      const id = p.id ?? (sessionRef.current ? tempId(products) : Math.max(0, ...products.map((x) => x.id)) + 1);
      const prod: Product = { ...p, qty: round3(p.qty), min: round3(p.min), id };
      writeProducts(old ? products.map((x) => (x.id === prod.id ? prod : x)) : [...products, prod]);
      enqueue([productOp(prod)]);
      return prod;
    },
    [products, writeProducts, enqueue]
  );
  const deleteProduct = useCallback(
    (id: number) => {
      writeProducts(products.filter((x) => x.id !== id));
      // убираем продукт и из техкарт (на сервере техкарты с ним удалятся сами)
      writeMenu(menu.map((m) => (m.recipe?.some((r) => r.productId === id) ? { ...m, recipe: m.recipe.filter((r) => r.productId !== id) } : m)));
      enqueue([{ type: 'product.delete', id }]);
    },
    [products, menu, writeProducts, writeMenu, enqueue]
  );
  const receive = useCallback(
    (productId: number, amount: number, note?: string) => {
      if (amount <= 0) return;
      applyDeltas(new Map([[productId, amount]]), 'in', note ? { note } : undefined);
    },
    [applyDeltas]
  );
  const setStock = useCallback((patch: Partial<StockSettings>) => {
    setStockState((old) => {
      const next = { ...old, ...patch };
      save('stock', next);
      return next;
    });
  }, []);
  const applyCount = useCallback(
    (actual: Record<number, number>) => {
      const deltas = new Map<number, number>();
      const counted = new Map<number, number>();
      for (const p of products) {
        const a = actual[p.id];
        if (a == null) continue;
        counted.set(p.id, round3(Math.max(0, a)));
        deltas.set(p.id, a - p.qty);
      }
      commitDeltas(planDeltas(deltas), 'count', undefined, counted);
      setStock({ lastCount: Date.now() });
    },
    [products, planDeltas, commitDeltas, setStock]
  );

  // Напоминание о следующем пересчёте
  useEffect(() => {
    if (!hydrated) return;
    const at = nextCountDate(stock);
    remindCount(stock.notify ? at : null, strings[lang]['st.remindTitle'], strings[lang]['st.remindBody']);
  }, [hydrated, stock, lang]);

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
      setLastCash(cashActual);
      save('lastCash', cashActual);
      setAdminId(null);
      setCart({});
      enqueue([{ type: 'shift.close', shift: shiftUid(shift.openedAt), at: closed.closedAt, cashActual }]);
    },
    [shift, summary, enqueue]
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

  // Строки чека для сервера: stock — списывался ли склад (по этому флагу отмена в веб-кассе вернёт продукты)
  const saleLines = useCallback(
    (lines: OrderLine[]) => lines.map((l) => ({ id: l.id, qty: l.qty, price: l.price, ...(l.name ? { name: l.name } : null), stock: !!(l.recipe ?? menu.find((m) => m.id === l.id)?.recipe)?.length })),
    [menu]
  );

  const deleteOrder = useCallback(
    (no: number) => {
      const o = orders.find((x) => x.no === no);
      if (!admin || !o || o.deleted) return;
      const at = Date.now();
      writeOrders(orders.map((x) => (x.no === no ? { ...x, deleted: { by: admin.id, at }, synced: false } : x)));
      writeHistory({ at, by: admin.id, cashier: o.staffId, orderNo: no, action: 'delete', before: { lines: o.lines, total: o.total, parts: o.parts } });
      enqueue([{ type: 'order.cancel', order: orderUid(o), by: admin.id, at }]);
      // на склад возвращается ровно то, что чек списал (в старых чеках этого нет — считаем по техкартам)
      applyDeltas(o.used ? mapOf(o.used) : consumption(o.lines), 'void', { orderNo: no });
    },
    [orders, admin, writeOrders, writeHistory, consumption, applyDeltas, enqueue]
  );

  const editOrder = useCallback(
    (no: number, lines: OrderLine[], parts: PayPart[]) => {
      const o = orders.find((x) => x.no === no);
      if (!admin || !o || o.deleted || lines.length === 0) return;
      const at = Date.now();
      const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
      const cash = parts.find((p) => p.method === 'cash')?.amount ?? 0;
      // Продукты: стало меньше блюд — возвращаем, но не больше, чем чек списал; стало больше — списываем
      const was = consumption(o.lines);
      const now = consumption(lines);
      const used = o.used ? mapOf(o.used) : new Map(was);
      const diff = new Map<number, number>();
      for (const id of new Set([...was.keys(), ...now.keys()])) {
        const a = was.get(id) ?? 0;
        const b = now.get(id) ?? 0;
        const d = b < a ? Math.max(0, (used.get(id) ?? 0) - b) : a - b;
        if (Math.abs(d) > 1e-9) diff.set(id, d);
      }
      const plan = planDeltas(diff);
      for (const [id, d] of plan.done) used.set(id, round3((used.get(id) ?? 0) - d));
      const next: Order = {
        ...o,
        lines,
        total,
        parts,
        // покупатель дал столько же наличных, сколько и раньше; сдача пересчитывается
        cashReceived: cash > 0 ? Math.max(o.cashReceived, cash) : 0,
        change: cash > 0 ? Math.max(o.cashReceived, cash) - cash : 0,
        edited: { by: admin.id, at },
        used: listOf(used),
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
      enqueue([{ type: 'order.edit', order: orderUid(o), by: admin.id, at, lines: saleLines(lines), total, parts, cashReceived: next.cashReceived, used: next.used! }]);
      commitDeltas(plan, 'void', { orderNo: no });
    },
    [orders, admin, writeOrders, writeHistory, consumption, planDeltas, commitDeltas, enqueue, saleLines]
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
        lines: cartLines.map(({ id, qty, price, item }) => ({ id, qty, price, name: item.name, ...(item.recipe?.length ? { recipe: item.recipe } : null) })),
        total: cartTotal,
        parts,
        cashReceived,
        change: Math.max(0, cashReceived - cashPart),
        synced: false,
        shiftAt: shift?.openedAt,
      };
      // списываем продукты по техкартам
      const plan = planDeltas(new Map([...consumption(order.lines)].map(([id, a]) => [id, -a] as [number, number])));
      order.used = listOf(new Map([...plan.done].map(([id, d]) => [id, -d] as [number, number])));
      enqueue([
        {
          type: 'order',
          order: orderUid(order),
          shift: shiftUid(order.shiftAt ?? order.createdAt),
          shiftAt: order.shiftAt ?? order.createdAt,
          no: order.no,
          at: order.createdAt,
          staffId: order.staffId,
          lines: saleLines(order.lines),
          total: order.total,
          parts,
          cashReceived,
          orderType: order.type,
          used: order.used,
        },
      ]);
      commitDeltas(plan, 'sale', { orderNo: order.no });
      const nextOrders = keepOrders([order, ...orders], shift?.openedAt);
      setOrders(nextOrders);
      save('orders', nextOrders);
      setOrderNo(orderNo + 1);
      save('orderNo', orderNo + 1);
      setCart({});
      setOrderType('takeaway');
      return order;
    },
    [orderNo, userId, orderType, cartLines, cartTotal, orders, shift, consumption, planDeltas, commitDeltas, enqueue, saleLines]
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
    products,
    moves,
    stock,
    lowProducts,
    saveProduct,
    deleteProduct,
    receive,
    applyCount,
    setStock,
    mode,
    device,
    setDevice,
    session,
    accountIssue,
    online,
    pending,
    netLabel: t(online === false ? 'offline' : 'online') + (pending ? ` · ↑${pending}` : ''),
    venueName,
    receiptText,
    staff: staffList,
    connect,
    register,
    startDemo,
    disconnect,
    disconnecting,
    renameVenue,
    catalogAt,
    rejected,
    retryRejected,
    dismissRejected,
    refreshAccount,
    user,
    login,
    logout,
    shift,
    lastCash,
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
