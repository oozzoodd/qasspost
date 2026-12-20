// Поле для количества: можно вводить дробные числа (4,2 кг). Пустое поле — null.
import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { colors, fonts } from '@/theme/tokens';
import { num, parseNum } from '@/lib/units';
import { Txt } from './Txt';

export function QtyInput({
  value,
  onChange,
  unit,
  label,
  placeholder = '0',
  decimals = true,
  height = 52,
  size = 18,
  error,
  autoFocus,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  unit: string;
  label: string;
  placeholder?: string;
  decimals?: boolean;
  height?: number;
  size?: number;
  error?: boolean;
  autoFocus?: boolean;
}) {
  // храним то, что человек печатает («4,»), а наружу отдаём число
  const [text, setText] = useState(value == null ? '' : num(value, 3).replace(/\s/g, ''));
  const [focus, setFocus] = useState(false);
  return (
    <View
      style={{
        height,
        borderRadius: 14,
        borderWidth: focus || error ? 2 : 1,
        borderColor: error ? colors.red : focus ? colors.ink : colors.field,
        backgroundColor: colors.card,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <TextInput
        value={text}
        onChangeText={(s) => {
          const clean = decimals ? s.replace(/[^0-9.,]/g, '').replace(/([.,].*)[.,]/, '$1') : s.replace(/\D/g, '');
          setText(clean);
          onChange(parseNum(clean));
        }}
        keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
        placeholder={placeholder}
        placeholderTextColor={colors.pinEmpty}
        accessibilityLabel={label}
        autoFocus={autoFocus}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        maxLength={9}
        style={{ flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: size, color: colors.ink, padding: 0 }}
      />
      <Txt v="bold" size={14} color={colors.muted}>
        {unit}
      </Txt>
    </View>
  );
}
