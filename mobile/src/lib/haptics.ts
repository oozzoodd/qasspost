// Вибрация — по минимуму.
// Обычные нажатия на кнопки, плитки и переключатели НЕ вибрируют.
// Короткий самый слабый толчок только в важные моменты:
// оплата прошла, PIN верный/неверный, удаление позиции, очистка заказа.
// В браузере вибрации нет, поэтому там функции просто ничего не делают.
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const on = Platform.OS === 'ios' || Platform.OS === 'android';
const soft = () => on && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
const none = () => {};

export const haptic = {
  tap: none,
  press: none,
  select: none,
  success: soft,
  warning: soft,
  error: soft,
};
