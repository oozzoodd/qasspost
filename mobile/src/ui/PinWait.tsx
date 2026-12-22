// Текст во время паузы после неверных PIN: сколько ждать и что делать, если PIN забыт.
import React from 'react';
import { View } from 'react-native';
import { colors } from '@/theme/tokens';
import { clock } from '@/lib/pinLock';
import { useApp } from '@/state/app';
import { Txt } from './Txt';

export function PinWait({ wait, owner }: { wait: number; owner?: boolean }) {
  const { t } = useApp();
  return (
    <View style={{ gap: 4, alignItems: 'center', maxWidth: 340 }}>
      <Txt v="bold" size={15} color={colors.red} style={{ textAlign: 'center' }}>
        {t('pin.wait', { time: clock(wait) })}
      </Txt>
      <Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>
        {t(owner ? 'pin.forgotOwner' : 'pin.forgot')}
      </Txt>
    </View>
  );
}
