// Экран 2: вход кассира — выбор сотрудника и PIN-код.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Pressable, useWindowDimensions, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { staff as staffList, venue, type Staff } from '@/data/demo';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { Keypad, NetPill, tint } from '@/ui/parts';
import { PressableScale } from '@/ui/PressableScale';
import { haptic } from '@/lib/haptics';

const icon = require('../../assets/splash-icon.png');

function Avatar({ s, selected, onPress, size, lang }: { s: Staff; selected: boolean; onPress: () => void; size: number; lang: 'ru' | 'uz' }) {
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(selected ? 1 : 0, { duration: 180 });
  }, [selected, on]);
  const ring = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: 0.9 + on.value * 0.1 }] }));
  const c = tint(s.tint);
  return (
    <Pressable
      onPress={() => {
        if (!selected) haptic.select();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={s.name[lang]}
      style={{ alignItems: 'center', gap: 8, width: size + 16 }}
    >
      <View style={{ width: size + 10, height: size + 10, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ position: 'absolute', width: size + 10, height: size + 10, borderRadius: (size + 10) / 2, borderWidth: 2.5, borderColor: colors.coral }, ring]} />
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="heavy" size={size * 0.3} color={c.fg}>
            {s.initials[lang]}
          </Txt>
        </View>
      </View>
      <Txt v={selected ? 'heavy' : 'semibold'} size={13} color={selected ? colors.ink : colors.muted} numberOfLines={1}>
        {s.name[lang]}
      </Txt>
    </Pressable>
  );
}

function PinDots({ count, state }: { count: number; state: 'idle' | 'error' | 'ok' }) {
  const shake = useSharedValue(0);
  const tone = useSharedValue(0); // 0 обычный, 1 ошибка, 2 успех
  useEffect(() => {
    if (state === 'error') {
      shake.value = withSequence(
        withTiming(-10, { duration: 50 }),
        withTiming(10, { duration: 60 }),
        withTiming(-7, { duration: 60 }),
        withTiming(7, { duration: 60 }),
        withTiming(0, { duration: 50 })
      );
      tone.value = withTiming(1, { duration: 80 });
    } else if (state === 'ok') {
      tone.value = withTiming(2, { duration: 140 });
    } else tone.value = withTiming(0, { duration: 140 });
  }, [state, shake, tone]);

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const fill = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(tone.value, [0, 1, 2], [colors.ink, colors.red, colors.green]),
  }));

  return (
    <Animated.View style={[{ flexDirection: 'row', gap: 20, height: 22, alignItems: 'center' }, row]}>
      {[0, 1, 2, 3].map((i) =>
        i < count ? (
          <Animated.View key={'f' + i} entering={motion.pop()} style={[{ width: 18, height: 18, borderRadius: 9 }, fill]} />
        ) : (
          <View key={'e' + i} style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.pinEmpty }} />
        )
      )}
    </Animated.View>
  );
}

export default function LoginScreen() {
  const { t, lang, login, shift } = useApp();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [sel, setSel] = useState<Staff>(staffList[0]);
  const [pin, setPin] = useState('');
  const [state, setState] = useState<'idle' | 'error' | 'ok'>('idle');
  const busy = useRef(false); // пока проверяем PIN, новые нажатия не принимаем

  const submit = useCallback(
    (code: string) => {
      if (code === sel.pin && login(code)) {
        setState('ok');
        haptic.success();
        setTimeout(() => router.replace(shift ? '/pos' : '/shift-open'), 300);
      } else {
        setState('error');
        haptic.error();
        setTimeout(() => {
          setPin('');
          setState('idle');
          busy.current = false;
        }, 600);
      }
    },
    [sel, login, shift]
  );

  const onKey = (k: string) => {
    if (busy.current || state !== 'idle') return;
    if (k === 'back') return setPin((p) => p.slice(0, -1));
    if (pin.length >= 4) return;
    const next = pin + k;
    setPin(next);
    if (next.length === 4) {
      busy.current = true;
      setTimeout(() => submit(next), 100);
    }
  };

  const pinBlock = (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <Txt v="semibold" size={16} color={state === 'error' ? colors.red : colors.muted} numberOfLines={1}>
        {state === 'error' ? t('login.wrong') : t('login.enterPinName', { name: sel.name[lang] })}
      </Txt>
      <PinDots count={pin.length} state={state} />
    </View>
  );

  const staffRow = (size: number) => (
    <View style={{ flexDirection: 'row', gap: wide ? 14 : 2, justifyContent: wide ? 'center' : 'space-between' }}>
      {staffList.map((s, i) => (
        <Animated.View key={s.id} entering={motion.enter(60 + i * 40)}>
          <Avatar
            s={s}
            size={size}
            lang={lang}
            selected={s.id === sel.id}
            onPress={() => {
              setSel(s);
              setPin('');
              setState('idle');
            }}
          />
        </Animated.View>
      ))}
    </View>
  );

  const keypad = <Keypad onKey={onKey} keyHeight={wide ? 68 : 62} eraseLabel={t('login.erase')} />;

  const langChip = (onHero: boolean) => (
    <PressableScale
      onPress={() => router.push('/welcome')}
      accessibilityRole="button"
      accessibilityLabel={t('login.lang')}
      style={{ height: 44, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: onHero ? 'rgba(255,255,255,0.25)' : colors.lineStrong, backgroundColor: onHero ? 'transparent' : colors.card, flexDirection: 'row', alignItems: 'center', gap: 6 }}
    >
      <Icon name="globe" size={16} color={onHero ? colors.onHero : colors.ink} />
      <Txt v="heavy" size={14} color={onHero ? colors.onHero : colors.ink}>
        {lang === 'uz' ? 'UZ' : 'RU'}
      </Txt>
    </PressableScale>
  );

  if (wide) {
    // Планшет: слева фирменная панель, справа PIN
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <View style={{ width: 460, backgroundColor: colors.hero, padding: 56, overflow: 'hidden' }}>
          <View pointerEvents="none" style={{ position: 'absolute', right: -150, bottom: -150, width: 440, height: 440, borderRadius: 220, borderWidth: 70, borderColor: 'rgba(255,106,69,0.16)' }} />
          <Animated.Image entering={motion.fade()} source={icon} style={{ width: 84, height: 84 }} />
          <View style={{ flexDirection: 'row', marginTop: 22 }}>
            <Txt v="displayBold" size={44} color={colors.coral}>
              Q
            </Txt>
            <Txt v="displayBold" size={44} color={colors.onHero}>
              asso
            </Txt>
          </View>
          <View style={{ marginTop: 'auto', gap: 14 }}>
            <View>
              <Txt v="heavy" size={17} color={colors.onHero}>
                {venue.name}
              </Txt>
              <Txt size={14} color={colors.heroMuted}>
                {venue.address[lang]}
              </Txt>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <NetPill online label={t('online')} onHero />
              {langChip(true)}
            </View>
          </View>
        </View>
        <SafeAreaView style={{ flex: 1, alignItems: 'center', paddingTop: 48, paddingBottom: 32 }}>
          <Txt v="display" size={30} accessibilityRole="header">
            {t('login.who')}
          </Txt>
          <View style={{ marginTop: 28 }}>{staffRow(76)}</View>
          <View style={{ marginTop: 32 }}>{pinBlock}</View>
          <View style={{ marginTop: 26, width: 380 }}>{keypad}</View>
          <Txt size={13} color={colors.muted} style={{ marginTop: 'auto' }}>
            {t('login.demo')}
          </Txt>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 18 }} bounces={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Animated.Image source={icon} style={{ width: 44, height: 44 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="heavy" size={16} numberOfLines={1}>
              {venue.name}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {venue.address[lang]}
            </Txt>
          </View>
          {langChip(false)}
        </View>

        <Txt v="display" size={24} style={{ marginTop: 26 }} accessibilityRole="header">
          {t('login.who')}
        </Txt>
        <View style={{ marginTop: 16 }}>{staffRow(60)}</View>
        <View style={{ marginTop: 24 }}>{pinBlock}</View>
        <View style={{ marginTop: 22 }}>{keypad}</View>
        <Txt size={12} color={colors.muted} style={{ textAlign: 'center', marginTop: 14 }}>
          {t('login.demo')}
        </Txt>
      </ScrollView>
    </SafeAreaView>
  );
}
