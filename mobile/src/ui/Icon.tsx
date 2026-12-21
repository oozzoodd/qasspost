// Набор линейных иконок Qasso (рисуются кодом, без картинок — чёткие на любом экране).
import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme/tokens';

const paths = {
  wrap: 'M6 18c-2-2-2-5 0-7l5-5c2-2 5-2 7 0s2 5 0 7l-5 5c-2 2-5 2-7 0zM9 9l6 6M12 6.5l5.5 5.5',
  burger: 'M4 10a8 5.5 0 0 1 16 0zM3 14h18M4.5 17.5h15a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5z',
  hotdog: 'M3 12a3 3 0 0 1 3-3h12a3 3 0 0 1 0 6H6a3 3 0 0 1-3-3zM6 12c1.5-1.4 3 1.4 4.5 0s3 1.4 4.5 0 3 1.4 3.5 0',
  fries: 'M6 10h12l-1.5 10h-9zM8.5 10V4M11.5 10V3M14.5 10V4.5M17 10V6',
  samsa: 'M12 4l8.5 15h-17zM8.5 14.5h7',
  cola: 'M7 5h10l-1.5 15h-7zM12 5l2.5-3M7.5 10h9',
  tea: 'M5 10h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11.5h1.5a2 2 0 0 1 0 4H16M9 3.5v3M12.5 3.5v3',
  sauce: 'M9 3h6v4l2 3v10a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V10l2-3zM7 13h10',
  pizza: 'M3.5 7.5c5.5-3.3 11.5-3.3 17 0L12 21zM9 10.5h.01M14 12h.01M11.5 15.5h.01',
  coffee: 'M7 7l1.2 14h7.6L17 7zM6 7h12M8 4h8l1 3H7zM7.6 12h8.8',
  juice: 'M6 7h12l-1.5 14h-9zM13 7l2-5h3M6.5 12h11',
  cake: 'M3 18l18-6v8H3zM3 18l9-9 9 3M12 9V5.5',
  icecream: 'M8 11l4 10 4-10M7 11a5 5 0 1 1 10 0z',
  bowl: 'M3 11h18a9 9 0 0 1-18 0zM8 7.5c0-1.5 1-1.5 1-3M12 7.5c0-1.5 1-1.5 1-3M16 7.5c0-1.5 1-1.5 1-3',
  salad: 'M3 12h18a9 9 0 0 1-18 0zM9 12c0-3 1.5-5 4-6M13 12c.5-2.5 2-4 5-4.5M6.5 9.5c1.2.5 2.2 1.4 2.5 2.5',
  kebab: 'M3 21l3.5-3.5M17.5 6.5L21 3M6 15l3-3 3 3-3 3zM9.5 11.5l3-3 3 3-3 3zM13 8l3-3 3 3-3 3z',
  chicken: 'M14 4a6 6 0 0 1 4.2 10.2c-1.6 1.6-3.8 2-5.7 1.3L9.6 18.4a2 2 0 1 1-2.8 2.1 2 2 0 1 1-1.3-3.4l2.9-2.9c-.7-1.9-.3-4.1 1.3-5.7A6 6 0 0 1 14 4z',
  bread: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 11.5v1',
  dish: 'M3 18h18M5 18a7 7 0 0 1 14 0M12 9v2M10 7.5h4',
  cash: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 7v10M18 7v10',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5',
  back: 'M15 5l-7 7 7 7',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  erase: 'M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9l-5 6M12 9l5 6',
  lock: 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3',
  unlock: 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 7.5-2',
  printer: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z',
  wifi: 'M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5v.5',
  wifiOff: 'M3 3l18 18M8.5 8.6A5 5 0 0 0 6.5 18H17M21 15a4 4 0 0 0-5.5-5.7A6 6 0 0 0 10.6 6',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
  receipt: 'M4 4h16v16l-2.7-1.6-2.6 1.6-2.7-1.6-2.6 1.6L4 20zM8 9h8M8 13h5',
  menu: 'M4 6h16M4 12h16M4 18h10',
  box: 'M3 8l9-5 9 5v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 8l9 5 9-5M12 13v8',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  chevron: 'M9 5l7 7-7 7',
  alert: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5v5.5M12 16.5v.5',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 8.5h.01',
  folder: 'M3 6h6l2 2h10v11H3z',
  chart: 'M4 20h16M7 16v-5M12 16V7M17 16v-8',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
} as const;

export type IconName = keyof typeof paths;

// Иконки, которые владелец может выбрать для блюда или категории
export const foodIcons: IconName[] = ['wrap', 'burger', 'hotdog', 'pizza', 'fries', 'samsa', 'kebab', 'chicken', 'bowl', 'salad', 'bread', 'cake', 'icecream', 'cola', 'juice', 'tea', 'coffee', 'sauce', 'dish'];

export function Icon({
  name,
  size = 22,
  color,
  stroke = 2,
}: {
  name: IconName;
  size?: number;
  color?: string;
  stroke?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={paths[name]} stroke={color ?? colors.ink} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
