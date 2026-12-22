// Спросить, прежде чем уйти с экрана с несохранёнными данными: кнопка «назад» на экране,
// системная «Назад» на Android и смахивание на iPhone.
// Возвращает leave(fn): уйти без вопроса — например, после «Сохранить».
import { useState } from 'react';
import { usePreventRemove } from 'expo-router';
import { useApp } from '@/state/app';
import { confirmAsk } from './confirm';

export function useLeaveGuard(dirty: boolean) {
  const { t } = useApp();
  const [leaving, setLeaving] = useState(false);
  const off = usePreventRemove(dirty && !leaving, ({ repeat }) => {
    confirmAsk(t('leave.ask'), t('leave.ok'), t('leave.stay'), () => {
      setLeaving(true);
      repeat();
    });
  });
  return (go: () => void) => {
    setLeaving(true);
    off();
    go();
  };
}
