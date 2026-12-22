// Экран 5: оплата.
// «Один способ»: наличные (со сдачей), карта, Click или Payme.
// «Смешанная»: кассир вводит, сколько покупатель платит наличными, остаток автоматически уходит на карту / Click / Payme.
import React, { useEffect, useRef, useState } from 'react';
import { View, ScrollView, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, money, radius, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp, type PayMethod } from '@/state/app';
import { Txt } from '@/ui/Txt';
import { Icon, type IconName } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { MoneyInput } from '@/ui/MoneyInput';
import { Keypad } from '@/ui/parts';
import { PressableScale } from '@/ui/PressableScale';
import { KeyboardScroll } from '@/ui/KeyboardScroll';
import { QrCard } from '@/ui/QrCard';
import { Sheet } from '@/ui/Sheet';
import { qrFor, usePayQr } from '@/lib/payqr';

type Second = Exclude<PayMethod, 'cash'>;
const methodIcon: Record<PayMethod, IconName> = { cash: 'cash', card: 'card', click: 'qr', payme: 'qr' };

// Быстрые суммы «получено»: ближайшие круглые купюры больше суммы заказа
function receivedOptions(due: number) {
  const up = (n: number, step: number) => Math.ceil(n / step) * step;
  const list = [up(due, 10000), up(due, 50000), up(due, 100000), up(due, 100000) + 100000];
  return [...new Set(list)].filter((v) => v > due).slice(0, 3);
}
// Быстрые суммы наличными для смешанной оплаты
function cashOptions(total: number) {
  const half = Math.round(total / 2 / 1000) * 1000;
  return [half, 10000, 20000, 50000].filter((v, i, a) => v > 0 && v < total && a.indexOf(v) === i).slice(0, 4);
}

// Выбор способа оплаты
function Choice({ on, onPress, children, height = 56 }: { on: boolean; onPress: () => void; children: React.ReactNode; height?: number }) {
  return (
    <PressableScale
      onPress={onPress}
      feedback="select"
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={{ flex: 1, minWidth: 0, height, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.coral : colors.lineStrong, backgroundColor: on ? colors.coralSoft : colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 10 }}
    >
      {children}
    </PressableScale>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={onPress}
      feedback="select"
      accessibilityState={{ selected: on }}
      style={{ flexGrow: 1, minWidth: 72, height: 42, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: on ? colors.strong : colors.lineStrong, backgroundColor: on ? colors.strong : colors.card, alignItems: 'center', justifyContent: 'center' }}
    >
      <Txt v="bold" size={13} color={on ? colors.onStrong : colors.ink} numberOfLines={1}>
        {label}
      </Txt>
    </PressableScale>
  );
}

export default function PayScreen() {
  const { t, name, cartLines, cartTotal, cartCount, orderNo, orderType, completeOrder, session } = useApp();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const compact = width < 360; // узкий телефон: прячем лишние иконки и подписи, чтобы ничего не наезжало
  const total = cartTotal;

  const [mode, setMode] = useState<'one' | 'mixed'>('one');
  const [method, setMethod] = useState<PayMethod>('cash');
  const [received, setReceived] = useState<number | null>(null); // один способ, наличные: сколько дал покупатель (пусто = без сдачи)
  const [cashPart, setCashPart] = useState<number | null>(null); // смешанная: сколько наличными
  const [second, setSecond] = useState<Second>('card'); // смешанная: куда уходит остаток
  const payQr = usePayQr(session?.venue.id ?? null);
  const [qrOpen, setQrOpen] = useState(false); // смешанная: QR для остатка
  const paying = useRef(false); // защита от двойного нажатия «Оплатить»

  useEffect(() => {
    if (cartCount === 0 && !paying.current) router.dismissTo('/pos'); // к кассе под этим экраном, а не к её копии
  }, [cartCount]);

  const mLabel = (m: PayMethod) => t(`pay.${m}`);
  const typeLabel = orderType === 'takeaway' ? t('pos.takeaway') : t('pos.inside');

  // ── Расчёты ──
  const cashGiven = received ?? total;
  const change = Math.max(0, cashGiven - total);
  const short = mode === 'one' && method === 'cash' ? Math.max(0, total - cashGiven) : 0;
  const cash = cashPart ?? 0;
  const rest = Math.max(0, total - cash);
  const mixError = mode === 'mixed' ? (cash <= 0 ? 'pay.enterCash' : cash >= total ? 'pay.tooMuch' : null) : null;
  const canPay = total > 0 && short === 0 && !mixError;

  const pay = () => {
    if (!canPay || paying.current) return;
    paying.current = true;
    if (mode === 'one') completeOrder([{ method, amount: total }], method === 'cash' ? cashGiven : 0);
    else
      completeOrder(
        [
          { method: 'cash', amount: cash },
          { method: second, amount: rest },
        ],
        cash
      );
    router.replace('/paid');
  };

  // Планшет: цифровая клавиатура вводит в активное поле
  const onKey = (k: string) => {
    const cur = mode === 'one' ? received : cashPart;
    const set = mode === 'one' ? setReceived : setCashPart;
    const s = cur === null ? '' : String(cur);
    const next = k === 'back' ? s.slice(0, -1) : (s + k).replace(/^0+/, '').slice(0, 9);
    set(next === '' ? null : Number(next));
  };

  // ── Блоки ──
  const modeSwitch = (
    <Segmented
      value={mode}
      onChange={setMode}
      options={[
        { value: 'one', label: t('pay.one') },
        { value: 'mixed', label: t('pay.mixed') },
      ]}
    />
  );

  const methodTile = (m: PayMethod) => (
    <Choice key={m} on={method === m} onPress={() => setMethod(m)} height={wide ? 72 : 56}>
      <Icon name={methodIcon[m]} size={wide ? 24 : 22} stroke={1.9} />
      <Txt v="heavy" size={wide ? 16 : 15} numberOfLines={1}>
        {mLabel(m)}
      </Txt>
    </Choice>
  );

  const methods = wide ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>{(['cash', 'card', 'click', 'payme'] as PayMethod[]).map(methodTile)}</View>
  ) : (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {methodTile('cash')}
        {methodTile('card')}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {methodTile('click')}
        {methodTile('payme')}
      </View>
    </View>
  );

  const changeBand = (
    <View style={{ minHeight: wide ? 64 : 54, borderRadius: 16, backgroundColor: short > 0 ? colors.redSoft : colors.goldSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, gap: 10 }}>
      <Txt v="heavy" size={15} color={short > 0 ? colors.redInk : colors.goldInk} style={{ flexShrink: 1 }}>
        {short > 0 ? t('pay.notEnough', { sum: money(short) }) : t('pay.change')}
      </Txt>
      {short > 0 ? null : <Money value={change} size={wide ? 28 : 22} unit={t('sum')} />}
    </View>
  );

  const cashBlock = (
    <Animated.View key="cash" entering={motion.fade()} style={{ gap: 10 }}>
      <Txt v="bold" size={15}>
        {t('pay.received')}
      </Txt>
      <MoneyInput value={received} onChange={setReceived} placeholder={money(total)} unit={t('sum')} size={wide ? 30 : 22} height={wide ? 72 : 58} label={t('pay.received')} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label={t('pay.noChange')} on={received === null || received === total} onPress={() => setReceived(null)} />
        {receivedOptions(total).map((v) => (
          <Chip key={v} label={money(v)} on={received === v} onPress={() => setReceived(v)} />
        ))}
      </View>
      {changeBand}
    </Animated.View>
  );

  // Click и Payme: QR заведения, если владелец его добавил
  const qrOf = (m: PayMethod) => (m === 'click' || m === 'payme' ? qrFor(payQr, m) : undefined);
  const qrUri = qrOf(method);
  const restQr = qrOf(second);
  const qrBlock = qrUri ? (
    <Animated.View key={'qr' + method} entering={motion.fade()} style={{ borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, padding: 16 }}>
      <QrCard uri={qrUri} sum={total} size={wide ? 280 : Math.min(240, width - 100)} />
    </Animated.View>
  ) : null;

  const cardBlock = (
    <Animated.View key={'card' + method} entering={motion.fade()} style={{ borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={methodIcon[method]} size={24} />
      </View>
      <Txt v="semibold" size={15} style={{ flex: 1 }}>
        {mLabel(method)} · {method === 'card' ? t('pay.terminal') : t('pay.qr')}
      </Txt>
      {method === 'card' ? null : (
        <PressableScale onPress={() => router.push('/pay-qr')} accessibilityRole="button" style={{ height: 42, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, justifyContent: 'center' }}>
          <Txt v="bold" size={13}>
            {t('qr.add')}
          </Txt>
        </PressableScale>
      )}
    </Animated.View>
  );

  const stepBadge = (n: string) => (
    <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.strong, alignItems: 'center', justifyContent: 'center' }}>
      <Txt v="heavy" size={13} color={colors.onStrong}>
        {n}
      </Txt>
    </View>
  );

  const mixedBlock = (
    <Animated.View key="mixed" entering={motion.fade()} style={{ gap: 12 }}>
      {/* 1. Сколько наличными */}
      <View style={[{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 }, shadow.card()]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {stepBadge('1')}
          <Txt v="bold" size={15} style={{ flex: 1 }}>
            {t('pay.mixHint')}
          </Txt>
        </View>
        <MoneyInput value={cashPart} onChange={setCashPart} unit={t('sum')} size={wide ? 26 : 22} height={wide ? 64 : 56} label={t('pay.cashPart')} error={mixError === 'pay.tooMuch'} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {cashOptions(total).map((v, i) => (
            <Chip key={v} label={i === 0 ? `${t('pay.half')} · ${money(v)}` : money(v)} on={cashPart === v} onPress={() => setCashPart(v)} />
          ))}
        </View>
      </View>

      {/* 2. Остаток — карта, Click или Payme */}
      <View style={[{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 }, shadow.card()]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {stepBadge('2')}
          <Txt v="bold" size={15} style={{ flex: 1 }}>
            {t('pay.rest')}
          </Txt>
          <Money value={rest} size={wide ? 24 : 20} unit={t('sum')} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['card', 'click', 'payme'] as Second[]).map((m) => (
            <Choice key={m} on={second === m} onPress={() => setSecond(m)} height={48}>
              {compact ? null : <Icon name={methodIcon[m]} size={18} stroke={1.9} />}
              <Txt v="heavy" size={14} numberOfLines={1}>
                {mLabel(m)}
              </Txt>
            </Choice>
          ))}
        </View>
        {restQr ? <Button kind="secondary" icon="qr" title={t('qr.show')} height={48} size={15} disabled={!!mixError} onPress={() => setQrOpen(true)} /> : null}
      </View>

      {mixError ? (
        <Txt v="bold" size={14} color={mixError === 'pay.tooMuch' ? colors.redInk : colors.muted} style={{ paddingHorizontal: 4 }}>
          {t(mixError)}
        </Txt>
      ) : null}
    </Animated.View>
  );

  const body = mode === 'mixed' ? mixedBlock : method === 'cash' ? cashBlock : (qrBlock ?? cardBlock);
  const showKeypad = mode === 'mixed' || method === 'cash';

  const qrSheet = (
    <Sheet open={qrOpen && !!restQr} onClose={() => setQrOpen(false)} title={mLabel(second)} closeLabel={t('back')}>
      {() => (restQr ? <QrCard uri={restQr} sum={rest} size={Math.min(280, width - 80)} /> : null)}
    </Sheet>
  );

  const backBtn = (
    <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="back" size={22} stroke={2.4} />
    </PressableScale>
  );

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <SafeAreaView edges={['top', 'left', 'bottom']} style={{ width: 400, backgroundColor: colors.card, borderRightWidth: 1, borderRightColor: colors.line }}>
          <View style={{ flex: 1, padding: 28 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {backBtn}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="display" size={22} numberOfLines={1}>
                  {t('pos.order', { no: orderNo })}
                </Txt>
                <Txt size={14} color={colors.muted}>
                  {typeLabel}
                </Txt>
              </View>
            </View>
            <ScrollView style={{ flex: 1, marginTop: 18 }}>
              {cartLines.map((l) => (
                <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.divider }}>
                  <View style={{ minWidth: 36, height: 36, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt v="heavy" size={14}>
                      {l.qty}×
                    </Txt>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="bold" size={16} numberOfLines={1}>
                      {name(l.item)}
                    </Txt>
                    <Txt size={13} color={colors.muted}>
                      {money(l.price)} {t('sum')}
                    </Txt>
                  </View>
                  <Txt v="displayMedium" size={15}>
                    {money(l.qty * l.price)}
                  </Txt>
                </View>
              ))}
            </ScrollView>
            <View style={{ borderTopWidth: 1, borderTopColor: colors.lineStrong, paddingTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <Txt v="heavy" size={18} style={{ flexShrink: 1 }}>
                {t('pay.toPay')}
              </Txt>
              <Money value={total} size={30} unit={t('sum')} animate={false} />
            </View>
          </View>
        </SafeAreaView>
        <SafeAreaView edges={['top', 'right', 'bottom']} style={{ flex: 1 }}>
          <KeyboardScroll contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 36, paddingVertical: 26 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <Txt v="heavy" size={17} style={{ flexShrink: 1 }}>
                {t('pay.method')}
              </Txt>
              <View style={{ width: 360 }}>{modeSwitch}</View>
            </View>
            {mode === 'one' ? <View style={{ marginTop: 14 }}>{methods}</View> : null}
            <View style={{ flexDirection: 'row', gap: 26, marginTop: 18 }}>
              <View style={{ flex: 1, minWidth: 0 }}>{body}</View>
              {showKeypad ? (
                <View style={{ width: 300 }}>
                  <Keypad onKey={onKey} keyHeight={66} eraseLabel={t('login.erase')} bottomLeft={{ label: '000', value: '000' }} />
                </View>
              ) : null}
            </View>
            <Button style={{ marginTop: 'auto' }} height={64} size={19} icon="check" title={t('pay.pay', { sum: money(total) })} disabled={!canPay} onPress={pay} />
          </KeyboardScroll>
        </SafeAreaView>
        {qrSheet}
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardScroll contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {backBtn}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="display" size={21}>
              {t('pay.title')}
            </Txt>
            <Txt size={13} color={colors.muted} numberOfLines={1}>
              {t('pay.sub', { no: orderNo, type: typeLabel })}
            </Txt>
          </View>
        </View>

        <View style={[{ marginTop: 14, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow.card()]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="semibold" size={13} color={colors.muted} numberOfLines={1}>
              {t('pay.positions', { n: cartCount })} · {cartLines.map((l) => name(l.item) + (l.qty > 1 ? ` ×${l.qty}` : '')).join(', ')}
            </Txt>
            <Money value={total} size={compact ? 22 : 26} unit={t('sum')} animate={false} />
          </View>
          <PressableScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('pay.edit')} style={{ height: 42, minWidth: 42, paddingHorizontal: compact ? 0 : 12, borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0 }}>
            <Icon name="edit" size={16} stroke={2.2} />
            {compact ? null : (
              <Txt v="bold" size={13} numberOfLines={1}>
                {t('pay.edit')}
              </Txt>
            )}
          </PressableScale>
        </View>

        <View style={{ marginTop: 12 }}>{modeSwitch}</View>
        {mode === 'one' ? <View style={{ marginTop: 12 }}>{methods}</View> : null}
        <View style={{ marginTop: 14 }}>{body}</View>

        <View style={{ flexGrow: 1, minHeight: 16 }} />
        <Button title={t('pay.pay', { sum: money(total) })} disabled={!canPay} onPress={pay} />
      </KeyboardScroll>
      {qrSheet}
    </SafeAreaView>
  );
}
