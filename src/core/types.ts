export const SCHEMA = 3;
/** ревизия данных проекта (для миграций) */
export const DATA_REV = 3;

export type MarkerVariant = 'room' | 'badge' | 'dot' | 'icon' | 'meet' | 'pill';
export type IconShape = 'square' | 'circle' | 'outline';

export interface Frame { on: boolean; radius: number; padding: number; fill: string; stroke: string; shadow: boolean }
export interface NavLink { kind: 'stairs' | 'elevator' | 'passage'; links: string[] }

export interface Item {
  id: string;
  floorId: string;
  type: 'image' | 'marker' | 'text';
  name: string;
  /** центр объекта в координатах этажа */
  x: number;
  y: number;
  w: number;
  h: number;
  /** градусы, по часовой */
  rot: number;
  opacity: number;
  flipX: boolean;
  locked: boolean;
  hidden: boolean;
  assetId?: string;
  /** `radius` — скругление углов прямоугольных меток, доля от меньшей стороны (0…0.5) */
  marker?: { variant: MarkerVariant; label: string; color: string; icon?: string; shape?: IconShape; radius?: number };
  /** крыло / зона для подписи «1 этаж, правое крыло» */
  zone?: string;
  /** тег для быстрых кнопок («wc», «stairs», «canteen») */
  tag?: string;
  /** рамка вокруг картинки (логотипы партнёров): скруглённый квадрат 1:1 */
  frame?: Frame;
  /** переход между этажами: лестница/лифт, связи с другими такими метками */
  nav?: NavLink;
  text?: { value: string; size: number; color: string; weight: number };
}

export interface Asset {
  id: string;
  name: string;
  mime: string;
  /** data: URL */
  data: string;
  width: number;
  height: number;
}

export type GroupRole = 'base' | 'block' | 'walkable' | 'obstacle' | 'places' | 'ignore';

export interface GroupCfg { title?: string; role?: GroupRole; /** блок, от видимости которого зависит группа */ for?: string; /** считать залитые фигуры группы проходимой областью */ walk?: boolean }

export interface Place { id: string; title: string; x: number; y: number; r: number; group?: string }

export interface FloorState {
  hiddenGroups: string[];
  /** копия SVG подложки внутри проекта — карта выглядит одинаково при любом обновлении приложения */
  svg: string;
  title?: string;
  /** короткая подпись на переключателе этажей («1», «−1») */
  short?: string;
  /** уровень этажа (для «вверх/вниз» в маршруте): −1, 1, 2… */
  level?: number;
  /** смещение этажа на общей карте «Все этажи» */
  ox?: number;
  oy?: number;
  groupCfg?: Record<string, GroupCfg>;
  /** места, добавленные в редакторе (дополняют `data-place` из SVG) */
  places?: Place[];
  /** ревизия встроенной подложки (для автообновления) */
  rev?: number;
  /** загружена пользователем — не обновляется автоматически */
  custom?: boolean;
  /** этаж не показывается (кнопка «глаз» в списке этажей) */
  hidden?: boolean;
  /** подпись этажа на общей карте: положение и угол задаются вручную */
  label?: { x: number; y: number; rot: number };
}

export interface Project {
  schema: number;
  rev?: number;
  floorOrder?: string[];
  name: string;
  floors: Record<string, FloorState>;
  /** порядок массива = порядок наложения (последний — сверху) */
  items: Item[];
  assets: Record<string, Asset>;
  settings: Settings;
  event: EventInfo;
  categories: Category[];
  schedule: ScheduleEvent[];
  directions: Directions;
  career: Career;
  quick: QuickChip[];
  links: SocialLink[];
  registration: Registration;
}

export interface Settings {
  /** через сколько секунд бездействия киоск сбрасывается */
  idleSeconds: number;
  /** за сколько минут до начала событие считается «скоро» */
  soonMinutes: number;
  /** хэш PIN-кода входа в редактор из киоска */
  pinHash: string;
  pinSalt: string;
  /** где стоит экран («Вы здесь») */
  here: HerePoint | null;
  /** сколько метров в одной единице чертежа (для «≈ 120 м») */
  metersPerUnit: number;
}

export interface HerePoint { floorId: string; x: number; y: number; title: string }

export interface EventInfo {
  title: string;
  /** кампус в шапке: из него, даты и времени собирается подзаголовок */
  campus: string;
  /** YYYY-MM-DD */
  date: string;
  start: string;
  end: string;
  /** логотип в шапке (из библиотеки файлов) */
  logoAssetId?: string;
}

export interface Category { id: string; /** подпись на карточке */ label: string; /** вкладка фильтра */ filter: string }

export type EventStatus = 'normal' | 'moved' | 'cancelled';

export interface ScheduleEvent {
  id: string;
  title: string;
  /** HH:MM */
  start: string;
  end: string;
  category: string;
  /** id метки на карте или id места подложки */
  locationId: string;
  /** подпись места, если нужно вместо автоматической */
  locationText?: string;
  speaker?: string;
  description?: string;
  status: EventStatus;
  movedFrom?: string;
  partnerId?: string;
  programs?: string[];
}

export interface DirectionGroup { id: string; title: string; programs: string[]; /** аудитории группы (id меток) */ roomIds: string[] }
export interface Institute { id: string; abbr: string; title: string; color: string; url?: string }
export interface Directions { groups: DirectionGroup[]; institutes: Institute[] }

export interface Partner { id: string; name: string; abbr: string; color: string; zone: string; /** метка стенда на карте */ itemId?: string; assetId?: string; about?: string; /** название правилось вручную и больше не следует за стендом */ nameCustom?: boolean }
export interface Career { professions: string[]; partners: Partner[] }

export interface QuickChip { id: string; label: string; icon: string; /** тег метки или часть названия места */ match: string }
export interface SocialLink { id: string; label: string; icon: string; url: string }

export interface Registration {
  title: string;
  text: string;
  listTitle: string;
  items: string[];
  qrTitle: string;
  qrUrl: string;
  panelTitle: string;
  address: string;
  siteUrl: string;
  phone: string;
  email: string;
  links: Array<{ title: string; url: string }>;
}

export interface ViewBox { x: number; y: number; w: number; h: number }

export interface ParsedGroup {
  id: string;
  title: string;
  kind: string;
  role: GroupRole;
  /** для walkable/obstacle/places: от какого блока зависит */
  forGroup: string;
  walk: boolean;
  markup: string;
  imageUrl: string;
}

export interface ParsedFloor {
  id: string;
  viewBox: ViewBox;
  groups: ParsedGroup[];
  places: Place[];
  svgRev: number;
}
