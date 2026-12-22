// Экран 10: инвентаризация (пересчёт склада) — только админ.
// По каждому продукту вводят, сколько есть на самом деле. Пустое поле — продукт не трогаем.
// После сохранения остатки исправляются, разница пишется в движения, дата пересчёта обновляется.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, shadow } from '@/theme/tokens';
import { useApp } from '@/state/app';
import { fmtQty, num, unitLabel } from '@/lib/units';
import { haptic } from '@/lib/haptics';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { QtyInput } from '@/ui/QtyInput';
import { PressableScale } from '@/ui/PressableScale';
import { KeyboardScroll } from '@/ui/KeyboardScroll';
import { useLeaveGuard } from '@/lib/useLeaveGuard';

export default function StockCountScreen() {
  const { t, name, products, admin, applyCount } = useApp();
  const [actual, setActual] = useState<Record<number, number | null>>({});
  const [ver, setVer] = useState<Record<number, number>>({}); // чтобы поле перерисовалось после «Совпадает»
  const [armed, setArmed] = useState(false);
  const done = useRef(false);
  const leave = useLeaveGuard(Object.values(actual).some((v) => v != null));

  useEffect(() => {
    if (!admin && !done.current) router.back();
  }, [admin]);
  useEffect(() => {
    if (!armed) return;
    const tm = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(tm);
  }, [armed]);
  if (!admin) return null;

  const counted = products.filter((p) => actual[p.id] != null).length;
  const set = (id: number, v: number | null) => setActual((a) => ({ ...a, [id]: v }));

  const finish = () => {
    if (!armed) {
      setArmed(true);
      haptic.warning();
      return;
    }
    done.current = true;
    const filled: Record<number, number> = {};
    for (const p of products) if (actual[p.id] != null) filled[p.id] = actual[p.id] as number;
    applyCount(filled);
    haptic.success();
    leave(() => router.back());
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <>
        <KeyboardScroll contentContainerStyle={{ padding: 16, paddingBottom: 24, width: '100%', maxWidth: 640, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="back" size={22} stroke={2.4} />
            </PressableScale>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="display" size={20} numberOfLines={1} accessibilityRole="header">
                {t('cnt.title')}
              </Txt>
              <Txt size={13} color={colors.muted} numberOfLines={1}>
                {t('cnt.counted', { n: counted, m: products.length })}
              </Txt>
            </View>
          </View>
          <Txt size={13} color={colors.muted} style={{ marginTop: 12, lineHeight: 19 }}>
            {t('cnt.hint')}
          </Txt>

          <View style={[{ marginTop: 12, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 }, shadow.card()]}>
            {products.map((p, i) => {
              const a = actual[p.id];
              const diff = a == null ? null : a - p.qty;
              return (
                <View key={p.id} style={{ paddingVertical: 12, gap: 8, borderBottomWidth: i === products.length - 1 ? 0 : 1, borderBottomColor: colors.divider }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt v="bold" size={15} numberOfLines={2}>
                        {name(p)}
                      </Txt>
                      <Txt size={12} color={colors.muted}>
                        {t('cnt.expected', { v: fmtQty(p.qty, p.unit, t) })}
                        {diff != null && Math.abs(diff) > 1e-9 ? ` · ${diff > 0 ? '+' : ''}${num(diff, p.unit === 'pcs' ? 0 : 2)}` : ''}
                      </Txt>
                    </View>
                    {a == null ? (
                      <PressableScale
                        onPress={() => {
                          set(p.id, p.qty);
                          setVer((v) => ({ ...v, [p.id]: (v[p.id] ?? 0) + 1 }));
                        }}
                        accessibilityRole="button"
                        style={{ height: 34, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      >
                        <Icon name="check" size={14} stroke={2.6} />
                        <Txt v="heavy" size={12}>
                          {t('cnt.same')}
                        </Txt>
                      </PressableScale>
                    ) : (
                      <Icon name="check" size={20} color={colors.green} stroke={2.6} />
                    )}
                  </View>
                  <QtyInput key={ver[p.id] ?? 0} value={a ?? null} onChange={(v) => set(p.id, v)} unit={unitLabel(p.unit, t)} label={name(p)} decimals={p.unit !== 'pcs'} placeholder="" height={48} size={17} />
                </View>
              );
            })}
          </View>

          <Button
            title={armed ? t('cnt.confirm') : t('cnt.done')}
            kind={armed ? 'dark' : 'primary'}
            icon="check"
            disabled={counted === 0}
            onPress={finish}
            style={{ marginTop: 16 }}
          />
        </KeyboardScroll>
      </>
    </SafeAreaView>
  );
}
