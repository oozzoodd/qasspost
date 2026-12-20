// Экран 9: склад.
// Остатки с минимумом и статусом, инвентаризация с выбором периода, уведомления о минимуме,
// приход товара (может кассир) и последние движения. Продукты, минимумы и пересчёт — только админ.
import React, { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, TextInput, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, fonts, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { nextCountDate, useApp, type StockPeriod } from '@/state/app';
import type { Product } from '@/data/demo';
import { longDate } from '@/i18n/strings';
import { fmtQty, num } from '@/lib/units';
import { askPermission } from '@/lib/notify';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { Switch } from '@/ui/Switch';
import { PressableScale } from '@/ui/PressableScale';
import { AdminPin } from '@/ui/AdminPin';
import { ProductSheet, ReceiveSheet, statusLook, statusOf } from '@/ui/stock';

const pad = (n: number) => String(n).padStart(2, '0');
const order = { out: 0, low: 1, ok: 2 };

export default function StockScreen() {
  const { t, lang, name, user, products, moves, stock, lowProducts, setStock, admin, adminLogout } = useApp();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 900;
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [pinFor, setPinFor] = useState<null | (() => void)>(null);
  const [prodSheet, setProdSheet] = useState<{ open: boolean; p: Product | null }>({ open: false, p: null });
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [denied, setDenied] = useState(false);
  const [now] = useState(() => Date.now()); // время открытия экрана: для «пора пересчитать» и движений за неделю

  useEffect(() => {
    if (!user) router.replace('/login');
  }, [user]);

  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return products
      .filter((p) => !qq || name(p).toLowerCase().includes(qq))
      .sort((a, b) => order[statusOf(a)] - order[statusOf(b)] || name(a).localeCompare(name(b)));
  }, [products, q, name]);

  if (!user) return null;

  const asAdmin = (fn: () => void) => {
    if (admin) fn();
    else setPinFor(() => fn);
  };
  const next = nextCountDate(stock);
  const overdue = next != null && next.getTime() <= now;
  const recent = moves.filter((m) => m.at >= now - 7 * 864e5).slice(0, 8);

  const toggleNotify = (v: boolean) =>
    asAdmin(async () => {
      if (v) {
        const ok = await askPermission();
        setDenied(!ok);
        if (!ok) return;
      }
      setStock({ notify: v });
    });

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="back" size={22} stroke={2.4} />
      </PressableScale>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="display" size={22} numberOfLines={1} accessibilityRole="header">
          {t('st.title')}
        </Txt>
        <Txt size={13} color={lowProducts.length ? colors.goldInk : colors.muted} numberOfLines={2}>
          {lowProducts.length ? t('st.sub', { n: products.length, k: lowProducts.length }) : t('st.subOk', { n: products.length })}
        </Txt>
      </View>
      <PressableScale
        onPress={() => {
          setSearching((v) => !v);
          setQ('');
        }}
        accessibilityLabel={t('st.search')}
        style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: searching ? colors.ink : colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name={searching ? 'close' : 'search'} size={20} stroke={2.2} />
      </PressableScale>
    </View>
  );

  const adminBar =
    admin && admin.id !== user.id ? (
      <Animated.View entering={motion.fade()} style={{ marginTop: 12, borderRadius: 14, backgroundColor: colors.greenSoft, paddingVertical: 8, paddingLeft: 12, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="shield" size={16} color={colors.greenInk} stroke={2.2} />
        <Txt v="bold" size={13} color={colors.greenInk} style={{ flex: 1 }} numberOfLines={1}>
          {t('rc.adminOn', { name: name(admin) })}
        </Txt>
        <PressableScale onPress={adminLogout} style={{ height: 32, paddingHorizontal: 10, borderRadius: 10, backgroundColor: colors.card, justifyContent: 'center' }}>
          <Txt v="heavy" size={12} color={colors.greenInk}>
            {t('rc.exit')}
          </Txt>
        </PressableScale>
      </Animated.View>
    ) : null;

  const periods: { id: StockPeriod; label: string }[] = [
    { id: 'day', label: t('st.day') },
    { id: 'week', label: t('st.week') },
    { id: 'month', label: t('st.month') },
  ];

  const countCard = (
    <Animated.View entering={motion.enter(40)} style={{ backgroundColor: colors.hero, borderRadius: 22, padding: 16, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: overdue ? colors.coral : 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="box" size={20} color={overdue ? colors.onCoral : colors.onHero} stroke={2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="heavy" size={16} color={colors.onHero}>
            {t('st.count')}
          </Txt>
          <Txt size={13} color={overdue ? '#FFB49F' : colors.heroMuted}>
            {overdue ? t('st.overdue') : next ? t('st.next', { date: longDate(next, lang) }) : t('st.never')}
          </Txt>
        </View>
      </View>
      <View accessibilityRole="radiogroup" style={{ marginTop: 12, flexDirection: 'row', gap: 6 }}>
        {periods.map((p) => {
          const on = p.id === stock.period;
          return (
            <PressableScale
              key={p.id}
              onPress={() => asAdmin(() => setStock({ period: p.id }))}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={{ flex: 1, minWidth: 0, minHeight: 38, paddingHorizontal: 4, paddingVertical: 6, borderRadius: 11, backgroundColor: on ? colors.onHero : 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }}
            >
              <Txt v="heavy" size={12} color={on ? '#1C2B45' : colors.onHero} numberOfLines={2} style={{ textAlign: 'center' }}>
                {p.label}
              </Txt>
            </PressableScale>
          );
        })}
      </View>
      <Button title={t('st.start')} icon="check" height={46} size={15} onPress={() => asAdmin(() => router.push('/stock-count'))} style={{ marginTop: 10 }} />
    </Animated.View>
  );

  const notifyCard = (
    <Animated.View entering={motion.enter(80)} style={[{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 8 }, shadow.card()]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="alert" size={19} color={colors.goldInk} stroke={2.2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="heavy" size={15}>
            {t('st.notify')}
          </Txt>
          <Txt size={12} color={colors.muted}>
            {t('st.notifyHint')}
          </Txt>
        </View>
        <Switch value={stock.notify} onChange={toggleNotify} label={t('st.notify')} />
      </View>
      {denied ? (
        <Txt v="bold" size={12} color={colors.redInk}>
          {t('st.notifyDenied')}
        </Txt>
      ) : null}
    </Animated.View>
  );

  const search = searching ? (
    <Animated.View entering={motion.fade()} style={{ marginTop: 12, height: 48, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
      <Icon name="search" size={20} color={colors.muted} />
      <TextInput
        value={q}
        onChangeText={setQ}
        autoFocus
        placeholder={t('st.search')}
        placeholderTextColor={colors.muted}
        accessibilityLabel={t('st.search')}
        style={{ flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 15, color: colors.ink, padding: 0 }}
      />
    </Animated.View>
  ) : null;

  const stockList = (
    <View>
      <View style={{ gap: 2, paddingTop: 16, paddingBottom: 8, paddingHorizontal: 4 }}>
        <Txt v="heavy" size={12} color={colors.muted} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>
          {t('st.left')}
        </Txt>
        <Txt size={12} color={colors.muted}>
          {t('st.tapRow')}
        </Txt>
      </View>
      <View style={[{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 }, shadow.card()]}>
        {list.map((p, i) => {
          const look = statusLook(statusOf(p));
          return (
            <Animated.View key={p.id} layout={motion.layout()}>
              <PressableScale
                onPress={() => asAdmin(() => setProdSheet({ open: true, p }))}
                scaleTo={0.98}
                dim={false}
                accessibilityRole="button"
                accessibilityLabel={`${name(p)}, ${fmtQty(p.qty, p.unit, t)}, ${t(look.key)}`}
                style={{ minHeight: 62, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: i === list.length - 1 ? 0 : 1, borderBottomColor: colors.divider }}
              >
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: look.dot }} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Txt v="bold" size={15} numberOfLines={2}>
                    {name(p)}
                  </Txt>
                  <Txt v="bold" size={12} color={colors.muted}>
                    {t('st.min', { v: fmtQty(p.min, p.unit, t) })}
                  </Txt>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Txt v="display" size={15}>
                    {fmtQty(p.qty, p.unit, t)}
                  </Txt>
                  <Txt v="heavy" size={12} color={look.ink}>
                    {t(look.key)}
                  </Txt>
                </View>
              </PressableScale>
            </Animated.View>
          );
        })}
        {list.length === 0 ? (
          <Txt size={14} color={colors.muted} style={{ paddingVertical: 24, textAlign: 'center' }}>
            {products.length ? t('pos.nothing') : t('st.empty')}
          </Txt>
        ) : null}
      </View>
      <Button kind="outline" icon="plus" title={t('st.addProduct')} height={46} size={15} onPress={() => asAdmin(() => setProdSheet({ open: true, p: null }))} style={{ marginTop: 10, alignSelf: 'flex-start', paddingHorizontal: 18 }} />
    </View>
  );

  const kindLabel = { in: t('st.kin'), sale: t('st.ksale'), void: t('st.kvoid'), count: t('st.kcount') };
  const history = recent.length ? (
    <View>
      <Txt v="heavy" size={12} color={colors.muted} style={{ letterSpacing: 0.8, textTransform: 'uppercase', paddingTop: 18, paddingBottom: 8, paddingHorizontal: 4 }}>
        {t('st.history')}
      </Txt>
      <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 }}>
        {recent.map((m, i) => {
          const p = products.find((x) => x.id === m.productId);
          const d = new Date(m.at);
          return (
            <View key={`${m.at}-${m.productId}-${i}`} style={{ minHeight: 48, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: i === recent.length - 1 ? 0 : 1, borderBottomColor: colors.divider }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bold" size={14} numberOfLines={1}>
                  {p ? name(p) : '—'}
                </Txt>
                <Txt size={12} color={colors.muted} numberOfLines={1}>
                  {pad(d.getHours())}:{pad(d.getMinutes())} · {kindLabel[m.kind]}
                  {m.orderNo ? ` · №${m.orderNo}` : ''}
                  {m.note ? ` · ${m.note}` : ''}
                </Txt>
              </View>
              <Txt v="heavy" size={14} color={m.delta >= 0 ? colors.greenInk : colors.ink}>
                {m.delta >= 0 ? '+' : ''}
                {p ? `${num(m.delta, p.unit === 'pcs' ? 0 : 3)} ${t(`st.u.${p.unit}`)}` : num(m.delta, 3)}
              </Txt>
            </View>
          );
        })}
      </View>
    </View>
  ) : null;

  const hint = (
    <Txt size={12} color={colors.muted} style={{ marginTop: 14, marginHorizontal: 4, lineHeight: 18 }}>
      {t('st.adminHint')}
    </Txt>
  );

  const receiveBtn = <Button title={t('st.receive')} icon="plus" height={54} size={16} onPress={() => setReceiveOpen(true)} style={{ paddingHorizontal: 20 }} />;

  const overlays = (
    <>
      <AdminPin
        visible={pinFor != null}
        onClose={() => setPinFor(null)}
        onSuccess={() => {
          const fn = pinFor;
          setTimeout(() => fn?.(), 0);
        }}
      />
      <ProductSheet open={prodSheet.open} product={prodSheet.p} onClose={() => setProdSheet({ open: false, p: null })} />
      <ReceiveSheet
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        onNewProduct={() => {
          setReceiveOpen(false);
          asAdmin(() => setProdSheet({ open: true, p: null }));
        }}
      />
    </>
  );

  if (wide) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            {header}
            {adminBar}
            {search}
            {stockList}
            {hint}
          </ScrollView>
          <ScrollView style={{ width: 400, flexGrow: 0, borderLeftWidth: 1, borderLeftColor: colors.line }} contentContainerStyle={{ padding: 24, gap: 12, paddingBottom: 40 }}>
            {receiveBtn}
            {countCard}
            {notifyCard}
            {history}
          </ScrollView>
        </View>
        {overlays}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 + insets.bottom }} keyboardShouldPersistTaps="handled">
        {header}
        {adminBar}
        <View style={{ marginTop: 14, gap: 10 }}>
          {countCard}
          {notifyCard}
        </View>
        {search}
        {stockList}
        {history}
        {hint}
      </ScrollView>
      <Animated.View entering={motion.barIn()} style={{ position: 'absolute', right: 16, bottom: 16 + insets.bottom }}>
        {receiveBtn}
      </Animated.View>
      {overlays}
    </SafeAreaView>
  );
}
