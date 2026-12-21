// Экран 10: закрытие смены.
// Выручка и средний чек, разбивка по способам оплаты, переход к чекам смены,
// пересчёт наличных (недостача / излишек) и кнопка «Закрыть смену» с подтверждением.
import React, { useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp, type PayMethod } from '@/state/app';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Button } from '@/ui/Button';
import { MoneyInput } from '@/ui/MoneyInput';
import { PressableScale } from '@/ui/PressableScale';
import { haptic } from '@/lib/haptics';
import { KeyboardScroll } from '@/ui/KeyboardScroll';

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const METHODS: PayMethod[] = ['cash', 'card', 'click', 'payme'];

export default function ShiftCloseScreen() {
  const { t, name, user, shift, summary, closeShift, logout } = useApp();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const [now, setNow] = useState(new Date());
  const [actual, setActual] = useState<number | null>(null);
  const [armed, setArmed] = useState(false); // первое нажатие «Закрыть» — просим подтвердить
  const [done, setDone] = useState(false);
  const closing = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  useEffect(() => {
    if (!done && (!user || !shift)) router.replace('/');
  }, [user, shift, done]);

  if (!user || !shift || !summary) return null;

  const color: Record<PayMethod, string> = { cash: colors.strong, card: colors.coral, click: colors.gold, payme: '#8FA0C2' };
  const diff = actual == null ? null : actual - summary.cashExpected;
  // частая ошибка: вместо наличных вводят всю выручку (с картой, Click и Payme)
  const wholeRevenue = actual != null && actual !== summary.cashExpected && summary.revenue !== summary.cashSales && (actual === summary.revenue || actual === summary.revenue + shift.cashStart);

  const onClose = () => {
    if (actual == null || closing.current) return;
    if (!armed) {
      setArmed(true);
      haptic.warning();
      return;
    }
    closing.current = true;
    setDone(true); // кнопка на миг становится «Смена закрыта» с галочкой
    haptic.success();
    setTimeout(() => {
      // закрываем смену и выходим одновременно, чтобы касса под этим экраном не успела открыть «Открытие смены»
      closeShift(actual);
      logout();
      if (router.canDismiss()) router.dismissAll();
      router.replace('/login');
    }, 700);
  };

  const card = [{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16 }, shadow.card()];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardScroll contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: 20, width: '100%', maxWidth: 560, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {/* Шапка */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="back" size={22} stroke={2.4} />
          </PressableScale>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="display" size={compact ? 18 : 21} numberOfLines={1} accessibilityRole="header">
              {t('close.title')}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {name(user)} · {hm(new Date(shift.openedAt))} – {hm(now)}
            </Txt>
          </View>
        </View>

        {/* Выручка */}
        <Animated.View entering={motion.enter(40)} style={{ marginTop: 14, backgroundColor: colors.hero, borderRadius: 24, padding: 20, overflow: 'hidden' }}>
          <View pointerEvents="none" style={{ position: 'absolute', right: -50, top: -70, width: 170, height: 170, borderRadius: 85, borderWidth: 28, borderColor: 'rgba(255,106,69,0.16)' }} />
          <Txt v="semibold" size={14} color={colors.heroMuted}>
            {t('close.revenue')}
          </Txt>
          <View style={{ marginTop: 6 }}>
            <Money value={summary.revenue} size={compact ? 28 : 34} color={colors.onHero} unit={t('sum')} unitColor={colors.heroMuted} animate={false} />
          </View>
          <View style={{ marginTop: 16, flexDirection: 'row', gap: 10 }}>
            {[
              { label: t('close.orders'), value: String(summary.count) },
              { label: t('close.avg'), value: money(summary.avg) },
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
        </Animated.View>

        {/* По способам оплаты */}
        <Animated.View entering={motion.enter(80)} style={[card, { marginTop: 14 }]}>
          <Txt v="heavy" size={15}>
            {t('close.byMethod')}
          </Txt>
          {summary.revenue > 0 ? (
            <>
              <View style={{ marginTop: 12, height: 12, borderRadius: 999, overflow: 'hidden', flexDirection: 'row', gap: 3 }}>
                {METHODS.filter((m) => summary.byMethod[m] > 0).map((m) => (
                  <View key={m} style={{ flex: summary.byMethod[m], backgroundColor: color[m] }} />
                ))}
              </View>
              <View style={{ marginTop: 8 }}>
                {METHODS.map((m) => (
                  <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 32 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color[m] }} />
                    <Txt v="semibold" size={14} style={{ flex: 1 }}>
                      {t(`pay.${m}`)}
                    </Txt>
                    <Txt v="heavy" size={14} color={summary.byMethod[m] ? colors.ink : colors.muted}>
                      {money(summary.byMethod[m])}
                    </Txt>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Txt size={14} color={colors.muted} style={{ marginTop: 8 }}>
              {t('close.noSales')}
            </Txt>
          )}
        </Animated.View>

        {/* Чеки за смену */}
        <Animated.View entering={motion.enter(120)}>
          <PressableScale
            onPress={() => router.push('/receipts')}
            scaleTo={0.98}
            accessibilityRole="button"
            style={[{ marginTop: 10, height: 54, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow.card()]}
          >
            <Icon name="receipt" size={20} />
            <Txt v="heavy" size={15} style={{ flex: 1 }} numberOfLines={1}>
              {t('close.receipts')}
            </Txt>
            <Txt v="bold" size={14} color={colors.muted}>
              {summary.orders.length}
            </Txt>
            <Icon name="chevron" size={16} color={colors.muted} stroke={2.4} />
          </PressableScale>
        </Animated.View>

        {/* Пересчёт наличных */}
        <Animated.View entering={motion.enter(160)} style={[card, { marginTop: 10, gap: 10 }]}>
          {[
            { label: t('close.cashStart'), value: shift.cashStart },
            { label: t('close.cashSales'), value: summary.cashSales },
          ].map((r) => (
            <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Txt v="semibold" size={14} color={colors.muted} style={{ flexShrink: 1 }}>
                {r.label}
              </Txt>
              <Txt v="bold" size={14}>
                {money(r.value)} {t('sum')}
              </Txt>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.divider }}>
            <Txt v="bold" size={14} style={{ flexShrink: 1 }}>
              {t('close.expected')}
            </Txt>
            <Txt v="heavy" size={14}>
              {money(summary.cashExpected)} {t('sum')}
            </Txt>
          </View>
          <Txt v="bold" size={14} style={{ marginTop: 4 }}>
            {t('close.actual')}
          </Txt>
          <MoneyInput value={actual} onChange={setActual} size={compact ? 20 : 22} height={56} unit={t('sum')} label={t('close.actual')} placeholder={money(summary.cashExpected)} error={diff != null && diff < 0} />
          <Txt size={13} color={colors.muted}>
            {t('close.enter')}
          </Txt>
          {wholeRevenue ? (
            <Animated.View entering={motion.fade()} style={{ padding: 12, borderRadius: 12, gap: 10, backgroundColor: colors.blueSoft }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Icon name="alert" size={16} stroke={2.4} color={colors.blueInk} />
                <Txt v="bold" size={13} color={colors.blueInk} style={{ flex: 1 }}>
                  {t('close.wholeRevenue', { sum: money(summary.cashExpected) })}
                </Txt>
              </View>
              {/* одно нажатие — и в поле правильная сумма наличных */}
              <PressableScale
                onPress={() => {
                  haptic.select();
                  setActual(summary.cashExpected);
                }}
                scaleTo={0.97}
                accessibilityRole="button"
                style={{ height: 44, borderRadius: 12, backgroundColor: colors.blueInk, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}
              >
                <Txt v="heavy" size={14} color="#FFFFFF" numberOfLines={1}>
                  {t('close.fixTo', { sum: money(summary.cashExpected) })}
                </Txt>
              </PressableScale>
            </Animated.View>
          ) : null}
          {diff == null ? null : (
            <Animated.View
              key={diff === 0 ? 'ok' : diff < 0 ? 'short' : 'over'}
              entering={motion.fade()}
              style={{
                minHeight: 38,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: diff === 0 ? colors.greenSoft : diff < 0 ? colors.redSoft : colors.goldSoft,
              }}
            >
              <Icon name={diff === 0 ? 'check' : 'alert'} size={16} stroke={2.4} color={diff === 0 ? colors.greenInk : diff < 0 ? colors.redInk : colors.goldInk} />
              <Txt v="heavy" size={14} color={diff === 0 ? colors.greenInk : diff < 0 ? colors.redInk : colors.goldInk} style={{ flexShrink: 1 }}>
                {diff === 0 ? t('close.ok') : diff < 0 ? t('close.short', { sum: money(-diff) }) : t('close.over', { sum: money(diff) })}
              </Txt>
            </Animated.View>
          )}
        </Animated.View>

        <View style={{ flexGrow: 1, minHeight: 18 }} />
        <Button
          kind={armed || done ? 'dark' : 'primary'}
          icon={done ? 'check' : 'lock'}
          title={done ? t('close.done') : armed ? t('close.confirm') : t('close.button')}
          size={compact ? 15 : 17}
          disabled={actual == null}
          onPress={onClose}
        />
      </KeyboardScroll>
    </SafeAreaView>
  );
}
