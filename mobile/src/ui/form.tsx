// Общие части форм: поле ввода, карточка-раздел, сетка иконок.
import React, { useState } from 'react';
import { View, TextInput } from 'react-native';
import { colors, fonts, shadow } from '@/theme/tokens';
import { Txt } from './Txt';
import { Icon, foodIcons, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { tint } from './parts';

export function Field({ label, value, onChange, placeholder, error, maxLength = 40 }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; error?: boolean; maxLength?: number }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Txt v="bold" size={14}>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.pinEmpty}
        accessibilityLabel={label}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        maxLength={maxLength}
        style={{
          height: 50,
          borderRadius: 14,
          borderWidth: focus || error ? 2 : 1,
          borderColor: error ? colors.red : focus ? colors.ink : colors.field,
          backgroundColor: colors.card,
          paddingHorizontal: 14,
          fontFamily: fonts.semibold,
          fontSize: 16,
          color: colors.ink,
        }}
      />
    </View>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={[{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 12 }, shadow.card()]}>
      <View style={{ gap: 2 }}>
        <Txt v="heavy" size={15}>
          {title}
        </Txt>
        {hint ? (
          <Txt size={12} color={colors.muted}>
            {hint}
          </Txt>
        ) : null}
      </View>
      {children}
    </View>
  );
}

// Сетка иконок для выбора
export function IconGrid({ value, onChange, tintName }: { value: IconName; onChange: (i: IconName) => void; tintName: Parameters<typeof tint>[0] }) {
  const c = tint(tintName);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {foodIcons.map((i) => {
        const on = i === value;
        return (
          <PressableScale
            key={i}
            onPress={() => onChange(i)}
            scaleTo={0.9}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={i}
            style={{ width: 46, height: 46, borderRadius: 14, borderWidth: 2, borderColor: on ? colors.coral : 'transparent', backgroundColor: on ? c.bg : colors.well, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={i} size={22} color={on ? c.fg : colors.muted} stroke={1.9} />
          </PressableScale>
        );
      })}
    </View>
  );
}
