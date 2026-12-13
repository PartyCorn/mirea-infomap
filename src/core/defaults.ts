import type { Category, Directions, EventInfo, QuickChip, Registration, Settings, SocialLink } from './types';
import { sha256 } from './sha256';

export const DEFAULT_PIN = '0000';
export const hashPin = (pin: string, salt: string) => sha256(salt + ':' + pin);
export const newSalt = () => Math.random().toString(36).slice(2, 10);

export const defaultSettings = (): Settings => {
  const salt = 'default';
  return { idleSeconds: 120, soonMinutes: 30, pinHash: hashPin(DEFAULT_PIN, salt), pinSalt: salt, here: { floorId: 'floor-1', x: 1266, y: 945, title: 'Главный вход' }, metersPerUnit: 0.06 };
};

export const defaultEvent = (): EventInfo => ({ title: 'День открытых дверей ИТ', campus: 'Кампус А', date: '', start: '11:00', end: '15:00' });

export const defaultCategories = (): Category[] => [
  { id: 'presentation', label: 'Презентация', filter: 'Презентации' },
  { id: 'lecture', label: 'Лекция', filter: 'Лекции и МК' },
  { id: 'masterclass', label: 'Мастер-класс', filter: 'Лекции и МК' },
  { id: 'excursion', label: 'Экскурсия', filter: 'Экскурсии' },
];

export const defaultQuick = (): QuickChip[] => [
  { id: 'q-entrance', label: 'Вход', icon: 'door', match: 'главный вход' },
  { id: 'q-wc', label: 'Туалет', icon: 'wcPair', match: 'wc' },
  { id: 'q-food', label: 'Буфет', icon: 'canteen', match: 'canteen' },
];

export const defaultLinks = (): SocialLink[] => [
  { id: 'l-vk', label: 'VK', icon: 'vk', url: 'https://vk.com/' },
  { id: 'l-tg', label: 'TG', icon: 'tg', url: 'https://t.me/' },
  { id: 'l-video', label: 'Видео', icon: 'video', url: 'https://rutube.ru/' },
  { id: 'l-site', label: 'Сайт', icon: 'globe', url: 'https://www.mirea.ru/' },
];

/** пустая оболочка: раздел появляется, когда его заполнили в шаблоне */
export const defaultRegistration = (): Registration => ({
  title: '', text: '', listTitle: '', items: [], qrTitle: '', qrUrl: '', panelTitle: '', address: '', siteUrl: '', phone: '', email: '', links: [],
});

export const defaultDirections = (): Directions => ({
  groups: [],
  institutes: [
    { id: 'i-iit', abbr: 'ИИТ', title: 'Институт информационных технологий', color: '#0B3F8F' },
    { id: 'i-iii', abbr: 'ИИИ', title: 'Институт искусственного интеллекта', color: '#7B3FE4' },
    { id: 'i-ikb', abbr: 'ИКБ', title: 'Институт кибербезопасности', color: '#0E9F6E' },
    { id: 'i-iptip', abbr: 'ИПТИП', title: 'Институт перспективных технологий и индустриального программирования', color: '#D9531E' },
  ],
});
