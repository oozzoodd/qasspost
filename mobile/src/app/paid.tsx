// Экран 6: «Оплачено». Праздничная галочка, крупная сдача и чек.
import React, { useEffect, useState } from 'react';
import { View, ScrollView, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp, type PayMethod } from '@/state/app';
import { Txt } from '@/ui/Txt';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { haptic } from '@/lib/haptics';
import { takeAutoPrint } from '@/lib/printer';
import { usePrintOrder } from '@/lib/usePrintOrder';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_LEN = 26;

function Ring({ delay }: { delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1200, easing: Easing.out(Easing.quad) }), 1, false));
  }, [delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: (1 - v.value) * 0.5, transform: [{ scale: 1 + v.value * 0.6 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: 104, height: 104, borderRadius: 52, borderWidth: 3, borderColor: colors.green }, st]} />;
}

function SuccessBadge() {
  const reduce = useReducedMotion();
  const draw = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) draw.value = withDelay(220, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
  }, [reduce, draw]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LEN * (1 - draw.value) }));
  return (
    <View style={{ width: 160, height: 160, alignItems: 'center', justifyContent: 'center' }}>
      {reduce ? null : (
        <>
          <Ring delay={250} />
          <Ring delay={650} />
        </>
      )}
      <Animated.View
        entering={reduce ? undefined : motion.pop()}
        style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', borderWidth: 10, borderColor: colors.greenSoft }}
        accessibilityRole="image"
        accessibilityLabel="OK"
      >
        <Svg width={46} height={46} viewBox="0 0 24 24" fill="none">
          <AnimatedPath d="M5 12.5l4.5 4.5L19 7.5" stroke="#FFFFFF" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={CHECK_LEN} animatedProps={props} />
        </Svg>
      </Animated.View>
    </View>
  );
}

function Zigzag({ width, color }: { width: number; color: string }) {
  let d = `M0 0H${width}`;
  for (let x = width; x > 0; x -= 14) d += `L${x - 7} 12L${Math.max(0, x - 14)} 0`;
  return (
    <Svg width={width} height={12} viewBox={`0 0 ${width} 12`}>
      <Path d={d + 'Z'} fill={color} />
    </Svg>
  );
}

export default function PaidScreen() {
  const { t, lastOrder, name, lineName, staff, venueName, mode } = useApp();
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const low = height < 780; // невысокий экран: меньше пустого места сверху
  const stack = width < 430; // на телефоне кнопки друг под другом, иначе узбекские подписи не помещаются
  const order = lastOrder;
  const [rw, setRw] = useState(0);

  useEffect(() => {
    haptic.success();
  }, []);

  // Принтер выбран и включена печать после оплаты — чек выходит сам
  const { print, state: printing, error: printError } = usePrintOrder();
  useEffect(() => {
    if (!order) return;
    takeAutoPrint(order.createdAt).then((yes) => {
      if (yes) print(order);
    });
  }, [order, print]);

  if (!order) return null;

  const who = staff.find((s) => s.id === order.staffId);
  const cashier = who ? name(who) : '';
  const d = new Date(order.createdAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const when = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const mLabel = (m: PayMethod) => (m === 'cash' || m === 'card' ? t(`pay.${m}`).toLowerCase() : t(`pay.${m}`));
  const methodText = order.parts.map((p) => mLabel(p.method)).join(' + ');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', padding: 20, paddingTop: low ? 4 : 28, paddingBottom: 12, width: '100%', maxWidth: wide ? 520 : undefined, alignSelf: 'center' }}>
        <SuccessBadge />
        <Animated.View entering={motion.enter(120)} style={{ alignItems: 'center' }}>
          <Txt v="display" size={28} accessibilityRole="header">
            {t('paid.title')}
          </Txt>
          <Txt size={15} color={colors.muted} style={{ marginTop: 4 }}>
            {t('paid.sub', { no: order.no, method: methodText })}
          </Txt>
        </Animated.View>

        {order.change > 0 ? (
          <Animated.View
            entering={motion.enter(180)}
            style={{ marginTop: 20, width: '100%', borderRadius: 22, backgroundColor: colors.goldSoft, paddingVertical: 16, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Txt v="heavy" size={15} color={colors.goldInk}>
              {t('paid.giveChange')}
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Txt v="display" size={32}>
                {money(order.change)}
              </Txt>
              <Txt v="semibold" size={14} color={colors.muted}>
                {t('sum')}
              </Txt>
            </View>
          </Animated.View>
        ) : null}

        <Animated.View entering={motion.enter(240)} onLayout={(e) => setRw(Math.round(e.nativeEvent.layout.width))} style={[{ marginTop: 16, width: '100%' }, shadow.card()]}>
          <View style={{ backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 12 }}>
            <Txt v="heavy" size={16} style={{ textAlign: 'center' }}>
              {venueName}
            </Txt>
            <Txt size={12} color={colors.muted} style={{ textAlign: 'center', marginTop: 2 }}>
              {when} · {t('paid.cashier', { name: cashier })}
            </Txt>
            <View style={{ marginVertical: 12, borderTopWidth: 1, borderColor: colors.lineStrong }} />
            {order.lines.map((l) => {
              return (
                <View key={l.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                  <Txt size={14}>
                    {lineName(l)} × {l.qty}
                  </Txt>
                  <Txt v="bold" size={14}>
                    {money(l.qty * l.price)}
                  </Txt>
                </View>
              );
            })}
            <View style={{ marginVertical: 12, borderTopWidth: 1, borderColor: colors.lineStrong }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
              <Txt v="heavy" size={15}>
                {t('paid.total')}
              </Txt>
              <Txt v="heavy" size={15}>
                {money(order.total)}
              </Txt>
            </View>
            {order.parts.map((p) => (
              <View key={p.method} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                <Txt size={14} color={colors.muted}>
                  {t(`pay.${p.method}`)}
                </Txt>
                <Txt size={14} color={colors.muted}>
                  {money(p.method === 'cash' && order.cashReceived ? order.cashReceived : p.amount)}
                </Txt>
              </View>
            ))}
            {order.change > 0 ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                <Txt size={14} color={colors.muted}>
                  {t('pay.change')}
                </Txt>
                <Txt size={14} color={colors.muted}>
                  {money(order.change)}
                </Txt>
              </View>
            ) : null}
          </View>
          {rw > 0 ? <Zigzag width={rw} color={colors.card} /> : null}
        </Animated.View>

        <Animated.View entering={motion.fade(300)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingHorizontal: 8 }}>
          <Icon name="check" size={16} color={colors.greenInk} stroke={2.6} />
          <Txt size={12} color={colors.muted} style={{ flexShrink: 1 }}>
            {t(mode === 'demo' ? 'paid.demo' : 'paid.saved')}
          </Txt>
        </Animated.View>
      </ScrollView>

      {/* Кнопки всегда на виду: длинный чек прокручивается над ними */}
      <View style={{ width: '100%', maxWidth: wide ? 520 : undefined, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14 }}>
        {printError ? (
          <PressableScale onPress={() => router.push('/printer')} accessibilityRole="button" style={{ marginBottom: 10, width: '100%', borderRadius: 14, backgroundColor: colors.goldSoft, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="alert" size={18} color={colors.goldInk} />
            <Txt v="semibold" size={13} color={colors.goldInk} style={{ flex: 1 }}>
              {t(printError)}
            </Txt>
            <Icon name="chevron" size={14} color={colors.goldInk} stroke={2.4} />
          </PressableScale>
        ) : null}

        <Animated.View entering={motion.enter(300)} style={{ width: '100%', flexDirection: stack ? 'column' : 'row', gap: 10 }}>
          <Button
            kind="secondary"
            icon={printing === 'done' ? 'check' : 'printer'}
            title={printing === 'busy' ? t('prn.printing') : printing === 'done' ? t('prn.again') : t('paid.print')}
            size={15}
            style={stack ? undefined : { flex: 1 }}
            disabled={printing === 'busy'}
            onPress={() => print(order, printing === 'done')}
          />
          <Button icon="plus" title={t('paid.new')} size={15} style={stack ? undefined : { flex: 1 }} onPress={() => router.dismissTo('/pos')} />
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}
