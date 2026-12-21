// Прокручиваемая область, которую не закрывает клавиатура.
// На Android приложение растянуто на весь экран, и при появлении клавиатуры экран сам не сжимается:
// поле ввода оставалось под клавиатурой. Здесь, пока клавиатура открыта, снизу добавляется
// место ровно на ту часть области, которую она перекрывает, и область сама прокручивается
// к полю, в котором сейчас печатают (и когда переходят к следующему полю).
// Пропсы те же, что у ScrollView. pad={false} — для окон, которые сами поднимаются над клавиатурой.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, TextInput, type ScrollViewProps } from 'react-native';

type Measurable = { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void };

const GAP = 24; // отступ от поля до клавиатуры

export function KeyboardScroll({ pad = true, contentContainerStyle, onScroll, onLayout, children, ...rest }: ScrollViewProps & { pad?: boolean }) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const kbTop = useRef<number | null>(null); // верх клавиатуры на экране; null — клавиатуры нет
  const [extra, setExtra] = useState(0);

  // Сколько области перекрывает клавиатура
  const measureOverlap = useCallback(() => {
    const top = kbTop.current;
    const node = ref.current as unknown as Measurable | null;
    if (top == null || !node?.measureInWindow) return setExtra(0);
    node.measureInWindow((_x: number, y: number, _w: number, h: number) => setExtra(Math.max(0, Math.round(y + h - top))));
  }, []);

  // Прокрутить так, чтобы поле в фокусе было над клавиатурой
  const reveal = useCallback(() => {
    const top = kbTop.current;
    const input = TextInput.State.currentlyFocusedInput() as unknown as Measurable | null;
    if (top == null || !input?.measureInWindow) return;
    input.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      const hidden = y + h + GAP - top;
      if (hidden > 0) ref.current?.scrollTo({ y: offset.current + hidden, animated: true });
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let poll: ReturnType<typeof setInterval> | null = null;
    let last: unknown = null;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      kbTop.current = e.endCoordinates.screenY;
      measureOverlap();
      // после того как место снизу добавилось — прокручиваем к полю
      setTimeout(reveal, 60);
      // переход к другому полю при открытой клавиатуре событий клавиатуры не даёт — следим сами
      if (!poll) {
        poll = setInterval(() => {
          const f = TextInput.State.currentlyFocusedInput();
          if (f && f !== last) {
            last = f;
            reveal();
          }
        }, 250);
      }
    });
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      kbTop.current = null;
      last = null;
      if (poll) clearInterval(poll);
      poll = null;
      setExtra(0);
    });
    return () => {
      show.remove();
      hide.remove();
      if (poll) clearInterval(poll);
    };
  }, [measureOverlap, reveal]);

  return (
    <ScrollView
      ref={ref}
      {...rest}
      keyboardShouldPersistTaps={rest.keyboardShouldPersistTaps ?? 'handled'}
      scrollEventThrottle={rest.scrollEventThrottle ?? 16}
      onScroll={(e) => {
        offset.current = e.nativeEvent.contentOffset.y;
        onScroll?.(e);
      }}
      onLayout={(e) => {
        if (kbTop.current != null) measureOverlap();
        onLayout?.(e);
      }}
      contentContainerStyle={[contentContainerStyle, pad && extra ? { paddingBottom: extra + GAP } : null]}
    >
      {children}
    </ScrollView>
  );
}
