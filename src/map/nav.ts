import { parseFloor } from './floors';
import { store } from '../core/store';
import { fold } from '../core/search';
import type { FloorState, Item, ParsedFloor, Project } from '../core/types';

/* ===== модель ===== */
export interface NavPoint { floorId: string; x: number; y: number; title: string; itemId?: string; placeId?: string }
export interface Leg { floorId: string; points: { x: number; y: number }[]; length: number }
export interface Transition { fromFloor: string; toFloor: string; fromTitle: string; toTitle: string; fromX: number; fromY: number; toX: number; toY: number }
export interface Route { from: NavPoint; to: NavPoint; legs: Leg[]; transitions: Transition[]; steps: string[]; total: number }

export const floorTitle = (id: string) => store.state.project.floors[id]?.title ?? id;
export const floorLevel = (id: string) => store.state.project.floors[id]?.level ?? 0;
export const floorOrder = (p: Project = store.state.project) => p.floorOrder ?? Object.keys(p.floors);

export function pointTitle(it: Item): string {
  if (it.type === 'marker' && it.marker && (it.marker.variant === 'room' || it.marker.variant === 'badge' || it.marker.variant === 'meet' || it.marker.variant === 'pill') && it.marker.label) return it.marker.label;
  return it.name;
}

export function isPoint(it: Item): boolean {
  if (it.hidden || it.nav) return false;
  if (it.type === 'image') return true;
  return it.type === 'marker' && !!it.marker && it.marker.variant !== 'dot';
}

export const pointFromItem = (it: Item): NavPoint => ({ floorId: it.floorId, x: it.x, y: it.y, title: pointTitle(it), itemId: it.id });

/** места, нарисованные на подложке (корпуса, гардероб, конференц-зал…): невидимые, но доступны навигатору; скрытый блок — место недоступно */
export function placeDefs(p: Project, floorId: string) {
  const fs = p.floors[floorId];
  if (!fs) return [];
  return parseFloor(floorId, fs).places.filter((pl) => !pl.group || !fs.hiddenGroups.includes(pl.group));
}

export function floorPlaces(p: Project, floorId: string): NavPoint[] {
  return placeDefs(p, floorId).map((pl) => ({ floorId, x: pl.x, y: pl.y, title: pl.title, placeId: pl.id }));
}

export function listPoints(p: Project): NavPoint[] {
  const out: NavPoint[] = [];
  for (const f of floorOrder(p)) out.push(...floorPlaces(p, f));
  out.push(...p.items.filter(isPoint).map(pointFromItem));
  const order = (f: string) => floorOrder(p).indexOf(f);
  return out.sort((a, b) => order(b.floorId) - order(a.floorId) || a.title.localeCompare(b.title, 'ru', { numeric: true }));
}

/** точка по идентификатору: метка на карте или место подложки */
export function resolveRef(p: Project, id: string): NavPoint | null {
  const it = p.items.find((i) => i.id === id);
  if (it) return it.hidden ? null : pointFromItem(it);
  for (const f of floorOrder(p)) {
    const pl = floorPlaces(p, f).find((q) => q.placeId === id);
    if (pl) return pl;
  }
  return null;
}

/** кандидаты для быстрой кнопки: метки с тегом либо названием, содержащим подстроку; места подложки по названию */
export function matchPoints(p: Project, match: string): NavPoint[] {
  const m = fold(match.trim());
  if (!m) return [];
  const out: NavPoint[] = p.items.filter((i) => !i.hidden && (i.tag === m || fold(pointTitle(i)).includes(m) || fold(i.name).includes(m))).map(pointFromItem);
  for (const f of floorOrder(p)) out.push(...floorPlaces(p, f).filter((q) => fold(q.title).includes(m)));
  return out;
}

/** ближайшая по длине маршрута цель из набора */
export function nearestRoute(p: Project, from: NavPoint, targets: NavPoint[]): Route | null {
  const rank = (t: NavPoint) => (t.floorId === from.floorId ? 0 : 1e6) + Math.hypot(t.x - from.x, t.y - from.y);
  let best: Route | null = null;
  for (const t of [...targets].sort((a, b) => rank(a) - rank(b)).slice(0, 6)) {
    const r = planRoute(p, from, t);
    if (!('error' in r) && (!best || r.total < best.total)) best = r;
  }
  return best;
}

/* ===== растровая сетка проходимой области ===== */
const CELL = 4;
const MIN_CLEAR = 1.5;

interface Grid { w: number; h: number; x0: number; y0: number; mask: Uint8Array; dist: Float32Array }
const gridCache = new WeakMap<FloorState, Grid>();

/* простейший разбор SVG-transform */
function parseTransform(str: string): DOMMatrix {
  let m = new DOMMatrix();
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let t: RegExpExecArray | null;
  while ((t = re.exec(str))) {
    const v = t[2].split(/[\s,]+/).filter(Boolean).map(Number);
    if (t[1] === 'matrix' && v.length === 6) m = m.multiply(new DOMMatrix(v));
    else if (t[1] === 'translate') m = m.translate(v[0] || 0, v[1] || 0);
    else if (t[1] === 'scale') m = m.scale(v[0] ?? 1, v[1] ?? v[0] ?? 1);
    else if (t[1] === 'rotate') m = v.length === 3 ? m.translate(v[1], v[2]).rotate(v[0]).translate(-v[1], -v[2]) : m.rotate(v[0] || 0);
    else if (t[1] === 'skewX') m = m.skewX(v[0] || 0);
    else if (t[1] === 'skewY') m = m.skewY(v[0] || 0);
  }
  return m;
}

function shapePath(el: Element, stop: Element): Path2D | null {
  const n = (k: string) => parseFloat(el.getAttribute(k) || '0') || 0;
  const p = new Path2D();
  switch (el.tagName) {
    case 'path': p.addPath(new Path2D(el.getAttribute('d') || '')); break;
    case 'rect': p.rect(n('x'), n('y'), n('width'), n('height')); break;
    case 'circle': p.arc(n('cx'), n('cy'), n('r'), 0, Math.PI * 2); break;
    case 'ellipse': p.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, Math.PI * 2); break;
    case 'line': p.moveTo(n('x1'), n('y1')); p.lineTo(n('x2'), n('y2')); break;
    case 'polygon': case 'polyline': {
      const v = (el.getAttribute('points') || '').split(/[\s,]+/).filter(Boolean).map(Number);
      for (let i = 0; i + 1 < v.length; i += 2) i ? p.lineTo(v[i], v[i + 1]) : p.moveTo(v[i], v[i + 1]);
      if (el.tagName === 'polygon') p.closePath();
      break;
    }
    default: return null;
  }
  // применяем transform самого элемента и родителей внутри группы
  let m = new DOMMatrix();
  for (let e: Element | null = el; e && e !== stop.parentElement; e = e.parentElement) {
    const tr = e.getAttribute('transform');
    if (tr) m = parseTransform(tr).multiply(m);
  }
  const out = new Path2D();
  out.addPath(p, m);
  return out;
}

export function getGrid(floorId: string, fs: FloorState): Grid {
  const hidden = fs.hiddenGroups;
  const hit = gridCache.get(fs);
  if (hit) return hit;
  const parsed: ParsedFloor = parseFloor(floorId, fs);
  const vb = parsed.viewBox;
  const w = Math.ceil(vb.w / CELL), h = Math.ceil(vb.h / CELL);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  ctx.setTransform(1 / CELL, 0, 0, 1 / CELL, -vb.x / CELL, -vb.y / CELL);
  const eachShape = (role: 'walkable' | 'obstacle', fn: (el: Element, path: Path2D) => void) => {
    for (const g of parsed.groups) {
      const byFill = role === 'walkable' && g.walk && g.role !== 'walkable' && !hidden.includes(g.id);
      if (g.role !== role && !byFill) continue;
      const doc = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><g id="r">' + g.markup + '</g></svg>', 'image/svg+xml');
      const root = doc.getElementById('r')!;
      root.querySelectorAll('path,rect,circle,ellipse,line,polygon,polyline').forEach((el) => {
        const owner = el.closest('[data-for]');
        const f = (owner && owner !== root ? owner.getAttribute('data-for') : '') || g.forGroup;
        if (f && hidden.includes(f)) return;
        if (byFill) {
          const fl = el.getAttribute('fill') ?? /fill\s*:\s*([^;]+)/.exec(el.getAttribute('style') || '')?.[1]?.trim();
          if (fl === 'none' || fl === 'transparent') return;
        }
        const p = shapePath(el, root);
        if (p) fn(el, p);
      });
    }
  };
  ctx.fillStyle = '#fff';
  eachShape('walkable', (_el, p) => ctx.fill(p));
  // перегородки вырезаются из проходимой области
  ctx.fillStyle = '#000'; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  eachShape('obstacle', (el, p) => {
    const fill = el.getAttribute('fill');
    if (fill && fill !== 'none') ctx.fill(p);
    ctx.lineWidth = Math.max(8, parseFloat(el.getAttribute('stroke-width') || '0') || 0);
    ctx.stroke(p);
  });
  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4] > 127 ? 1 : 0;
  // расстояние до ближайшей стены (в клетках), проход туда-обратно
  const dist = new Float32Array(w * h);
  const INF = 1e6, D = Math.SQRT2;
  for (let i = 0; i < dist.length; i++) dist[i] = mask[i] ? INF : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let d = dist[i];
    if (!d) continue;
    if (x > 0) d = Math.min(d, dist[i - 1] + 1);
    if (y > 0) {
      d = Math.min(d, dist[i - w] + 1);
      if (x > 0) d = Math.min(d, dist[i - w - 1] + D);
      if (x < w - 1) d = Math.min(d, dist[i - w + 1] + D);
    }
    dist[i] = d;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; let d = dist[i];
    if (!d) continue;
    if (x < w - 1) d = Math.min(d, dist[i + 1] + 1);
    if (y < h - 1) {
      d = Math.min(d, dist[i + w] + 1);
      if (x < w - 1) d = Math.min(d, dist[i + w + 1] + D);
      if (x > 0) d = Math.min(d, dist[i + w - 1] + D);
    }
    dist[i] = d;
  }
  const grid: Grid = { w, h, x0: vb.x, y0: vb.y, mask, dist };
  gridCache.set(fs, grid);
  return grid;
}

const passable = (g: Grid, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && g.dist[y * g.w + x] >= MIN_CLEAR;

function snap(g: Grid, wx: number, wy: number): number | null {
  const cx = Math.round((wx - g.x0) / CELL - 0.5), cy = Math.round((wy - g.y0) / CELL - 0.5);
  let best = -1, bd = Infinity;
  const R = 40;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d = dx * dx + dy * dy;
    if (d >= bd || d > R * R) continue;
    if (passable(g, cx + dx, cy + dy)) { bd = d; best = (cy + dy) * g.w + cx + dx; }
  }
  return best < 0 ? null : best;
}

/* бинарная куча (f, idx) */
class Heap {
  f: number[] = []; v: number[] = [];
  get size() { return this.v.length; }
  push(f: number, v: number) {
    let i = this.v.length; this.f.push(f); this.v.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (this.f[p] <= this.f[i]) break; this.swap(i, p); i = p; }
  }
  pop(): number {
    const top = this.v[0], lf = this.f.pop()!, lv = this.v.pop()!;
    if (this.v.length) {
      this.f[0] = lf; this.v[0] = lv;
      let i = 0; const n = this.v.length;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < n && this.f[l] < this.f[m]) m = l;
        if (r < n && this.f[r] < this.f[m]) m = r;
        if (m === i) break; this.swap(i, m); i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) { [this.f[a], this.f[b]] = [this.f[b], this.f[a]]; [this.v[a], this.v[b]] = [this.v[b], this.v[a]]; }
}

const penalty = (d: number) => (d < 5 ? ((5 - d) / 5) ** 2 * 1.2 : 0);

function astar(g: Grid, s: number, t: number, extra?: Float32Array): number[] | null {
  const n = g.w * g.h;
  const gs = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
  const tx = t % g.w, ty = (t / g.w) | 0;
  const hfn = (i: number) => { const dx = Math.abs((i % g.w) - tx), dy = Math.abs(((i / g.w) | 0) - ty); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };
  const open = new Heap(); gs[s] = 0; open.push(hfn(s), s);
  while (open.size) {
    const cur = open.pop();
    if (closed[cur]) continue;
    if (cur === t) { const path: number[] = []; for (let i = t; i !== -1; i = came[i]) path.push(i); return path.reverse(); }
    closed[cur] = 1;
    const cx = cur % g.w, cy = (cur / g.w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!passable(g, nx, ny)) continue;
      if (dx && dy && (!passable(g, cx + dx, cy) || !passable(g, cx, cy + dy))) continue;
      const ni = ny * g.w + nx;
      if (closed[ni]) continue;
      const cost = gs[cur] + (dx && dy ? Math.SQRT2 : 1) * (1 + penalty(g.dist[ni]) + (extra ? extra[ni] : 0));
      if (cost < gs[ni]) { gs[ni] = cost; came[ni] = cur; open.push(cost + hfn(ni), ni); }
    }
  }
  return null;
}

function los(g: Grid, a: number, b: number, extra?: Float32Array): boolean {
  const ax = a % g.w, ay = (a / g.w) | 0, bx = b % g.w, by = (b / g.w) | 0;
  const len = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2 || 1;
  for (let k = 0; k <= len; k++) {
    const x = Math.round(ax + ((bx - ax) * k) / len), y = Math.round(ay + ((by - ay) * k) / len);
    if (!passable(g, x, y)) return false;
    // не срезаем углы вплотную к стенам: проверяем соседей по диагонали шага
    if (g.dist[y * g.w + x] < MIN_CLEAR + 0.4) return false;
    if (extra && extra[y * g.w + x] > 0) return false;
  }
  return true;
}

export interface PathResult { points: { x: number; y: number }[]; length: number }

export function findPath(g: Grid, a: { x: number; y: number }, b: { x: number; y: number }, extra?: Float32Array): PathResult | null {
  const s = snap(g, a.x, a.y), t = snap(g, b.x, b.y);
  if (s === null || t === null) return null;
  const raw = s === t ? [s] : astar(g, s, t, extra);
  if (!raw) return null;
  const idxs = [raw[0]];
  let i = 0;
  while (i < raw.length - 1) {
    let j = raw.length - 1;
    while (j > i + 1 && !los(g, raw[i], raw[j], extra)) j--;
    idxs.push(raw[j]); i = j;
  }
  const toW = (c: number) => ({ x: g.x0 + ((c % g.w) + 0.5) * CELL, y: g.y0 + (((c / g.w) | 0) + 0.5) * CELL });
  const pts = [{ x: a.x, y: a.y }, ...idxs.map(toW), { x: b.x, y: b.y }];
  let length = 0;
  for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
  return { points: pts, length };
}

/** метки и картинки на карте — «мягкие» препятствия: путь обходит их с запасом, а не впритык */
function itemObstacles(g: Grid, items: Item[], skip: Set<string>): Float32Array {
  const extra = new Float32Array(g.w * g.h);
  const MARGIN = 7;
  for (const it of items) {
    if (skip.has(it.id) || it.hidden || (it.nav && !it.nav.closed) || it.type === 'text') continue;
    const r = Math.hypot(it.w, it.h) / 2;
    const reach = r + MARGIN;
    const cx0 = Math.max(0, Math.floor((it.x - reach - g.x0) / CELL)), cx1 = Math.min(g.w - 1, Math.ceil((it.x + reach - g.x0) / CELL));
    const cy0 = Math.max(0, Math.floor((it.y - reach - g.y0) / CELL)), cy1 = Math.min(g.h - 1, Math.ceil((it.y + reach - g.y0) / CELL));
    const cs = Math.cos((-it.rot * Math.PI) / 180), sn = Math.sin((-it.rot * Math.PI) / 180);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const wx = g.x0 + (cx + 0.5) * CELL - it.x, wy = g.y0 + (cy + 0.5) * CELL - it.y;
      const lx = wx * cs - wy * sn, ly = wx * sn + wy * cs;
      // расстояние от точки до прямоугольника объекта
      const dx = Math.max(Math.abs(lx) - it.w / 2, 0), dy = Math.max(Math.abs(ly) - it.h / 2, 0);
      const d = Math.hypot(dx, dy);
      if (d >= MARGIN) continue;
      // закрытая лестница — жёсткая коллизия: мимо неё не пройти, если только нет другого пути
      const v = it.nav?.closed ? 50 : d <= 0 ? 5 : 0.6 + (1 - d / MARGIN) * 2.4;
      const i = cy * g.w + cx;
      if (v > extra[i]) extra[i] = v;
    }
  }
  return extra;
}

/* ===== маршрут между этажами по связанным меткам ===== */
interface Node { id: string; floorId: string; x: number; y: number; title: string }

export function planRoute(project: Project, fromIn: NavPoint, toIn: NavPoint): Route | { error: string } {
  const items = new Map(project.items.map((i) => [i.id, i]));
  const refresh = (p: NavPoint): NavPoint => {
    if (p.placeId) return floorPlaces(project, p.floorId).find((q) => q.placeId === p.placeId) ?? p;
    const it = p.itemId ? items.get(p.itemId) : undefined;
    return it && !it.hidden ? pointFromItem(it) : p;
  };
  const from = refresh(fromIn), to = refresh(toIn);
  const grids = new Map<string, Grid>();
  const extras = new Map<string, Float32Array>();
  const skip = new Set<string>([from.itemId ?? '', to.itemId ?? '']);
  const grid = (f: string) => {
    let g = grids.get(f);
    if (!g) { g = getGrid(f, project.floors[f]); grids.set(f, g); extras.set(f, itemObstacles(g, project.items.filter((i) => i.floorId === f), skip)); }
    return g;
  };

  const nodes = new Map<string, Node>();
  nodes.set('S', { id: 'S', floorId: from.floorId, x: from.x, y: from.y, title: from.title });
  nodes.set('T', { id: 'T', floorId: to.floorId, x: to.x, y: to.y, title: to.title });
  const adj = new Map<string, Map<string, number>>();
  const addEdge = (a: string, b: string, c: number) => {
    if (!adj.has(a)) adj.set(a, new Map()); if (!adj.has(b)) adj.set(b, new Map());
    const cur = adj.get(a)!.get(b);
    if (cur === undefined || c < cur) { adj.get(a)!.set(b, c); adj.get(b)!.set(a, c); }
  };
  for (const it of project.items) {
    if (!it.nav || it.hidden || it.nav.closed) continue;
    nodes.set(it.id, { id: it.id, floorId: it.floorId, x: it.x, y: it.y, title: it.name });
  }
  for (const it of project.items) {
    if (!it.nav || it.hidden) continue;
    for (const l of it.nav.links) {
      const o = items.get(l);
      if (!o || !o.nav || o.hidden || it.nav.closed || o.nav.closed) continue;
      // переход между этажами не зависит от «длины» лестницы: все лестницы равны
      addEdge(it.id, o.id, it.nav.kind === 'elevator' ? 90 : 60);
    }
  }

  const pathCache = new Map<string, PathResult | null>();
  const walk = (a: Node, b: Node): PathResult | null => {
    // каноническое направление пары: кэш всегда хранит путь от меньшего id к большему,
    // иначе стрелки маршрута могли рисоваться в обратную сторону
    const asc = a.id <= b.id;
    const k = (asc ? a.id : b.id) + '>' + (asc ? b.id : a.id);
    if (!pathCache.has(k)) {
      const lo = asc ? a : b, hi = asc ? b : a;
      const g = grid(lo.floorId);
      pathCache.set(k, findPath(g, lo, hi, extras.get(lo.floorId)));
    }
    const r = pathCache.get(k)!;
    if (!r) return null;
    return asc ? r : { points: [...r.points].reverse(), length: r.length };
  };

  // Дейкстра с ленивым вычислением пеших рёбер
  const distMap = new Map<string, number>([['S', 0]]);
  const prev = new Map<string, { from: string; link: boolean }>();
  const done = new Set<string>();
  for (;;) {
    let cur: string | null = null, cd = Infinity;
    for (const [id, d] of distMap) if (!done.has(id) && d < cd) { cd = d; cur = id; }
    if (cur === null) break;
    if (cur === 'T') break;
    done.add(cur);
    const cn = nodes.get(cur)!;
    for (const [id, c] of adj.get(cur) ?? []) {
      if (done.has(id)) continue;
      // первый переход: дорога до него считается дважды — берём лестницу, ближайшую к старту,
      // а не ту, что ближе к цели: так проще следовать маршруту и часто быстрее
      const nd = cd + c + (cn.floorId === from.floorId ? cd : 0);
      if (nd < (distMap.get(id) ?? Infinity)) { distMap.set(id, nd); prev.set(id, { from: cur, link: true }); }
    }
    for (const other of nodes.values()) {
      if (other.id === cur || other.floorId !== cn.floorId || done.has(other.id)) continue;
      if (adj.get(cur)?.has(other.id) && other.id !== 'S' && other.id !== 'T') continue;
      const w = walk(cn, other);
      if (!w) continue;
      const nd = cd + w.length;
      if (nd < (distMap.get(other.id) ?? Infinity)) { distMap.set(other.id, nd); prev.set(other.id, { from: cur, link: false }); }
    }
  }
  if (!distMap.has('T') || !prev.has('T')) {
    if (from.floorId === to.floorId) return { error: 'Не удалось найти проход между этими точками. Проверьте, что точки находятся внутри проходимой области.' };
    const closed = project.items.some((i) => i.nav?.closed);
    return { error: closed
      ? `Нет пути с «${floorTitle(from.floorId)}» на «${floorTitle(to.floorId)}» — часть переходов помечена закрытыми для посетителей.`
      : `Нет пути с «${floorTitle(from.floorId)}» на «${floorTitle(to.floorId)}». Свяжите лестницы между этажами в редакторе (вкладка «Навигация»).` };
  }

  const chain: string[] = ['T'];
  while (chain[0] !== 'S') chain.unshift(prev.get(chain[0])!.from);
  const legs: Leg[] = [], transitions: Transition[] = [];
  for (let k = 1; k < chain.length; k++) {
    const a = nodes.get(chain[k - 1])!, b = nodes.get(chain[k])!, e = prev.get(chain[k])!;
    if (e.link) transitions.push({ fromFloor: a.floorId, toFloor: b.floorId, fromTitle: a.title, toTitle: b.title, fromX: a.x, fromY: a.y, toX: b.x, toY: b.y });
    else { const w = walk(a, b)!; legs.push({ floorId: a.floorId, points: w.points, length: w.length }); }
  }
  const steps: string[] = [];
  let ti = 0;
  steps.push(`Старт: «${from.title}» — ${floorTitle(from.floorId)}`);
  for (let k = 1; k < chain.length; k++) {
    const e = prev.get(chain[k])!;
    if (e.link) {
      const tr = transitions[ti++];
      const dl = floorLevel(tr.toFloor) - floorLevel(tr.fromFloor);
      steps.push(`${dl > 0 ? 'Поднимитесь' : dl < 0 ? 'Спуститесь' : 'Перейдите'} на ${floorTitle(tr.toFloor)} («${tr.fromTitle}» → «${tr.toTitle}»)`);
    } else {
      const b = nodes.get(chain[k])!;
      steps.push(b.id === 'T' ? `Дойдите до «${to.title}»` : `Дойдите до «${b.title}»`);
    }
  }
  const total = legs.reduce((s, l) => s + l.length, 0) + transitions.length * 60;
  return { from, to, legs, transitions, steps, total };
}

/** ломаная маршрута → гладкая кривая: центрипетальный Catmull-Rom, проходит через все точки */
export function smoothPath(pts: { x: number; y: number }[], samples = 8): { x: number; y: number }[] {
  const n = pts.length;
  if (n < 3) return pts;
  const P = (i: number) => pts[i < 0 ? 0 : i > n - 1 ? n - 1 : i];
  const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(1e-3, Math.hypot(b.x - a.x, b.y - a.y));
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const t0 = 0, t1 = Math.sqrt(gap(p0, p1)), t2 = t1 + Math.sqrt(gap(p1, p2)), t3 = t2 + Math.sqrt(gap(p2, p3));
    for (let s = i === 0 ? 0 : 1; s <= samples; s++) {
      const t = t1 + ((t2 - t1) * s) / samples;
      const mix = (a: { x: number; y: number }, b: { x: number; y: number }, ta: number, tb: number) => {
        const w = tb - ta || 1e-6;
        return { x: ((tb - t) * a.x + (t - ta) * b.x) / w, y: ((tb - t) * a.y + (t - ta) * b.y) / w };
      };
      const a1 = mix(p0, p1, t0, t1), a2 = mix(p1, p2, t1, t2), a3 = mix(p2, p3, t2, t3);
      out.push(mix(mix(a1, a2, t0, t2), mix(a2, a3, t1, t3), t1, t2));
    }
  }
  return out;
}
