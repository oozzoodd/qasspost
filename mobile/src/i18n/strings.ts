// Все тексты приложения на двух языках. Ключи одинаковые, значения — ru и uz.
// {name} в строке подставляется при вызове t('key', { name: '...' }).
// Узбекский — на латинице. Тексты на кнопках короткие, чтобы помещались на узком телефоне.

export type Lang = 'ru' | 'uz';

const ru = {
  sum: 'сум',
  back: 'Назад',
  online: 'Онлайн',
  offline: 'Офлайн',

  'welcome.title': 'Добро пожаловать',
  'welcome.sub': 'Выберите язык и оформление',
  'welcome.lang': 'Язык',
  'welcome.theme': 'Оформление',
  'welcome.light': 'Светлая',
  'welcome.dark': 'Тёмная',
  'welcome.note': 'Всё это можно поменять позже в настройках.',
  'welcome.continue': 'Продолжить',

  'login.who': 'Кто на смене?',
  'login.enterPinName': '{name}, введите PIN-код',
  'login.owner': 'Войти как владелец',
  'login.wrong': 'Неверный PIN-код',
  'login.demo': 'Демо: PIN 1111, 2222, 3333 или 4444',
  'login.erase': 'Стереть',
  'login.lang': 'Язык и тема',

  'shift.morning': 'Доброе утро, {name}',
  'shift.day': 'Добрый день, {name}',
  'shift.evening': 'Добрый вечер, {name}',
  'shift.closed': 'Смена закрыта',
  'shift.cashStart': 'Наличные в кассе на начало смены',
  'shift.open': 'Открыть смену',
  'shift.internet': 'Интернет есть, меню обновлено',

  'role.cashier': 'Кассир',
  'role.admin': 'Администратор',
  'role.owner': 'Владелец',

  'pos.title': 'Касса',
  'pos.since': 'Смена с {time} · {name}',
  'pos.search': 'Поиск блюда',
  'pos.all': 'Все',
  'pos.order': 'Заказ №{no}',
  'pos.checkout': 'Оформить',
  'pos.empty': 'Нажмите на блюдо, чтобы добавить его в заказ',
  'pos.clear': 'Очистить',
  'pos.confirmClear': 'Точно очистить?',
  'pos.removeOne': 'Убрать одну',
  'pos.addOne': 'Добавить ещё',
  'pos.close': 'Закрыть',
  'pos.showOrder': 'Открыть заказ',
  'pos.takeaway': 'С собой',
  'pos.inside': 'В зале',
  'pos.items': 'Позиций',
  'pos.total': 'Итого',
  'pos.pay': 'Оплатить {sum} сум',
  'pos.nothing': 'Ничего не найдено',

  'pay.title': 'Оплата',
  'pay.sub': 'Заказ №{no} · {type}',
  'pay.positions': '{n} поз.',
  'pay.edit': 'Изменить',
  'pay.one': 'Один способ',
  'pay.mixed': 'Смешанная',
  'pay.method': 'Способ оплаты',
  'pay.cash': 'Наличные',
  'pay.cashShort': 'Нал',
  'pay.card': 'Карта',
  'pay.click': 'Click',
  'pay.payme': 'Payme',
  'pay.terminal': 'через терминал',
  'pay.qr': 'оплата по QR-коду',
  'pay.received': 'Получено от покупателя',
  'pay.noChange': 'Без сдачи',
  'pay.change': 'Сдача',
  'pay.notEnough': 'Не хватает {sum} сум',
  'pay.mixHint': 'Сколько покупатель платит наличными?',
  'pay.cashPart': 'Наличными',
  'pay.rest': 'Остаток',
  'pay.half': 'Половина',
  'pay.enterCash': 'Введите сумму наличными',
  'pay.tooMuch': 'Наличными больше суммы заказа',
  'pay.pay': 'Оплатить {sum} сум',
  'pay.toPay': 'К оплате',

  'paid.title': 'Оплачено',
  'paid.sub': 'Заказ №{no} · {method}',
  'paid.giveChange': 'Выдайте сдачу',
  'paid.print': 'Печать чека',
  'paid.new': 'Новый заказ',
  'paid.cashier': 'кассир {name}',
  'paid.total': 'Итого',
  'paid.saved': 'Сохранено на телефоне, отправится на сервер автоматически',
};

const uz: typeof ru = {
  sum: "so'm",
  back: 'Orqaga',
  online: 'Onlayn',
  offline: 'Oflayn',

  'welcome.title': 'Xush kelibsiz',
  'welcome.sub': "Til va ko'rinishni tanlang",
  'welcome.lang': 'Til',
  'welcome.theme': "Ko'rinish",
  'welcome.light': "Yorug'",
  'welcome.dark': "Qorong'i",
  'welcome.note': "Bularni keyinroq sozlamalarda o'zgartirish mumkin.",
  'welcome.continue': 'Davom etish',

  'login.who': 'Smenada kim?',
  'login.enterPinName': '{name}, PIN-kodni kiriting',
  'login.owner': 'Egasi sifatida kirish',
  'login.wrong': "PIN-kod noto'g'ri",
  'login.demo': 'Demo: PIN 1111, 2222, 3333 yoki 4444',
  'login.erase': "O'chirish",
  'login.lang': "Til va ko'rinish",

  'shift.morning': 'Xayrli tong, {name}',
  'shift.day': 'Xayrli kun, {name}',
  'shift.evening': 'Xayrli kech, {name}',
  'shift.closed': 'Smena yopiq',
  'shift.cashStart': 'Smena boshida kassadagi naqd pul',
  'shift.open': 'Smenani ochish',
  'shift.internet': 'Internet bor, menyu yangilandi',

  'role.cashier': 'Kassir',
  'role.admin': 'Administrator',
  'role.owner': 'Egasi',

  'pos.title': 'Kassa',
  'pos.since': 'Smena {time} dan · {name}',
  'pos.search': 'Taom qidirish',
  'pos.all': 'Hammasi',
  'pos.order': 'Buyurtma №{no}',
  'pos.checkout': "To'lash",
  'pos.empty': "Buyurtmaga qo'shish uchun taomni bosing",
  'pos.clear': 'Tozalash',
  'pos.confirmClear': 'Tozalansinmi?',
  'pos.removeOne': 'Bittasini olib tashlash',
  'pos.addOne': "Yana qo'shish",
  'pos.close': 'Yopish',
  'pos.showOrder': 'Buyurtmani ochish',
  'pos.takeaway': 'Olib ketish',
  'pos.inside': 'Zalda',
  'pos.items': 'Pozitsiyalar',
  'pos.total': 'Jami',
  'pos.pay': "{sum} so'm to'lash",
  'pos.nothing': 'Hech narsa topilmadi',

  'pay.title': "To'lov",
  'pay.sub': 'Buyurtma №{no} · {type}',
  'pay.positions': '{n} ta',
  'pay.edit': "O'zgartirish",
  'pay.one': 'Bitta usul',
  'pay.mixed': 'Aralash',
  'pay.method': "To'lov usuli",
  'pay.cash': 'Naqd',
  'pay.cashShort': 'Naqd',
  'pay.card': 'Karta',
  'pay.click': 'Click',
  'pay.payme': 'Payme',
  'pay.terminal': 'terminal orqali',
  'pay.qr': "QR-kod orqali to'lov",
  'pay.received': 'Xaridordan olindi',
  'pay.noChange': 'Qaytimsiz',
  'pay.change': 'Qaytim',
  'pay.notEnough': "{sum} so'm yetmaydi",
  'pay.mixHint': "Xaridor naqd pulda qancha to'laydi?",
  'pay.cashPart': 'Naqd pulda',
  'pay.rest': 'Qolgani',
  'pay.half': 'Yarmi',
  'pay.enterCash': 'Naqd summani kiriting',
  'pay.tooMuch': "Naqd summa buyurtmadan ko'p",
  'pay.pay': "{sum} so'm to'lash",
  'pay.toPay': "To'lash kerak",

  'paid.title': "To'landi",
  'paid.sub': 'Buyurtma №{no} · {method}',
  'paid.giveChange': 'Qaytimni bering',
  'paid.print': 'Chop etish',
  'paid.new': 'Yangi buyurtma',
  'paid.cashier': 'kassir {name}',
  'paid.total': 'Jami',
  'paid.saved': "Telefonda saqlandi, serverga o'zi yuboriladi",
};

export type StrKey = keyof typeof ru;
export const strings: Record<Lang, Record<StrKey, string>> = { ru, uz };

// Даты без зависимости от системных настроек телефона
const ruDays = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const ruMonths = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const uzDays = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
const uzMonths = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];

export function longDate(d: Date, lang: Lang) {
  if (lang === 'uz') return `${d.getDate()}-${uzMonths[d.getMonth()]}, ${uzDays[d.getDay()]}`;
  const day = ruDays[d.getDay()];
  return `${day[0].toUpperCase()}${day.slice(1)}, ${d.getDate()} ${ruMonths[d.getMonth()]}`;
}
