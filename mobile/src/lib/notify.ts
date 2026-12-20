// Уведомления на этом телефоне (без интернета): «продукт дошёл до минимума» и напоминание о пересчёте склада.
// Модуль загружается только на телефоне; в браузере функции ничего не делают.
import { Platform } from 'react-native';

const native = Platform.OS === 'android' || Platform.OS === 'ios';
const REMIND_ID = 'qasso-stock-count';
let ready: Promise<typeof import('expo-notifications') | null> | null = null;

function lib() {
  if (!native) return Promise.resolve(null);
  if (!ready) {
    ready = import('expo-notifications')
      .then(async (N) => {
        N.setNotificationHandler({
          handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
        });
        if (Platform.OS === 'android') {
          await N.setNotificationChannelAsync('stock', { name: 'Ombor / Склад', importance: N.AndroidImportance.HIGH });
        }
        return N;
      })
      .catch(() => null);
  }
  return ready;
}

// Спросить разрешение (при включении уведомлений). true — можно показывать.
export async function askPermission(): Promise<boolean> {
  const N = await lib();
  if (!N) return true;
  try {
    const cur = await N.getPermissionsAsync();
    if (cur.granted) return true;
    const res = await N.requestPermissionsAsync();
    return res.granted;
  } catch {
    return false;
  }
}

export async function notifyNow(title: string, body: string) {
  const N = await lib();
  if (!N) return;
  try {
    await N.scheduleNotificationAsync({ content: { title, body }, trigger: Platform.OS === 'android' ? { channelId: 'stock' } : null });
  } catch {}
}

// Напоминание о пересчёте на нужный день в 9:00. Старое напоминание заменяется.
export async function remindCount(at: Date | null, title: string, body: string) {
  const N = await lib();
  if (!N) return;
  try {
    await N.cancelScheduledNotificationAsync(REMIND_ID);
    if (!at || at.getTime() <= Date.now()) return;
    await N.scheduleNotificationAsync({
      identifier: REMIND_ID,
      content: { title, body },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: at, ...(Platform.OS === 'android' ? { channelId: 'stock' } : {}) },
    });
  } catch {}
}
