// Поле для суммы в сумах. Пустое поле остаётся пустым (null) и показывает подсказку —
// сумма не «выскакивает» обратно, если кассир всё стёр.
import React, { useState } from 'react';
import { View, TextInput, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, money } from '@/theme/tokens';
import { Txt } from './Txt';

export function MoneyInput({
  value,
  onChange,
  size = 22,
  height = 56,
  unit,
  label,
  placeholder = '0',
  error,
  style,
  autoFocus,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  size?: number;
  height?: number;
  unit?: string;
  label: string;
  placeholder?: string;
  error?: boolean;
  style?: StyleProp<ViewStyle>;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const border = error ? colors.red : focused ? colors.coral : colors.field;
  return (
    <View
      style={[
        {
          height,
          borderRadius: 16,
          backgroundColor: colors.card,
          borderWidth: 2,
          borderColor: border,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          gap: 8,
        },
        style,
      ]}
    >
      <TextInput
        accessibilityLabel={label}
        value={value === null ? '' : money(value)}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeText={(v) => {
          const digits = v.replace(/\D/g, '').slice(0, 9);
          onChange(digits === '' ? null : Number(digits));
        }}
        keyboardType="number-pad"
        selectTextOnFocus
        style={{ flex: 1, minWidth: 0, width: '100%', fontFamily: fonts.display, fontSize: size, color: colors.ink, padding: 0 }}
      />
      {unit ? (
        <Txt v="bold" size={Math.max(13, Math.round(size * 0.55))} color={colors.muted}>
          {unit}
        </Txt>
      ) : null}
    </View>
  );
}
