// QR заведения крупно, на белом фоне (иначе в тёмной теме камера его не прочитает), и сумма для покупателя.
import React from 'react';
import { Image, View } from 'react-native';
import { colors, money } from '@/theme/tokens';
import { useApp } from '@/state/app';
import { Txt } from './Txt';

export function QrCard({ uri, sum, size }: { uri: string; sum: number; size: number }) {
  const { t } = useApp();
  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
        <Image source={{ uri }} style={{ width: size, height: size }} resizeMode="contain" accessibilityLabel={t('qr.title')} />
      </View>
      <Txt v="heavy" size={16} style={{ textAlign: 'center' }}>
        {t('qr.scan', { sum: money(sum) })}
      </Txt>
      <Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>
        {t('qr.check')}
      </Txt>
    </View>
  );
}
