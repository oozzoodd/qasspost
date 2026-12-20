// Небольшие общие детали интерфейса: цвета категорий, цифровая клавиатура, плашка «Онлайн».
import React, { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, useReducedMotion } from 'react-native-reanimated';
import { colors } from '@/theme/tokens';
import type { Tint } from '@/data/demo';
import { PressableScale } from './PressableScale';
import { Txt } from './Txt';
import { Icon } from './Icon';

// Цвета категорий (фон значка и цвет иконки) — зависят от темы
export function tint(t: Tint): { bg: string; fg: string } {
  switch (t) {
    case 'wrap':
      return { bg: colors.coralSoft, fg: colors.coralInk };
    case 'burger':
      return { bg: colors.goldSoft, fg: colors.burgerInk };
    case 'drink':
      return { bg: colors.blueSoft, fg: colors.blueInk };
    case 'snack':
      return { bg: colors.greenSoft, fg: colors.greenInk };
  }
}

// Цифровая клавиатура: 1–9, нижний ряд настраивается (например «000», «0», стереть)
export function Keypad({
  onKey,
  bottomLeft,
  keyHeight = 66,
  gap = 10,
  eraseLabel,
  style,
}: {
  onKey: (k: string) => void;
  bottomLeft?: { label: string; value: string; plain?: boolean };
  keyHeight?: number;
  gap?: number;
  eraseLabel: string;
  style?: StyleProp<ViewStyle>;
}) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const key = (label: string, value: string, opts?: { plain?: boolean }) => (
    <PressableScale
      key={value + label}
      onPress={() => onKey(value)}
      scaleTo={0.92}
      feedback="tap"
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        flexBasis: '30%',
        flexGrow: 1,
        height: keyHeight,
        borderRadius: 20,
        backgroundColor: opts?.plain ? 'transparent' : colors.card,
        borderWidth: opts?.plain ? 0 : 1,
        borderColor: colors.line,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
      }}
    >
      <Txt v={opts?.plain ? 'bold' : 'displayMedium'} size={opts?.plain ? 13 : 24} color={opts?.plain ? colors.muted : colors.ink} numberOfLines={1}>
        {label}
      </Txt>
    </PressableScale>
  );
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap }, style]}>
      {keys.map((k) => key(k, k))}
      {bottomLeft ? key(bottomLeft.label, bottomLeft.value, { plain: bottomLeft.plain }) : <View style={{ flexBasis: '30%', flexGrow: 1 }} />}
      {key('0', '0')}
      <PressableScale
        onPress={() => onKey('back')}
        scaleTo={0.92}
        accessibilityRole="button"
        accessibilityLabel={eraseLabel}
        style={{ flexBasis: '30%', flexGrow: 1, height: keyHeight, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft }}
      >
        <Icon name="erase" size={28} />
      </PressableScale>
    </View>
  );
}

// Плашка «Онлайн / Офлайн» с мягко пульсирующей точкой
export function NetPill({ online, label, onHero }: { online: boolean; label: string; onHero?: boolean }) {
  const reduce = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(withSequence(withTiming(0.35, { duration: 900 }), withTiming(1, { duration: 900 })), -1);
  }, [reduce, pulse]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const bg = online ? (onHero ? 'rgba(95,212,150,0.16)' : colors.greenSoft) : onHero ? 'rgba(255,182,39,0.16)' : colors.goldSoft;
  const fg = online ? (onHero ? '#7FE0AA' : colors.greenInk) : colors.goldInk;
  return (
    <View style={{ height: 32, paddingHorizontal: 12, borderRadius: 999, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: online ? colors.green : colors.gold }, dot]} />
      <Txt v="heavy" size={13} color={fg} numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
}
