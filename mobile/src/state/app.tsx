// Общее состояние приложения: язык, кассир, смена, текущий заказ и сохранённые заказы.
// Всё важное сразу записывается на устройство, поэтому касса работает и без интернета.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { load, save } from '@/lib/storage';
import { strings, type Lang, type StrKey } from '@/i18n/strings';
import { demoCategories, demoMenu, demoProducts, demoRecipes, staff as demoStaff, venue as demoVenue, type Category, type MenuItem, type Product, type Staff } from '@/data/demo';
import { api, ApiError, type LoginRes } from '@/lib/api';
import { fetchCatalog, type Catalog } from './catalog';
import { checkPin, fetchDevice, issueOf, pinMatchesLocal, staffFromDevice, whoseServerPin, type AccountIssue, type Session } from './account';
import { BATCH, catOp, dishOp, isCatalogOp, newUid, orderUid, productOp, push, remapper, shiftUid, tempId, type IdMap, type NewOp, type Op } from './sync';
import { notifyNow, remindCount } from '@/lib/notify';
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
};
export type StockPeriod = 'day' | 'week' | 'month';
export type StockSettings = { period: StockPeriod; lastCount: number | null; notify: boolean };

const round3 = (n: number) => Math.round(n * 1000) / 1000;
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
  staff: Staff[];
  connect: (login: string, password: string) => Promise<void>;
  register: (p: { name: string; venueName: string; phone: string; password: string; pin: string }) => Promise<void>;
  startDemo: () => void;
  disconnect: () => void;
  refreshAccount: () => Promise<void>;

  user: Staff | null;
  login: (staffId: number, pin: string) => Promise<boolean>;
  logout: () => void;

  shift: Shift | null;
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
  const [orderNo, setOrderNo] = useState(148);
  const [orders, setOrders] = useState<Order[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>(demoMenu);
  const [categories, setCategories] = useState<Category[]>(demoCategories);
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [moves, setMoves] = useState<StockMove[]>([]);
  const [stock, setStockState] = useState<StockSettings>({ period: 'week', lastCount: null, notify: true });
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
  const latest = useRef<{ menu: MenuItem[]; moves: StockMove[] }>({ menu: demoMenu, moves: [] });
  useEffect(() => {
    latest.current = { menu, moves };
  }, [menu, moves]);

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
      const [l, th, ob, u, s, n, o, h, m, c, pr, mv, st, seeded] = await Promise.all([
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
      const withRecipes = (list: MenuItem[]) =>
        list.map((x) => {
          const demo = demoMenu.find((d) => d.id === x.id);
          return !x.recipe && demoRecipes[x.id] && demo && demo.name.ru === x.name.ru ? { ...x, recipe: demoRecipes[x.id] } : x;
        });
      if (pr) setProducts(pr);
      if (seeded) setMenu(m ?? demoMenu);
      else {
        // один раз: техкарты стартового меню сохраняем на устройство
        const seededMenu = withRecipes(m ?? demoMenu);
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

  // Меню, категории и склад с сервера. fresh — другая точка: фото и движения старой не переносим.
  const applyCatalog = useCallback((c: Catalog, fresh: boolean) => {
    const { menu: old, moves: mv } = latest.current;
    // фото блюд хранятся только на этом телефоне — оставляем их у тех же блюд
    const photos = new Map(fresh ? [] : old.filter((m) => m.photo).map((m) => [m.id, m.photo!] as const));
    for (const m of old) if (m.photo && (fresh || !c.menu.some((x) => x.id === m.id))) dropPhoto(m.photo);
    const nextMenu = c.menu.map((m) => (photos.has(m.id) ? { ...m, photo: photos.get(m.id) } : m));
    // к остаткам с сервера прибавляем движения, которые сервер ещё не видел (продажи без интернета и т.п.)
    const pending = new Map<number, number>();
    if (!fresh) for (const m of mv) if (!m.synced) pending.set(m.productId, (pending.get(m.productId) ?? 0) + m.delta);
    const nextProducts = c.products.map((p) => (pending.has(p.id) ? { ...p, qty: Math.max(0, Math.round((p.qty + pending.get(p.id)!) * 1000) / 1000) } : p));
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
  const afterPush = useCallback((acked: Op[], ids: IdMap) => {
    const done = new Set(acked.map((o) => o.uid));
    const rest = outboxRef.current.filter((o) => !done.has(o.uid));
    writeOutbox(rest);

    const movesDone = new Set(acked.filter((o) => o.type === 'move').map((o) => o.uid));
    const orderOf = (o: Op) => (o.type === 'order' || o.type === 'order.cancel' || o.type === 'order.edit' ? [o.order] : []);
    const ordersDone = new Set(acked.flatMap(orderOf));
    const ordersLeft = new Set(rest.flatMap(orderOf));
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
        return { ...o, synced, lines: rm.empty ? o.lines : o.lines.map((l) => ({ ...l, id: rm.dish(l.id) })) };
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
            for (const x of r.results) if (!x.ok) console.warn(`Сервер отклонил действие ${x.uid}: ${x.error}`);
            const acked = batch.filter((o) => ok.has(o.uid));
            if (acked.some(isCatalogOp)) sentCatalog = true;
            afterPush(acked, r.ids);
            if (r.stopped || !acked.length) break;
          }
          if (outboxRef.current.some(isCatalogOp)) return; // правки ещё не ушли — меню поверх не грузим
          if (pull || sentCatalog || Date.now() - lastPull.current > 5 * 60 * 1000) {
            const c = await fetchCatalog(sessionRef.current?.token ?? s.token);
            if (!same() || outboxRef.current.some(isCatalogOp)) return;
            applyCatalog(c, false);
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
    [afterPush, applyCatalog]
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

  // Касса подключается к аккаунту: демо-чеки, смена и движения склада не должны попасть в отчёты владельца
  const link = useCallback(
    async (token: string) => {
      const d = await fetchDevice(token);
      const list = staffFromDevice(d);
      setCloudStaff(list);
      save('staff', list);
      writeSession({ token, account: d.account, venue: d.venue, refreshedAt: Date.now() });
      setDemo(false);
      save('demo', false);
      setAccountIssue(null);
      setOnline(true);
      setUserId(null);
      save('user', null);
      setAdminId(null);
      setCart({});
      save('staffToken', null);
      // та же точка (вошли заново) — смена, неотправленные чеки и правки меню остаются на месте
      const prev = await load<number | null>('dataOf', null);
      save('dataOf', d.venue.id);
      const same = prev === d.venue.id;
      if (same) {
        // неотправленное уходит на сервер, потом подтягиваем свежее меню
        syncRef.current({ pull: true });
        return;
      }
      // другая точка: очередь старой точки сюда не относится
      writeOutbox([]);
      try {
        applyCatalog(await fetchCatalog(token), true);
      } catch {
        // меню подтянется при следующем запуске
      }
      setShift(null);
      save('shift', null);
      setOrders([]);
      save('orders', []);
      setHistory([]);
      save('history', []);
      setMoves([]);
      save('moves', []);
    },
    [writeSession, applyCatalog, writeOutbox]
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
  const startDemo = useCallback(() => {
    setDemo(true);
    save('demo', true);
  }, []);
  // Отключить кассу от аккаунта (например, отдать телефон другой точке)
  const disconnect = useCallback(() => {
    writeSession(null);
    setDeviceState(null);
    save('device', null);
    setCloudStaff([]);
    save('staff', null);
    setDemo(false);
    save('demo', false);
    setUserId(null);
    save('user', null);
    setAdminId(null);
    setShift(null);
    save('shift', null);
    setCart({});
    save('staffToken', null);
    setAccountIssue(null);
  }, [writeSession]);

  const user = useMemo(() => staffList.find((s) => s.id === userId) ?? null, [staffList, userId]);
  const login = useCallback(
    async (staffId: number, pin: string) => {
      const s = staffList.find((x) => x.id === staffId);
      if (!s) return false;
      const r = await checkPin(s, pin, sessionRef.current);
      if (r.serverSaysNo) refreshAccount(); // PIN могли поменять в веб-версии — обновим список
      if (!r.ok) return false;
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
      const ses = sessionRef.current;
      const serverId = ses ? await whoseServerPin(pin, ses) : undefined;
      if (serverId !== undefined) {
        const s = staffList.find((x) => x.id === serverId && isAdmin(x)) ?? null;
        if (s) setAdminId(s.id);
        return s;
      }
      for (const s of staffList.filter(isAdmin)) {
        if (await pinMatchesLocal(s, pin)) {
          setAdminId(s.id);
          return s;
        }
      }
      return null;
    },
    [staffList]
  );
  const adminLogout = useCallback(() => setAdminId(null), []);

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
        const item = menu.find((m) => m.id === l.id);
        for (const r of item?.recipe ?? []) need.set(r.productId, (need.get(r.productId) ?? 0) + r.amount * l.qty);
      }
      return need;
    },
    [menu]
  );

  // Изменить остатки, записать движения и предупредить, если продукт дошёл до минимума
  const applyDeltas = useCallback(
    (deltas: Map<number, number>, kind: StockMove['kind'], extra?: { orderNo?: number; note?: string }) => {
      if (deltas.size === 0) return;
      const at = Date.now();
      const by = userId ?? 0;
      const newMoves: StockMove[] = [];
      const crossed: Product[] = [];
      const next = products.map((p) => {
        const d = deltas.get(p.id);
        if (!d) return p;
        const qty = Math.max(0, round3(p.qty + d)); // меньше нуля на складе быть не может
        const delta = round3(qty - p.qty);
        if (delta !== 0) newMoves.push({ at, productId: p.id, delta, kind, by, ...extra, ...(sessionRef.current ? { uid: newUid() } : null) });
        const np = { ...p, qty };
        if (p.qty > p.min && qty <= p.min) crossed.push(np);
        return np;
      });
      writeProducts(next);
      setMoves((old) => {
        const all = [...newMoves, ...old].slice(0, 2000);
        save('moves', all);
        return all;
      });
      enqueue(
        newMoves.map((m) => ({ type: 'move' as const, uid: m.uid, productId: m.productId, delta: m.delta, kind: m.kind, at: m.at, by: m.by, ...(m.note ? { note: m.note } : null) }))
      );
      if (crossed.length && stock.notify) {
        const names = crossed.map((p) => p.name[lang] || p.name.ru).join(', ');
        notifyNow(strings[lang]['st.notifyTitle'], strings[lang]['st.notifyBody'].replace('{names}', names));
      }
    },
    [products, userId, writeProducts, stock.notify, lang, enqueue]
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
      for (const p of products) {
        const a = actual[p.id];
        if (a != null && round3(a - p.qty) !== 0) deltas.set(p.id, a - p.qty);
      }
      applyDeltas(deltas, 'count');
      setStock({ lastCount: Date.now() });
    },
    [products, applyDeltas, setStock]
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
    (lines: OrderLine[]) => lines.map((l) => ({ id: l.id, qty: l.qty, price: l.price, ...(l.name ? { name: l.name } : null), stock: !!menu.find((m) => m.id === l.id)?.recipe?.length })),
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
      // продукты удалённого чека возвращаются на склад
      applyDeltas(consumption(o.lines), 'void', { orderNo: no });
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
      enqueue([{ type: 'order.edit', order: orderUid(o), by: admin.id, at, lines: saleLines(lines), total, parts, cashReceived: next.cashReceived }]);
      // разница по продуктам: было меньше блюд — вернуть, стало больше — списать
      const was = consumption(o.lines);
      const now = consumption(lines);
      const diff = new Map<number, number>();
      for (const id of new Set([...was.keys(), ...now.keys()])) {
        const d = (was.get(id) ?? 0) - (now.get(id) ?? 0);
        if (Math.abs(d) > 1e-9) diff.set(id, d);
      }
      applyDeltas(diff, 'void', { orderNo: no });
    },
    [orders, admin, writeOrders, writeHistory, consumption, applyDeltas, enqueue, saleLines]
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
        },
      ]);
      // списываем продукты по техкартам
      const use = new Map([...consumption(order.lines)].map(([id, a]) => [id, -a] as [number, number]));
      applyDeltas(use, 'sale', { orderNo: order.no });
      const nextOrders = [order, ...orders].slice(0, 500);
      setOrders(nextOrders);
      save('orders', nextOrders);
      setOrderNo(orderNo + 1);
      save('orderNo', orderNo + 1);
      setCart({});
      setOrderType('takeaway');
      return order;
    },
    [orderNo, userId, orderType, cartLines, cartTotal, orders, shift, consumption, applyDeltas, enqueue, saleLines]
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
    staff: staffList,
    connect,
    register,
    startDemo,
    disconnect,
    refreshAccount,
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
