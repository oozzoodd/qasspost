// Настройки: язык и оформление (светлая или тёмная тема). Меняются сразу, без перезапуска.
import React from 'react';
import { View, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { Segmented } from '@/ui/Segmented';
import { PressableScale } from '@/ui/PressableScale';

export default function SettingsScreen() {
  const { t, lang, setLang, theme, setTheme, venueName } = useApp();
  const card = [{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 12 }, shadow.card()];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PressableScale
            onPress={() => router.back()}
            accessibilityLabel={t('back')}
            style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="back" size={22} stroke={2.4} />
          </PressableScale>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="display" size={21} numberOfLines={1} accessibilityRole="header">
              {t('set.title')}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {venueName}
            </Txt>
          </View>
        </View>

        <Animated.View entering={motion.enter(40)} style={card}>
          <Txt v="heavy" size={15}>
            {t('welcome.lang')}
          </Txt>
          <Segmented
            options={[
              { value: 'uz', label: "O'zbekcha" },
              { value: 'ru', label: 'Русский' },
            ]}
            value={lang}
            onChange={setLang}
          />
        </Animated.View>

        <Animated.View entering={motion.enter(80)} style={card}>
          <Txt v="heavy" size={15}>
            {t('welcome.theme')}
          </Txt>
          <Segmented
            options={[
              { value: 'light', label: t('welcome.light') },
              { value: 'dark', label: t('welcome.dark') },
            ]}
            value={theme}
            onChange={setTheme}
          />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}
