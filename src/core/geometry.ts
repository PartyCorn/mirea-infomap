import type { Item } from './types';

export const rad = (d: number) => (d * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;

export function rotate(px: number, py: number, angleDeg: number) {
  const c = Math.cos(rad(angleDeg)), s = Math.sin(rad(angleDeg));
  return { x: px * c - py * s, y: px * s + py * c };
}

/** мировые координаты -> локальные координаты объекта */
export function toLocal(item: Pick<Item, 'x' | 'y' | 'rot'>, wx: number, wy: number) {
  return rotate(wx - item.x, wy - item.y, -item.rot);
}

export function toWorld(item: Pick<Item, 'x' | 'y' | 'rot'>, lx: number, ly: number) {
  const r = rotate(lx, ly, item.rot);
  return { x: item.x + r.x, y: item.y + r.y };
}

/** ограничивающий прямоугольник набора объектов (с учётом поворота) */
export function bounds(items: Item[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of items) {
    for (const [lx, ly] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = toWorld(it, (lx * it.w) / 2, (ly * it.h) / 2);
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function snapAngle(a: number, step = 15, tol = 4) {
  const n = Math.round(a / step) * step;
  return Math.abs(a - n) <= tol ? n : a;
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const round1 = (v: number) => Math.round(v * 10) / 10;
export const normAngle = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
