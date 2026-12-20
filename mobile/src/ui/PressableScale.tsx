// Главная «живая» кнопка Qasso: при нажатии мягко проседает на пружине,
// слегка темнеет и даёт короткую вибрацию — как кнопки на iPhone.
import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { springs } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number; // насколько проседает (0.96 — обычная кнопка, 0.92 — плитка)
  feedback?: keyof typeof haptic | 'none';
  dim?: boolean; // затемнять при нажатии
};

export function PressableScale({
  children,
  style,
  scaleTo = 0.96,
  feedback = 'tap',
  dim = true,
  disabled,
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}: Props) {
  const s = useSharedValue(1);
  const o = useSharedValue(1);

  // Неактивная кнопка — бледная. Прозрачность задаём здесь же, иначе анимация нажатия её перебивает.
  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: s.value }],
    opacity: disabled ? 0.45 : o.value,
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        s.set(withSpring(scaleTo, springs.press));
        if (dim) o.set(withTiming(0.88, { duration: 90 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, springs.release));
        o.set(withTiming(1, { duration: 160 }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (feedback !== 'none') haptic[feedback]();
        onPress?.(e);
      }}
      style={[style, anim]}
    >
      {children}
    </AnimatedPressable>
  );
}
