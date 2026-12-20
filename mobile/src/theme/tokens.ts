// Фирменный стиль Qasso: цвета (светлая и тёмная тема), шрифты, скругления.
// Цвета берутся из объекта colors. При смене темы его значения заменяются,
// и все экраны перерисовываются уже в новых цветах.

const light = {
  bg: '#F5F3EE', // тёплый светлый фон
  card: '#FFFFFF',
  ink: '#1C2B45', // основной текст и иконки
  muted: '#5F6B82',
  line: '#ECE8DF',
  lineStrong: '#E6E2D9',
  divider: '#F0EDE6',
  field: '#DCD6CA',
  soft: '#ECE8DF', // подложка переключателей, клавиша «стереть»
  well: '#F5F3EE', // углубления внутри карточек (счётчик, иконки)

  strong: '#1C2B45', // выбранные чипы, плашка заказа, кнопка «−»
  onStrong: '#FFFFFF',
  strongMuted: '#C9D0DF',

  hero: '#1C2B45', // тёмные карточки (время смены, вход на планшете)
  onHero: '#F7F4EC',
  heroMuted: '#C9D0DF',

  coral: '#FF6A45', // главные кнопки
  onCoral: '#1C2B45', // текст на коралловых кнопках
  coralSoft: '#FFE9E2',
  coralInk: '#C23A14',

  gold: '#FFB627',
  goldSoft: '#FFF3D6',
  goldInk: '#7A4A08',
  burgerInk: '#94580A',

  green: '#1A7A42',
  greenSoft: '#E3F0E9',
  greenInk: '#1A6B3C',

  red: '#C0392B',
  redSoft: '#FCE5E1',
  redInk: '#9B2C1F',

  blueSoft: '#E6ECF7',
  blueInk: '#24427A',

  pinEmpty: '#B8B1A3',
  scrim: 'rgba(28,43,69,0.45)',
  shadow: '#1C2B45',
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#10162A',
  card: '#1A2340',
  ink: '#EDEFF9',
  muted: '#9AA4C0',
  line: '#26314F',
  lineStrong: '#323E64',
  divider: '#222C48',
  field: '#3A4775',
  soft: '#232E4F',
  well: '#131B33',

  strong: '#EDEFF9',
  onStrong: '#10162A',
  strongMuted: '#4A5577',

  hero: '#25315A',
  onHero: '#F7F4EC',
  heroMuted: '#AEB7D0',

  coral: '#FF6A45',
  onCoral: '#1C2B45',
  coralSoft: 'rgba(255,106,69,0.16)',
  coralInk: '#FF9477',

  gold: '#FFB627',
  goldSoft: 'rgba(255,182,39,0.14)',
  goldInk: '#FFC555',
  burgerInk: '#FFC555',

  green: '#3DBB76',
  greenSoft: 'rgba(95,212,150,0.14)',
  greenInk: '#5FD496',

  red: '#FF8A7A',
  redSoft: 'rgba(255,138,122,0.14)',
  redInk: '#FF9C8E',

  blueSoft: 'rgba(130,160,235,0.16)',
  blueInk: '#A9BFF5',

  pinEmpty: '#4A5577',
  scrim: 'rgba(0,0,0,0.55)',
  shadow: '#000000',
};

export type ThemeName = 'light' | 'dark';
export const palettes: Record<ThemeName, Palette> = { light, dark };

export const colors: Palette = { ...light };
export let theme: ThemeName = 'light';

export function applyTheme(name: ThemeName) {
  theme = name;
  Object.assign(colors, palettes[name]);
}

export const fonts = {
  // Unbounded — цифры и заголовки, Manrope — весь остальной текст
  display: 'Unbounded_600SemiBold',
  displayMedium: 'Unbounded_500Medium',
  displayBold: 'Unbounded_700Bold',
  regular: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  heavy: 'Manrope_800ExtraBold',
};

export const radius = { sm: 12, md: 16, lg: 20, xl: 24, pill: 999 };

// Тени читают цвет тени из текущей темы, поэтому это функции
export const shadow = {
  card: () => ({
    shadowColor: colors.shadow,
    shadowOpacity: theme === 'dark' ? 0.25 : 0.06,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  }),
  raised: () => ({
    shadowColor: colors.shadow,
    shadowOpacity: theme === 'dark' ? 0.5 : 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  }),
  coral: () => ({
    shadowColor: '#FF6A45',
    shadowOpacity: theme === 'dark' ? 0.25 : 0.32,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  }),
};

// Пружины для нажатий: быстрые и почти без «отскока»
export const springs = {
  press: { damping: 26, stiffness: 600, mass: 0.5 },
  release: { damping: 20, stiffness: 420, mass: 0.6 },
  soft: { damping: 26, stiffness: 260 },
};

// Деньги: 77000 -> «77 000»
export const money = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
