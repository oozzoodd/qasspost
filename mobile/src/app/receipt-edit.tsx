// Экран 12: изменение чека — только для админа.
// Можно поменять количество блюд (или убрать блюдо) и способ оплаты.
// Сохранение записывается в историю: что было и что стало.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp, type OrderLine, type PayMethod, type PayPart } from '@/state/app';
import { menu } from '@/data/demo';
import { Txt } from '@/ui/Txt';
import { Icon, type IconName } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Button } from '@/ui/Button';
import { Stepper } from '@/ui/order';
import { PressableScale } from '@/ui/PressableScale';

const methodIcon: Record<PayMethod, IconName> = { cash: 'cash', card: 'card', click: 'qr', payme: 'qr' };
type Choice = PayMethod | 'keep';

// Если сумма чека поменялась, а оплата была смешанной — наличные оставляем как были (но не больше суммы),
// остаток переносим на второй способ.
function refit(parts: PayPart[], total: number): PayPart[] {
  if (parts.length < 2) return [{ method: parts[0]?.method ?? 'cash', amount: total }];
  const cash = Math.min(parts.find((p) => p.method === 'cash')?.amount ?? 0, total);
  const other = parts.find((p) => p.method !== 'cash')?.method ?? 'card';
  return [
    { method: 'cash' as PayMethod, amount: cash },
    { method: other, amount: total - cash },
  ].filter((p) => p.amount > 0);
}

export default function ReceiptEditScreen() {
  const { t, name, orders, admin, editOrder } = useApp();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const params = useLocalSearchParams<{ no: string }>();
  const order = orders.find((o) => o.no === Number(params.no));
  const mixed = (order?.parts.length ?? 0) > 1;

  const [lines, setLines] = useState<OrderLine[]>(order?.lines ?? []);
  const [choice, setChoice] = useState<Choice>(mixed ? 'keep' : (order?.parts[0]?.method ?? 'cash'));
  const saving = useRef(false);

  // Без прав админа или без чека здесь делать нечего
  useEffect(() => {
    if (!admin || !order || order.deleted) router.back();
  }, [admin, order]);

  const total = useMemo(() => lines.reduce((s, l) => s + l.qty * l.price, 0), [lines]);
  if (!admin || !order) return null;

  const setQty = (id: number, d: number) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, qty: Math.max(0, Math.min(99, l.qty + d)) } : l)));
  const kept = lines.filter((l) => l.qty > 0);
  const parts: PayPart[] = choice === 'keep' ? refit(order.parts, total) : [{ method: choice, amount: total }];
  const changed = JSON.stringify(kept) !== JSON.stringify(order.lines) || JSON.stringify(parts) !== JSON.stringify(order.parts);

  const save = () => {
    if (saving.current || kept.length === 0 || !changed) return;
    saving.current = true;
    editOrder(order.no, kept, parts);
    router.back();
  };

  const choices: { id: Choice; label: string; icon: IconName }[] = [
    ...(mixed ? [{ id: 'keep' as Choice, label: `${t('edit.mixed')} · ${order.parts.map((p) => t(`pay.${p.method}`)).join(' + ')}`, icon: 'cash' as IconName }] : []),
    ...(['cash', 'card', 'click', 'payme'] as PayMethod[]).map((m) => ({ id: m as Choice, label: t(`pay.${m}`), icon: methodIcon[m] })),
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: 20, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="back" size={22} stroke={2.4} />
          </PressableScale>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="display" size={compact ? 17 : 20} numberOfLines={2} accessibilityRole="header">
              {t('edit.title', { no: order.no })}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {t('rc.adminOn', { name: name(admin) })}
            </Txt>
          </View>
        </View>

        <Animated.View entering={motion.enter(40)} style={[{ marginTop: 14, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingTop: 12 }, shadow.card()]}>
          <Txt v="heavy" size={15}>
            {t('edit.items')}
          </Txt>
          {lines.map((l, i) => {
            const m = menu.find((x) => x.id === l.id);
            const label = m ? name(m) : '—';
            const gone = l.qty === 0;
            return (
              <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: i === lines.length - 1 ? 0 : 1, borderBottomColor: colors.divider, opacity: gone ? 0.5 : 1 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="bold" size={15} numberOfLines={2} style={gone ? { textDecorationLine: 'line-through' } : undefined}>
                    {label}
                  </Txt>
                  <Txt size={13} color={colors.muted}>
                    {money(l.price)} {t('sum')}
                  </Txt>
                </View>
                {gone ? (
                  <PressableScale onPress={() => setQty(l.id, 1)} accessibilityRole="button" accessibilityLabel={`${t('pos.addOne')}: ${label}`} style={{ height: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, justifyContent: 'center' }}>
                    <Icon name="plus" size={18} stroke={2.6} />
                  </PressableScale>
                ) : (
                  <Stepper qty={l.qty} onDec={() => setQty(l.id, -1)} onInc={() => setQty(l.id, 1)} decLabel={`${t('pos.removeOne')}: ${label}`} incLabel={`${t('pos.addOne')}: ${label}`} />
                )}
              </View>
            );
          })}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.lineStrong, gap: 10 }}>
            <View style={{ flexShrink: 1 }}>
              <Txt v="heavy" size={16}>
                {t('pos.total')}
              </Txt>
              {total !== order.total ? (
                <Txt size={12} color={colors.muted}>
                  {t('edit.was', { sum: money(order.total) })}
                </Txt>
              ) : null}
            </View>
            <Money value={total} size={compact ? 22 : 26} unit={t('sum')} />
          </View>
        </Animated.View>

        {kept.length === 0 ? (
          <Animated.View entering={motion.fade()} style={{ marginTop: 10, borderRadius: 14, backgroundColor: colors.redSoft, padding: 12, flexDirection: 'row', gap: 8 }}>
            <Icon name="alert" size={16} color={colors.redInk} stroke={2.4} />
            <Txt v="bold" size={13} color={colors.redInk} style={{ flex: 1 }}>
              {t('edit.empty')}
            </Txt>
          </Animated.View>
        ) : null}

        <Animated.View entering={motion.enter(80)} style={[{ marginTop: 14, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 }, shadow.card()]}>
          <Txt v="heavy" size={15}>
            {t('edit.method')}
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {choices.map((c) => {
              const on = c.id === choice;
              return (
                <PressableScale
                  key={c.id}
                  onPress={() => setChoice(c.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={{
                    flexBasis: c.id === 'keep' ? '100%' : '45%',
                    flexGrow: 1,
                    minHeight: 50,
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: on ? colors.coral : colors.lineStrong,
                    backgroundColor: on ? colors.coralSoft : colors.card,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                  }}
                >
                  <Icon name={c.icon} size={18} stroke={1.9} />
                  <Txt v="heavy" size={14} numberOfLines={2} style={{ flexShrink: 1, textAlign: 'center' }}>
                    {c.label}
                  </Txt>
                </PressableScale>
              );
            })}
          </View>
          {parts.length > 1 ? (
            <Txt size={13} color={colors.muted}>
              {parts.map((p) => `${t(`pay.${p.method}`)} ${money(p.amount)}`).join(' + ')} {t('sum')}
            </Txt>
          ) : null}
        </Animated.View>

        <View style={{ flexGrow: 1, minHeight: 18 }} />
        <Button title={t('edit.save')} icon="check" disabled={kept.length === 0 || !changed} onPress={save} />
      </ScrollView>
    </SafeAreaView>
  );
}
