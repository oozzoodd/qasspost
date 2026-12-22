// Первый экран кассы, когда смена не открыта: работать на кассе или зайти в панель владельца.
// Касса — сотрудник входит по своему PIN и открывает смену.
// Панель владельца — вход по PIN владельца сразу в отчёты, смены, меню и склад, без открытия кассы.
import React from 'react';
import { View, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { Txt } from '@/ui/Txt';
import { Icon, type IconName } from '@/ui/Icon';
import { NetPill } from '@/ui/parts';
import { PressableScale } from '@/ui/PressableScale';
import { haptic } from '@/lib/haptics';

export default function StartScreen() {
  const { t, venueName, staff, online, netLabel } = useApp();
  const hasOwner = staff.some((s) => s.role === 'owner');

  const options: { key: string; icon: IconName; title: string; hint: string; accent: string; accentBg: string; go: () => void }[] = [
    {
      key: 'pos',
      icon: 'receipt',
      title: t('start.pos'),
      hint: t('start.posHint'),
      accent: colors.coralInk,
      accentBg: colors.coralSoft,
      go: () => router.push('/login'),
    },
    ...(hasOwner
      ? [
          {
            key: 'owner',
            icon: 'chart' as const,
            title: t('start.owner'),
            hint: t('start.ownerHint'),
            accent: colors.blueInk,
            accentBg: colors.blueSoft,
            go: () => router.push({ pathname: '/login', params: { as: 'owner' } }),
          },
        ]
      : []),
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <Animated.View entering={motion.enter(0)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="semibold" size={14} color={colors.muted} numberOfLines={1}>
              {venueName}
            </Txt>
            <Txt v="display" size={24} style={{ marginTop: 4 }} accessibilityRole="header">
              {t('start.title')}
            </Txt>
          </View>
          <NetPill online={online !== false} label={netLabel} />
        </Animated.View>

        <View style={{ marginTop: 20, gap: 12 }}>
          {options.map((o, i) => (
            <Animated.View key={o.key} entering={motion.enter(60 + i * 50)}>
              <PressableScale
                onPress={() => {
                  haptic.select();
                  o.go();
                }}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`${o.title}. ${o.hint}`}
                style={[
                  { backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.line, padding: 18, flexDirection: 'row', gap: 14, alignItems: 'center' },
                  shadow.card(),
                ]}
              >
                <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: o.accentBg, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={o.icon} size={26} color={o.accent} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="heavy" size={17}>
                    {o.title}
                  </Txt>
                  <Txt size={13} color={colors.muted} style={{ marginTop: 3 }}>
                    {o.hint}
                  </Txt>
                </View>
                <Icon name="chevron" size={18} color={colors.muted} stroke={2.4} />
              </PressableScale>
            </Animated.View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
