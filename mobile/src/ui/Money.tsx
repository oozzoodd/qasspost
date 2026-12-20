// Сумма в сумах. При изменении цифры мягко «прокатываются» снизу вверх,
// чтобы кассир сразу замечал, что итог поменялся.
import React from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { motion } from '@/theme/motion';
import { colors, fonts, money } from '@/theme/tokens';
import { Txt } from './Txt';

export function Money({
  value,
  size = 26,
  color,
  unit,
  unitColor,
  animate = true,
}: {
  value: number;
  size?: number;
  color?: string;
  unit?: string;
  unitColor?: string;
  animate?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
      <View style={{ overflow: 'hidden' }}>
        <Animated.Text
          key={animate ? value : 'static'}
          entering={animate ? motion.digits() : undefined}
          style={{ fontFamily: fonts.display, fontSize: size, color: color ?? colors.ink, lineHeight: Math.round(size * 1.2) }}
        >
          {money(value)}
        </Animated.Text>
      </View>
      {unit ? (
        <Txt v="semibold" size={Math.max(12, Math.round(size * 0.5))} color={unitColor ?? colors.muted}>
          {unit}
        </Txt>
      ) : null}
    </View>
  );
}
