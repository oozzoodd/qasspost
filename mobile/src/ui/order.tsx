// Состав заказа: строки с кнопками «−» и «+», и кнопка «Очистить» с подтверждением.
// Используется в панели заказа на планшете и в окне заказа на телефоне.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeOutLeft } from 'react-native-reanimated';
import { motion } from '@/theme/motion';
import { colors, fonts, money, shadow } from '@/theme/tokens';
import type { MenuItem } from '@/data/demo';
import { Txt } from './Txt';
import { Icon } from './Icon';
import { Money } from './Money';
import { PressableScale } from './PressableScale';


export function Stepper({ qty, onDec, onInc, decLabel, incLabel }: { qty: number; onDec: () => void; onInc: () => void; decLabel: string; incLabel: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.well, borderRadius: 12, padding: 2 }}>
      <PressableScale onPress={onDec} scaleTo={0.85} feedback={qty <= 1 ? 'warning' : 'tap'} accessibilityRole="button" accessibilityLabel={decLabel} style={{ width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={qty <= 1 ? 'trash' : 'minus'} size={18} stroke={2.4} color={qty <= 1 ? colors.red : colors.ink} />
      </PressableScale>
      <View style={{ minWidth: 24, alignItems: 'center', overflow: 'hidden' }}>
        <Animated.Text key={qty} entering={motion.digits()} style={{ fontFamily: fonts.heavy, fontSize: 16, color: colors.ink }}>
          {qty}
        </Animated.Text>
      </View>
      <PressableScale onPress={onInc} scaleTo={0.85} accessibilityRole="button" accessibilityLabel={incLabel} style={[{ width: 40, height: 40, borderRadius: 10, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }, shadow.card()]}>
        <Icon name="plus" size={18} stroke={2.6} />
      </PressableScale>
    </View>
  );
}

type Line = { id: number; qty: number; price: number; item: MenuItem };

export function OrderLines({
  lines,
  label,
  onDec,
  onInc,
  sum,
  emptyText,
  decLabel,
  incLabel,
}: {
  lines: Line[];
  label: (item: MenuItem) => string;
  onDec: (id: number) => void;
  onInc: (id: number) => void;
  sum: string;
  emptyText: string;
  decLabel: string;
  incLabel: string;
}) {
  if (lines.length === 0) {
    return (
      <Animated.View entering={motion.fade()} style={{ alignItems: 'center', paddingVertical: 48, gap: 12 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="receipt" size={30} color={colors.muted} />
        </View>
        <Txt size={14} color={colors.muted} style={{ textAlign: 'center', maxWidth: 240 }}>
          {emptyText}
        </Txt>
      </Animated.View>
    );
  }
  return (
    <View>
      {lines.map((l) => (
        <Animated.View
          key={l.id}
          layout={motion.layout()}
          entering={motion.fade()}
          exiting={FadeOutLeft.duration(160)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.divider }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="bold" size={15} numberOfLines={2}>
              {label(l.item)}
            </Txt>
            <Txt size={13} color={colors.muted}>
              {money(l.price)} {sum}
            </Txt>
          </View>
          <Stepper qty={l.qty} onDec={() => onDec(l.id)} onInc={() => onInc(l.id)} decLabel={`${decLabel}: ${label(l.item)}`} incLabel={`${incLabel}: ${label(l.item)}`} />
          <View style={{ width: 76, alignItems: 'flex-end' }}>
            <Money value={l.qty * l.price} size={14} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

// «Очистить» — с первого нажатия только спрашивает «Точно?», чтобы не стереть заказ случайно
// compact — на узком экране показываем только корзину, а подпись появляется лишь при подтверждении
export function ClearButton({ onClear, label, confirmLabel, compact }: { onClear: () => void; label: string; confirmLabel: string; compact?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  return (
    <PressableScale
      onPress={() => {
        if (armed) {
          setArmed(false);
          onClear();
        } else setArmed(true);
      }}
      feedback={armed ? 'error' : 'warning'}
      accessibilityRole="button"
      accessibilityLabel={armed ? confirmLabel : label}
      style={{ height: 38, minWidth: 38, alignItems: 'center', flexShrink: 0, paddingHorizontal: compact && !armed ? 0 : 12, borderRadius: 12, justifyContent: 'center', backgroundColor: armed ? colors.redSoft : 'transparent' }}
    >
      <Animated.View key={armed ? 'a' : 'b'} entering={motion.fade()} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="trash" size={16} color={armed ? colors.redInk : colors.coralInk} stroke={2.2} />
        {compact && !armed ? null : (
          <Txt v="bold" size={14} color={armed ? colors.redInk : colors.coralInk} numberOfLines={1}>
            {armed ? confirmLabel : label}
          </Txt>
        )}
      </Animated.View>
    </PressableScale>
  );
}
