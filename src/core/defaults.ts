import type { Category, Career, Directions, EventInfo, Item, QuickChip, Registration, ScheduleEvent, Settings, SocialLink } from './types';
import { sha256 } from './sha256';

export const DEFAULT_PIN = '0000';
export const hashPin = (pin: string, salt: string) => sha256(salt + ':' + pin);
export const newSalt = () => Math.random().toString(36).slice(2, 10);

export const defaultSettings = (): Settings => {
  const salt = 'default';
  return { idleSeconds: 120, soonMinutes: 30, pinHash: hashPin(DEFAULT_PIN, salt), pinSalt: salt, here: { floorId: 'floor-1', x: 1266, y: 945, title: 'Главный вход' }, metersPerUnit: 0.06 };
};

export const defaultEvent = (): EventInfo => ({ title: 'День открытых дверей ИТ', subtitle: 'Кампус А • 15 ноября • 11:00–15:00', tag: 'РТУ МИРЭА', date: '', start: '11:00', end: '15:00' });

export const defaultCategories = (): Category[] => [
  { id: 'presentation', label: 'Презентация', filter: 'Презентации' },
  { id: 'lecture', label: 'Лекция', filter: 'Лекции и МК' },
  { id: 'masterclass', label: 'Мастер-класс', filter: 'Лекции и МК' },
  { id: 'excursion', label: 'Экскурсия', filter: 'Экскурсии' },
];

export const defaultQuick = (): QuickChip[] => [
  { id: 'q-entrance', label: 'Вход', icon: 'door', match: 'главный вход' },
  { id: 'q-cloak', label: 'Гардероб', icon: 'hanger', match: 'гардероб' },
  { id: 'q-wc', label: 'Туалет', icon: 'wcPair', match: 'wc' },
  { id: 'q-food', label: 'Буфет', icon: 'canteen', match: 'canteen' },
  { id: 'q-stairs', label: 'Лестница', icon: 'stairs', match: 'stairs' },
];

export const defaultLinks = (): SocialLink[] => [
  { id: 'l-vk', label: 'VK', icon: 'vk', url: 'https://vk.com/' },
  { id: 'l-tg', label: 'TG', icon: 'tg', url: 'https://t.me/' },
  { id: 'l-video', label: 'Видео', icon: 'video', url: 'https://rutube.ru/' },
  { id: 'l-site', label: 'Сайт', icon: 'globe', url: 'https://www.mirea.ru/' },
];

export const defaultRegistration = (): Registration => ({
  title: 'Регистрация',
  text: 'Для прохождения регистрации на Дне открытых дверей необходимо подготовить QR-код для посещения мероприятия.',
  listTitle: 'Его можно найти:',
  items: ['В личном кабинете абитуриента: priem.mirea.ru/lk', 'В письме с подтверждением регистрации'],
  qrTitle: 'Личный кабинет',
  qrUrl: 'https://priem.mirea.ru/lk',
  panelTitle: 'Приём документов на поступление',
  address: 'Москва, проспект Вернадского, 86, стр. 2',
  siteUrl: 'https://priem.mirea.ru',
  phone: '+7 499 322-20-30',
  email: 'pk@mirea.ru',
  links: [
    { title: 'Гид по специальностям', url: 'https://priem.mirea.ru/guide' },
    { title: 'Календарь мероприятий', url: 'https://priem.mirea.ru/events' },
    { title: 'Подготовка к поступлению', url: 'https://dovuz.mirea.ru' },
  ],
});

export const defaultDirections = (): Directions => ({
  groups: [
    { id: 'g-left', title: 'Левое крыло (A5–A8)', programs: ['Анализ данных', 'Интеллектуальные системы поддержки решений', 'Информатизация организаций', 'Квантовые коммуникации', 'Разработка игр и VR'], roomIds: ['room-a5', 'room-a6', 'room-a7', 'room-a8'] },
    { id: 'g-center', title: 'Центральный сектор', programs: ['Бизнес-аналитика', 'Информационные технологии в госуправлении', 'Технологическое предпринимательство', 'Умные сервисы производств'], roomIds: [] },
    { id: 'g-right', title: 'Правое крыло (A1–A4)', programs: ['Искусственный интеллект и машинное обучение', 'Киберфизические системы', 'Безопасность программных решений', 'Фуллстек разработка', 'Системное программирование'], roomIds: ['room-a1', 'room-a2', 'room-a3', 'room-a4'] },
  ],
  institutes: [
    { id: 'i-iit', abbr: 'ИИТ', title: 'Институт информационных технологий', color: '#0B3F8F' },
    { id: 'i-iii', abbr: 'ИИИ', title: 'Институт искусственного интеллекта', color: '#7B3FE4' },
    { id: 'i-ikb', abbr: 'ИКБ', title: 'Институт кибербезопасности', color: '#0E9F6E' },
    { id: 'i-iptip', abbr: 'ИПТИП', title: 'Институт перспективных технологий и индустриального программирования', color: '#D9531E' },
  ],
});

export const defaultCareer = (): Career => ({
  professions: ['Data Scientist', 'AI-инженер', 'DevOps-инженер', 'Архитектор VR', 'Fullstack-разработчик', 'Разработчик игр', 'ИТ-архитектор'],
  partners: [
    { id: 'p-vk', name: 'VK', abbr: 'VK', color: '#0077FF', zone: 'Левое крыло', itemId: 'stand-vk' },
    { id: 'p-samsung', name: 'Samsung', abbr: 'SMG', color: '#1428A0', zone: 'Левое крыло', itemId: 'stand-samsung' },
    { id: 'p-krok', name: 'КРОК', abbr: 'К', color: '#0E9F6E', zone: 'Левое крыло', itemId: 'stand-krok' },
    { id: 'p-1c', name: 'Фирма «1С»', abbr: '1С', color: '#D9261C', zone: 'Центр холла', itemId: 'stand-1c' },
    { id: 'p-rt', name: 'Ростелеком', abbr: 'Р', color: '#7B3FE4', zone: 'Правое крыло', itemId: 'stand-rt' },
    { id: 'p-rosatom', name: 'Росатом', abbr: '⦿', color: '#0A84C6', zone: 'Левое крыло', itemId: 'stand-rosatom' },
  ],
});

const ev = (id: string, start: string, end: string, category: string, locationId: string, title: string, extra: Partial<ScheduleEvent> = {}): ScheduleEvent => ({ id, start, end, category, locationId, title, status: 'normal', ...extra });

export const defaultSchedule = (): ScheduleEvent[] => [
  ev('e-open', '11:00', '11:40', 'presentation', 'floor-1:svg:Конференц-зал', 'Открытие Дня открытых дверей ИТ'),
  ev('e-a3', '11:10', '12:00', 'lecture', 'room-a3', 'Как устроена разработка мобильных приложений'),
  ev('e-a1', '11:20', '12:40', 'lecture', 'room-a1', 'Искусственный интеллект и компьютерные игры', { speaker: 'Кафедра искусственного интеллекта', description: 'Как нейросети создают миры, персонажей и сюжеты в современных играх, и чему учат на направлениях ИИ.', programs: ['Искусственный интеллект и машинное обучение', 'Разработка игр и VR'] }),
  ev('e-a2', '11:45', '12:35', 'presentation', 'room-a2', 'Цифровая инженерия: интеллект, автоматизация, безопасность', { programs: ['Киберфизические системы'] }),
  ev('e-g', '12:05', '12:35', 'excursion', 'floor-1:svg:Корпус Г', '«Вокруг ИТ за 30 минут» и мегалаборатории'),
  ev('e-hall', '12:35', '13:35', 'presentation', 'floor-1:svg:Конференц-зал', 'Презентация Приёмной комиссии: поступление 2027'),
  ev('e-a210', '12:40', '13:20', 'masterclass', 'room-a210', '«Технологии интернет-разведки»', { status: 'moved', movedFrom: 'А128.10', programs: ['Безопасность программных решений'] }),
  ev('e-a5', '13:00', '13:45', 'masterclass', 'room-a5', 'Основы разработки игр: первый уровень за час', { programs: ['Разработка игр и VR'] }),
  ev('e-a7', '13:30', '14:10', 'lecture', 'room-a7', 'Квантовые коммуникации: от теории к сети', { programs: ['Квантовые коммуникации'] }),
  ev('e-a4', '13:50', '14:30', 'lecture', 'room-a4', 'Безопасная разработка: как не отдать данные', { programs: ['Безопасность программных решений'] }),
  ev('e-rt', '14:00', '14:30', 'presentation', 'stand-rt', 'Карьера в телекоме: стажировки и вакансии', { partnerId: 'p-rt' }),
  ev('e-a6', '14:15', '15:00', 'masterclass', 'room-a6', 'Анализ данных на Python: живой разбор кейса', { programs: ['Анализ данных'] }),
];

/* ---------- метки на карте ---------- */

const base = { rot: 0, opacity: 1, flipX: false, locked: false, hidden: false };
const NAVY = '#0B3F8F';

const room = (id: string, label: string, x: number, y: number, zone: string, floorId = 'floor-1'): Item => ({ ...base, id, floorId, type: 'marker', name: 'Аудитория ' + label, x, y, w: 84, h: 84, zone, marker: { variant: 'room', label, color: NAVY } });
const pill = (id: string, name: string, label: string, x: number, y: number, w: number, color: string, outline: boolean, zone?: string, tag?: string, floorId = 'floor-1'): Item => ({ ...base, id, floorId, type: 'marker', name, x, y, w: Math.round(w * 1.5), h: 62, zone, tag, marker: { variant: 'pill', label, color, shape: outline ? 'outline' : 'square' } });
const icon = (id: string, name: string, ic: string, x: number, y: number, tag: string, zone?: string, floorId = 'floor-1'): Item => ({ ...base, id, floorId, type: 'marker', name, x, y, w: 64, h: 64, zone, tag, marker: { variant: 'icon', label: '', color: '#7C8085', icon: ic, shape: 'outline' } });

export function defaultConnectors(): Item[] {
  const mk = (id: string, floorId: string, x: number, y: number, d: number, name: string, links: string[]): Item => ({
    ...base, id, floorId, type: 'marker', name, x, y, w: d, h: d, tag: 'stairs',
    marker: { variant: 'icon', label: '', color: '#7C8085', icon: 'stairs', shape: 'outline' },
    nav: { kind: 'stairs', links },
  });
  return [
    mk('stairs-1-left', 'floor-1', 1154.5, 618, 64, 'Лестница 1 этажа (лево)', ['stairs-2-left', 'stairs-m1-left']),
    mk('stairs-1-right', 'floor-1', 1375, 619, 64, 'Лестница 1 этажа (право)', ['stairs-2-right', 'stairs-m1-right']),
    mk('stairs-2-left', 'floor-2', 1155, 121, 64, 'Лестница 2 этажа (лево)', ['stairs-1-left']),
    mk('stairs-2-right', 'floor-2', 1376, 121, 64, 'Лестница 2 этажа (право)', ['stairs-1-right']),
    mk('stairs-m1-left', 'floor-m1-a', 551.5, 1196, 17, 'Лестница −1 этажа (лево)', ['stairs-1-left']),
    mk('stairs-m1-right', 'floor-m1-a', 769, 1196, 17, 'Лестница −1 этажа (право)', ['stairs-1-right']),
  ];
}

/** демонстрационные метки на 1 этаже: аудитории, стенды, базовые объекты */
export function defaultMarkers(): Item[] {
  const L = 'левое крыло', R = 'правое крыло', C = 'центральный сектор';
  return [
    room('room-a8', 'A8', 257, 1050, L), room('room-a7', 'A7', 393, 1001, L), room('room-a6', 'A6', 529, 954, L), room('room-a5', 'A5', 664, 906, L),
    room('room-a4', 'A4', 1522, 930, R), room('room-a3', 'A3', 1650, 975, R), room('room-a210', 'A210', 1778, 1020, R), room('room-a2', 'A2', 1906, 1066, R), room('room-a1', 'A1', 2200, 1160, R),
    pill('stand-vk', 'Стенд VK', 'VK', 520, 880, 70, '#0077FF', false, L), pill('stand-samsung', 'Стенд Samsung', 'SAMSUNG', 665, 820, 128, '#1428A0', false, L),
    pill('stand-krok', 'Стенд КРОК', 'КРОК', 790, 770, 90, '#0E9F6E', false, L), pill('stand-rosatom', 'Стенд Росатом', 'Росатом', 360, 930, 110, '#0A84C6', false, L),
    pill('stand-1c', 'Стенд «1С»', '1С', 1345, 690, 62, '#D9261C', false, 'центр холла'), pill('stand-rt', 'Стенд Ростелеком', 'Ростелеком', 2050, 940, 140, '#7B3FE4', false, R),
    pill('desk-commission', 'Приёмная комиссия', 'Приёмная комиссия', 1262, 745, 230, NAVY, false, C), pill('desk-register', 'Регистрация', 'Регистрация', 1400, 1010, 140, NAVY, true, C),
    pill('buffet', 'Буфет', 'Буфет', 1845, 760, 90, NAVY, true, R, 'canteen'),
    icon('wc-left', 'Туалет (лево)', 'wcPair', 215, 985, 'wc', L), icon('wc-right', 'Туалет (право)', 'wcPair', 2300, 1135, 'wc', R),
  ];
}

export function defaultItems(): Item[] { return [...defaultConnectors(), ...defaultMarkers()]; }
