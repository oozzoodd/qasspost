// Уведомления с сервера на телефон владельца: закрыта смена, удалён или изменён чек,
// продукт дошёл до минимума. Телефон получает свой адрес в сервисе Expo и сообщает его серверу.
// Работает только в собранном приложении (в Expo Go и в браузере — нет); там функции молча ничего не делают.
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { api } from '@/lib/api';
import { load, save } from '@/lib/storage';

const native = Platform.OS === 'android' || Platform.OS === 'ios';

let ready: Promise<typeof import('expo-notifications') | null> | null = null;
function lib() {
  if (!native) return Promise.resolve(null);
  if (!ready) {
    ready = import('expo-notifications')
      .then((N) => {
        // уведомление показывается, даже когда приложение открыто
        N.setNotificationHandler({
          handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
        });
        return N;
      })
      .catch(() => null);
  }
  return ready;
}

// Включить уведомления: канал «Владелец», разрешение, адрес телефона → сервер.
// Возвращает true, если телефон зарегистрирован.
export async function registerOwnerPush(token: string, lang: string): Promise<boolean> {
  const N = await lib();
  if (!N) return false;
  try {
    if (Platform.OS === 'android') {
      // канал нужен до запроса разрешения: на Android 13+ без канала окно разрешения не появится
      await N.setNotificationChannelAsync('owner', { name: lang === 'uz' ? 'Egasi uchun' : 'Для владельца', importance: N.AndroidImportance.HIGH });
    }
    let perm = await N.getPermissionsAsync();
    if (!perm.granted) perm = await N.requestPermissionsAsync();
    if (!perm.granted) return false;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const push = (await N.getExpoPushTokenAsync({ projectId })).data;
    await api('/owner/push-token', { method: 'POST', token, body: { token: push, lang } });
    save('pushToken', push);
    return true;
  } catch {
    return false; // нет интернета, Expo Go или сервис уведомлений не настроен — попробуем в следующий раз
  }
}

// Телефон отключили или сделали кассой: больше не слать ему уведомления
export async function unregisterOwnerPush(token: string) {
  const push = await load<string | null>('pushToken', null);
  if (!push) return;
  save('pushToken', null);
  try {
    await api('/owner/push-token', { method: 'DELETE', token, body: { token: push } });
  } catch {}
}

// Нажали на уведомление (и когда приложение было закрыто) — открыть нужный экран
export function onNotificationTap(open: (url: string) => void): () => void {
  let sub: { remove: () => void } | null = null;
  let alive = true;
  lib().then(async (N) => {
    if (!N || !alive) return;
    const urlOf = (r: { notification: { request: { content: { data?: Record<string, unknown> } } } } | null) => {
      const url = r?.notification.request.content.data?.url;
      return typeof url === 'string' ? url : null;
    };
    const last = await N.getLastNotificationResponseAsync().catch(() => null);
    const first = urlOf(last);
    if (first && alive) {
      open(first);
      N.clearLastNotificationResponseAsync?.().catch(() => {});
    }
    if (!alive) return;
    sub = N.addNotificationResponseReceivedListener((r) => {
      const url = urlOf(r);
      if (url) open(url);
    });
  });
  return () => {
    alive = false;
    sub?.remove();
  };
}
