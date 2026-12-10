/** Векторные иконки меток (сетка 24×24, штриховые). Рисуются белым на синем или серым на белом. */
function star(cx: number, cy: number, R: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r : R;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return 'M' + pts.join('L') + 'Z';
}
const person = (cx: number, cy: number, s = 1) => `M${cx - 1.7 * s} ${cy - 3.4 * s}a${1.7 * s} ${1.7 * s} 0 1 0 ${3.4 * s} 0a${1.7 * s} ${1.7 * s} 0 1 0 ${-3.4 * s} 0`;

export const ICONS: Record<string, string[]> = {
  register: ['M6 3h8l3.5 3.5V11', 'M6 3v15h5', 'M9 8h5M9 11.5h3', 'M13.2 21v-7.2a1.3 1.3 0 0 1 2.6 0V16l3.4.8V21'],
  commission: [person(8.5, 10.5), 'M5.2 20.5v-5a3.3 3.3 0 0 1 6.6 0v5', 'M14.5 3.5h5a2 2 0 0 1 0 4h-1.2l-1.6 1.7V7.5h-2.2a2 2 0 0 1 0-4z'],
  institute: ['M6.5 12a2 2 0 1 0 0 .01', 'M17.5 6a2 2 0 1 0 0 .01', 'M17.5 18a2 2 0 1 0 0 .01', 'M12.3 12a1.6 1.6 0 1 0 0 .01', 'M8.4 11.2l7.2-4M8.4 12.8l2.4-.6M13.9 12.6l2.2 4M8.2 13.2l7.4 4'],
  career: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.3 15.3 21 21', 'M7.8 8.8h5.4v4.4H7.8z', 'M9.6 8.8V7.6h1.8v1.2', 'M7.8 11h5.4'],
  technopark: ['M12 3.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z', 'M12 8v6.5M9 10.8h6', 'M5 17.5c0 1.7 3.1 3 7 3s7-1.3 7-3-3.1-3-7-3', 'M8.4 16.9c.9.5 2 .8 3.6.8s2.7-.3 3.6-.8'],
  upbringing: ['M12 11.2s-4.2-2.5-4.2-5.4A2.3 2.3 0 0 1 12 4.7 2.3 2.3 0 0 1 16.2 5.8c0 2.9-4.2 5.4-4.2 5.4z', 'M3 16.5l3.6-1 4.2 1.6h3.4a1.6 1.6 0 0 1 0 3.2H9.5', 'M10.8 20 17 18l4 1.3-7.6 3.2H3'],
  military: ['M8 2.8h8V10l-4-2.2L8 10z', star(12, 17, 5, 2.1)],
  union: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', star(12, 12.3, 5.2, 2.2)],
  people: [person(12, 8.5), person(6.3, 10.3, 0.85), person(17.7, 10.3, 0.85), 'M8.6 20v-4.2a3.4 3.4 0 0 1 6.8 0V20', 'M3.5 19v-3a2.6 2.6 0 0 1 3.4-2.4M20.5 19v-3a2.6 2.6 0 0 0-3.4-2.4'],
  stairs: ['M5 19h4v-4h4v-4h4V7h2', 'M5 19v1M9 15v4M13 11v4M17 7v4'],
  wcMan: [person(12, 8.6, 0.9), 'M8.2 11.5h7.6L12 17z', 'M12 17v4M9.5 21h5'],
  wcWoman: [person(12, 8.6, 0.9), 'M12 11.2 7.6 19h8.8z', 'M12 19v2'],
  wcPair: [person(7.5, 7.3, 0.8), 'M4.3 9.8h6.4L7.5 14.6z', 'M7.5 14.6v3.4', person(16.5, 7.3, 0.8), 'M16.5 9.8 13 17h7z', 'M16.5 17v2'],
  canteen: ['M12 7.5a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4z', 'M12 10a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z', 'M5.2 4v16M3.6 4v4.4a1.6 1.6 0 0 0 3.2 0V4', 'M19.2 4c-2 1-2.4 5.2-2.4 8.4h2.4zM19.2 12.4V20'],
};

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
