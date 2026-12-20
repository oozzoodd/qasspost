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
import { menu, staff, venue } from '@/data/demo';
import { Txt } from '@/ui/Txt';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { haptic } from '@/lib/haptics';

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

// Сумма сдачи плавно «набегает» от нуля
function useCountUp(target: number, ms = 700, delay = 350) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (reduce || target === 0) return;
    let raf = 0;
    let start = 0;
    const timer = setTimeout(() => {
      const step = (ts: number) => {
        if (!start) start = ts;
        const p = Math.min(1, (ts - start) / ms);
        const eased = 1 - Math.pow(1 - p, 3);
        setV(Math.round((target * eased) / 100) * 100);
        if (p < 1) raf = requestAnimationFrame(step);
        else setV(target);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [target, ms, delay, reduce]);
  return reduce || target === 0 ? target : v;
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
  const { t, lastOrder, name } = useApp();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const order = lastOrder;
  const change = useCountUp(order?.change ?? 0);
  const [rw, setRw] = useState(0);

  useEffect(() => {
    haptic.success();
  }, []);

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
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', padding: 20, paddingTop: 28, width: '100%', maxWidth: wide ? 520 : undefined, alignSelf: 'center' }}>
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
                {money(change)}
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
              {venue.name}
            </Txt>
            <Txt size={12} color={colors.muted} style={{ textAlign: 'center', marginTop: 2 }}>
              {when} · {t('paid.cashier', { name: cashier })}
            </Txt>
            <View style={{ marginVertical: 12, borderTopWidth: 1, borderColor: colors.lineStrong }} />
            {order.lines.map((l) => {
              const it = menu.find((m) => m.id === l.id);
              return (
                <View key={l.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                  <Txt size={14}>
                    {it ? name(it) : '—'} × {l.qty}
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
            {t('paid.saved')}
          </Txt>
        </Animated.View>

        <Animated.View entering={motion.enter(300)} style={{ marginTop: 'auto', paddingTop: 20, width: '100%', flexDirection: width < 360 ? 'column' : 'row', gap: 10 }}>
          {/* На узком телефоне кнопки друг под другом, иначе узбекские подписи не помещаются */}
          <Button kind="secondary" icon="printer" title={t('paid.print')} size={15} style={width < 360 ? undefined : { flex: 1 }} onPress={() => {}} />
          <Button icon="plus" title={t('paid.new')} size={15} style={width < 360 ? undefined : { flex: 1 }} onPress={() => router.replace('/pos')} />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}
