// Вопрос «Точно?» с двумя кнопками. На телефоне — системное окно, в браузере — confirm.
import { Alert, Platform } from 'react-native';

export function confirmAsk(message: string, okLabel: string, cancelLabel: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(message)) onOk();
    return;
  }
  Alert.alert('', message, [
    { text: cancelLabel, style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}
