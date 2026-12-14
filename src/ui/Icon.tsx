import * as Lucide from 'lucide-react';
import { icons } from 'lucide-react';
import type { ComponentType, CSSProperties } from 'react';
import { store } from '../core/store';

type AnyProps = Record<string, unknown>;

/** компоненты lucide: и канонические имена (`icons`), и алиасы (Trash2, CircleHelp…) из главного модуля */
const L: Record<string, ComponentType<AnyProps>> = {};
for (const [k, v] of Object.entries(Lucide)) {
  if (v && (typeof v === 'function' || (typeof v === 'object' && 'render' in (v as object)))) L[k] = v as ComponentType<AnyProps>;
}

/** иконки, которых нет в lucide: бренд VK, вешалка, туалетные подвиды */
const CUSTOM: Record<string, string[]> = {
  hanger: ['M12 8V6.5a2 2 0 1 1 2 2', 'M12 8l8 6.5a1 1 0 0 1-.6 1.8H4.6a1 1 0 0 1-.6-1.8z'],
  vk: ['M3 7c.3 5.5 3 9 8 9h1.5v-3c1.7.2 2.9 1.4 3.6 3H19c-.8-2.3-2-3.6-3-4.2 1-.6 2.4-2 2.8-4.8h-2.4c-.4 1.7-1.6 3.1-2.9 3.3V7h-2.3v5.2C9.8 11.8 8.6 9.7 8.5 7z'],
  wcMan: ['M12 3.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z', 'M8.6 8.4h6.8l-.7 5.2h-2.2v7.2h-1.2v-7.2H9.3z'],
  wcWoman: ['M12 3.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z', 'M9 8.4h6l2.4 8.6H6.6z', 'M11.4 17h1.2v3.4h-1.2z'],
  // «муж и жен»: фигуры wcMan и wcWoman, разведённые в стороны
  wcPair: [
    'M5.8 3.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z',
    'M2.4 8.4h6.8l-.7 5.2h-2.2v7.2h-1.2v-7.2H3.1z',
    'M16.3 3.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z',
    'M13.3 8.4h6l2.4 8.6H10.9z',
    'M15.7 17h1.2v3.4h-1.2z',
  ],
  stairs: ['M3 20h5v-5h5v-5h5V5h3'],
};

/** старые имена проекта → иконки lucide */
const ALIAS: Record<string, string> = {
  close: 'X', chevL: 'ChevronLeft', chevR: 'ChevronRight', up: 'ChevronUp', down: 'ChevronDown',
  plus: 'Plus', minus: 'Minus', check: 'Check', search: 'Search', qr: 'QrCode', route: 'Route',
  pin: 'MapPin', map: 'Map', layers: 'Layers', calendar: 'Calendar', upload: 'Upload', download: 'Download',
  trash: 'Trash2', copy: 'Copy', lock: 'Lock', unlock: 'Unlock', eye: 'Eye', eyeoff: 'EyeOff',
  link: 'Link', image: 'Image', text: 'Type', edit: 'Pencil', clock: 'Clock', key: 'KeyRound',
  backspace: 'Delete', locate: 'Crosshair', fit: 'Crosshair', swap: 'ArrowLeftRight', megaphone: 'Megaphone',
  grad: 'GraduationCap', case: 'Briefcase', gear: 'Settings', list: 'List', view: 'Eye', power: 'Power',
  undo: 'Undo2', redo: 'Redo2', multi: 'MousePointerSquareDashed', frame: 'Frame',
  distribute: 'BetweenHorizontalEnd', flip: 'FlipHorizontal', warn: 'TriangleAlert', fresh: 'FilePlus2',
  info: 'Info', globe: 'Globe', video: 'Video', tg: 'Send', door: 'DoorOpen',
  canteen: 'Utensils', register: 'ClipboardCheck', commission: 'UserCheck',
  institute: 'Network', career: 'Briefcase', technopark: 'Building2', upbringing: 'HeartHandshake',
  military: 'Shield', union: 'Star', people: 'Users', alignL: 'AlignLeft', alignH: 'AlignCenter',
  alignR: 'AlignRight', alignT: 'AlignStartVertical', alignV: 'AlignCenterVertical', alignB: 'AlignEndVertical',
  top: 'ArrowUpToLine', bottom: 'ArrowDownToLine',
};

const pascal = (n: string) => n.replace(/(^|-)([a-z0-9])/g, (_, __, c: string) => c.toUpperCase());

export type IconDef = { comp?: ComponentType<AnyProps>; paths?: string[] };

/** разбор имени: lucide (kebab или Pascal), своя картинка `asset:<id>`, старые имена */
export function iconDef(name: string): IconDef {
  const byAlias = ALIAS[name];
  if (byAlias && L[byAlias]) return { comp: L[byAlias] };
  const own = CUSTOM[name];
  if (own) return { paths: own };
  const comp = L[pascal(name)];
  return { comp: comp ?? L.CircleHelp ?? L.X };
}

/** картинка проекта вместо векторной иконки (свой значок) */
export function assetIcon(name: string): string | undefined {
  if (!name.startsWith('asset:')) return undefined;
  return store.state.project.assets[name.slice(6)]?.data;
}

/** все иконки пакета в виде kebab-имён — для визуального выбора (канонические имена, без алиасов) */
export const ICON_NAMES: string[] = Object.keys(icons)
  .filter((k) => /^[A-Z]/.test(k) && !/Icon$/.test(k) && !/^Lucide/.test(k))
  .map((k) => k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase());

export function Icon({ name, size = 20, className, style }: { name: string; size?: number; className?: string; style?: CSSProperties }) {
  const box: CSSProperties = { width: `${size / 16}rem`, height: `${size / 16}rem`, flex: 'none', ...style };
  const src = assetIcon(name);
  if (src) {
    // свой значок рисуется как маска в currentColor — получается монознак в стиле lucide
    const m = `url("${src}")`;
    return <span aria-hidden="true" style={{ ...box, display: 'inline-block', backgroundColor: 'currentColor', WebkitMaskImage: m, maskImage: m, WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center' }} />;
  }
  const def = iconDef(name);
  if (def.paths) {
    return (
      <svg className={className} style={box} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {def.paths.map((d, i) => <path key={i} d={d} />)}
      </svg>
    );
  }
  const C = def.comp!;
  return <C style={box} strokeWidth={2} className={className} aria-hidden="true" focusable="false" />;
}
