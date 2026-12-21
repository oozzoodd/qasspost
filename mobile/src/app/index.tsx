// Стартовая точка: решаем, какой экран показать первым.
// Язык и тема не выбраны → экран приветствия. Касса не подключена к аккаунту (и не демо) → подключение.
// Подключили, но не выбрали, касса это или телефон владельца → выбор. Телефон владельца → отчёт.
// Нет кассира → вход по PIN. Нет смены → открытие смены. Иначе → касса.
import { Redirect } from 'expo-router';
import { useApp } from '@/state/app';

export default function Index() {
  const { onboarded, mode, device, user, shift } = useApp();
  if (!onboarded) return <Redirect href="/welcome" />;
  if (!mode) return <Redirect href="/connect" />;
  if (mode === 'cloud' && !device) return <Redirect href="/device" />;
  if (mode === 'cloud' && device === 'owner') return <Redirect href="/report" />;
  if (!user) return <Redirect href="/login" />;
  if (!shift) return <Redirect href="/shift-open" />;
  return <Redirect href="/pos" />;
}
