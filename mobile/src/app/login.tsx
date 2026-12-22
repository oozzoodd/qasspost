// Экран 2: вход кассира — выбор сотрудника и PIN-код.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Pressable, useWindowDimensions, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { venue as demoVenue, type Staff } from '@/data/demo';
import { Txt } from '@/ui/Txt';
import { resetTo } from '@/lib/nav';
import { Icon } from '@/ui/Icon';
import { Keypad, NetPill, tint } from '@/ui/parts';
import { PressableScale } from '@/ui/PressableScale';
import { PinWait } from '@/ui/PinWait';
import { pinLockKey, usePinLock } from '@/lib/pinLock';
import { PinDots } from '@/ui/PinDots';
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
        {s.name[lang].split(' ')[0]}
      </Txt>
    </Pressable>
  );
}

export default function LoginScreen() {
  const { t, lang, login, shift, staff: allStaff, mode, session, venueName, accountIssue, online, netLabel, refreshAccount } = useApp();
  // ?as=owner — вход владельца в панель (отчёты без кассы): в списке только владелец
  const { as } = useLocalSearchParams<{ as?: string }>();
  const ownerOnly = as === 'owner';
  const staffList = ownerOnly ? allStaff.filter((s) => s.role === 'owner') : allStaff;
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const low = height < 760; // невысокий планшет (например, 1024×600): всё плотнее, чтобы клавиатура поместилась целиком
  const [selId, setSelId] = useState<number | null>(staffList[0]?.id ?? null);
  const sel: Staff | undefined = staffList.find((s) => s.id === selId) ?? staffList[0];
  // в демо — адрес бургерной, у настоящей точки — имя владельца
  const venueSub = mode === 'demo' ? demoVenue.address[lang] : (session?.account.name ?? '');

  // Каждый раз на этом экране подтягиваем свежий список сотрудников (если есть интернет)
  useEffect(() => {
    refreshAccount();
  }, [refreshAccount]);
  // Касса не подключена к аккаунту (например, её только что отключили) — вход по PIN тут не нужен:
  // стартовый экран отправит на подключение. Иначе показались бы демо-сотрудники.
  useEffect(() => {
    if (!mode) router.replace('/');
  }, [mode]);
  const [pin, setPin] = useState('');
  const [state, setState] = useState<'idle' | 'error' | 'ok'>('idle');
  const wait = usePinLock(sel ? pinLockKey(`s${sel.id}`, [sel]) : ''); // пауза после пяти ошибок
  const busy = useRef(false); // пока проверяем PIN, новые нажатия не принимаем

  const submit = useCallback(
    async (code: string) => {
      if (sel && (await login(sel.id, code))) {
        setState('ok');
        haptic.success();
        setTimeout(() => resetTo(ownerOnly ? '/report?panel=1' : shift ? '/pos' : '/shift-open'), 300);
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
    [sel, login, shift, ownerOnly]
  );

  const onKey = (k: string) => {
    if (wait || busy.current || state !== 'idle') return;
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
      {wait ? (
        <PinWait wait={wait} owner={sel?.role === 'owner'} />
      ) : (
        <Txt v="semibold" size={16} color={state === 'error' ? colors.red : colors.muted} numberOfLines={1}>
          {state === 'error' ? t('login.wrong') : sel ? t('login.enterPinName', { name: sel.name[lang] }) : ''}
        </Txt>
      )}
      <PinDots count={pin.length} state={state} />
    </View>
  );

  // До 4 сотрудников — в ряд по ширине экрана, больше — ряд прокручивается вбок
  const many = staffList.length > (wide ? 6 : 4);
  const staffRow = (size: number) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollEnabled={many}
      style={{ marginHorizontal: wide ? 0 : -20 }}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: wide ? 0 : 20, gap: wide || many ? 14 : 2, justifyContent: many ? 'flex-start' : wide ? 'center' : 'space-between' }}
    >
      {staffList.map((s, i) => (
        <Animated.View key={s.id} entering={motion.enter(60 + i * 40)}>
          <Avatar
            s={s}
            size={size}
            lang={lang}
            selected={s.id === sel?.id}
            onPress={() => {
              setSelId(s.id);
              setPin('');
              setState('idle');
            }}
          />
        </Animated.View>
      ))}
    </ScrollView>
  );

  const issueBanner = accountIssue ? (
    <Animated.View
      entering={motion.fade()}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.goldSoft, borderRadius: 16, padding: 12, paddingLeft: 14, maxWidth: wide ? 420 : undefined }}
    >
      <Icon name="alert" size={20} color={colors.goldInk} />
      <Txt v="semibold" size={14} color={colors.goldInk} style={{ flex: 1 }}>
        {t(`acc.${accountIssue}`)}
      </Txt>
      {accountIssue === 'auth' ? (
        <PressableScale
          onPress={() => router.push('/connect')}
          accessibilityRole="button"
          style={{ height: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}
        >
          <Txt v="heavy" size={14}>
            {t('acc.relogin')}
          </Txt>
        </PressableScale>
      ) : null}
    </Animated.View>
  ) : null;

  const keypad = <Keypad style={wait ? { opacity: 0.4 } : undefined} onKey={onKey} keyHeight={wide ? (low ? Math.max(48, Math.min(62, Math.floor((height - 350) / 4))) : 68) : 62} eraseLabel={t('login.erase')} />;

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
        <View style={{ width: 460, backgroundColor: colors.hero, padding: low ? 40 : 56, overflow: 'hidden' }}>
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
                {venueName}
              </Txt>
              <Txt size={14} color={colors.heroMuted}>
                {venueSub}
              </Txt>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <NetPill online={online !== false} label={netLabel} onHero />
              {langChip(true)}
            </View>
          </View>
        </View>
        <SafeAreaView style={{ flex: 1 }}>
         <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingTop: low ? 20 : 48, paddingBottom: low ? 14 : 32 }} bounces={false}>
          {issueBanner}
          <Txt v="display" size={low ? 24 : 30} accessibilityRole="header" style={{ marginTop: issueBanner ? 20 : 0 }}>
            {ownerOnly ? t('start.ownerPin') : t('login.who')}
          </Txt>
          <View style={{ marginTop: low ? 14 : 28 }}>{staffRow(low ? 60 : 76)}</View>
          <View style={{ marginTop: low ? 16 : 32 }}>{pinBlock}</View>
          <View style={{ marginTop: low ? 14 : 26, width: 380 }}>{keypad}</View>
          {mode === 'demo' ? (
            <Txt size={13} color={colors.muted} style={{ marginTop: 'auto', paddingTop: 10 }}>
              {t('login.demo')}
            </Txt>
          ) : null}
         </ScrollView>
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
              {venueName}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {venueSub}
            </Txt>
          </View>
          {langChip(false)}
        </View>

        {issueBanner ? <View style={{ marginTop: 18 }}>{issueBanner}</View> : null}
        <Txt v="display" size={24} style={{ marginTop: issueBanner ? 18 : 26 }} accessibilityRole="header">
          {ownerOnly ? t('start.ownerPin') : t('login.who')}
        </Txt>
        <View style={{ marginTop: 16 }}>{staffRow(60)}</View>
        <View style={{ marginTop: 24 }}>{pinBlock}</View>
        <View style={{ marginTop: 22 }}>{keypad}</View>
        {mode === 'demo' ? (
          <Txt size={12} color={colors.muted} style={{ textAlign: 'center', marginTop: 14 }}>
            {t('login.demo')}
          </Txt>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
