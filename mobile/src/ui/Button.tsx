// Кнопки Qasso: primary — коралловая с тёмно-синим текстом, secondary — обычная, dark — контрастная.
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadow } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Txt } from './Txt';
import { Icon, type IconName } from './Icon';

type Kind = 'primary' | 'secondary' | 'dark' | 'ghost' | 'outline';

// Цвета читаются при каждой отрисовке — так кнопка сразу подстраивается под тему
function look(kind: Kind): { bg: string; fg: string; border?: string; shadow?: object } {
  switch (kind) {
    case 'primary':
      return { bg: colors.coral, fg: colors.onCoral, shadow: shadow.coral() };
    case 'secondary':
      return { bg: colors.card, fg: colors.ink, border: colors.lineStrong };
    case 'dark':
      return { bg: colors.strong, fg: colors.onStrong };
    case 'ghost':
      return { bg: 'transparent', fg: colors.coralInk };
    case 'outline':
      return { bg: colors.card, fg: colors.ink, border: colors.ink };
  }
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  iconRight,
  height = 58,
  size = 17,
  disabled,
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  kind?: Kind;
  icon?: IconName;
  iconRight?: boolean;
  height?: number;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const l = look(kind);
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      feedback={kind === 'primary' ? 'press' : 'tap'}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={[
        {
          height,
          borderRadius: height >= 56 ? 18 : radius.md,
          backgroundColor: l.bg,
          borderWidth: l.border ? (kind === 'outline' ? 2 : 1) : 0,
          borderColor: l.border,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 16,
        },
        disabled ? null : l.shadow,
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' }}>
        {icon && !iconRight ? <Icon name={icon} size={20} color={l.fg} stroke={2.4} /> : null}
        <Txt v="heavy" size={size} color={l.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
          {title}
        </Txt>
        {icon && iconRight ? <Icon name={icon} size={20} color={l.fg} stroke={2.4} /> : null}
      </View>
    </PressableScale>
  );
}
