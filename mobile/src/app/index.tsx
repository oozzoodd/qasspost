// Стартовая точка: решаем, какой экран показать первым.
// Язык и тема не выбраны → экран приветствия. Касса не подключена к аккаунту (и не демо) → подключение.
// Подключили, но не выбрали, касса это или телефон владельца → выбор. Телефон владельца → отчёт.
// Смены нет и никто не вошёл → выбор «касса или панель владельца». Владелец без смены → его панель.
// Нет кассира при открытой смене → вход по PIN. Нет смены → открытие смены. Иначе → касса.
import { Redirect } from 'expo-router';
import { useApp } from '@/state/app';

export default function Index() {
  const { onboarded, mode, device, user, shift } = useApp();
  if (!onboarded) return <Redirect href="/welcome" />;
  if (!mode) return <Redirect href="/connect" />;
  if (mode === 'cloud' && !device) return <Redirect href="/device" />;
  if (mode === 'cloud' && device === 'owner') return <Redirect href="/report" />;
  // Смена не открыта и никто не вошёл — выбор: работать на кассе или панель владельца
  if (!user) return <Redirect href={mode === 'cloud' && !shift ? '/start' : '/login'} />;
  // Владелец без смены — в своей панели (отчёты), кассир — к открытию смены
  if (!shift) return <Redirect href={mode === 'cloud' && user.role === 'owner' ? '/report?panel=1' : '/shift-open'} />;
  return <Redirect href="/pos" />;
}
