// Перейти на экран и убрать все прежние под ним — после входа, подключения и отключения кассы.
// Иначе «Назад» на Android возвращала бы на экран, которого уже не должно быть (например, «Как войти?» на телефоне владельца).
import { router, type Href } from 'expo-router';

export function resetTo(href: Href) {
  if (router.canDismiss()) router.dismissAll();
  router.replace(href);
}
