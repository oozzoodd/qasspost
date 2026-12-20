// Переключатель из 2–3 вариантов. Белая «подложка» плавно переезжает на выбранный вариант.
import React, { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors, springs } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';
import { Txt } from './Txt';

const PAD = 4;
const GAP = 4;

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  height = 44,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  height?: number;
}) {
  const [w, setW] = useState(0);
  const n = options.length;
  const segW = w > 0 ? (w - PAD * 2 - GAP * (n - 1)) / n : 0;
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useSharedValue(0);

  useEffect(() => {
    x.value = withSpring(idx * (segW + GAP), springs.soft);
  }, [idx, segW, x]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ backgroundColor: colors.soft, borderRadius: 14, padding: PAD, height: height + PAD * 2, flexDirection: 'row', gap: GAP }}
    >
      {segW > 0 ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: PAD,
              top: PAD,
              width: segW,
              height,
              borderRadius: 11,
              backgroundColor: colors.card,
              shadowColor: colors.shadow,
              shadowOpacity: 0.1,
              shadowRadius: 3,
              shadowOffset: { width: 0, height: 1 },
              elevation: 2,
            },
            pill,
          ]}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) {
                haptic.select();
                onChange(o.value);
              }
            }}
            style={{ flex: 1, height, alignItems: 'center', justifyContent: 'center' }}
          >
            <Txt v="heavy" size={14} color={on ? colors.ink : colors.muted} numberOfLines={1}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
