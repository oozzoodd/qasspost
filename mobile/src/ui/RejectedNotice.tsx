// Предупреждение: сервер не принял какие-то действия кассы (например, чек). Нажали — список,
// можно отправить ещё раз или убрать. Раньше такие действия терялись молча.
import React, { useState } from 'react';
import { View } from 'react-native';
import { colors, money } from '@/theme/tokens';
import { useApp } from '@/state/app';
import type { Op } from '@/state/sync';
import { confirmAsk } from '@/lib/confirm';
import { Button } from './Button';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Sheet } from './Sheet';
import { Txt } from './Txt';

const pad = (n: number) => String(n).padStart(2, '0');
const when = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
// номер чека есть в конце его uid: o-<время>-<номер>
const noOf = (uid: string) => uid.split('-').pop() ?? '';

export function RejectedNotice({ style }: { style?: { marginTop?: number } }) {
  const { t, lang, rejected, retryRejected, dismissRejected } = useApp();
  const [open, setOpen] = useState(false);
  if (!rejected.length) return null;

  const label = (op: Op) => {
    switch (op.type) {
      case 'order':
        return `${t('rej.order', { no: op.no })} · ${money(op.total)} ${t('sum')}`;
      case 'order.cancel':
        return t('rej.cancel', { no: noOf(op.order) });
      case 'order.edit':
        return t('rej.edit', { no: noOf(op.order) });
      case 'shift.open':
      case 'shift.close':
        return t('rej.shift');
      case 'move':
      case 'count':
      case 'product.save':
      case 'product.delete':
        return t('rej.stock');
      default:
        return t('rej.menu');
    }
  };

  return (
    <>
      <PressableScale
        onPress={() => setOpen(true)}
        scaleTo={0.98}
        accessibilityRole="button"
        style={[{ minHeight: 46, borderRadius: 14, backgroundColor: colors.redSoft, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}
      >
        <Icon name="alert" size={18} color={colors.redInk} />
        <Txt v="bold" size={14} color={colors.redInk} style={{ flex: 1 }}>
          {t('rej.title', { n: rejected.length })}
        </Txt>
        <Txt v="heavy" size={13} color={colors.redInk}>
          {t('rej.open')}
        </Txt>
      </PressableScale>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('rej.title', { n: rejected.length })} closeLabel={t('pos.close')}>
        {() => (
          <>
            <Txt size={14} color={colors.muted}>
              {t('rej.hint')}
            </Txt>
            <View style={{ backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 }}>
              {rejected.slice(0, 50).map((r, i) => (
                <View key={r.op.uid} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.divider, gap: 2 }}>
                  <Txt v="bold" size={14}>
                    {label(r.op)}
                  </Txt>
                  <Txt size={12} color={colors.muted}>
                    {when(r.at)}
                    {/* ответы сервера написаны по-русски */}
                    {lang === 'ru' && r.error ? ` · ${r.error}` : ''}
                  </Txt>
                </View>
              ))}
            </View>
            <Button
              title={t('rej.retry')}
              onPress={() => {
                setOpen(false);
                retryRejected();
              }}
            />
            <Button
              kind="ghost"
              title={t('rej.dismiss')}
              height={46}
              size={15}
              onPress={() =>
                confirmAsk(t('rej.dismissAsk'), t('rej.dismiss'), t('acc.cancel'), () => {
                  setOpen(false);
                  dismissRejected();
                })
              }
            />
          </>
        )}
      </Sheet>
    </>
  );
}
