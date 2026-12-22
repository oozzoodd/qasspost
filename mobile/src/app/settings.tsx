// Настройки: название заведения (с правами админа), язык, оформление (светлая или тёмная тема), QR для оплаты и принтер чеков. Меняются сразу, без перезапуска.
import React, { useEffect, useRef, useState } from 'react';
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
import { AdminPin } from '@/ui/AdminPin';
import { RejectedNotice } from '@/ui/RejectedNotice';
import { VenueNameSheet } from '@/ui/VenueNameSheet';
import { usePrinter } from '@/lib/printer';
import { usePayQr } from '@/lib/payqr';

export default function SettingsScreen() {
  const { t, lang, setLang, theme, setTheme, venueName, session, mode, admin, adminLogout } = useApp();
  const [pin, setPin] = useState(false);
  const [rename, setRename] = useState(false);
  // Права, полученные по PIN на этом экране, заканчиваются вместе с ним
  const granted = useRef(false);
  useEffect(
    () => () => {
      if (granted.current) adminLogout();
    },
    [adminLogout]
  );
  const prn = usePrinter();
  const hasQr = Object.keys(usePayQr(session?.venue.id ?? null)).length > 0;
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

        <RejectedNotice />

        {mode === 'cloud' ? (
          <Animated.View entering={motion.enter(20)}>
            <PressableScale
              onPress={() => (admin ? setRename(true) : setPin(true))}
              scaleTo={0.98}
              accessibilityRole="button"
              style={[{ minHeight: 64, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow.card()]}
            >
              <Icon name="edit" size={22} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="heavy" size={15}>
                  {t('venue.name')}
                </Txt>
                <Txt size={13} color={colors.muted} numberOfLines={1}>
                  {venueName}
                </Txt>
              </View>
              <Icon name={admin ? 'chevron' : 'lock'} size={16} color={colors.muted} stroke={2.4} />
            </PressableScale>
          </Animated.View>
        ) : null}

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

        <Animated.View entering={motion.enter(120)}>
          <PressableScale
            onPress={() => router.push('/pay-qr')}
            scaleTo={0.98}
            accessibilityRole="button"
            style={[{ minHeight: 64, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow.card()]}
          >
            <Icon name="qr" size={22} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="heavy" size={15}>
                {t('qr.title')}
              </Txt>
              <Txt size={13} color={colors.muted} numberOfLines={1}>
                {t(hasQr ? 'qr.added' : 'qr.notAdded')}
              </Txt>
            </View>
            <Icon name="chevron" size={16} color={colors.muted} stroke={2.4} />
          </PressableScale>
        </Animated.View>

        <Animated.View entering={motion.enter(160)}>
          <PressableScale
            onPress={() => router.push('/printer')}
            scaleTo={0.98}
            accessibilityRole="button"
            style={[{ minHeight: 64, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow.card()]}
          >
            <Icon name="printer" size={22} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="heavy" size={15}>
                {t('prn.title')}
              </Txt>
              <Txt size={13} color={colors.muted} numberOfLines={1}>
                {prn.name ?? t('prn.notChosen')}
              </Txt>
            </View>
            <Icon name="chevron" size={16} color={colors.muted} stroke={2.4} />
          </PressableScale>
        </Animated.View>
      </ScrollView>
      <AdminPin
        visible={pin}
        onClose={() => setPin(false)}
        onSuccess={() => {
          granted.current = true;
          setRename(true);
        }}
      />
      <VenueNameSheet open={rename} onClose={() => setRename(false)} />
    </SafeAreaView>
  );
}
