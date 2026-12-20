// Четыре точки PIN-кода: заполняются по одной, при ошибке трясутся и краснеют, при успехе зеленеют.
import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/tokens';
import { motion } from '@/theme/motion';

export function PinDots({ count, state }: { count: number; state: 'idle' | 'error' | 'ok' }) {
  const shake = useSharedValue(0);
  const tone = useSharedValue(0); // 0 обычный, 1 ошибка, 2 успех
  useEffect(() => {
    if (state === 'error') {
      shake.value = withSequence(
        withTiming(-10, { duration: 50 }),
        withTiming(10, { duration: 60 }),
        withTiming(-7, { duration: 60 }),
        withTiming(7, { duration: 60 }),
        withTiming(0, { duration: 50 })
      );
      tone.value = withTiming(1, { duration: 80 });
    } else if (state === 'ok') {
      tone.value = withTiming(2, { duration: 140 });
    } else tone.value = withTiming(0, { duration: 140 });
  }, [state, shake, tone]);

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const fill = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(tone.value, [0, 1, 2], [colors.ink, colors.red, colors.green]),
  }));

  return (
    <Animated.View style={[{ flexDirection: 'row', gap: 20, height: 22, alignItems: 'center' }, row]}>
      {[0, 1, 2, 3].map((i) =>
        i < count ? (
          <Animated.View key={'f' + i} entering={motion.pop()} style={[{ width: 18, height: 18, borderRadius: 9 }, fill]} />
        ) : (
          <View key={'e' + i} style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.pinEmpty }} />
        )
      )}
    </Animated.View>
  );
}
