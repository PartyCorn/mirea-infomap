import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Asset, FloorState, Item } from '../core/types';
import { parseFloor } from './floors';
import { patchItems, store, useStore } from '../core/store';
import { bounds, clamp, deg, normAngle, snapAngle, toLocal } from '../core/geometry';
import { iconDef } from '../ui/Icon';
import { floorLevel, floorOrder, floorTitle, isPoint, placeDefs, pointFromItem, smoothPath } from './nav';
import { useEvents, eventsAt } from '../core/schedule';

/* ---------- публичный API для кнопок (приблизить, вписать, центр экрана) ---------- */
export const viewApi = {
  fit: () => {},
  zoom: (_f: number) => {},
  /** центр экрана в общих координатах */
  center: () => ({ x: 0, y: 0 }),
  /** центр экрана как точка конкретного этажа (для «Все этажи» — этаж под центром) */
  centerLocal: () => ({ floorId: 'floor-1', x: 0, y: 0 }),
  focus: (_id: string) => {},
  fitRect: (_x: number, _y: number, _w: number, _h: number, _inset?: number) => {},
};

interface View { k: number; tx: number; ty: number; /** поворот карты, радианы */ a: number }

/* растровые копии основы подложек: по пикселью картинки проверяем, попал ли указатель в видимую заливку */
const alphaCache = new Map<string, HTMLCanvasElement | 'loading'>();
function alphaCanvas(href: string, aspect: number): HTMLCanvasElement | null {
  const hit = alphaCache.get(href);
  if (hit && hit !== 'loading') return hit;
  if (!hit) {
    alphaCache.set(href, 'loading');
    const img = new Image();
    img.onload = () => {
      const w = 700, h = Math.max(1, Math.round(w / Math.max(0.01, aspect)));
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      try { cv.getContext('2d')?.drawImage(img, 0, 0, w, h); } catch { return; }
      alphaCache.set(href, cv);
    };
    img.onerror = () => alphaCache.delete(href);
    img.src = href;
  }
  return null;
}
function paintedAt(href: string, u: number, v: number, aspect: number): boolean {
  const cv = alphaCanvas(href, aspect);
  if (!cv) return true; // картинка ещё не декодирована — жест не блокируем
  const x = Math.floor(u * cv.width), y = Math.floor(v * cv.height);
  if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) return false;
  try {
    return cv.getContext('2d')!.getImageData(x, y, 1, 1).data[3] >= 32;
  } catch { return true; }
}
interface Pt { x: number; y: number }
interface Ptr extends Pt { down: string | null; downKind: 'handle' | 'item' | 'flabel' | 'floor' | null; mod: boolean; flMode?: 'move' | 'rot' }

type Gesture =
  | { t: 'pan'; s: Pt; tx0: number; ty0: number; moved: boolean; tapItem: string | null }
  | { t: 'drag'; ids: string[]; start: Item[]; s: Pt; moved: boolean }
  | { t: 'handle'; kind: string; snap: Item; startLocal: Pt }
  | { t: 'flabel'; mode: 'move' | 'rot'; id: string; s: Pt; base: { x: number; y: number; rot: number }; c: Pt; ha: number; moved: boolean }
  | { t: 'fmove'; id: string; s: Pt; base: { ox: number; oy: number }; moved: boolean }
  | { t: 'marquee'; s: Pt; add: string[] }
  | { t: 'vpinch'; d0: number; v0: View; w0: Pt; a0: number; va0: number }
  | { t: 'ipinch'; snap: Item; d0: number; a0: number; c0: Pt };

const rot = (p: Pt, a: number): Pt => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });

/** экран -> мировые координаты: карта повёрнута вокруг центра экрана */
const screenToWorld = (p: Pt, v: View, c: Pt): Pt => {
  const r = rot({ x: p.x - c.x, y: p.y - c.y }, -v.a);
  return { x: (r.x + c.x - v.tx) / v.k, y: (r.y + c.y - v.ty) / v.k };
};

/** сдвиг карты, при котором мировая точка wp ложится на экранную target */
const anchorT = (wp: Pt, target: Pt, k: number, a: number, c: Pt): Pt => {
  const r = rot({ x: target.x - c.x, y: target.y - c.y }, -a);
  return { x: c.x + r.x - wp.x * k, y: c.y + r.y - wp.y * k };
};

const HANDLES: Array<{ kind: string; lx: number; ly: number }> = [
  { kind: 'nw', lx: -1, ly: -1 }, { kind: 'ne', lx: 1, ly: -1 }, { kind: 'se', lx: 1, ly: 1 }, { kind: 'sw', lx: -1, ly: 1 },
  { kind: 'n', lx: 0, ly: -1 }, { kind: 'e', lx: 1, ly: 0 }, { kind: 's', lx: 0, ly: 1 }, { kind: 'w', lx: -1, ly: 0 },
];

export function MapCanvas() {
  const floorId = useStore((s) => s.floorId);
  const mode = useStore((s) => s.mode);
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const showWalkable = useStore((s) => s.showWalkable);
  const multi = useStore((s) => s.multi);
  const route = useStore((s) => s.nav.route);
  const navFrom = useStore((s) => s.nav.from);
  const navTo = useStore((s) => s.nav.to);
  const pick = useStore((s) => s.nav.pick);
  const placeSel = useStore((s) => s.placeSel);
  const here = useStore((s) => s.project.settings.here);
  const highlight = useStore((s) => s.ui.highlight);
  const events = useEvents();
  const [flash, setFlash] = useState<{ id: string; k: number } | null>(null);
  const badges = useMemo(() => {
    const m = new Map<string, 'live' | 'moved'>();
    for (const it of project.items) {
      const { live, all: list } = eventsAt(events, it.id);
      if (live) m.set(it.id, 'live');
      else if (list.some((e) => e.ev.status === 'moved' && e.st.phase !== 'done')) m.set(it.id, 'moved');
    }
    return m;
  }, [events, project.items]);
  const targetId = route?.to.itemId ?? navTo?.itemId;

  const all = floorId === 'all';
  const order = floorOrder(project);
  const visible = order.filter((id) => !project.floors[id]?.hidden);
  const ids = all ? visible : project.floors[floorId]?.hidden ? [] : [floorId];
  const floors = useMemo(() => ids.filter((id) => project.floors[id]).map((id) => {
    const fs = project.floors[id];
    return { id, fs, parsed: parseFloor(id, fs), ox: all ? fs.ox ?? 0 : 0, oy: all ? fs.oy ?? 0 : 0 };
  }), [project.floors, floorId, project.floorOrder]); // eslint-disable-line react-hooks/exhaustive-deps
  const offOf = (id: string): Pt => { const f = floors.find((q) => q.id === id); return f ? { x: f.ox, y: f.oy } : { x: 0, y: 0 }; };
  const bbox = useMemo(() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const f of floors) { const v = f.parsed.viewBox; x0 = Math.min(x0, v.x + f.ox); y0 = Math.min(y0, v.y + f.oy); x1 = Math.max(x1, v.x + v.w + f.ox); y1 = Math.max(y1, v.y + v.h + f.oy); }
    return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 100, h: 100 };
  }, [floors]);
  const items = useMemo(() => project.items.filter((i) => ids.includes(i.floorId)), [project.items, project.floors, floorId, project.floorOrder]); // eslint-disable-line react-hooks/exhaustive-deps
  const assets = project.assets;
  const bboxRef = useRef(bbox); bboxRef.current = bbox;
  const floorsRef = useRef(floors); floorsRef.current = floors;

  const box = useRef<HTMLDivElement>(null);
  const world = useRef<SVGGElement>(null);
  const view = useRef<View>({ k: 1, tx: 0, ty: 0, a: 0 });
  const size = useRef({ w: 1, h: 1 });
  const [zoom, setZoom] = useState(1);
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const ptrs = useRef(new Map<number, Ptr>());
  const gest = useRef<Gesture | null>(null);
  const raf = useRef(0);
  const pending = useRef<(() => void) | null>(null);
  const fitK = useRef(1);
  const zoomTimer = useRef(0);
  const touched = useRef(false);
  const hadPinch = useRef(false);
  const samples = useRef<Array<{ t: number; x: number; y: number }>>([]);
  const inertia = useRef(0);
  const rotRaf = useRef(0);
  const stopInertia = () => {
    if (inertia.current) { cancelAnimationFrame(inertia.current); inertia.current = 0; }
    if (rotRaf.current) { cancelAnimationFrame(rotRaf.current); rotRaf.current = 0; }
  };

  const apply = useCallback(() => {
    const v = view.current, { w, h } = size.current, c = { x: w / 2, y: h / 2 };
    world.current?.setAttribute('transform', v.a
      ? `translate(${c.x} ${c.y}) rotate(${deg(v.a)}) translate(${-c.x} ${-c.y}) translate(${v.tx} ${v.ty}) scale(${v.k})`
      : `translate(${v.tx} ${v.ty}) scale(${v.k})`);
    window.clearTimeout(zoomTimer.current);
    zoomTimer.current = window.setTimeout(() => setZoom(v.k), 60);
  }, []);

  /** карту можно сдвигать так, чтобы любой её край дошёл до экрана; не даём только потерять её совсем */
  const constrain = useCallback(() => {
    const v = view.current, vb = bboxRef.current, { w, h } = size.current;
    const c = { x: w / 2, y: h / 2 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, py] of [[vb.x, vb.y], [vb.x + vb.w, vb.y], [vb.x + vb.w, vb.y + vb.h], [vb.x, vb.y + vb.h]]) {
      const s = v.a ? rot({ x: px * v.k + v.tx - c.x, y: py * v.k + v.ty - c.y }, v.a) : { x: px * v.k + v.tx - c.x, y: py * v.k + v.ty - c.y };
      x0 = Math.min(x0, s.x + c.x); x1 = Math.max(x1, s.x + c.x); y0 = Math.min(y0, s.y + c.y); y1 = Math.max(y1, s.y + c.y);
    }
    const m = Math.min(140, Math.min(w, h) * 0.25);
    const push = (dx: number, dy: number) => { const r = v.a ? rot({ x: dx, y: dy }, -v.a) : { x: dx, y: dy }; v.tx += r.x; v.ty += r.y; };
    if (x1 < m) push(m - x1, 0); else if (x0 > w - m) push(-(x0 - (w - m)), 0);
    if (y1 < m) push(0, m - y1); else if (y0 > h - m) push(0, -(y0 - (h - m)));
  }, []);

  /** поля под плавающие элементы киоска (шапка, этажи, нижние кнопки) */
  const pad = () => {
    if (store.state.mode !== 'view') return { l: 0, t: 0, r: 0, b: 0 };
    const u = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return { l: 6 * u, t: 8.6 * u, r: 3.6 * u, b: 5.6 * u };
  };

  const fit = useCallback(() => {
    stopInertia();
    const vb = bboxRef.current, { w, h } = size.current, p = pad();
    const aw = w - p.l - p.r, ah = h - p.t - p.b;
    const k = Math.min(aw / vb.w, ah / vb.h) * 0.96;
    fitK.current = k;
    touched.current = false;
    view.current = { k, tx: p.l + (aw - vb.w * k) / 2 - vb.x * k, ty: p.t + (ah - vb.h * k) / 2 - vb.y * k, a: 0 };
    apply();
  }, [apply]);

  const zoomAt = useCallback((f: number, c: Pt) => {
    stopInertia();
    const v = view.current;
    const k = clamp(v.k * f, fitK.current * 0.4, fitK.current * 14);
    const ctr = { x: size.current.w / 2, y: size.current.h / 2 };
    const t = anchorT(screenToWorld(c, v, ctr), c, k, v.a, ctr);
    view.current = { k, tx: t.x, ty: t.y, a: v.a };
    constrain();
    touched.current = true;
    apply();
  }, [apply, constrain]);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const first = size.current.w === 1;
      const old = size.current;
      size.current = { w: r.width, h: r.height };
      if (first || !touched.current) fit();
      else {
        view.current = { ...view.current, tx: view.current.tx + (r.width - old.w) / 2, ty: view.current.ty + (r.height - old.h) / 2 };
        apply();
      }
    };
    measure();
    const ro = new ResizeObserver(() => { measure(); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, apply]);

  useEffect(() => { fit(); store.set({ selection: [], placeSel: null }); }, [floorId]); // eslint-disable-line react-hooks/exhaustive-deps
  const resetTick = useStore((s) => s.resetTick);
  useEffect(() => { fit(); }, [resetTick]); // eslint-disable-line react-hooks/exhaustive-deps
  /** в редакторе карта всегда прямо: поворот нужен только для просмотра */
  useEffect(() => {
    if (mode === 'edit' && view.current.a) { stopInertia(); view.current = { ...view.current, a: 0 }; apply(); }
  }, [mode, apply]);

  /** общая точка -> этаж и локальные координаты */
  const floorAt = (gx: number, gy: number): { floorId: string; x: number; y: number } | null => {
    const fl = floorsRef.current;
    if (!all) return fl[0] ? { floorId: fl[0].id, x: gx, y: gy } : null;
    for (const f of fl) { const v = f.parsed.viewBox; if (gx >= v.x + f.ox && gx <= v.x + v.w + f.ox && gy >= v.y + f.oy && gy <= v.y + v.h + f.oy) return { floorId: f.id, x: gx - f.ox, y: gy - f.oy }; }
    return null;
  };

  useEffect(() => {
    viewApi.fit = fit;
    viewApi.zoom = (f) => zoomAt(f, { x: size.current.w / 2, y: size.current.h / 2 });
    viewApi.center = () => toW({ x: size.current.w / 2, y: size.current.h / 2 });
    viewApi.centerLocal = () => {
      const c = toW({ x: size.current.w / 2, y: size.current.h / 2 });
      const at = floorAt(c.x, c.y);
      if (at) return at;
      const f = floorsRef.current.find((q) => q.id === 'floor-1') ?? floorsRef.current[0];
      const v = f.parsed.viewBox;
      return { floorId: f.id, x: v.x + v.w / 2, y: v.y + v.h / 2 };
    };
    viewApi.fitRect = (x, y, w, h, inset = 0) => {
      stopInertia();
      const { w: W0, h: H0 } = size.current, p = pad();
      const W = Math.max(200, W0 - inset - p.l - p.r), H = Math.max(200, H0 - p.t - p.b);
      const k = clamp(Math.min(W / Math.max(w, 260), H / Math.max(h, 260)) * 0.62, fitK.current * 0.4, fitK.current * 14);
      const ctr = { x: W0 / 2, y: H0 / 2 };
      const t = anchorT({ x: x + w / 2, y: y + h / 2 }, { x: inset + p.l + W / 2, y: p.t + H / 2 }, k, view.current.a, ctr);
      view.current = { k, tx: t.x, ty: t.y, a: view.current.a };
      touched.current = true;
      constrain(); apply();
    };
    viewApi.focus = (id) => {
      const it = store.state.project.items.find((i) => i.id === id);
      if (!it) return;
      const o = offOf(it.floorId);
      const v = view.current;
      v.tx = size.current.w / 2 - (it.x + o.x) * v.k; v.ty = size.current.h / 2 - (it.y + o.y) * v.k; apply();
    };
  });

  /* колесо / трекпад */
  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      zoomAt(f, { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  /* ---------- жесты ---------- */
  const schedule = (fn: () => void) => {
    pending.current = fn;
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; const f = pending.current; pending.current = null; f?.(); });
  };
  const flush = () => { if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; } const f = pending.current; pending.current = null; f?.(); };

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toW = (p: Pt): Pt => screenToWorld(p, view.current, { x: size.current.w / 2, y: size.current.h / 2 });
  const itemById = (id: string) => store.state.project.items.find((i) => i.id === id)!;
  const localOf = (it: Item, w: Pt) => { const o = offOf(it.floorId); return toLocal(it, w.x - o.x, w.y - o.y); };
  /** подпись этажа: текущее положение (или умолчание), смещение этажа и угол ручки вращения */
  const labelOf = (id: string) => {
    const f = floorsRef.current.find((q) => q.id === id);
    const fs = store.state.project.floors[id];
    if (!f || !fs) return null;
    const vb = f.parsed.viewBox;
    const cur = fs.label ?? { x: vb.x + 8, y: vb.y - 10, rot: 0 };
    const fsz = Math.max(14, vb.w * 0.012);
    const ha = Math.atan2(-fsz * 0.4, (fs.title ?? '').length * fsz * 0.6 + 32);
    return { cur, ox: f.ox, oy: f.oy, ha };
  };

  /** изменение этажа внутри жеста — одна запись в истории на весь жест */
  const patchFloorLive = (id: string, patch: Partial<FloorState>) =>
    store.updateGesture((p) => (p.floors[id] ? { ...p, floors: { ...p.floors, [id]: { ...p.floors[id], ...patch } } } : p));

  /** этаж хватается только за видимую основу: указатель должен попадать в непрозрачный пиксель подложки */
  const floorPainted = (id: string, e: { clientX: number; clientY: number }): boolean => {
    const f = floors.find((q) => q.id === id);
    if (!f) return true;
    const vb = f.parsed.viewBox;
    const w = toW(local(e));
    const u = (w.x - f.ox - vb.x) / vb.w, v = (w.y - f.oy - vb.y) / vb.h;
    if (u < 0 || v < 0 || u > 1 || v > 1) return false;
    const imgs = f.parsed.groups.filter((g) => (g.role === 'base' || g.role === 'block') && !f.fs.hiddenGroups.includes(g.id));
    if (!imgs.length) return true;
    const aspect = vb.w / vb.h;
    return imgs.some((g) => paintedAt(g.imageUrl, u, v, aspect));
  };

  const startSingle = (id: number) => {
    const p = ptrs.current.get(id)!;
    const st = store.state;
    samples.current = [{ t: performance.now(), x: p.x, y: p.y }];
    const editing = st.mode === 'edit' && !st.nav.pick;
    if (editing && p.downKind === 'handle' && st.selection.length === 1) {
      const snap = itemById(st.selection[0]);
      store.beginGesture();
      gest.current = { t: 'handle', kind: p.down!, snap, startLocal: localOf(snap, toW(p)) };
      return;
    }
    if (editing && p.downKind === 'flabel' && p.down) {
      const lb = labelOf(p.down);
      if (lb) {
        store.beginGesture();
        gest.current = { t: 'flabel', mode: p.flMode ?? 'move', id: p.down, s: { x: p.x, y: p.y }, base: lb.cur, c: { x: lb.cur.x + lb.ox, y: lb.cur.y + lb.oy }, ha: lb.ha, moved: false };
        return;
      }
    }
    if (editing && all && !p.mod && p.downKind === 'floor' && p.down) {
      const fs = store.state.project.floors[p.down];
      if (fs) {
        store.beginGesture();
        gest.current = { t: 'fmove', id: p.down, s: { x: p.x, y: p.y }, base: { ox: fs.ox ?? 0, oy: fs.oy ?? 0 }, moved: false };
        return;
      }
    }
    if (editing && p.downKind === 'item') {
      const it = itemById(p.down!);
      let sel = st.selection;
      if (p.mod || st.multi) {
        if (sel.includes(it.id) && p.mod) { store.set({ selection: sel.filter((s) => s !== it.id) }); gest.current = { t: 'pan', s: { x: p.x, y: p.y }, tx0: view.current.tx, ty0: view.current.ty, moved: false, tapItem: null }; return; }
        if (!sel.includes(it.id)) { sel = [...sel, it.id]; store.set({ selection: sel }); }
      } else if (!sel.includes(it.id)) { sel = [it.id]; store.set({ selection: sel }); }
      const movable = sel.map(itemById).filter((i) => i && !i.locked);
      if (!it.locked && movable.length) {
        store.beginGesture();
        gest.current = { t: 'drag', ids: movable.map((i) => i.id), start: movable, s: { x: p.x, y: p.y }, moved: false };
        return;
      }
    }
    if (editing && (!p.downKind || p.downKind === 'floor') && p.mod) {
      gest.current = { t: 'marquee', s: { x: p.x, y: p.y }, add: st.selection };
      return;
    }
    const v = view.current;
    gest.current = { t: 'pan', s: { x: p.x, y: p.y }, tx0: v.tx, ty0: v.ty, moved: false, tapItem: p.downKind === 'item' ? p.down : null };
  };

  /** почти ровно (≤6°) — вернуть к ближайшим 90°, чтобы карта «держалась» прямо */
  const snapRot = () => {
    const q = Math.PI / 2, v = view.current;
    const target = Math.round(v.a / q) * q;
    if (Math.abs(v.a - target) > 0.11) return;
    const from = v.a, t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 180), e = 1 - (1 - p) ** 3;
      view.current = { ...view.current, a: from + (target - from) * e };
      apply();
      rotRaf.current = p < 1 ? requestAnimationFrame(step) : 0;
    };
    rotRaf.current = requestAnimationFrame(step);
  };

  const endGesture = () => {
    flush();
    const g = gest.current;
    if (g && (g.t === 'drag' || g.t === 'handle' || g.t === 'ipinch' || g.t === 'flabel' || g.t === 'fmove')) store.endGesture();
    if (g && g.t === 'marquee') setMarquee(null);
    if (g && g.t === 'vpinch') snapRot();
    gest.current = null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stopInertia();
    try { box.current!.setPointerCapture(e.pointerId); } catch { /* синтетические события */ }
    const el = (e.target as Element).closest('[data-handle],[data-item],[data-flabel],[data-flrot],[data-floormove]');
    const handle = el?.getAttribute('data-handle') ?? null;
    const item = handle ? null : el?.getAttribute('data-item') ?? null;
    const fl = !handle && !item && el
      ? (el.hasAttribute('data-flrot') ? { id: el.getAttribute('data-flrot'), mode: 'rot' as const } : el.hasAttribute('data-flabel') ? { id: el.getAttribute('data-flabel'), mode: 'move' as const } : null)
      : null;
    const fm = !handle && !item && !fl ? el?.getAttribute('data-floormove') ?? null : null;
    const fmHit = fm && !floorPainted(fm, e) ? null : fm;
    ptrs.current.set(e.pointerId, { ...local(e), down: handle ?? item ?? fl?.id ?? fmHit ?? null, downKind: handle ? 'handle' : item ? 'item' : fl ? 'flabel' : fmHit ? 'floor' : null, flMode: fl?.mode, mod: e.ctrlKey || e.metaKey || e.shiftKey });
    if (ptrs.current.size === 1) startSingle(e.pointerId);
    else if (ptrs.current.size === 2) {
      hadPinch.current = true;
      endGesture();
      const [a, b] = Array.from(ptrs.current.values());
      const st = store.state;
      const d0 = Math.hypot(a.x - b.x, a.y - b.y) || 1, c0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const sel = st.selection.length === 1 ? st.selection[0] : null;
      const onSel = sel && (a.down === sel || b.down === sel) && !itemById(sel).locked;
      if (st.mode === 'edit' && onSel) {
        store.beginGesture();
        gest.current = { t: 'ipinch', snap: itemById(sel!), d0, a0: Math.atan2(b.y - a.y, b.x - a.x), c0: toW(c0) };
      } else gest.current = { t: 'vpinch', d0, v0: { ...view.current }, w0: toW(c0), a0: Math.atan2(b.y - a.y, b.x - a.x), va0: view.current.a };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = ptrs.current.get(e.pointerId);
    if (!p) return;
    const np = local(e); p.x = np.x; p.y = np.y;
    const g = gest.current;
    if (!g) return;
    if (g.t === 'pan') {
      if (!g.moved && Math.hypot(p.x - g.s.x, p.y - g.s.y) < 6) return;
      g.moved = true;
      const now = performance.now();
      samples.current.push({ t: now, x: p.x, y: p.y });
      while (samples.current.length > 2 && now - samples.current[0].t > 90) samples.current.shift();
      view.current = { ...view.current, tx: g.tx0 + p.x - g.s.x, ty: g.ty0 + p.y - g.s.y };
      touched.current = true; constrain(); apply();
    } else if (g.t === 'marquee') {
      const r = { x0: g.s.x, y0: g.s.y, x1: p.x, y1: p.y };
      schedule(() => setMarquee(r));
    } else if (g.t === 'drag') {
      if (!g.moved && Math.hypot(p.x - g.s.x, p.y - g.s.y) < 3) return;
      g.moved = true;
      const dx = (p.x - g.s.x) / view.current.k, dy = (p.y - g.s.y) / view.current.k;
      schedule(() => patchItems(g.ids, (it) => { const s0 = g.start.find((s) => s.id === it.id)!; return { x: s0.x + dx, y: s0.y + dy }; }, true));
    } else if (g.t === 'handle') {
      const w = toW(p), snap = g.snap;
      schedule(() => {
        if (g.kind === 'rot') {
          const o = offOf(snap.floorId);
          const a = snapAngle(normAngle(deg(Math.atan2(w.y - (snap.y + o.y), w.x - (snap.x + o.x))) + 90));
          patchItems([snap.id], { rot: Math.round(a * 10) / 10 }, true);
          return;
        }
        const l = localOf(snap, w);
        if (g.kind.length === 2) {
          const s = clamp(Math.hypot(l.x, l.y) / (Math.hypot(g.startLocal.x, g.startLocal.y) || 1), 0.05, 40);
          const patch: Partial<Item> = { w: Math.max(6, snap.w * s), h: Math.max(6, snap.h * s) };
          if (snap.type === 'text' && snap.text) patch.text = { ...snap.text, size: snap.text.size * s };
          patchItems([snap.id], patch, true);
        } else if (g.kind === 'e' || g.kind === 'w') patchItems([snap.id], { w: Math.max(6, snap.w + 2 * (Math.abs(l.x) - Math.abs(g.startLocal.x))) }, true);
        else patchItems([snap.id], { h: Math.max(6, snap.h + 2 * (Math.abs(l.y) - Math.abs(g.startLocal.y))) }, true);
      });
    } else if (g.t === 'flabel') {
      if (!g.moved && Math.hypot(p.x - g.s.x, p.y - g.s.y) < 4) return;
      g.moved = true;
      const w = toW(p);
      const dx = (p.x - g.s.x) / view.current.k, dy = (p.y - g.s.y) / view.current.k;
      schedule(() => {
        if (g.mode === 'rot') {
          // угол указателя относительно центра подписи минус угол самой ручки — без скачка при захвате
          const a = Math.round(((Math.atan2(w.y - g.c.y, w.x - g.c.x) - g.ha) * 180) / Math.PI);
          patchFloorLive(g.id, { label: { ...g.base, rot: a } });
        } else patchFloorLive(g.id, { label: { ...g.base, x: g.base.x + dx, y: g.base.y + dy } });
      });
    } else if (g.t === 'fmove') {
      if (!g.moved && Math.hypot(p.x - g.s.x, p.y - g.s.y) < 3) return;
      g.moved = true;
      const dx = (p.x - g.s.x) / view.current.k, dy = (p.y - g.s.y) / view.current.k;
      schedule(() => patchFloorLive(g.id, { ox: g.base.ox + dx, oy: g.base.oy + dy }));
    } else if (g.t === 'vpinch') {
      const [a, b] = Array.from(ptrs.current.values());
      if (!b) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const k = clamp(g.v0.k * (d / g.d0), fitK.current * 0.4, fitK.current * 14);
      // поворот только в просмотре и через мёртвую зону: обычный зум пальцами карту не раскручивает
      let ang = g.va0;
      if (mode === 'view') {
        const raw = normAngle(deg(Math.atan2(b.y - a.y, b.x - a.x) - g.a0));
        const DEAD = 10;
        if (Math.abs(raw) > DEAD) ang = g.va0 + (Math.sign(raw) * (Math.abs(raw) - DEAD) * 0.75 * Math.PI) / 180;
      }
      const ctr = { x: size.current.w / 2, y: size.current.h / 2 };
      const t = anchorT(g.w0, c, k, ang, ctr);
      view.current = { k, tx: t.x, ty: t.y, a: ang };
      touched.current = true; constrain(); apply();
    } else if (g.t === 'ipinch') {
      const [a, b] = Array.from(ptrs.current.values());
      if (!b) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, ang = Math.atan2(b.y - a.y, b.x - a.x);
      const c = toW({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const s = clamp(d / g.d0, 0.05, 40), snap = g.snap;
      schedule(() => {
        const patch: Partial<Item> = { w: snap.w * s, h: snap.h * s, rot: Math.round(normAngle(snap.rot + deg(ang - g.a0)) * 10) / 10, x: snap.x + c.x - g.c0.x, y: snap.y + c.y - g.c0.y };
        if (snap.type === 'text' && snap.text) patch.text = { ...snap.text, size: snap.text.size * s };
        patchItems([snap.id], patch, true);
      });
    }
  };

  const hitPlace = (gx: number, gy: number) => {
    const at = floorAt(gx, gy);
    if (!at) return null;
    let best: { d: number; pt: ReturnType<typeof pointFromItem> } | null = null;
    for (const pl of placeDefs(store.state.project, at.floorId)) {
      const d = Math.hypot(pl.x - at.x, pl.y - at.y);
      if (d <= pl.r && (!best || d < best.d)) best = { d, pt: { floorId: at.floorId, x: pl.x, y: pl.y, title: pl.title, placeId: pl.id } };
    }
    return best?.pt ?? null;
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const p = ptrs.current.get(e.pointerId);
    if (!p) return;
    const g = gest.current;
    const st0 = store.state;
    if (g && g.t === 'marquee' && e.type === 'pointerup') {
      const a = toW({ x: Math.min(g.s.x, p.x), y: Math.min(g.s.y, p.y) }), b = toW({ x: Math.max(g.s.x, p.x), y: Math.max(g.s.y, p.y) });
      if (b.x - a.x > 4 || b.y - a.y > 4) {
        const hit = st0.project.items.filter((i) => ids.includes(i.floorId) && !i.hidden).filter((i) => { const o = offOf(i.floorId); return i.x + o.x >= a.x && i.x + o.x <= b.x && i.y + o.y >= a.y && i.y + o.y <= b.y; }).map((i) => i.id);
        store.set({ selection: Array.from(new Set([...g.add, ...hit])) });
      }
    }
    // тап по этажу на «Все этажи» — выделить этаж, не меняя показ на карте
    if (g && g.t === 'fmove' && !g.moved && e.type === 'pointerup') {
      if (st0.floorSel !== g.id || st0.selection.length || st0.placeSel) store.set({ floorSel: g.id, selection: [], placeSel: null });
    }
    if (g && g.t === 'pan' && !g.moved && ptrs.current.size === 1 && e.type === 'pointerup') {
      // тап
      const st = st0;
      const w = toW(local(e));
      const tapped = g.tapItem ? st.project.items.find((i) => i.id === g.tapItem) : undefined;
      if (st.nav.pick) {
        const at = floorAt(w.x, w.y);
        const pt = tapped && isPoint(tapped) ? pointFromItem(tapped) : hitPlace(w.x, w.y) ?? (at ? { floorId: at.floorId, x: at.x, y: at.y, title: 'Точка на карте' } : null);
        if (pt) {
          if (st.nav.pick === 'here') {
            const title = pt.title === 'Точка на карте' ? 'Вы здесь' : pt.title;
            store.commit((p) => ({ ...p, settings: { ...p.settings, here: { floorId: pt.floorId, x: pt.x, y: pt.y, title } } }));
            store.set({ nav: { ...st.nav, pick: null } });
            store.toast('Точка «Вы здесь» установлена');
          } else store.set({ nav: { ...st.nav, [st.nav.pick]: pt, pick: null, open: true } });
        }
      } else if (g.tapItem) {
        if (st.mode === 'view' && tapped?.nav?.closed) {
          // закрытый переход: вместо активной метки — однократная красная вспышка и тост
          setFlash({ id: g.tapItem, k: Date.now() });
          store.toast(tapped.nav.kind === 'elevator' ? 'Этот лифт недоступен' : tapped.nav.kind === 'passage' ? 'Этот переход недоступен' : 'Эта лестница недоступна');
          if (st.selection.length || st.placeSel) store.set({ selection: [], placeSel: null });
        } else {
          const sel = st.multi && st.selection.includes(g.tapItem) ? st.selection.filter((s) => s !== g.tapItem) : st.multi ? [...st.selection, g.tapItem] : [g.tapItem];
          store.set({ selection: sel, placeSel: null });
        }
      } else {
        const pl = st.mode === 'view' ? hitPlace(w.x, w.y) : null;
        if (pl) store.set({ placeSel: pl, selection: [] });
        else if (st.selection.length || st.placeSel) store.set({ selection: [], placeSel: null });
      }
    }
    // лёгкая инерция после свайпа (не после жестов двумя пальцами)
    if (g && g.t === 'pan' && g.moved && ptrs.current.size === 1 && e.type === 'pointerup' && !hadPinch.current) {
      const sm = samples.current, now = performance.now();
      const first = sm.find((q) => now - q.t < 80) ?? sm[0], last = sm[sm.length - 1];
      const dt = last && first ? last.t - first.t : 0;
      if (dt > 12 && now - last.t < 50) {
        let vx = ((last.x - first.x) / dt) * 1000, vy = ((last.y - first.y) / dt) * 1000;
        const sp = Math.hypot(vx, vy);
        if (sp > 320) {
          const cap = Math.min(0.8, 1300 / sp); vx *= cap; vy *= cap;
          let prevT = now;
          const step = (t: number) => {
            const dtm = Math.min(40, t - prevT); prevT = t;
            const f = Math.exp(-dtm / 85);
            const d = rot({ x: (vx / 1000) * 85 * (1 - f), y: (vy / 1000) * 85 * (1 - f) }, -view.current.a);
            view.current = { ...view.current, tx: view.current.tx + d.x, ty: view.current.ty + d.y };
            vx *= f; vy *= f;
            constrain(); apply();
            inertia.current = Math.hypot(vx, vy) > 25 ? requestAnimationFrame(step) : 0;
          };
          inertia.current = requestAnimationFrame(step);
        }
      }
    }
    ptrs.current.delete(e.pointerId);
    try { box.current!.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    endGesture();
    if (ptrs.current.size === 1) {
      const [id, rest] = Array.from(ptrs.current.entries())[0];
      rest.down = null; rest.downKind = null;
      startSingle(id);
    } else if (ptrs.current.size === 0) hadPinch.current = false;
  };

  /* ---------- отрисовка ---------- */
  const ed = mode === 'edit';
  // готовим растровые копии основы заранее: по ним проверяется захват этажа за видимую заливку
  useEffect(() => {
    if (!(ed && all)) return;
    for (const f of floors) for (const g of f.parsed.groups) {
      if ((g.role === 'base' || g.role === 'block') && !f.fs.hiddenGroups.includes(g.id)) alphaCanvas(g.imageUrl, f.parsed.viewBox.w / f.parsed.viewBox.h);
    }
  }, [ed, all, floors]);
  const handleR = (window.matchMedia?.('(pointer: coarse)').matches ? 15 : 10) / zoom;
  const sel = selection.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[];
  const single = mode === 'edit' && sel.length === 1 && !sel[0].locked ? sel[0] : null;
  const grp = mode === 'edit' && sel.length > 1 ? bounds(sel) : null;
  const itemsOf = (fid: string) => items.filter((i) => i.floorId === fid);
  const links: Array<[Item, Item]> = [];
  if (all) for (const it of items) for (const l of it.nav?.links ?? []) { const o = items.find((q) => q.id === l); if (o && it.id < o.id && !it.hidden && !o.hidden) links.push([it, o]); }
  const gp = (it: Item) => { const o = offOf(it.floorId); return { x: it.x + o.x, y: it.y + o.y }; };
  const routePt = (fid: string, x: number, y: number) => { const o = offOf(fid); return { x: x + o.x, y: y + o.y }; };

  return (
    <div ref={box} className={'map-box ' + mode} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onContextMenu={(e) => e.preventDefault()}>
      <svg className="map-svg" width="100%" height="100%">
        <g ref={world}>
          <g className="floor" pointerEvents="none">
            {floors.map((f) => (
              <g key={f.id} transform={`translate(${f.ox} ${f.oy})`} style={ed && all ? { pointerEvents: 'auto' } : undefined} data-floormove={ed && all ? f.id : undefined}>
                {f.parsed.groups.map((g) => {
                  const overlay = g.role === 'walkable' || g.role === 'obstacle';
                  if (overlay ? !showWalkable || !ed : g.role === 'places' || g.role === 'ignore' || f.fs.hiddenGroups.includes(g.id)) return null;
                  const vb = f.parsed.viewBox;
                  return <image key={g.id} href={g.imageUrl} x={vb.x} y={vb.y} width={vb.w} height={vb.h} opacity={overlay ? (g.role === 'walkable' ? 0.28 : 0.6) : 1} />;
                })}
                {all && (() => {
                  const vb = f.parsed.viewBox;
                  const fsz = Math.max(14, vb.w * 0.012);
                  const title = f.fs.title ?? '';
                  const L = f.fs.label ?? { x: vb.x + 8, y: vb.y - 10, rot: 0 };
                  const tw = title.length * fsz * 0.6;
                  return (
                    <g transform={`translate(${L.x} ${L.y}) rotate(${L.rot})`} style={ed ? { pointerEvents: 'auto', cursor: 'move' } : undefined} data-flabel={ed ? f.id : undefined}>
                      {ed && (
                        <>
                          <rect x={-8} y={-fsz} width={tw + 16} height={fsz * 1.45} rx={fsz * 0.3} fill="rgba(47,111,219,.08)" stroke="#2f6fdb" strokeWidth={1 / zoom} strokeDasharray={`${4 / zoom} ${3 / zoom}`} />
                          <g data-flrot={f.id} style={{ cursor: 'grab' }}>
                            <circle cx={tw + 32} cy={-fsz * 0.4} r={14 / zoom} fill="transparent" />
                            <circle cx={tw + 32} cy={-fsz * 0.4} r={7 / zoom} fill="#fff" stroke="#2f6fdb" strokeWidth={2 / zoom} />
                          </g>
                        </>
                      )}
                      <text x={0} y={0} fontSize={fsz} fill="#6b7a90" fontWeight={600} fontFamily="Inter, Arial, sans-serif" pointerEvents="none">{title}</text>
                    </g>
                  );
                })()}
                {mode === 'edit' && showWalkable && placeDefs(project, f.id).map((pl) => <g key={pl.id}><circle cx={pl.x} cy={pl.y} r={pl.r} fill="#f59e0b" fillOpacity={0.12} stroke="#f59e0b" strokeDasharray="6 6" /><text x={pl.x} y={pl.y} textAnchor="middle" fontSize={16} fill="#b45309">{pl.title}</text></g>)}
              </g>
            ))}
          </g>
          {all && links.length > 0 && (
            <g className="links" pointerEvents="none">
              {links.map(([a, b]) => { const pa = gp(a), pb = gp(b); const cl = a.nav?.closed || b.nav?.closed; return <line key={a.id + b.id} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke={cl ? '#e0463f' : '#7d95b0'} strokeOpacity={0.55} strokeWidth={1.6} strokeDasharray={cl ? '2 8' : '5 8'} strokeLinecap="round" vectorEffect="non-scaling-stroke" />; })}
            </g>
          )}
          <g className="route" pointerEvents="none">
            {route && route.legs.filter((l) => all || l.floorId === floorId).map((l, i) => {
              const pts = smoothPath(l.points.map((p) => routePt(l.floorId, p.x, p.y)));
              const d = 'M' + pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L');
              // стрелки направления: вдоль сглаженного пути, шаг задан в экранных единицах
              const marks: ReactNode[] = [];
              const step = 170 / zoom, size = 15 / zoom;
              let acc = 0, next = step * 0.55;
              for (let k = 1; k < pts.length; k++) {
                const a = pts[k - 1], b = pts[k];
                const seg = Math.hypot(b.x - a.x, b.y - a.y);
                if (seg < 0.5) continue;
                const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
                while (acc + seg >= next) {
                  const t = (next - acc) / seg;
                  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
                  marks.push(
                    <g key={marks.length} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})`}>
                      <path d={`M${-size * 0.5} ${-size * 0.72} L${size * 0.8} 0 L${-size * 0.5} ${size * 0.72} Z`} fill="#fff" stroke="#2f6fdb" strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    </g>,
                  );
                  next += step;
                }
                acc += seg;
              }
              return (
                <g key={i}>
                  <path d={d} fill="none" stroke="#fff" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity={0.95} />
                  <path d={d} fill="none" stroke="#2f6fdb" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  <path d={d} fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeDasharray="1 14" vectorEffect="non-scaling-stroke" className="route-flow" />
                  {marks}
                </g>
              );
            })}
            {all && route && route.transitions.map((t, i) => {
              const a = routePt(t.fromFloor, t.fromX, t.fromY), b = routePt(t.toFloor, t.toX, t.toY);
              const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), s = 11 / zoom;
              return (
                <g key={'tl' + i}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2f6fdb" strokeWidth={4} strokeDasharray="2 10" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="route-flow" />
                  {len > 50 && (
                    <g transform={`translate(${((a.x + b.x) / 2).toFixed(1)} ${((a.y + b.y) / 2).toFixed(1)}) rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)})`}>
                      <path d={`M${-s * 0.5} ${-s * 0.72} L${s * 0.8} 0 L${-s * 0.5} ${s * 0.72} Z`} fill="#2f6fdb" stroke="#fff" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    </g>
                  )}
                </g>
              );
            })}
          </g>
          {floors.map((f) => (
            <g key={f.id} className="items" transform={`translate(${f.ox} ${f.oy})`}>
              {itemsOf(f.id).map((it) => (it.hidden ? null : <ItemView key={it.id} item={it} asset={it.assetId ? assets[it.assetId] : undefined} assets={assets} selected={selection.includes(it.id)} view={mode === 'view'} badge={mode === 'view' ? badges.get(it.id) : undefined} target={mode === 'view' && targetId === it.id} dim={mode === 'view' && highlight.length > 0 && !highlight.includes(it.id)} />))}
            </g>
          ))}
          <g className="route-top" pointerEvents="none">
            {!all && route && route.transitions.filter((t) => t.fromFloor === floorId || t.toFloor === floorId).map((t, i) => {
              const here = t.fromFloor === floorId, x = here ? t.fromX : t.toX, y = here ? t.fromY : t.toY, target = here ? t.toFloor : t.fromFloor;
              const label = (floorLevel(target) > floorLevel(floorId) ? '↑ ' : floorLevel(target) < floorLevel(floorId) ? '↓ ' : '→ ') + floorTitle(target);
              const fs = 14 / zoom, wd = label.length * fs * 0.62 + fs * 1.2;
              return (
                <g key={'t' + i} transform={`translate(${x} ${y - 30 / zoom})`}>
                  <rect x={-wd / 2} y={-fs * 0.95} width={wd} height={fs * 1.9} rx={fs * 0.95} fill="#0d2342" />
                  <text y={fs * 0.35} fontSize={fs} textAnchor="middle" fill="#fff" fontWeight={600} fontFamily="Inter, Arial, sans-serif">{label}</text>
                </g>
              );
            })}
            {here && (!ed || pick === 'here') && (all || here.floorId === floorId) && (() => { const q = routePt(here.floorId, here.x, here.y); const r = 8 / zoom; return (
              <g transform={`translate(${q.x} ${q.y})`}>
                <circle className="here-pulse" r={r * 2} fill="rgba(11,63,143,.22)" />
                <circle r={r} fill="#0B3F8F" stroke="#fff" strokeWidth={2.5 / zoom} />
                <g transform={`translate(0 ${-r * 2.7})`}>
                  <rect x={-r * 3.9} y={-r * 1.1} width={r * 7.8} height={r * 2.2} rx={r} fill="#12233d" />
                  <text y={r * 0.42} fontSize={r * 1.2} textAnchor="middle" fill="#fff" fontWeight={700} fontFamily="Inter, Arial, sans-serif">ВЫ ЗДЕСЬ</text>
                </g>
              </g>); })()}
            {route && mode !== 'view' && ([[route.from, '#22a559'], [route.to, '#e0463f']] as const).map(([pt, col], i) => (all || pt.floorId === floorId ? (
              <g key={'p' + i} transform={`translate(${routePt(pt.floorId, pt.x, pt.y).x} ${routePt(pt.floorId, pt.x, pt.y).y})`}>
                <circle r={12 / zoom} fill={col} stroke="#fff" strokeWidth={3 / zoom} />
                <circle r={4 / zoom} fill="#fff" />
              </g>
            ) : null))}
            {!route && ([[navFrom, '#22a559'], [navTo, '#e0463f']] as const).map(([pt, col], i) => (pt && (all || pt.floorId === floorId) ? (
              <g key={'q' + i} transform={`translate(${routePt(pt.floorId, pt.x, pt.y).x} ${routePt(pt.floorId, pt.x, pt.y).y})`}>
                <circle r={11 / zoom} fill={col} stroke="#fff" strokeWidth={3 / zoom} />
              </g>
            ) : null))}
            {placeSel && (all || placeSel.floorId === floorId) && mode === 'view' && (() => { const q = routePt(placeSel.floorId, placeSel.x, placeSel.y); return <g transform={`translate(${q.x} ${q.y})`}><circle className="sel-ring" r={22 / zoom} fill="rgba(47,111,219,.14)" stroke="#2f6fdb" strokeWidth={3 / zoom} /></g>; })()}
          </g>
          <g className="overlay">
            {mode === 'view' && sel.map((it) => { const o = offOf(it.floorId); return <g key={it.id} transform={`translate(${it.x + o.x} ${it.y + o.y})`} pointerEvents="none"><circle className="sel-ring" r={Math.max(it.w, it.h) / 2 + 9 / zoom} fill="rgba(47,111,219,.12)" stroke="#2f6fdb" strokeWidth={3 / zoom} /></g>; })}
            {mode === 'view' && flash && (() => { const it = items.find((q) => q.id === flash.id); if (!it) return null; const o = offOf(it.floorId); return <g key={flash.k} transform={`translate(${it.x + o.x} ${it.y + o.y})`} pointerEvents="none" onAnimationEnd={() => setFlash(null)}><circle className="closed-flash" r={Math.max(it.w, it.h) / 2 + 9 / zoom} fill="rgba(224,70,63,.16)" stroke="#e0463f" strokeWidth={4 / zoom} /></g>; })()}
            {mode === 'edit' && sel.map((it) => { const o = offOf(it.floorId); return (
              <g key={it.id} transform={`translate(${it.x + o.x} ${it.y + o.y}) rotate(${it.rot})`} pointerEvents="none">
                <rect x={-it.w / 2} y={-it.h / 2} width={it.w} height={it.h} fill="none" stroke={it.locked ? '#f59e0b' : '#2f6fdb'} strokeWidth={2 / zoom} strokeDasharray={`${8 / zoom} ${5 / zoom}`} />
              </g>
            ); })}
            {grp && (() => { const o = offOf(sel[0].floorId); return <rect x={grp.x + o.x} y={grp.y + o.y} width={grp.w} height={grp.h} fill="none" stroke="#2f6fdb" strokeWidth={1.5 / zoom} strokeDasharray={`${4 / zoom} ${4 / zoom}`} pointerEvents="none" />; })()}
            {single && (() => {
              const fw = Math.max(single.w, 84 / zoom), fh = Math.max(single.h, 84 / zoom), o = offOf(single.floorId);
              return (
                <g transform={`translate(${single.x + o.x} ${single.y + o.y}) rotate(${single.rot})`}>
                  {(fw > single.w || fh > single.h) && <rect x={-fw / 2} y={-fh / 2} width={fw} height={fh} fill="none" stroke="#2f6fdb" strokeOpacity={0.35} strokeWidth={1.5 / zoom} pointerEvents="none" />}
                  {single.type === 'image' && HANDLES.filter((h) => h.kind.length === 1).map((h) => <Handle key={h.kind} kind={h.kind} x={(h.lx * fw) / 2} y={(h.ly * fh) / 2} r={handleR * 0.8} />)}
                  {HANDLES.filter((h) => h.kind.length === 2).map((h) => <Handle key={h.kind} kind={h.kind} x={(h.lx * fw) / 2} y={(h.ly * fh) / 2} r={handleR} corner />)}
                  <line x1={0} y1={-fh / 2} x2={0} y2={-fh / 2 - handleR * 3.2} stroke="#2f6fdb" strokeWidth={2 / zoom} pointerEvents="none" />
                  <Handle kind="rot" x={0} y={-fh / 2 - handleR * 3.2} r={handleR * 1.1} rotate />
                </g>
              );
            })()}
          </g>
        </g>
        {marquee && <rect x={Math.min(marquee.x0, marquee.x1)} y={Math.min(marquee.y0, marquee.y1)} width={Math.abs(marquee.x1 - marquee.x0)} height={Math.abs(marquee.y1 - marquee.y0)} fill="rgba(47,111,219,.12)" stroke="#2f6fdb" strokeDasharray="5 4" pointerEvents="none" />}
      </svg>
      {pick && <div className="hint pick">Коснитесь точки на карте</div>}
    </div>
  );
}

function Handle({ kind, x, y, r, corner, rotate }: { kind: string; x: number; y: number; r: number; corner?: boolean; rotate?: boolean }) {
  return (
    <g data-handle={kind} className="handle" transform={`translate(${x} ${y})`}>
      <circle r={r * 2.1} fill="transparent" />
      {corner || rotate ? <circle r={r} fill="#fff" stroke="#2f6fdb" strokeWidth={r * 0.28} /> : <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={r * 0.4} fill="#fff" stroke="#2f6fdb" strokeWidth={r * 0.28} />}
      {rotate && <path d={`M ${-r * 0.5} ${-r * 0.1} A ${r * 0.5} ${r * 0.5} 0 1 1 ${r * 0.1} ${r * 0.5}`} fill="none" stroke="#2f6fdb" strokeWidth={r * 0.2} strokeLinecap="round" />}
    </g>
  );
}

function Glyph({ name, size, color, sw = 1.7 }: { name: string; size: number; color: string; sw?: number }) {
  const def = iconDef(name);
  const box = `translate(${-size / 2} ${-size / 2}) scale(${size / 24})`;
  if (def.comp) {
    const C = def.comp;
    return <g transform={box} pointerEvents="none"><C width={24} height={24} color={color} strokeWidth={sw} /></g>;
  }
  return (
    <g transform={box} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
      {(def.paths || []).map((d, i) => <path key={i} d={d} />)}
    </g>
  );
}

const ItemView = memo(function ItemView({ item, asset, assets, selected, view, badge, target, dim }: { item: Item; asset?: Asset; assets?: Record<string, Asset>; selected: boolean; view: boolean; badge?: 'live' | 'moved'; target?: boolean; dim?: boolean }) {
  const { x, y, w, h, rot } = item;
  const flip = item.flipX ? 'scale(-1 1)' : undefined;
  let body: React.ReactNode = null;
  if (item.type === 'image' && asset) {
    const fr = item.frame;
    if (fr?.on) {
      const d = Math.min(w, h), r = fr.radius * d, pad = fr.padding * d, id = 'clip-' + item.id;
      body = (
        <g style={fr.shadow ? { filter: `drop-shadow(0 ${d * 0.025}px ${d * 0.035}px rgba(13,35,66,.28))` } : undefined}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={r} fill={fr.fill} stroke={fr.stroke} strokeWidth={Math.max(1, d * 0.016)} />
          <clipPath id={id}><rect x={-w / 2 + pad} y={-h / 2 + pad} width={w - pad * 2} height={h - pad * 2} rx={Math.max(0, r - pad)} /></clipPath>
          <image href={asset.data} x={-w / 2 + pad} y={-h / 2 + pad} width={w - pad * 2} height={h - pad * 2} preserveAspectRatio="xMidYMid meet" clipPath={`url(#${id})`} transform={flip} onDragStart={(e) => e.preventDefault()} />
        </g>
      );
    } else body = <image href={asset.data} x={-w / 2} y={-h / 2} width={w} height={h} preserveAspectRatio="none" transform={flip} onDragStart={(e) => e.preventDefault()} />;
  } else if (item.type === 'marker' && item.marker) {
    const m = item.marker, d = Math.min(w, h);
    if (m.variant === 'dot') body = <ellipse rx={w / 2} ry={h / 2} fill={m.color} stroke="#fff" strokeWidth={Math.max(1, d * 0.06)} />;
    else if (m.variant === 'icon') {
      const shape = m.shape || 'square', outline = shape === 'outline';
      const own = m.icon?.startsWith('asset:') ? assets?.[m.icon.slice(6)] : undefined;
      const g = d * (outline ? 0.62 : 0.64);
      body = (
        <>
          {shape === 'square' ? <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={d * (m.radius ?? 0.2)} fill={m.color} />
            : <ellipse rx={w / 2} ry={h / 2} fill={outline ? '#fff' : m.color} stroke={outline ? '#8a9099' : 'none'} strokeWidth={Math.max(1.2, d * 0.04)} />}
          {own
            ? <image href={own.data} x={-g / 2} y={-g / 2} width={g} height={g} preserveAspectRatio="xMidYMid meet" pointerEvents="none" />
            : <Glyph name={m.icon || 'stairs'} size={g} color={outline ? '#4d535c' : '#fff'} sw={outline ? 1.5 : 1.8} />}
        </>
      );
    } else if (m.variant === 'pill') {
      const outline = (m.shape || 'square') === 'outline';
      const fs = Math.min(h * 0.46, (w * 0.86) / Math.max(2, m.label.length * 0.6));
      body = (
        <>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={Math.min(h / 2, h * (m.radius ?? 0.5))} fill={outline ? '#fff' : m.color} stroke={outline ? m.color : '#fff'} strokeWidth={Math.max(1.5, h * 0.06)} />
          <text y={fs * 0.36} fontSize={fs} textAnchor="middle" fill={outline ? m.color : '#fff'} fontFamily="Inter, Arial, sans-serif" fontWeight={700} pointerEvents="none">{m.label}</text>
        </>
      );
    } else if (m.variant === 'meet') {
      const dd = h, ox = (w - dd) / 2;
      const fs = Math.min(dd * 0.52, (dd * 0.8) / Math.max(1, m.label.length * 0.62));
      body = (
        <>
          <ellipse cx={-ox} rx={dd / 2} ry={dd / 2} fill={m.color} stroke="#fff" strokeWidth={dd * 0.03} />
          <g transform={`translate(${-ox} 0)`}><Glyph name="people" size={dd * 0.62} color="#fff" sw={1.6} /></g>
          <ellipse cx={ox} rx={dd / 2} ry={dd / 2} fill={m.color} stroke="#fff" strokeWidth={dd * 0.03} />
          <text x={ox} y={fs * 0.36} fontSize={fs} textAnchor="middle" fill="#fff" fontFamily="Inter, Arial, sans-serif" fontWeight={600} pointerEvents="none">{m.label}</text>
        </>
      );
    } else {
      const room = m.variant === 'room';
      const fs = Math.min(d * 0.36, (d * 0.84) / Math.max(1.6, m.label.length * 0.62));
      const moved = badge === 'moved' && !target;
      const fill = target ? '#D9531E' : moved ? '#FFD9C9' : room ? '#fff' : m.color;
      const ink = target ? '#fff' : moved ? '#8A2E0B' : room ? m.color : '#fff';
      body = (
        <>
          <ellipse rx={w / 2} ry={h / 2} fill={fill} stroke={target ? '#fff' : moved ? '#D9531E' : room ? m.color : 'none'} strokeWidth={Math.max(1.5, d * (target || moved ? 0.06 : 0.035))} />
          <text y={fs * 0.35} fontSize={fs} textAnchor="middle" fill={ink} fontFamily="Inter, Arial, sans-serif" fontWeight={room ? 600 : 700} pointerEvents="none">{m.label}</text>
        </>
      );
    }
  } else if (item.type === 'text' && item.text) {
    const t = item.text;
    body = (
      <>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="transparent" />
        <text y={t.size * 0.35} fontSize={t.size} textAnchor="middle" fill={t.color} fontFamily="Inter, Arial, sans-serif" fontWeight={t.weight} pointerEvents="none">{t.value}</text>
      </>
    );
  }
  const dot = Math.min(w, h) * 0.2;
  return (
    <g data-item={item.id} className={'item' + (selected && !view ? ' selected' : '') + (item.locked ? ' locked' : '')} transform={`translate(${x} ${y}) rotate(${rot})`} opacity={dim ? Math.min(item.opacity, 0.28) : item.opacity} style={{ cursor: view || item.locked ? 'default' : 'move' }}>
      {body}
      {badge === 'live' && <circle cx={w / 2 - dot * 0.3} cy={-h / 2 + dot * 0.3} r={dot} fill="#17A673" stroke="#fff" strokeWidth={dot * 0.4} pointerEvents="none" />}
      {item.nav?.closed && <line x1={-w * 0.34} y1={-h * 0.34} x2={w * 0.34} y2={h * 0.34} stroke="#e0463f" strokeOpacity={0.7} strokeWidth={Math.min(w, h) * 0.06} strokeLinecap="round" pointerEvents="none" />}
    </g>
  );
});
