// QR для оплаты: владелец один раз добавляет картинку QR заведения, касса показывает её при оплате Click и Payme.
// Менять QR можно только с правами админа, чтобы никто не подставил свой код.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, View, ScrollView, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import type { StrKey } from '@/i18n/strings';
import { QR_SLOTS, setPayQr, usePayQr, type QrSlot } from '@/lib/payqr';
import { pickQr } from '@/lib/photos';
import { confirmAsk } from '@/lib/confirm';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { AdminPin } from '@/ui/AdminPin';
import { PressableScale } from '@/ui/PressableScale';

const TITLE: Record<QrSlot, StrKey> = { all: 'qr.all', click: 'qr.click', payme: 'qr.payme' };
const HINT: Record<QrSlot, StrKey> = { all: 'qr.allHint', click: 'qr.ownHint', payme: 'qr.ownHint' };

export default function PayQrScreen() {
  const { t, session, venueName, admin, adminLogout } = useApp();
  const { width } = useWindowDimensions();
  const venue = session?.venue.id ?? null;
  const qr = usePayQr(venue);
  const [pin, setPin] = useState(false);
  const [busy, setBusy] = useState<QrSlot | null>(null);
  const [denied, setDenied] = useState(false);

  // Права, полученные по PIN на этом экране, заканчиваются вместе с ним
  const granted = useRef(false);
  useEffect(
    () => () => {
      if (granted.current) adminLogout();
    },
    [adminLogout]
  );

  const pick = async (slot: QrSlot, from: 'library' | 'camera') => {
    setBusy(slot);
    setDenied(false);
    const res = await pickQr(slot, from);
    setBusy(null);
    if (res === 'denied') return setDenied(true);
    if (res) setPayQr(venue, slot, res);
  };
  const remove = (slot: QrSlot) => confirmAsk(t('qr.removeAsk'), t('qr.remove'), t('acc.cancel'), () => setPayQr(venue, slot, undefined));

  const card = [{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 12 }, shadow.card()];
  const basis = width < 360 ? '100%' : '40%';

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
            <Txt v="display" size={21} numberOfLines={2} accessibilityRole="header">
              {t('qr.title')}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {venueName}
            </Txt>
          </View>
        </View>

        <Txt size={14} color={colors.muted} style={{ paddingHorizontal: 4 }}>
          {t('qr.how')}
        </Txt>

        {admin ? null : <Button kind="secondary" icon="lock" title={t('qr.unlock')} size={15} onPress={() => setPin(true)} />}
        {denied ? (
          <Txt v="bold" size={13} color={colors.redInk} style={{ paddingHorizontal: 4 }}>
            {t('dish.denied')}
          </Txt>
        ) : null}

        {QR_SLOTS.map((slot, i) => {
          const uri = qr[slot];
          return (
            <Animated.View key={slot} entering={motion.enter(40 * (i + 1))} style={card}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={{ width: 84, height: 84, borderRadius: 16, backgroundColor: uri ? '#FFFFFF' : colors.well, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
                  {busy === slot ? <ActivityIndicator color={colors.coral} /> : uri ? <Image source={{ uri }} style={{ width: 72, height: 72 }} resizeMode="contain" /> : <Icon name="qr" size={30} color={colors.muted} />}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Txt v="heavy" size={15}>
                    {t(TITLE[slot])}
                  </Txt>
                  <Txt size={13} color={colors.muted}>
                    {t(HINT[slot])}
                  </Txt>
                </View>
              </View>
              {admin ? (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Button kind="secondary" icon="image" title={t('dish.gallery')} height={46} size={14} disabled={!!busy} onPress={() => pick(slot, 'library')} style={{ flexGrow: 1, flexBasis: basis }} />
                  <Button kind="secondary" icon="camera" title={t('dish.camera')} height={46} size={14} disabled={!!busy} onPress={() => pick(slot, 'camera')} style={{ flexGrow: 1, flexBasis: basis }} />
                  {uri ? <Button kind="ghost" icon="trash" title={t('qr.remove')} height={42} size={14} onPress={() => remove(slot)} style={{ flexBasis: '100%' }} /> : null}
                </View>
              ) : null}
            </Animated.View>
          );
        })}
      </ScrollView>
      <AdminPin
        visible={pin}
        onClose={() => setPin(false)}
        onSuccess={() => {
          granted.current = true;
        }}
      />
    </SafeAreaView>
  );
}
