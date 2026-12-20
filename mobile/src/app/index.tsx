// Стартовая точка: решаем, какой экран показать первым.
// Язык и тема не выбраны → экран приветствия. Нет кассира → вход по PIN. Нет смены → открытие смены. Иначе → касса.
import { Redirect } from 'expo-router';
import { useApp } from '@/state/app';

export default function Index() {
  const { onboarded, user, shift } = useApp();
  if (!onboarded) return <Redirect href="/welcome" />;
  if (!user) return <Redirect href="/login" />;
  if (!shift) return <Redirect href="/shift-open" />;
  return <Redirect href="/pos" />;
}
