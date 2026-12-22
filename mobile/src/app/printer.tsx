// Принтер чеков: выбрать из подключённых по Bluetooth, ширина ленты, печать сразу после оплаты
// и пробный чек. Ниже видно, как чек выйдет на бумаге.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, View, ScrollView, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import type { StrKey } from '@/i18n/strings';
import { openBluetoothSettings, pairedDevices, PrinterError, printerSupported, printRows, setPrinter, usePrinter, type PairedDevice } from '@/lib/printer';
import { buildReceipt } from '@/lib/receipt';
import { haptic } from '@/lib/haptics';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Switch } from '@/ui/Switch';
import { PressableScale } from '@/ui/PressableScale';
import { ReceiptPaper } from '@/ui/ReceiptPaper';

export default function PrinterScreen() {
  const { t, name, user, venueName, receiptText, lineName } = useApp();
  const { width } = useWindowDimensions();
  const prn = usePrinter();
  const [devices, setDevices] = useState<PairedDevice[] | null>(null);
  const [problem, setProblem] = useState<StrKey | null>(printerSupported ? null : 'prn.err.unsupported');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const refresh = useCallback(
    () =>
      pairedDevices().then(
        (list) => {
          setDevices(list);
          setProblem(null);
        },
        (e) => setProblem(e instanceof PrinterError ? e.key : 'prn.err.other')
      ),
    []
  );

  // Список обновляется и при возврате из настроек Bluetooth
  useEffect(() => {
    if (!printerSupported) return;
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  // Пробный чек: по нему видно и кириллицу, и узбекские буквы, и длинное название
  const [now] = useState(() => Date.now());
  const sample = useMemo(
    () =>
      buildReceipt({
        order: {
          no: 1,
          createdAt: now,
          type: 'takeaway',
          lines: [
            { id: -1, qty: 2, price: 34000, name: { ru: 'Лаваш с курицей', uz: "Tovuqli lavash" } },
            { id: -2, qty: 1, price: 9000, name: { ru: 'Кола 0,5', uz: "Kola 0,5" } },
          ],
          total: 77000,
          parts: [{ method: 'cash', amount: 77000 }],
          cashReceived: 100000,
          change: 23000,
        },
        venueName,
        ...receiptText,
        cashier: user ? name(user) : '',
        lineName,
        t,
      }),
    [now, venueName, receiptText, user, name, lineName, t]
  );

  const test = async () => {
    setBusy(true);
    setDone(false);
    try {
      await printRows(sample);
      setProblem(null);
      setDone(true);
      haptic.success();
    } catch (e) {
      setProblem(e instanceof PrinterError ? e.key : 'prn.err.other');
      haptic.error();
    } finally {
      setBusy(false);
    }
  };

  const card = [{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 12 }, shadow.card()];
  const chosenGone = !!prn.address && !!devices && !devices.some((d) => d.address === prn.address);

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
              {t('prn.title')}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {prn.name ?? t('prn.notChosen')}
            </Txt>
          </View>
        </View>

        {problem ? (
          <Animated.View key={problem} entering={motion.fade()} style={{ borderRadius: 16, backgroundColor: colors.goldSoft, padding: 12, flexDirection: 'row', gap: 10 }}>
            <Icon name="alert" size={18} color={colors.goldInk} />
            <Txt v="semibold" size={14} color={colors.goldInk} style={{ flex: 1 }}>
              {t(problem)}
            </Txt>
          </Animated.View>
        ) : null}

        <Animated.View entering={motion.enter(40)} style={card}>
          <Txt v="heavy" size={15}>
            {t('prn.choose')}
          </Txt>
          <Txt size={13} color={colors.muted}>
            {t('prn.how')}
          </Txt>
          {(devices ?? []).map((d) => {
            const on = d.address === prn.address;
            return (
              <PressableScale
                key={d.address}
                onPress={() => {
                  setPrinter({ address: d.address, name: d.name });
                  setDone(false);
                }}
                feedback="select"
                scaleTo={0.98}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={{ minHeight: 54, borderRadius: 14, borderWidth: 2, borderColor: on ? colors.coral : colors.line, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <Icon name={d.printer ? 'printer' : 'link'} size={20} color={d.printer || on ? colors.ink : colors.muted} />
                <Txt v="bold" size={15} style={{ flex: 1 }} numberOfLines={1}>
                  {d.name}
                </Txt>
                {on ? <Icon name="check" size={18} color={colors.coral} stroke={2.6} /> : null}
              </PressableScale>
            );
          })}
          {devices?.length === 0 ? (
            <Txt v="semibold" size={14} color={colors.muted}>
              {t('prn.empty')}
            </Txt>
          ) : null}
          {chosenGone ? (
            <Txt v="semibold" size={13} color={colors.redInk}>
              {t('prn.gone', { name: prn.name ?? '' })}
            </Txt>
          ) : null}
          {printerSupported ? <Button kind="secondary" title={t('prn.openBt')} icon="settings" size={14} onPress={openBluetoothSettings} /> : null}
        </Animated.View>

        <Animated.View entering={motion.enter(80)} style={card}>
          <Txt v="heavy" size={15}>
            {t('prn.paper')}
          </Txt>
          <Segmented
            options={[
              { value: '58', label: t('prn.mm', { n: 58 }) },
              { value: '80', label: t('prn.mm', { n: 80 }) },
            ]}
            value={String(prn.paper) as '58' | '80'}
            onChange={(v) => setPrinter({ paper: v === '80' ? 80 : 58 })}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Txt v="bold" size={14}>
                {t('prn.auto')}
              </Txt>
              <Txt size={12} color={colors.muted}>
                {t('prn.autoHint')}
              </Txt>
            </View>
            <Switch value={prn.auto} onChange={(v) => setPrinter({ auto: v })} label={t('prn.auto')} />
          </View>
        </Animated.View>

        <Animated.View entering={motion.enter(120)} style={[card, { alignItems: 'center', backgroundColor: colors.soft }]}>
          <Txt v="heavy" size={15} style={{ alignSelf: 'flex-start' }}>
            {t('prn.preview')}
          </Txt>
          <ReceiptPaper rows={sample} paper={prn.paper} width={Math.min(width - 64, prn.paper === 80 ? 400 : 290)} />
        </Animated.View>

        <Button title={busy ? t('prn.printing') : done ? t('prn.printed') : t('prn.test')} icon={done ? 'check' : 'printer'} disabled={busy || !printerSupported || !prn.address} onPress={test} />
      </ScrollView>
    </SafeAreaView>
  );
}
