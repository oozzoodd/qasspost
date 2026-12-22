// Отчёт владельца: выручка, чеки и средний чек за период, оплата по способам, выручка по дням,
// смены с пересчётом наличных, изменённые и удалённые чеки, популярные блюда, кассиры и склад.
// На телефоне владельца это главный экран; на кассе владелец открывает его из своего меню.
import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { ApiError } from '@/lib/api';
import { confirmAsk } from '@/lib/confirm';
import { fmtQty } from '@/lib/units';
import { cachedReport, fetchReport, PERIODS, rangeOf, stockQty, type Cached, type Period } from '@/state/report';
import { issueOf } from '@/state/account';
import { registerOwnerPush, unregisterOwnerPush } from '@/lib/push';
import { Txt } from '@/ui/Txt';
import { resetTo } from '@/lib/nav';
import { Icon, type IconName } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { PressableScale } from '@/ui/PressableScale';
import { NetPill } from '@/ui/parts';
import { VenueNameSheet } from '@/ui/VenueNameSheet';

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const dm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
};
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const METHODS = ['cash', 'card', 'click', 'payme'] as const;

type Problem = 'offline' | 'error' | 'auth' | null;

export default function ReportScreen() {
  const { t, lang, setLang, theme, setTheme, session, device, venueName, setDevice, disconnect, online, logout } = useApp();
  // ?panel=1 — панель владельца на кассе (вошёл по PIN владельца, смена не открыта)
  const { panel: panelParam } = useLocalSearchParams<{ panel?: string }>();
  const panel = panelParam === '1' && device !== 'owner';
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const compact = width < 360;
  const home = device === 'owner' || panel; // телефон владельца или панель владельца: отчёт — главный экран
  const [period, setPeriod] = useState<Period>('today');
  // отчёт, загрузка и ошибка — свои у каждого периода, переключение ничего не сбрасывает
  const [reports, setReports] = useState<Partial<Record<Period, Cached>>>({});
  const [refreshing, setRefreshing] = useState(false); // потянули вниз — обновить
  const [problems, setProblems] = useState<Partial<Record<Period, Problem>>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [rename, setRename] = useState(false); // окно «Название заведения»
  const report = reports[period] ?? null;
  const problem = problems[period] ?? null;

  // Ответ сервера или ошибка — к своему периоду
  const settle = useCallback((p: Period, job: Promise<Cached>) => {
    return job.then(
      (r) => {
        setReports((x) => ({ ...x, [p]: r }));
        setProblems((x) => ({ ...x, [p]: null }));
      },
      (e) => {
        const kind: Problem = e instanceof ApiError && e.offline ? 'offline' : issueOf(e) ? 'auth' : 'error';
        setProblems((x) => ({ ...x, [p]: kind }));
      }
    );
  }, []);
  const token = session?.token;
  const venueId = session?.venue.id ?? 0;
  const load = useCallback((p: Period) => (token ? settle(p, fetchReport(token, venueId, p)) : Promise.resolve()), [token, venueId, settle]);

  // Сначала показываем сохранённый отчёт, потом обновляем с сервера
  useEffect(() => {
    if (!token) return;
    let alive = true;
    cachedReport(venueId, period).then((c) => {
      if (alive && c) setReports((x) => (x[period] ? x : { ...x, [period]: c }));
    });
    settle(period, fetchReport(token, venueId, period));
    return () => {
      alive = false;
    };
  }, [period, token, venueId, settle]);

  // Сегодняшний отчёт обновляется сам раз в минуту
  useEffect(() => {
    if (period !== 'today') return;
    const id = setInterval(() => load('today'), 60 * 1000);
    return () => clearInterval(id);
  }, [period, load]);

  useEffect(() => {
    if (!session) router.replace('/');
  }, [session]);

  // Телефон владельца получает уведомления: закрыта смена, удалён чек, продукт на минимуме
  useEffect(() => {
    if (device === 'owner' && token) registerOwnerPush(token, lang);
  }, [device, token, lang]);
  if (!session) return null;

  const data = report?.data;
  const card = [{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16 }, shadow.card()];
  const periodLabel: Record<Period, string> = { today: t('rep.today'), yesterday: t('rep.yesterday'), week: t('rep.week'), month: t('rep.month') };
  const longPeriod = period === 'week' || period === 'month';

  // ── Блоки отчёта ──
  const hero = data ? (
    <Animated.View key="hero" entering={motion.enter(0)} style={{ backgroundColor: colors.hero, borderRadius: 24, padding: 20, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ position: 'absolute', right: -50, top: -70, width: 170, height: 170, borderRadius: 85, borderWidth: 28, borderColor: 'rgba(255,106,69,0.16)' }} />
      <Txt v="semibold" size={14} color={colors.heroMuted}>
        {t('rep.revenue')} · {periodLabel[period].toLowerCase()}
      </Txt>
      <View style={{ marginTop: 6 }}>
        <Money value={data.revenue} size={compact ? 28 : 34} color={colors.onHero} unit={t('sum')} unitColor={colors.heroMuted} animate={false} />
      </View>
      <View style={{ marginTop: 16, flexDirection: 'row', gap: 10 }}>
        {[
          { label: t('rep.orders'), value: String(data.count) },
          { label: t('close.avg'), value: money(data.avg) },
        ].map((x) => (
          <View key={x.label} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 }}>
            <Txt size={12} color={colors.heroMuted} numberOfLines={1}>
              {x.label}
            </Txt>
            <Txt v="display" size={18} color={colors.onHero} numberOfLines={1}>
              {x.value}
            </Txt>
          </View>
        ))}
      </View>
      {data.cancelled.count > 0 ? (
        <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="trash" size={15} color={colors.gold} />
          <Txt v="semibold" size={13} color={colors.heroMuted} style={{ flexShrink: 1 }}>
            {t('rep.cancelled', { n: data.cancelled.count, sum: money(data.cancelled.amount) })}
          </Txt>
        </View>
      ) : null}
    </Animated.View>
  ) : null;

  const methodColor: Record<(typeof METHODS)[number], string> = { cash: colors.strong, card: colors.coral, click: colors.gold, payme: '#8FA0C2' };
  const methodsTotal = data ? METHODS.reduce((s, m) => s + data.byMethod[m], 0) : 0;
  const methods = data && data.count > 0 ? (
    <Animated.View key="methods" entering={motion.enter(40)} style={card}>
      <Title>{t('close.byMethod')}</Title>
      <View style={{ marginTop: 12, height: 12, borderRadius: 999, overflow: 'hidden', flexDirection: 'row', gap: 3 }}>
        {METHODS.filter((m) => data.byMethod[m] > 0).map((m) => (
          <View key={m} style={{ flex: data.byMethod[m], backgroundColor: methodColor[m] }} />
        ))}
      </View>
      <View style={{ marginTop: 8 }}>
        {METHODS.map((m) => (
          <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 32 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: methodColor[m] }} />
            <Txt v="semibold" size={14} style={{ flex: 1 }} numberOfLines={1}>
              {t(`pay.${m}`)}
            </Txt>
            {methodsTotal > 0 && data.byMethod[m] > 0 ? (
              <Txt size={13} color={colors.muted}>
                {Math.round((data.byMethod[m] / methodsTotal) * 100)}%
              </Txt>
            ) : null}
            <Txt v="heavy" size={14} color={data.byMethod[m] ? colors.ink : colors.muted} style={{ minWidth: 86, textAlign: 'right' }}>
              {money(data.byMethod[m])}
            </Txt>
          </View>
        ))}
      </View>
      {/* с собой и в зале — если касса это отмечала (в чеках веб-кассы этого нет) */}
      {data.byType && data.byType.takeaway.count + data.byType.inside.count > 0 ? (
        <View style={{ marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.divider }}>
          <Title>{t('rep.byType')}</Title>
          <View style={{ marginTop: 4 }}>
            {(['takeaway', 'inside'] as const).map((k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 32 }}>
                <Txt v="semibold" size={14} style={{ flex: 1 }} numberOfLines={1}>
                  {t(`pos.${k}`)}
                </Txt>
                <Txt size={13} color={colors.muted}>
                  {t('rep.ordersN', { n: data.byType![k].count })}
                </Txt>
                <Txt v="heavy" size={14} color={data.byType![k].count ? colors.ink : colors.muted} style={{ minWidth: 86, textAlign: 'right' }}>
                  {money(data.byType![k].revenue)}
                </Txt>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Animated.View>
  ) : null;

  // Выручка по дням: столбики за каждый день периода, пустые дни тоже видны
  let days: { key: string; label: string; revenue: number }[] = [];
  if (data && longPeriod) {
    const { from, to } = rangeOf(period);
    const byKey = new Map(data.byDay.map((d) => [d.date, d.revenue]));
    for (let d = new Date(from); d.getTime() < to; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const key = dayKey(d);
      days.push({ key, label: String(d.getDate()), revenue: byKey.get(key) ?? 0 });
    }
  }
  const maxDay = Math.max(1, ...days.map((d) => d.revenue));
  const every = days.length > 14 ? 5 : 1;
  const todayKey = dayKey(new Date());
  const chart =
    data && longPeriod && data.count > 0 ? (
      <Animated.View key="days" entering={motion.enter(60)} style={card}>
        <Title>{t('rep.byDay')}</Title>
        <View style={{ marginTop: 14, height: 120, flexDirection: 'row', alignItems: 'flex-end', gap: days.length > 14 ? 3 : 6 }} accessibilityLabel={days.map((d) => `${d.label}: ${money(d.revenue)}`).join(', ')}>
          {days.map((d) => (
            <View key={d.key} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
              <View style={{ height: `${Math.max(d.revenue > 0 ? 4 : 2, (d.revenue / maxDay) * 100)}%`, borderRadius: 4, backgroundColor: d.revenue > 0 ? (d.key === todayKey ? colors.coral : colors.strong) : colors.soft }} />
            </View>
          ))}
        </View>
        <View style={{ marginTop: 6, flexDirection: 'row', gap: days.length > 14 ? 3 : 6 }}>
          {days.map((d, i) => (
            <Txt key={d.key} size={11} color={colors.muted} style={{ flex: 1, textAlign: 'center' }} numberOfLines={1}>
              {i % every === 0 || i === days.length - 1 ? d.label : ''}
            </Txt>
          ))}
        </View>
      </Animated.View>
    ) : null;

  const shifts = data ? (
    <Animated.View key="shifts" entering={motion.enter(80)} style={card}>
      <Title>{t('rep.shifts')}</Title>
      {data.shifts.length === 0 ? (
        <Empty>{t('rep.noShifts')}</Empty>
      ) : (
        data.shifts.map((s, i) => {
          const diff = s.cashActual != null && s.cashExpected != null ? s.cashActual - s.cashExpected : null;
          const tone = diff == null ? null : diff === 0 ? 'ok' : diff < 0 ? 'short' : 'over';
          // «излишек» ровно на сумму карты, Click и Payme — кассир ввёл всю выручку, а не наличные
          const nonCash = s.cashExpected != null && s.cashStart != null ? s.revenue - (s.cashExpected - s.cashStart) : null;
          const wholeRevenue = diff != null && diff > 0 && nonCash != null && nonCash > 0 && diff === nonCash;
          return (
            <PressableScale
              key={s.id}
              onPress={() => router.push({ pathname: '/shift-view', params: { id: String(s.id) } })}
              scaleTo={0.99}
              accessibilityRole="button"
              accessibilityLabel={t('sh.open', { name: s.staffName ?? '' })}
              style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.divider, gap: 6 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="bold" size={14} numberOfLines={1}>
                    {s.staffName ?? '—'}
                  </Txt>
                  <Txt size={13} color={colors.muted} numberOfLines={1}>
                    {longPeriod ? `${dm(s.openedAt)}, ` : ''}
                    {hm(s.openedAt)} – {s.closedAt ? hm(s.closedAt) : t('rep.shiftNow')} · {t('rep.ordersN', { n: s.count })}
                  </Txt>
                </View>
                <Txt v="heavy" size={15}>
                  {money(s.revenue)}
                </Txt>
                <Icon name="chevron" size={14} color={colors.muted} stroke={2.4} />
              </View>
              {s.closedAt == null ? (
                <Chip tone="live" icon="clock">
                  {t('rep.shiftOpen')}
                </Chip>
              ) : wholeRevenue ? (
                <Chip tone="live" icon="check">
                  {t('rep.wholeRevenue')}
                </Chip>
              ) : tone ? (
                <Chip tone={tone} icon={tone === 'ok' ? 'check' : 'alert'}>
                  {tone === 'ok' ? t('close.ok') : tone === 'short' ? t('close.short', { sum: money(-diff!) }) : t('close.over', { sum: money(diff!) })}
                </Chip>
              ) : null}
            </PressableScale>
          );
        })
      )}
    </Animated.View>
  ) : null;

  const changes = data ? (
    <Animated.View key="changes" entering={motion.enter(100)} style={card}>
      <Title>{t('rep.changes')}</Title>
      {data.changes.length === 0 ? (
        <Empty>{t('rep.noChanges')}</Empty>
      ) : (
        data.changes.map((c, i) => {
          const del = c.action === 'cancel';
          return (
            <View key={c.id} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.divider, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: del ? colors.redSoft : colors.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={del ? 'trash' : 'edit'} size={17} color={del ? colors.redInk : colors.goldInk} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bold" size={14}>
                  {t(del ? 'rep.deleted' : 'rep.edited', { no: c.orderNo ?? '—' })}
                </Txt>
                <Txt size={13} color={colors.muted}>
                  {c.byName ?? '—'}
                  {c.cashierName ? ` · ${t('rep.shiftOf', { name: c.cashierName })}` : ''} · {longPeriod ? `${dm(c.at)} ` : ''}
                  {hm(c.at)}
                </Txt>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Txt v="semibold" size={13} color={colors.muted} style={{ textDecorationLine: 'line-through' }}>
                  {money(c.before.total)}
                </Txt>
                {c.after ? (
                  <Txt v="heavy" size={14}>
                    {money(c.after.total)}
                  </Txt>
                ) : null}
              </View>
            </View>
          );
        })
      )}
    </Animated.View>
  ) : null;

  const top =
    data && data.top.length ? (
      <Animated.View key="top" entering={motion.enter(120)} style={card}>
        <Title>{t('rep.top')}</Title>
        {data.top.map((d, i) => (
          <View key={d.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: colors.divider }}>
            <Txt v="heavy" size={13} color={colors.muted} style={{ width: 20 }}>
              {i + 1}
            </Txt>
            <Txt v="semibold" size={14} style={{ flex: 1 }} numberOfLines={1}>
              {lang === 'uz' ? d.nameUz : d.name}
            </Txt>
            <Txt v="bold" size={13} color={colors.muted}>
              ×{d.qty}
            </Txt>
            <Txt v="heavy" size={14} style={{ minWidth: 86, textAlign: 'right' }}>
              {money(d.revenue)}
            </Txt>
          </View>
        ))}
      </Animated.View>
    ) : null;

  const maxStaff = Math.max(1, ...(data?.byStaff.map((s) => s.revenue) ?? [1]));
  const staff =
    data && data.byStaff.length ? (
      <Animated.View key="staff" entering={motion.enter(140)} style={card}>
        <Title>{t('rep.staff')}</Title>
        {data.byStaff.map((s, i) => (
          <View key={s.staffId ?? `n${i}`} style={{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: colors.divider, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Txt v="semibold" size={14} style={{ flex: 1 }} numberOfLines={1}>
                {s.name ?? '—'}
              </Txt>
              <Txt size={13} color={colors.muted}>
                {t('rep.ordersN', { n: s.count })}
              </Txt>
              <Txt v="heavy" size={14} style={{ minWidth: 86, textAlign: 'right' }}>
                {money(s.revenue)}
              </Txt>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.soft, overflow: 'hidden' }}>
              <View style={{ width: `${(s.revenue / maxStaff) * 100}%`, height: '100%', backgroundColor: colors.strong, borderRadius: 3 }} />
            </View>
          </View>
        ))}
      </Animated.View>
    ) : null;

  const low =
    data && data.lowStock.length ? (
      <Animated.View key="low" entering={motion.enter(160)} style={card}>
        <Title>{t('rep.low')}</Title>
        {data.lowStock.map((p, i) => {
          const q = stockQty(p.unit, p.qty);
          const m = stockQty(p.unit, p.min);
          const out = p.qty <= 0;
          return (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: colors.divider }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: out ? colors.red : colors.gold }} />
              <Txt v="semibold" size={14} style={{ flex: 1 }} numberOfLines={1}>
                {lang === 'uz' ? p.nameUz : p.name}
              </Txt>
              <View style={{ alignItems: 'flex-end' }}>
                <Txt v="heavy" size={14} color={out ? colors.redInk : colors.ink}>
                  {fmtQty(q.qty, q.unit, t)}
                </Txt>
                <Txt size={12} color={colors.muted}>
                  {t('rep.min', { min: fmtQty(m.qty, m.unit, t) })}
                </Txt>
              </View>
            </View>
          );
        })}
      </Animated.View>
    ) : null;

  const empty =
    data && data.count === 0 && data.cancelled.count === 0 ? (
      <Animated.View key="empty" entering={motion.fade()} style={[card, { alignItems: 'center', paddingVertical: 24, gap: 8 }]}>
        <Icon name="receipt" size={28} color={colors.muted} />
        <Txt v="semibold" size={14} color={colors.muted} style={{ textAlign: 'center' }}>
          {t('rep.empty')}
        </Txt>
      </Animated.View>
    ) : null;

  const left = [hero, empty, methods, chart, shifts].filter(Boolean);
  const right = [changes, top, staff, low].filter(Boolean);

  // ── Состояние загрузки и ошибок ──
  const banner =
    problem === 'offline' ? (
      <Notice tone="gold" icon="wifiOff">
        {report ? t('rep.offline', { time: `${dm(report.at)} ${hm(report.at)}` }) : t('rep.offlineNone')}
      </Notice>
    ) : problem === 'auth' ? (
      <Notice tone="red" icon="alert" action={{ label: t('acc.relogin'), onPress: () => router.push('/connect') }}>
        {t('acc.auth')}
      </Notice>
    ) : problem === 'error' ? (
      <Notice tone="red" icon="alert" action={{ label: t('rep.retry'), onPress: () => load(period) }}>
        {t('rep.error')}
      </Notice>
    ) : null;

  // Панель владельца на кассе: перейти к меню, складу, настройкам, открыть кассу или выйти
  const panelItems: { icon: IconName; label: string; onPress: () => void; danger?: boolean }[] = [
    { icon: 'unlock', label: t('rep.openPos'), onPress: () => go('/shift-open') },
    { icon: 'menu', label: t('menu.menu'), onPress: () => go('/menu') },
    { icon: 'box', label: t('menu.stock'), onPress: () => go('/stock') },
    { icon: 'settings', label: t('set.title'), onPress: () => go('/settings') },
    {
      icon: 'logout',
      label: t('rep.logout'),
      danger: true,
      onPress: () => {
        setMenuOpen(false);
        logout();
        router.replace('/');
      },
    },
  ];
  function go(path: '/shift-open' | '/menu' | '/stock' | '/settings') {
    setMenuOpen(false);
    router.push(path);
  }
  const phoneItems: { icon: IconName; label: string; onPress: () => void; danger?: boolean }[] = [
    {
      icon: 'edit',
      label: t('venue.name'),
      onPress: () => {
        setMenuOpen(false);
        setRename(true);
      },
    },
    { icon: 'globe', label: t('rep.langSwitch'), onPress: () => setLang(lang === 'uz' ? 'ru' : 'uz') },
    { icon: 'settings', label: theme === 'dark' ? t('rep.themeLight') : t('rep.theme'), onPress: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
    {
      icon: 'receipt',
      label: t('rep.makePos'),
      onPress: () => {
        setMenuOpen(false);
        if (token) unregisterOwnerPush(token);
        setDevice('pos');
        router.replace('/');
      },
    },
    {
      icon: 'logout',
      label: t('rep.disconnect'),
      danger: true,
      onPress: () => {
        setMenuOpen(false);
        confirmAsk(t('rep.disconnectAsk'), t('rep.disconnect'), t('acc.cancel'), () => {
          if (token) unregisterOwnerPush(token);
          disconnect().then(() => resetTo('/'));
        });
      },
    },
  ];
  const menuItems = panel ? panelItems : phoneItems;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 28, width: '100%', maxWidth: wide ? 1180 : 600, alignSelf: 'center', gap: 12 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load(period).finally(() => setRefreshing(false));
            }}
            tintColor={colors.muted}
          />
        }
      >
        {/* Шапка */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {home ? null : (
            <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={squareBtn()}>
              <Icon name="back" size={22} stroke={2.4} />
            </PressableScale>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="display" size={compact ? 19 : 22} numberOfLines={1} accessibilityRole="header">
              {t('rep.title')}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {venueName}
              {report && problem !== 'offline' ? ` · ${t('rep.updated', { time: hm(report.at) })}` : ''}
            </Txt>
          </View>
          {home ? (
            <>
              {compact ? null : <NetPill online={online !== false && problem !== 'offline'} label={t(online === false || problem === 'offline' ? 'offline' : 'online')} />}
              <PressableScale onPress={() => setMenuOpen(true)} accessibilityLabel={t('rep.settings')} style={squareBtn()}>
                <Icon name="menu" size={22} />
              </PressableScale>
            </>
          ) : null}
        </View>

        <Segmented options={PERIODS.map((p) => ({ value: p, label: periodLabel[p] }))} value={period} onChange={setPeriod} />

        {banner}

        {!data ? (
          problem ? null : (
            <View style={{ paddingVertical: 60, alignItems: 'center' }}>
              <Txt v="semibold" size={14} color={colors.muted}>
                {t('rep.loading')}
              </Txt>
            </View>
          )
        ) : wide ? (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 12 }}>{left}</View>
            <View style={{ flex: 1, gap: 12 }}>{right}</View>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {left}
            {right}
          </View>
        )}
      </ScrollView>

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={panel ? t('start.owner') : t('rep.settings')} closeLabel={t('acc.cancel')}>
        {() => (
          <View style={{ gap: 8, paddingBottom: 8 }}>
            {menuItems.map((m) => (
              <PressableScale
                key={m.label}
                onPress={m.onPress}
                scaleTo={0.98}
                accessibilityRole="button"
                style={{ minHeight: 54, borderRadius: 16, backgroundColor: colors.well, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <Icon name={m.icon} size={20} color={m.danger ? colors.redInk : colors.ink} />
                <Txt v="bold" size={15} color={m.danger ? colors.redInk : colors.ink} style={{ flex: 1 }}>
                  {m.label}
                </Txt>
              </PressableScale>
            ))}
          </View>
        )}
      </Sheet>
      <VenueNameSheet open={rename} onClose={() => setRename(false)} />
    </SafeAreaView>
  );
}

const squareBtn = () => ({ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center' as const, justifyContent: 'center' as const });

function Title({ children }: { children: React.ReactNode }) {
  return (
    <Txt v="heavy" size={15} accessibilityRole="header">
      {children}
    </Txt>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <Txt size={14} color={colors.muted} style={{ marginTop: 8 }}>
      {children}
    </Txt>
  );
}

function Chip({ tone, icon, children }: { tone: 'ok' | 'short' | 'over' | 'live'; icon: IconName; children: React.ReactNode }) {
  const look = {
    ok: { bg: colors.greenSoft, fg: colors.greenInk },
    short: { bg: colors.redSoft, fg: colors.redInk },
    over: { bg: colors.goldSoft, fg: colors.goldInk },
    live: { bg: colors.blueSoft, fg: colors.blueInk },
  }[tone];
  return (
    <View style={{ alignSelf: 'flex-start', minHeight: 30, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: look.bg, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name={icon} size={14} stroke={2.4} color={look.fg} />
      <Txt v="heavy" size={13} color={look.fg} style={{ flexShrink: 1 }}>
        {children}
      </Txt>
    </View>
  );
}

function Notice({ tone, icon, children, action }: { tone: 'gold' | 'red'; icon: IconName; children: React.ReactNode; action?: { label: string; onPress: () => void } }) {
  const bg = tone === 'gold' ? colors.goldSoft : colors.redSoft;
  const fg = tone === 'gold' ? colors.goldInk : colors.redInk;
  return (
    <Animated.View entering={motion.fade()} style={{ borderRadius: 16, backgroundColor: bg, padding: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Icon name={icon} size={18} color={fg} />
        <Txt v="semibold" size={14} color={fg} style={{ flex: 1 }}>
          {children}
        </Txt>
      </View>
      {action ? <Button kind="dark" title={action.label} size={14} onPress={action.onPress} /> : null}
    </Animated.View>
  );
}
