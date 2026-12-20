// Экран 1: приветствие. Выбор языка и оформления (светлая / тёмная тема).
// Тема меняется сразу при нажатии, чтобы человек видел, как будет выглядеть касса.
import React, { useEffect } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { colors, shadow, springs, type ThemeName } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import type { Lang } from '@/i18n/strings';
import { Txt } from '@/ui/Txt';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { haptic } from '@/lib/haptics';

const icon = require('../../assets/splash-icon.png');

// Карточка выбора с плавной обводкой и галочкой
function Choice({ selected, onPress, children, label }: { selected: boolean; onPress: () => void; children: React.ReactNode; label: string }) {
  const on = useSharedValue(selected ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => {
    on.value = withTiming(selected ? 1 : 0, { duration: 180 });
  }, [selected, on]);
  // Цвет обводки — обычным стилем: так он сразу меняется вместе с темой
  const card = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));
  const tick = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: 0.6 + on.value * 0.4 }] }));
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPressIn={() => press.set(withSpring(0.98, springs.press))}
      onPressOut={() => press.set(withSpring(1, springs.release))}
      onPress={() => {
        if (!selected) haptic.select();
        onPress();
      }}
      style={{ flex: 1 }}
    >
      <Animated.View style={[{ flex: 1, borderRadius: 20, borderWidth: 2, borderColor: selected ? colors.coral : colors.lineStrong, backgroundColor: colors.card, padding: 14 }, shadow.card(), card]}>
        {children}
        <Animated.View
          style={[{ position: 'absolute', top: 10, right: 10, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' }, tick]}
        >
          <Icon name="check" size={14} stroke={3.2} color={colors.onCoral} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

// Мини-превью темы: как будет выглядеть касса
function ThemePreview({ name }: { name: ThemeName }) {
  const p =
    name === 'light'
      ? { bg: '#F5F3EE', card: '#FFFFFF', line: '#1C2B45', soft: '#E6E2D9' }
      : { bg: '#10162A', card: '#1A2340', line: '#EDEFF9', soft: '#323E64' };
  return (
    <View style={{ height: 74, borderRadius: 12, backgroundColor: p.bg, padding: 8, gap: 6, overflow: 'hidden' }}>
      <View style={{ width: '55%', height: 7, borderRadius: 4, backgroundColor: p.line, opacity: 0.85 }} />
      <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
        <View style={{ flex: 1, borderRadius: 8, backgroundColor: p.card, borderWidth: 1.5, borderColor: '#FF6A45' }} />
        <View style={{ flex: 1, borderRadius: 8, backgroundColor: p.card }} />
      </View>
      <View style={{ height: 12, borderRadius: 6, backgroundColor: '#FF6A45' }} />
    </View>
  );
}

export default function WelcomeScreen() {
  const { t, lang, setLang, theme, setTheme, finishOnboarding } = useApp();

  const langCard = (code: Lang, title: string, badge: string) => (
    <Choice selected={lang === code} onPress={() => setLang(code)} label={title}>
      <View style={{ gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: code === 'uz' ? colors.greenSoft : colors.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="heavy" size={14} color={code === 'uz' ? colors.greenInk : colors.blueInk}>
            {badge}
          </Txt>
        </View>
        <Txt v="bold" size={17} numberOfLines={1}>
          {title}
        </Txt>
      </View>
    </Choice>
  );

  const themeCard = (name: ThemeName) => (
    <Choice selected={theme === name} onPress={() => setTheme(name)} label={t(name === 'light' ? 'welcome.light' : 'welcome.dark')}>
      <View style={{ gap: 10 }}>
        <ThemePreview name={name} />
        <Txt v="bold" size={16} numberOfLines={1}>
          {t(name === 'light' ? 'welcome.light' : 'welcome.dark')}
        </Txt>
      </View>
    </Choice>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 22, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <Animated.View entering={motion.fade()} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Animated.Image source={icon} style={{ width: 56, height: 56 }} accessibilityLabel="Qasso" />
          <View style={{ flexDirection: 'row' }}>
            <Txt v="displayBold" size={28} color={colors.coral}>
              Q
            </Txt>
            <Txt v="displayBold" size={28}>
              asso
            </Txt>
          </View>
        </Animated.View>

        <Animated.View entering={motion.enter(60)} style={{ marginTop: 34, gap: 6 }}>
          <Txt v="display" size={26} accessibilityRole="header">
            {t('welcome.title')}
          </Txt>
          <Txt v="semibold" size={16} color={colors.muted}>
            {t('welcome.sub')}
          </Txt>
        </Animated.View>

        <Animated.View entering={motion.enter(120)} style={{ marginTop: 26, gap: 10 }}>
          <Txt v="heavy" size={13} color={colors.muted} style={{ letterSpacing: 0.6, textTransform: 'uppercase' }}>
            {t('welcome.lang')}
          </Txt>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 12 }}>
            {langCard('uz', "O'zbekcha", 'UZ')}
            {langCard('ru', 'Русский', 'RU')}
          </View>
        </Animated.View>

        <Animated.View entering={motion.enter(180)} style={{ marginTop: 24, gap: 10 }}>
          <Txt v="heavy" size={13} color={colors.muted} style={{ letterSpacing: 0.6, textTransform: 'uppercase' }}>
            {t('welcome.theme')}
          </Txt>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 12 }}>
            {themeCard('light')}
            {themeCard('dark')}
          </View>
        </Animated.View>

        <Txt size={13} color={colors.muted} style={{ marginTop: 16 }}>
          {t('welcome.note')}
        </Txt>

        <Animated.View entering={motion.enter(240)} style={{ marginTop: 'auto', paddingTop: 24 }}>
          <Button
            title={t('welcome.continue')}
            icon="arrow"
            iconRight
            onPress={() => {
              finishOnboarding();
              router.replace('/login');
            }}
          />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}
