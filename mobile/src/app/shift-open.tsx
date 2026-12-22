// Экран 3: открытие смены — сколько наличных в кассе на начало дня.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { longDate } from '@/i18n/strings';
import { Txt } from '@/ui/Txt';
import { Icon, type IconName } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { MoneyInput } from '@/ui/MoneyInput';
import { NetPill, tint } from '@/ui/parts';
import { PressableScale } from '@/ui/PressableScale';
import { KeyboardScroll } from '@/ui/KeyboardScroll';

const pad = (n: number) => String(n).padStart(2, '0');

export default function ShiftOpenScreen() {
  const { t, name, user, openShift, lang, logout, online, netLabel, mode, lastCash, catalogAt, adminLogout } = useApp();
  const [now, setNow] = useState(new Date());
  const [cash, setCash] = useState<number | null>(null); // сумму вводит кассир: заранее вписанная легко остаётся неверной
  const opening = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  // Вернулись из меню или склада — права админа, взятые там по PIN, заканчиваются
  useFocusEffect(useCallback(() => adminLogout(), [adminLogout]));

  if (!user) return null;
  const h = now.getHours();
  const greet = h >= 5 && h < 12 ? 'shift.morning' : h >= 12 && h < 18 ? 'shift.day' : 'shift.evening';
  const c = tint(user.tint);
  const quick = [0, 100000, 200000, 500000];
  // что на самом деле с интернетом и меню
  const net = mode === 'demo' ? 'shift.demo' : online === false ? 'shift.noInternet' : online == null ? 'shift.checking' : catalogAt ? 'shift.internet' : 'shift.internetOld';
  // Посмотреть отчёт или поправить меню и склад можно и без смены (например, владельцу ночью)
  const noShift: { icon: IconName; label: string; go: '/report' | '/menu' | '/stock' | '/settings' }[] = [
    ...(mode === 'cloud' && user.role === 'owner' ? [{ icon: 'chart' as const, label: t('menu.report'), go: '/report' as const }] : []),
    { icon: 'menu', label: t('menu.menu'), go: '/menu' },
    { icon: 'box', label: t('menu.stock'), go: '/stock' },
    { icon: 'settings', label: t('set.title'), go: '/settings' },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardScroll contentContainerStyle={{ flexGrow: 1, padding: 20, paddingBottom: 22, width: '100%', maxWidth: 560, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PressableScale
            onPress={() => {
              logout();
              router.replace('/');
            }}
            accessibilityLabel={t('back')}
            style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}
          >
            <Txt v="heavy" size={16} color={c.fg}>
              {user.initials[lang]}
            </Txt>
          </PressableScale>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="heavy" size={17} numberOfLines={1}>
              {t(greet, { name: name(user).split(' ')[0] })}
            </Txt>
            <Txt size={13} color={colors.muted}>
              {t(`role.${user.role}`)}
            </Txt>
          </View>
          <NetPill online={online !== false} label={netLabel} />
        </View>

        <Animated.View entering={motion.enter(40)} style={{ marginTop: 22, backgroundColor: colors.hero, borderRadius: 24, padding: 22, paddingBottom: 24, overflow: 'hidden' }}>
          <View pointerEvents="none" style={{ position: 'absolute', right: -40, bottom: -60, width: 180, height: 180, borderRadius: 90, borderWidth: 30, borderColor: 'rgba(255,106,69,0.22)' }} />
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, height: 28, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,182,39,0.16)' }}>
            <Icon name="lock" size={14} color="#FFC555" stroke={2.4} />
            <Txt v="heavy" size={13} color="#FFC555">
              {t('shift.closed')}
            </Txt>
          </View>
          <Txt v="display" size={46} color={colors.onHero} style={{ marginTop: 14 }}>
            {pad(now.getHours())}:{pad(now.getMinutes())}
          </Txt>
          <Txt size={15} color={colors.heroMuted} style={{ marginTop: 6 }}>
            {longDate(now, lang)}
          </Txt>
        </Animated.View>

        <Animated.View entering={motion.enter(90)} style={{ marginTop: 24, gap: 10 }}>
          <Txt v="bold" size={15}>
            {t('shift.cashStart')}
          </Txt>
          <MoneyInput value={cash} onChange={setCash} size={28} height={68} unit={t('sum')} label={t('shift.cashStart')} placeholder="" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {quick.map((q) => {
              const on = q === cash;
              return (
                <PressableScale
                  key={q}
                  onPress={() => setCash(q)}
                  feedback="select"
                  accessibilityState={{ selected: on }}
                  style={{ flex: q === 0 ? 0.7 : 1.3, height: 44, borderRadius: 14, borderWidth: 1, borderColor: on ? colors.strong : colors.lineStrong, backgroundColor: on ? colors.strong : colors.card, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Txt v="bold" size={13} color={on ? colors.onStrong : colors.ink} numberOfLines={1}>
                    {money(q)}
                  </Txt>
                </PressableScale>
              );
            })}
          </View>
          {lastCash != null && !quick.includes(lastCash) && cash !== lastCash ? (
            <PressableScale
              onPress={() => setCash(lastCash)}
              feedback="select"
              accessibilityRole="button"
              style={{ minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 }}
            >
              <Txt v="bold" size={13} style={{ textAlign: 'center' }}>
                {t('shift.likeClosed', { sum: money(lastCash) })}
              </Txt>
            </PressableScale>
          ) : null}
          {cash == null ? (
            <Txt size={13} color={colors.muted}>
              {t('shift.needCash')}
            </Txt>
          ) : null}
        </Animated.View>

        <Animated.View entering={motion.enter(140)} style={[{ marginTop: 20, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16 }, shadow.card()]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }}>
            <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: online === false ? colors.goldSoft : colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="wifi" size={18} color={online === false ? colors.goldInk : colors.greenInk} />
            </View>
            <Txt v="semibold" size={15} style={{ flex: 1 }}>
              {t(net)}
            </Txt>
            {net !== 'shift.internet' ? null : <Icon name="check" size={20} color={colors.green} stroke={2.6} />}
          </View>
        </Animated.View>

        <Animated.View entering={motion.enter(180)} style={{ marginTop: 20, gap: 10 }}>
          <Txt v="bold" size={13} color={colors.muted}>
            {t('shift.without')}
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {noShift.map((x) => (
              <PressableScale
                key={x.go}
                onPress={() => router.push(x.go)}
                scaleTo={0.97}
                accessibilityRole="button"
                style={{ flexGrow: 1, flexBasis: '45%', height: 52, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}
              >
                <Icon name={x.icon} size={20} />
                <Txt v="bold" size={14} style={{ flex: 1 }} numberOfLines={1}>
                  {x.label}
                </Txt>
              </PressableScale>
            ))}
          </View>
        </Animated.View>

        <View style={{ marginTop: 'auto', paddingTop: 22 }}>
          <Button
            title={t('shift.open')}
            icon="unlock"
            disabled={cash == null}
            onPress={() => {
              if (opening.current || cash == null) return;
              opening.current = true;
              openShift(cash);
              router.replace('/pos');
            }}
          />
        </View>
      </KeyboardScroll>
    </SafeAreaView>
  );
}
