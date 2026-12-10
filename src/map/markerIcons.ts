/** Пресоны меток: значок берётся из пакета lucide-react (см. ui/Icon), здесь — только набор и форма. */

export interface Preset {
  key: string;
  title: string;
  icon: string;
  shape: 'square' | 'circle' | 'outline';
  group: 'program' | 'base';
  connector?: boolean;
}

export const PRESETS: Preset[] = [
  { key: 'register', title: 'Регистрация на День открытых дверей', icon: 'register', shape: 'square', group: 'program' },
  { key: 'commission', title: 'Приёмная комиссия', icon: 'commission', shape: 'square', group: 'program' },
  { key: 'institute', title: 'Институт довузовской подготовки', icon: 'institute', shape: 'square', group: 'program' },
  { key: 'career', title: 'Центр карьеры', icon: 'career', shape: 'square', group: 'program' },
  { key: 'technopark', title: 'Технопарки РТУ МИРЭА и профориентационные мероприятия', icon: 'technopark', shape: 'circle', group: 'program' },
  { key: 'upbringing', title: 'Управление по воспитательной и социальной работе', icon: 'upbringing', shape: 'square', group: 'program' },
  { key: 'military', title: 'Военный учебный центр', icon: 'military', shape: 'square', group: 'program' },
  { key: 'union', title: 'Студенческий союз МИРЭА и внеучебная деятельность', icon: 'union', shape: 'circle', group: 'program' },
  { key: 'stairs', title: 'Лестница', icon: 'stairs', shape: 'outline', group: 'base', connector: true },
  { key: 'wcMan', title: 'Туалет мужской', icon: 'wcMan', shape: 'outline', group: 'base' },
  { key: 'wcWoman', title: 'Туалет женский', icon: 'wcWoman', shape: 'outline', group: 'base' },
  { key: 'wcPair', title: 'Туалеты', icon: 'wcPair', shape: 'outline', group: 'base' },
  { key: 'canteen', title: 'Столовая', icon: 'canteen', shape: 'outline', group: 'base' },
];
