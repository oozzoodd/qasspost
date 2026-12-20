// Стартовая точка: решаем, какой экран показать первым.
// Язык и тема не выбраны → экран приветствия. Касса не подключена к аккаунту (и не демо) → подключение.
// Нет кассира → вход по PIN. Нет смены → открытие смены. Иначе → касса.
import { Redirect } from 'expo-router';
import { useApp } from '@/state/app';

export default function Index() {
  const { onboarded, mode, user, shift } = useApp();
  if (!onboarded) return <Redirect href="/welcome" />;
  if (!mode) return <Redirect href="/connect" />;
  if (!user) return <Redirect href="/login" />;
  if (!shift) return <Redirect href="/shift-open" />;
  return <Redirect href="/pos" />;
}
