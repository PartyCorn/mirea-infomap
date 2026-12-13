import manifest from '../../floors/manifest.json';
import floor1 from '../../floors/floor-1.svg?raw';
import floor2 from '../../floors/floor-2.svg?raw';
import floorM1a from '../../floors/floor-m1-a.svg?raw';
import floorM1b from '../../floors/floor-m1-b.svg?raw';
import type { FloorState, GroupRole, ParsedFloor, Place } from '../core/types';

const SOURCES: Record<string, string> = { 'floor-1': floor1, 'floor-2': floor2, 'floor-m1-a': floorM1a, 'floor-m1-b': floorM1b };
const LEVELS: Record<string, number> = { 'floor-m1-b': -1, 'floor-m1-a': -1, 'floor-1': 1, 'floor-2': 2 };
export const BUILTIN_REV = 2;

/** порядок вкладок по умолчанию: снизу вверх */
export const FLOOR_ORDER = ['floor-m1-b', 'floor-m1-a', 'floor-1', 'floor-2'];
export const isBuiltin = (id: string) => id in SOURCES;

const SHORT: Record<string, string> = { 'floor-1': '1', 'floor-2': '2', 'floor-m1-a': '−1', 'floor-m1-b': '−1м' };
const builtinTitle = (id: string) => (manifest.floors as Array<{ id: string; title: string }>).find((f) => f.id === id)?.title ?? id;

export function builtinFloor(id: string): FloorState {
  return { hiddenGroups: [], svg: SOURCES[id], title: builtinTitle(id), short: SHORT[id], level: LEVELS[id], ox: 0, oy: 0, rev: BUILTIN_REV, custom: false };
}

type FloorInput = Pick<FloorState, 'svg' | 'groupCfg' | 'places'>;
const cache = new WeakMap<FloorInput, ParsedFloor>();

const ROLES: GroupRole[] = ['base', 'block', 'walkable', 'obstacle', 'places', 'ignore'];

/** разбор подложки: группы верхнего уровня, роли, места. Конфиг этажа из проекта перекрывает атрибуты SVG */
export function parseFloor(id: string, fs: FloorInput): ParsedFloor {
  const hit = cache.get(fs);
  if (hit && hit.id === id) return hit;
  const doc = new DOMParser().parseFromString(fs.svg, 'image/svg+xml');
  const root = doc.documentElement;
  const [x, y, w, h] = (root.getAttribute('viewBox') || '0 0 100 100').split(/[\s,]+/).map(Number);
  const places: Place[] = [];
  const groups = Array.from(root.children)
    .filter((el) => el.tagName === 'g')
    .map((el) => {
      const gid = el.getAttribute('id') || '';
      const cfg = fs.groupCfg?.[gid] ?? {};
      const attrRole = el.getAttribute('data-role') as GroupRole | null;
      const role: GroupRole = cfg.role && ROLES.includes(cfg.role) ? cfg.role : attrRole && ROLES.includes(attrRole) ? attrRole : gid === 'base' ? 'base' : 'block';
      const forGroup = cfg.for ?? el.getAttribute('data-for') ?? '';
      if (role === 'places') {
        el.querySelectorAll('[data-place]').forEach((c, i) => {
          places.push({ id: `${id}:svg:${c.getAttribute('data-place') || i}`, title: c.getAttribute('data-place') || '', x: +(c.getAttribute('cx') ?? 0), y: +(c.getAttribute('cy') ?? 0), r: +(c.getAttribute('r') ?? 50), group: c.getAttribute('data-for') || forGroup || undefined });
        });
      }
      // Изображение изолирует содержимое подложки от DOM приложения.
      const markup = el.innerHTML;
      const image = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="' + [x, y, w, h].join(' ') + '">' + markup + '</svg>';
      return { id: gid, title: cfg.title || el.getAttribute('data-title') || gid, kind: el.getAttribute('data-kind') || '', role, forGroup, walk: !!cfg.walk, markup, imageUrl: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(image) };
    });
  for (const p of fs.places ?? []) places.push(p);
  const parsed: ParsedFloor = { id, viewBox: { x, y, w, h }, groups, places, svgRev: +(root.getAttribute('data-rev') || 0) };
  cache.set(fs, parsed);
  return parsed;
}

/** при загрузке чужой/пользовательской SVG: если нет групп — оборачиваем всё в группу base */
export function prepareUploadedSvg(text: string): string {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('Файл не является корректным SVG');
  const root = doc.documentElement;
  if (root.tagName !== 'svg') throw new Error('Файл не является SVG');
  root.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((el) => { for (const a of Array.from(el.attributes)) if (/^on/i.test(a.name)) el.removeAttribute(a.name); });
  if (!root.getAttribute('viewBox')) {
    const w = parseFloat(root.getAttribute('width') || '1000') || 1000, h = parseFloat(root.getAttribute('height') || '700') || 700;
    root.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  const kids = Array.from(root.children).filter((c) => !['defs', 'style', 'title', 'desc', 'metadata'].includes(c.tagName));
  const hasGroups = kids.length > 0 && kids.every((c) => c.tagName === 'g' && c.getAttribute('id'));
  if (!hasGroups) {
    const g = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('id', 'base'); g.setAttribute('data-title', 'Подложка');
    kids.forEach((k) => g.appendChild(k));
    root.appendChild(g);
  }
  return new XMLSerializer().serializeToString(root);
}
