// Экран 11: чеки смены.
// Кассир видит все чеки и может их напечатать. Изменить или удалить чек можно только с правами админа
// (админ на смене или ввод PIN админа). Удалённый чек не пропадает: он зачёркнут, видно кто и когда.
// Все изменения пишутся в историю.
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, View, ScrollView, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp, type Order } from '@/state/app';
import { Txt } from '@/ui/Txt';
import { Icon, type IconName } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { AdminPin } from '@/ui/AdminPin';
import { haptic } from '@/lib/haptics';
import { usePrintOrder } from '@/lib/usePrintOrder';

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (ts: number) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

type Filter = 'all' | 'cash' | 'card' | 'qr' | 'deleted';

export default function ReceiptsScreen() {
  const { t, name, lineName, user, shift, summary, admin, adminLogout, deleteOrder, staff: staffList } = useApp();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = width < 360;
  const narrow = width < 400; // на телефоне «Печать» — только иконка, чтобы узбекские подписи помещались
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<number | null>(null); // раскрытый чек
  const [armed, setArmed] = useState<number | null>(null); // чек, который ждёт подтверждения удаления
  const [pinFor, setPinFor] = useState<null | (() => void)>(null); // что сделать после верного PIN
  const [toast, setToast] = useState<string | null>(null);
  const { print } = usePrintOrder();
  const printCopy = async (o: Order) => {
    setToast(t('prn.printing'));
    const err = await print(o, true);
    setToast(t(err ?? 'prn.printed'));
  };

  useEffect(() => {
    if (!user || !shift) router.replace('/');
  }, [user, shift]);
  useEffect(() => {
    if (armed == null) return;
    const id = setTimeout(() => setArmed(null), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const list = useMemo(() => {
    const all = summary?.orders ?? [];
    switch (filter) {
      case 'cash':
        return all.filter((o) => !o.deleted && o.parts.some((p) => p.method === 'cash'));
      case 'card':
        return all.filter((o) => !o.deleted && o.parts.some((p) => p.method === 'card'));
      case 'qr':
        return all.filter((o) => !o.deleted && o.parts.some((p) => p.method === 'click' || p.method === 'payme'));
      case 'deleted':
        return all.filter((o) => o.deleted);
      default:
        return all;
    }
  }, [summary, filter]);

  if (!user || !shift || !summary) return null;

  const staffName = (id: number) => {
    const s = staffList.find((x) => x.id === id);
    return s ? name(s) : '—';
  };
  const payText = (o: Order) =>
    o.parts.length > 1 ? o.parts.map((p) => `${t(`pay.${p.method}`)} ${money(p.amount)}`).join(' + ') : t(`pay.${o.parts[0]?.method ?? 'cash'}`);
  // Действие только для админа: если прав нет — сначала PIN админа
  const asAdmin = (fn: () => void) => {
    if (admin) fn();
    else setPinFor(() => fn);
  };

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: t('rc.all') },
    { id: 'cash', label: t('rc.cash') },
    { id: 'card', label: t('rc.card') },
    { id: 'qr', label: t('rc.qr') },
    { id: 'deleted', label: t('rc.deletedF') },
  ];

  const banner = admin ? (
    <Animated.View key="admin" entering={motion.fade()} style={{ borderRadius: 18, backgroundColor: colors.greenSoft, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="shield" size={20} color="#FFFFFF" stroke={2.2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="heavy" size={15} color={colors.greenInk} numberOfLines={2}>
          {t('rc.adminOn', { name: name(admin) })}
        </Txt>
        <Txt size={12} color={colors.greenInk}>
          {t('rc.adminHint')}
        </Txt>
      </View>
      {admin.id !== user.id ? (
        <PressableScale onPress={adminLogout} style={{ height: 38, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.green, backgroundColor: colors.card, justifyContent: 'center' }}>
          <Txt v="heavy" size={13} color={colors.greenInk}>
            {t('rc.exit')}
          </Txt>
        </PressableScale>
      ) : null}
    </Animated.View>
  ) : (
    <Animated.View key="cashier" entering={motion.fade()} style={{ borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="lock" size={20} stroke={2.2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="heavy" size={15} numberOfLines={1}>
          {t('rc.viewOnly')}
        </Txt>
        <Txt size={12} color={colors.muted}>
          {t('rc.viewHint')}
        </Txt>
      </View>
      <PressableScale onPress={() => setPinFor(() => () => {})} style={{ height: 38, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.strong, justifyContent: 'center', flexShrink: 0 }}>
        <Txt v="heavy" size={13} color={colors.onStrong} numberOfLines={1}>
          {t('rc.adminPin')}
        </Txt>
      </PressableScale>
    </Animated.View>
  );

  const action = (label: string, icon: IconName, onPress: () => void, tone: 'plain' | 'danger' | 'armed', locked?: boolean, iconOnly?: boolean) => (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        ...(iconOnly ? { width: 48, flexShrink: 0 } : { flex: 1, minWidth: 0 }),
        height: 42,
        borderRadius: 12,
        borderWidth: tone === 'plain' ? 1 : 0,
        borderColor: colors.lineStrong,
        backgroundColor: tone === 'armed' ? colors.red : tone === 'danger' ? (locked ? colors.divider : colors.redSoft) : colors.card,
        opacity: locked ? 0.5 : 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 6,
      }}
    >
      {iconOnly || !narrow ? <Icon name={locked ? 'lock' : icon} size={iconOnly ? 18 : 15} stroke={2.2} color={tone === 'armed' ? '#FFFFFF' : tone === 'danger' && !locked ? colors.redInk : colors.ink} /> : null}
      {iconOnly ? null : (
        <Txt v="heavy" size={13} numberOfLines={1} color={tone === 'armed' ? '#FFFFFF' : tone === 'danger' && !locked ? colors.redInk : colors.ink}>
          {label}
        </Txt>
      )}
    </PressableScale>
  );

  const row = (o: Order, first: boolean, last: boolean) => {
    const isOpen = open === o.no;
    const del = !!o.deleted;
    const sub = del
      ? t('rc.deleted', { name: staffName(o.deleted!.by), time: hm(o.deleted!.at) })
      : `${hm(o.createdAt)} · ${payText(o)}${o.edited ? ` · ${t('rc.edited', { name: staffName(o.edited.by) })}` : ''}`;
    return (
      <View
        style={{
          backgroundColor: colors.card,
          paddingHorizontal: 14,
          borderWidth: 1,
          borderTopWidth: first ? 1 : 0,
          borderColor: colors.line,
          borderBottomColor: last ? colors.line : colors.divider,
          borderTopLeftRadius: first ? 20 : 0,
          borderTopRightRadius: first ? 20 : 0,
          borderBottomLeftRadius: last ? 20 : 0,
          borderBottomRightRadius: last ? 20 : 0,
        }}
      >
        <PressableScale
          onPress={() => {
            setOpen(isOpen ? null : o.no);
            setArmed(null);
          }}
          scaleTo={0.99}
          dim={false}
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          style={{ minHeight: 58, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          <View style={{ flex: 1, minWidth: 0, opacity: del ? 0.75 : 1 }}>
            <Txt v={isOpen ? 'heavy' : 'bold'} size={15} style={del ? { textDecorationLine: 'line-through' } : undefined}>
              {t('rc.no', { no: o.no })}
            </Txt>
            <Txt size={12} color={del ? colors.redInk : colors.muted} numberOfLines={isOpen ? 3 : 1}>
              {sub}
            </Txt>
          </View>
          <Txt v="displayMedium" size={14} style={[{ opacity: del ? 0.75 : 1 }, del ? { textDecorationLine: 'line-through' } : null]}>
            {money(o.total)}
          </Txt>
          <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
            <Icon name="chevron" size={16} color={colors.muted} stroke={2.4} />
          </View>
        </PressableScale>

        {isOpen ? (
          <Animated.View entering={motion.fade()} style={{ paddingBottom: 12, gap: 10 }}>
            <View style={{ backgroundColor: colors.well, borderRadius: 14, padding: 12, gap: 6 }}>
              {o.lines.map((l) => {
                return (
                  <View key={l.id} style={{ flexDirection: 'row', gap: 8 }}>
                    <Txt size={14} style={{ flex: 1 }} numberOfLines={2}>
                      {lineName(l)} × {l.qty}
                    </Txt>
                    <Txt v="bold" size={14}>
                      {money(l.qty * l.price)}
                    </Txt>
                  </View>
                );
              })}
              <View style={{ height: 1, backgroundColor: colors.lineStrong, marginVertical: 2 }} />
              <Txt size={12} color={colors.muted}>
                {payText(o)}
                {o.change > 0 ? ` · ${t('rc.change', { sum: money(o.change) })}` : ''} · {staffName(o.staffId)}
              </Txt>
            </View>
            {del ? null : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {action(t('rc.print'), 'printer', () => printCopy(o), 'plain', false, narrow)}
                {action(t('rc.edit'), 'edit', () => asAdmin(() => router.push({ pathname: '/receipt-edit', params: { no: String(o.no) } })), 'plain', !admin)}
                {action(
                  armed === o.no ? t('rc.confirmDelete') : t('rc.delete'),
                  'trash',
                  () =>
                    asAdmin(() => {
                      if (armed === o.no) {
                        deleteOrder(o.no);
                        haptic.warning();
                        setArmed(null);
                      } else setArmed(o.no);
                    }),
                  armed === o.no ? 'armed' : 'danger',
                  !admin
                )}
              </View>
            )}
          </Animated.View>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* список создаёт только видимые чеки: длинная смена открывается так же быстро, как короткая */}
      <FlatList
        data={list}
        keyExtractor={(o) => `${o.createdAt}-${o.no}`}
        extraData={[open, armed, admin, narrow]}
        renderItem={({ item, index }) => row(item, index === 0, index === list.length - 1)}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={9}
        contentContainerStyle={{ padding: 16, paddingBottom: 28, width: '100%', maxWidth: 720, alignSelf: 'center' }}
        ListHeaderComponent={
          <View style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="back" size={22} stroke={2.4} />
              </PressableScale>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="display" size={compact ? 18 : 21} numberOfLines={1} accessibilityRole="header">
                  {t('rc.title')}
                </Txt>
                <Txt size={13} color={colors.muted} numberOfLines={1}>
                  {t('rc.sub', { name: name(user), n: summary.count, sum: money(summary.revenue) })}
                </Txt>
              </View>
            </View>

            <View style={{ marginTop: 14 }}>{banner}</View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              {filters.map((f) => {
                const on = f.id === filter;
                return (
                  <PressableScale
                    key={f.id}
                    onPress={() => {
                      setFilter(f.id);
                      setOpen(null);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={{ height: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.strong : colors.lineStrong, backgroundColor: on ? colors.strong : colors.card, justifyContent: 'center' }}
                  >
                    <Txt v="bold" size={13} color={on ? colors.onStrong : colors.ink} numberOfLines={1}>
                      {f.label}
                    </Txt>
                  </PressableScale>
                );
              })}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={[{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 20, alignItems: 'center', paddingVertical: 36, gap: 10 }, shadow.card()]}>
            <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="receipt" size={26} color={colors.muted} />
            </View>
            <Txt size={14} color={colors.muted}>
              {t('rc.empty')}
            </Txt>
          </View>
        }
        ListFooterComponent={
          <Txt size={12} color={colors.muted} style={{ marginTop: 12, marginHorizontal: 4, lineHeight: 18 }}>
            {t('rc.history')}
          </Txt>
        }
      />

      {toast ? (
        <Animated.View
          entering={motion.barIn()}
          exiting={motion.barOut()}
          pointerEvents="none"
          style={[{ position: 'absolute', left: 16, right: 16, bottom: 16 + insets.bottom, alignSelf: 'center', maxWidth: 480, backgroundColor: colors.strong, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow.raised()]}
        >
          <Icon name="printer" size={18} color={colors.onStrong} />
          <Txt v="bold" size={14} color={colors.onStrong} style={{ flex: 1 }}>
            {toast}
          </Txt>
        </Animated.View>
      ) : null}

      <AdminPin
        visible={pinFor != null}
        onClose={() => setPinFor(null)}
        onSuccess={() => {
          // права включены — выполняем то, ради чего просили PIN (через кадр, когда admin уже обновился)
          const fn = pinFor;
          setTimeout(() => fn?.(), 0);
        }}
      />
    </SafeAreaView>
  );
}
