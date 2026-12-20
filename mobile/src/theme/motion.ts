// Готовые анимации появления. Короткие (150–280 мс) и без «прыжков»,
// чтобы касса ощущалась живой, но не отвлекала кассира.
import { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, SlideInDown, SlideOutDown, ZoomIn, ZoomOut } from 'react-native-reanimated';

const out = Easing.out(Easing.cubic);

export const motion = {
  // появление блока на экране, delay — для лёгкой «лесенки»
  enter: (delay = 0) => FadeInDown.duration(260).delay(delay).easing(out),
  fade: (delay = 0) => FadeIn.duration(200).delay(delay),
  fadeOut: () => FadeOut.duration(150),
  // маленькие значки (счётчик, кнопка «−»)
  pop: () => ZoomIn.duration(170).easing(out),
  popOut: () => ZoomOut.duration(130),
  // плашка заказа и окно снизу
  barIn: () => FadeInDown.duration(220).easing(out),
  barOut: () => FadeOut.duration(150),
  sheetIn: () => SlideInDown.duration(280).easing(out),
  sheetOut: () => SlideOutDown.duration(200),
  // смена цифр в суммах
  digits: () => FadeIn.duration(160),
  // плавная перестановка элементов в списках
  layout: () => LinearTransition.duration(200).easing(out),
};
