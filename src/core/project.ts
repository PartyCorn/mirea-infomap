import type { FloorState, Project } from './types';
import { DATA_REV, SCHEMA } from './types';
import { builtinFloor, BUILTIN_REV, FLOOR_ORDER, isBuiltin } from '../map/floors';
import { TEMPLATE } from './template';
import {
  defaultCategories, defaultDirections, defaultEvent, defaultLinks, defaultQuick, defaultRegistration, defaultSettings,
} from './defaults';

/** новый проект: карта — всегда встроенные подложки, содержимое — из шаблона (пустой шаблон = базовая основа) */
export function createProject(): Project {
  const floors: Project['floors'] = {};
  for (const id of FLOOR_ORDER) floors[id] = builtinFloor(id);
  const t = TEMPLATE;
  return normalizeProject({
    schema: SCHEMA, rev: DATA_REV, assets: {}, floorOrder: [...FLOOR_ORDER], floors,
    name: t.name || 'День открытых дверей ИТ',
    settings: { ...defaultSettings(), ...t.settings },
    event: { ...defaultEvent(), ...t.event },
    categories: t.categories ?? defaultCategories(),
    schedule: t.schedule ?? [],
    items: t.items ?? [],
    career: t.career ?? { professions: [], partners: [] },
    directions: t.directions ?? defaultDirections(),
    quick: t.quick ?? defaultQuick(),
    links: t.links ?? defaultLinks(),
    registration: t.registration ?? defaultRegistration(),
  });
}

/** приведение проекта (из браузера или файла) к текущему формату; старые версии дополняются */
export function normalizeProject(p: Project): Project {
  if (p.schema > SCHEMA) throw new Error('Проект создан в более новой версии приложения. Обновите приложение.');
  const floors: Project['floors'] = { ...p.floors };
  const order = (p.floorOrder ?? FLOOR_ORDER).filter((id) => floors[id]);
  for (const id of Object.keys(floors)) if (!order.includes(id)) order.push(id);
  let items = p.items;
  for (const id of order) {
    const f = floors[id];
    const b = isBuiltin(id) ? builtinFloor(id) : null;
    const patch: Partial<FloorState> = {};
    if (f.title === undefined) patch.title = b?.title ?? id;
    if (f.level === undefined) patch.level = b?.level ?? 0;
    if (f.ox === undefined) patch.ox = 0;
    if (f.oy === undefined) patch.oy = 0;
    if (b && !f.custom && (f.rev ?? 0) < BUILTIN_REV) { patch.svg = b.svg; patch.rev = BUILTIN_REV; }
    if (Object.keys(patch).length) floors[id] = { ...f, ...patch };
  }
  if ((p.rev ?? 1) < 2) {
    const drop = new Set(['stairs-1-down-left', 'stairs-1-down-right']);
    const have = new Set(items.map((i) => i.id));
    items = items.filter((i) => !drop.has(i.id)).map((i) => {
      if (!i.nav) return i;
      let links = i.nav.links.filter((l) => !drop.has(l));
      for (const [a, b] of [['stairs-m1-left', 'stairs-1-left'], ['stairs-m1-right', 'stairs-1-right'], ['stairs-1-left', 'stairs-m1-left'], ['stairs-1-right', 'stairs-m1-right']]) {
        if (i.id === a && have.has(b) && !links.includes(b)) links = [...links, b];
      }
      return { ...i, nav: { ...i.nav, links } };
    });
  }
  const careerIn = p.career ?? { professions: [], partners: [] };
  /** партнёр живёт своим стендом: метку удалили — записи о компании не остаётся */
  const partners = careerIn.partners
    .filter((x) => !x.itemId || items.some((i) => i.id === x.itemId))
    .map((x) => ({ ...x, nameCustom: x.nameCustom ?? false }));
  const alive = new Set(partners.map((x) => x.id));
  const settings = { ...defaultSettings(), ...p.settings };
  if (settings.here && !floors[settings.here.floorId]) settings.here = null;
  // старый подзаголовок «Кампус А • 15 ноября • …» переносим в поле кампуса
  const evIn = p.event ?? defaultEvent();
  const legacySub = (evIn as { subtitle?: string }).subtitle;
  const campus = typeof evIn.campus === 'string' ? evIn.campus : legacySub ? legacySub.split('•')[0].trim() : defaultEvent().campus;
  return {
    ...p, schema: SCHEMA, rev: DATA_REV, floorOrder: order, floors, items,
    settings,
    event: { ...defaultEvent(), ...evIn, campus },
    categories: p.categories ?? defaultCategories(),
    schedule: (p.schedule ?? []).map((e) => (e.partnerId && !alive.has(e.partnerId) ? { ...e, partnerId: undefined } : e)),
    directions: p.directions ?? defaultDirections(),
    career: { ...careerIn, partners },
    quick: p.quick ?? defaultQuick(),
    links: p.links ?? defaultLinks(),
    registration: p.registration ?? defaultRegistration(),
  };
}
