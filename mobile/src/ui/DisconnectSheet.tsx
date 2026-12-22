// Окно «Отключить кассу?»: просто объясняет, что будет, и предлагает закрыть смену.
// Кассир торопится и путает эти две кнопки, поэтому главная кнопка здесь — безопасная «Закрыть смену».
import React from 'react';
import { View } from 'react-native';
import { colors } from '@/theme/tokens';
import { useApp } from '@/state/app';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Sheet } from './Sheet';
import { Txt } from './Txt';

export function DisconnectSheet({ open, onClose, onCloseShift, onDisconnect }: { open: boolean; onClose: () => void; onCloseShift: () => void; onDisconnect: () => void }) {
  const { t, pending } = useApp();
  const points: { icon: IconName; text: string }[] = [
    { icon: 'lock', text: t('off.shift') },
    { icon: 'user', text: t('off.staff') },
    { icon: 'link', text: t('off.password') },
  ];
  return (
    <Sheet open={open} onClose={onClose} title={t('off.title')} closeLabel={t('acc.cancel')}>
      {() => (
        <>
          <Txt v="semibold" size={15}>
            {t('off.lead')}
          </Txt>

          <View style={{ backgroundColor: colors.redSoft, borderRadius: 18, padding: 14, gap: 12 }}>
            {points.map((p) => (
              <View key={p.icon} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <Icon name={p.icon} size={18} color={colors.redInk} stroke={2.1} />
                <Txt v="semibold" size={14} color={colors.redInk} style={{ flex: 1 }}>
                  {p.text}
                </Txt>
              </View>
            ))}
          </View>

          {pending ? (
            <Txt size={13} color={colors.goldInk}>
              {t('acc.unsent', { n: pending })}
            </Txt>
          ) : null}

          <View style={{ gap: 4 }}>
            <Txt v="heavy" size={15}>
              {t('off.dayEnd')}
            </Txt>
            <Txt size={14} color={colors.muted}>
              {t('off.dayEndHint')}
            </Txt>
          </View>

          <View style={{ gap: 6 }}>
            <Button title={t('menu.close')} icon="lock" onPress={onCloseShift} />
            <PressableScale onPress={onDisconnect} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}>
              <Txt v="bold" size={15} color={colors.redInk} style={{ textAlign: 'center' }}>
                {t('off.confirm')}
              </Txt>
            </PressableScale>
          </View>
        </>
      )}
    </Sheet>
  );
}
