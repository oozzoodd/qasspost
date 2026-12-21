// После подключения к аккаунту: это касса точки или телефон владельца?
// Касса — продажи, смены, меню и склад. Телефон владельца — только отчёт, продавать с него нельзя.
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
import { PressableScale } from '@/ui/PressableScale';
import { haptic } from '@/lib/haptics';

export default function DeviceScreen() {
  const { t, venueName, setDevice } = useApp();

  const choose = (d: 'pos' | 'owner') => {
    haptic.select();
    setDevice(d);
    router.replace('/');
  };

  const options: { value: 'pos' | 'owner'; icon: IconName; title: string; hint: string; accent: string; accentBg: string }[] = [
    { value: 'pos', icon: 'receipt', title: t('dev.pos'), hint: t('dev.posHint'), accent: colors.coralInk, accentBg: colors.coralSoft },
    { value: 'owner', icon: 'chart', title: t('dev.owner'), hint: t('dev.ownerHint'), accent: colors.blueInk, accentBg: colors.blueSoft },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <Animated.View entering={motion.enter(0)}>
          <Txt v="semibold" size={14} color={colors.muted} numberOfLines={1}>
            {venueName}
          </Txt>
          <Txt v="display" size={24} style={{ marginTop: 4 }} accessibilityRole="header">
            {t('dev.title')}
          </Txt>
          <Txt size={14} color={colors.muted} style={{ marginTop: 6 }}>
            {t('dev.hint')}
          </Txt>
        </Animated.View>

        <View style={{ marginTop: 20, gap: 12 }}>
          {options.map((o, i) => (
            <Animated.View key={o.value} entering={motion.enter(60 + i * 50)}>
              <PressableScale
                onPress={() => choose(o.value)}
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
