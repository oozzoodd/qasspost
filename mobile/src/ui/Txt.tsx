// Текст в фирменных шрифтах. variant задаёт шрифт, size — размер.
import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { colors, fonts } from '@/theme/tokens';

type Variant = keyof typeof fonts;

export function Txt({
  v = 'regular',
  size = 15,
  color,
  style,
  ...rest
}: TextProps & { v?: Variant; size?: number; color?: string }) {
  const base: TextStyle = {
    fontFamily: fonts[v],
    fontSize: size,
    color: color ?? colors.ink,
    lineHeight: Math.round(size * (v.startsWith('display') ? 1.15 : 1.35)),
  };
  return <Text {...rest} style={[base, style]} />;
}
