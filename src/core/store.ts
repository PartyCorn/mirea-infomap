import { useSyncExternalStore } from 'react';
import type { Asset, Item, Project } from './types';
import type { NavPoint, Route } from '../map/nav';
import { FLOOR_ORDER } from '../map/floors';
import { createProject, normalizeProject } from './project';
import { scheduleSave as persist } from './persist';
import { defaultSim, type SimState } from './time';
import { uid } from './util';

export { uid };

export type Mode = 'view' | 'edit';
export type EditorSection = 'map' | 'schedule' | 'content' | 'settings';
export type PanelTab = 'program' | 'directions' | 'career';
export type Modal = null | { type: 'qr'; title: string; url: string } | { type: 'pin' } | { type: 'picker'; which: 'from' | 'to' };

export interface KioskUi {
  panelOpen: boolean;
  tab: PanelTab;
  /** название вкладки-фильтра программы; '' — «Все» */
  filter: string;
  query: string;
  eventId: string | null;
  program: string | null;
  partnerId: string | null;
  /** метки, подсвеченные на карте (аудитории направления и т.п.) */
  highlight: string[];
  modal: Modal;
}

export const defaultUi = (): KioskUi => ({ panelOpen: true, tab: 'program', filter: '', query: '', eventId: null, program: null, partnerId: null, highlight: [], modal: null });

export interface NavState {
  open: boolean;
  from: NavPoint | null;
  to: NavPoint | null;
  /** выбор точки касанием по карте */
  pick: 'from' | 'to' | 'here' | null;
  /** открытый список выбора точки */
  picker: 'from' | 'to' | null;
  route: Route | null;
  error: string | null;
}

export interface AppState {
  project: Project;
  mode: Mode;
  floorId: string;
  /** выбранный этаж в редакторе: подсветка на «Все этажи» и цель «Настройки этажа» */
  floorSel: string | null;
  selection: string[];
  multi: boolean;
  showWalkable: boolean;
  past: Project[];
  future: Project[];
  toast: string | null;
  ready: boolean;
  nav: NavState;
  confirm: { title: string; text: string; ok: string; run: () => void } | null;
  /** выбранное «место» подложки (корпус, гардероб…) в режиме просмотра */
  placeSel: NavPoint | null;
  /** запущено с флагом --kiosk */
  kiosk: boolean;
  dataDir: string;
  section: EditorSection;
  /** выбранное мероприятие в редакторе программы */
  scheduleSel: string | null;
  sim: SimState;
  ui: KioskUi;
  /** растёт при каждом сбросе киоска — карта по нему возвращает общий вид */
  resetTick: number;
  recoveryNotice: string | null;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  /** стартовый экран редактора: список проектов и создание нового */
  start: boolean;
  /** найдена новая версия на GitHub (тег) — кнопка «Обновить» на стартовом экране */
  updateTag: string | null;
}

type Listener = () => void;

class Store {
  state: AppState = {
    project: createProject(),
    mode: 'view',
    floorId: 'floor-1',
    floorSel: null,
    selection: [],
    multi: false,
    showWalkable: false,
    past: [],
    future: [],
    toast: null,
    ready: false,
    confirm: null,
    placeSel: null,
    kiosk: false,
    dataDir: '',
    section: 'map',
    scheduleSel: null,
    sim: defaultSim(),
    ui: defaultUi(),
    resetTick: 0,
    saveState: 'idle', recoveryNotice: null, start: false, updateTag: null,
    nav: { open: false, from: null, to: null, pick: null, picker: null, route: null, error: null },
  };
  private listeners = new Set<Listener>();
  private gestureBase: Project | null = null;
  private toastTimer: number | undefined;

  subscribe = (l: Listener) => { this.listeners.add(l); return () => this.listeners.delete(l); };
  getState = () => this.state;
  private emit() { this.listeners.forEach((l) => l()); }

  set(patch: Partial<AppState>) {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  private scheduleSave() { persist(); }

  patchUi(patch: Partial<KioskUi>) { this.set({ ui: { ...this.state.ui, ...patch } }); }
  openModal(modal: Modal) { this.patchUi({ modal }); }

  /** вернуть киоск в исходное состояние (для следующего посетителя) */
  resetKiosk() {
    const here = this.state.project.settings.here;
    const floors = this.state.project.floors;
    this.set({
      ui: defaultUi(),
      nav: { open: false, from: null, to: null, pick: null, picker: null, route: null, error: null },
      selection: [], placeSel: null,
      floorId: here && floors[here.floorId] ? here.floorId : this.state.floorId,
      resetTick: this.state.resetTick + 1,
    });
  }

  /** замена проекта целиком (загрузка/импорт), история сбрасывается */
  loadProject(project: Project, keepFloor = true) {
    project = normalizeProject(project);
    const here = project.settings.here;
    const floorId = keepFloor && (this.state.floorId === 'all' || project.floors[this.state.floorId]) ? this.state.floorId : here && project.floors[here.floorId] ? here.floorId : (project.floorOrder ?? FLOOR_ORDER).find((f) => project.floors[f]) || 'floor-1';
    this.set({ project, floorId, selection: [], past: [], future: [], ready: true });
  }

  /** обычное изменение с записью в историю */
  commit(fn: (p: Project) => Project) {
    const prev = this.state.project;
    const next = fn(prev);
    if (next === prev) return;
    this.set({ project: next, past: [...this.state.past.slice(-99), prev], future: [] });
    this.scheduleSave();
  }

  /** непрерывный жест: одна запись в истории на весь жест */
  beginGesture() { this.gestureBase = this.state.project; }
  updateGesture(fn: (p: Project) => Project) {
    const next = fn(this.state.project);
    if (next !== this.state.project) this.set({ project: next });
  }
  endGesture() {
    const base = this.gestureBase;
    this.gestureBase = null;
    if (base && base !== this.state.project) {
      this.set({ past: [...this.state.past.slice(-99), base], future: [] });
      this.scheduleSave();
    }
  }

  undo() {
    const { past, project, future } = this.state;
    if (!past.length) return;
    const prev = past[past.length - 1];
    const ids = new Set(prev.items.map((i) => i.id));
    this.set({ project: prev, past: past.slice(0, -1), future: [project, ...future], selection: this.state.selection.filter((s) => ids.has(s)) });
    this.scheduleSave();
  }
  redo() {
    const { past, project, future } = this.state;
    if (!future.length) return;
    const next = future[0];
    const ids = new Set(next.items.map((i) => i.id));
    this.set({ project: next, past: [...past, project], future: future.slice(1), selection: this.state.selection.filter((s) => ids.has(s)) });
    this.scheduleSave();
  }

  toast(message: string) {
    window.clearTimeout(this.toastTimer);
    this.set({ toast: message });
    this.toastTimer = window.setTimeout(() => this.set({ toast: null }), 2600);
  }
}

export const store = new Store();

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(store.state), () => selector(store.state));
}

/* ---------- операции над объектами ---------- */


export function patchItems(ids: string[], patch: Partial<Item> | ((i: Item) => Partial<Item>), gesture = false) {
  const set = new Set(ids);
  const fn = (p: Project): Project => ({
    ...p,
    items: p.items.map((it) => (set.has(it.id) ? { ...it, ...(typeof patch === 'function' ? patch(it) : patch) } : it)),
  });
  gesture ? store.updateGesture(fn) : store.commit(fn);
}

export function addItem(item: Item) {
  store.commit((p) => ({ ...p, items: [...p.items, item] }));
  store.set({ selection: [item.id], mode: 'edit' });
}

export function removeItems(ids: string[]) {
  const set = new Set(ids);
  store.commit((p) => ({
    ...p,
    items: p.items.filter((i) => !set.has(i.id)).map((i) => (i.nav && i.nav.links.some((l) => set.has(l)) ? { ...i, nav: { ...i.nav, links: i.nav.links.filter((l) => !set.has(l)) } } : i)),
  }));
  store.set({ selection: [] });
}

export function duplicateItems(ids: string[]) {
  const src = store.state.project.items.filter((i) => ids.includes(i.id));
  const copies = src.map((i) => ({ ...i, id: uid(), name: i.name + ' (копия)', x: i.x + 30, y: i.y + 30, locked: false, nav: i.nav ? { ...i.nav, links: [] } : undefined }));
  store.commit((p) => ({ ...p, items: [...p.items, ...copies] }));
  store.set({ selection: copies.map((c) => c.id) });
}

export function reorder(ids: string[], dir: 'up' | 'down' | 'top' | 'bottom') {
  store.commit((p) => {
    const set = new Set(ids);
    const items = [...p.items];
    if (dir === 'top' || dir === 'bottom') {
      const sel = items.filter((i) => set.has(i.id));
      const rest = items.filter((i) => !set.has(i.id));
      return { ...p, items: dir === 'top' ? [...rest, ...sel] : [...sel, ...rest] };
    }
    const order = dir === 'up' ? [...items.keys()].reverse() : [...items.keys()];
    for (const idx of order) {
      const j = dir === 'up' ? idx + 1 : idx - 1;
      if (set.has(items[idx].id) && items[j] && !set.has(items[j].id)) [items[idx], items[j]] = [items[j], items[idx]];
    }
    return { ...p, items };
  });
}

export function toggleGroup(floorId: string, groupId: string) {
  store.commit((p) => {
    const fl = p.floors[floorId];
    const hidden = fl.hiddenGroups.includes(groupId) ? fl.hiddenGroups.filter((g) => g !== groupId) : [...fl.hiddenGroups, groupId];
    return { ...p, floors: { ...p.floors, [floorId]: { ...fl, hiddenGroups: hidden } } };
  });
}

/** равные промежутки между объектами вдоль линии от первого до последнего */
export function distribute(ids: string[]) {
  const items = store.state.project.items.filter((i) => ids.includes(i.id));
  if (items.length < 3) return;
  const xs = items.map((i) => i.x), ys = items.map((i) => i.y);
  const horizontal = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  const sorted = [...items].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
  const a = sorted[0], b = sorted[sorted.length - 1];
  const pos = new Map<string, { x: number; y: number }>();
  sorted.forEach((it, k) => {
    const t = k / (sorted.length - 1);
    pos.set(it.id, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  });
  patchItems(ids, (it) => pos.get(it.id) || {});
}

export function align(ids: string[], mode: 'left' | 'right' | 'top' | 'bottom' | 'hcenter' | 'vcenter') {
  const items = store.state.project.items.filter((i) => ids.includes(i.id));
  if (items.length < 2) return;
  const v = {
    left: Math.min(...items.map((i) => i.x)),
    right: Math.max(...items.map((i) => i.x)),
    top: Math.min(...items.map((i) => i.y)),
    bottom: Math.max(...items.map((i) => i.y)),
    hcenter: items.reduce((s, i) => s + i.x, 0) / items.length,
    vcenter: items.reduce((s, i) => s + i.y, 0) / items.length,
  };
  patchItems(ids, mode === 'left' || mode === 'right' || mode === 'hcenter' ? { x: v[mode] } : { y: v[mode] });
}


/* ---------- связи лестниц/переходов ---------- */

export function linkConnectors(a: string, b: string) {
  if (a === b) return;
  store.commit((p) => ({
    ...p,
    items: p.items.map((i) => {
      if (i.id === a && i.nav && !i.nav.links.includes(b)) return { ...i, nav: { ...i.nav, links: [...i.nav.links, b] } };
      if (i.id === b && i.nav && !i.nav.links.includes(a)) return { ...i, nav: { ...i.nav, links: [...i.nav.links, a] } };
      return i;
    }),
  }));
}

export function unlinkConnectors(a: string, b: string) {
  store.commit((p) => ({
    ...p,
    items: p.items.map((i) => {
      if (i.id === a && i.nav) return { ...i, nav: { ...i.nav, links: i.nav.links.filter((l) => l !== b) } };
      if (i.id === b && i.nav) return { ...i, nav: { ...i.nav, links: i.nav.links.filter((l) => l !== a) } };
      return i;
    }),
  }));
}

/* ---------- библиотека файлов ---------- */

export function deleteAssets(ids: string[]) {
  const set = new Set(ids);
  store.commit((p) => {
    const assets = { ...p.assets };
    ids.forEach((id) => delete assets[id]);
    return { ...p, assets, items: p.items.filter((i) => !(i.assetId && set.has(i.assetId))) };
  });
  store.set({ selection: store.state.selection.filter((s) => store.state.project.items.some((i) => i.id === s)) });
}

/** заменить файл с сохранением всех мест, где он использован */
export function replaceAsset(id: string, next: Asset) {
  store.commit((p) => {
    const old = p.assets[id];
    if (!old) return p;
    return {
      ...p,
      assets: { ...p.assets, [id]: { ...next, id, name: old.name } },
      items: p.items.map((i) => (i.assetId === id && !i.frame?.on ? { ...i, h: (i.w * next.height) / next.width } : i)),
    };
  });
}

export const defaultFrame = () => ({ on: true, radius: 0.22, padding: 0.12, fill: '#ffffff', stroke: '#d3d9e2', shadow: true });

export const askConfirm = (c: NonNullable<AppState['confirm']>) => store.set({ confirm: c });

/* ---------- этажи: загрузка своих подложек и конфиг ---------- */

import { parseFloor, prepareUploadedSvg } from '../map/floors';
import type { GroupCfg, Place } from './types';

function patchFloor(id: string, fn: (f: import('./types').FloorState) => import('./types').FloorState) {
  store.commit((p) => (p.floors[id] ? { ...p, floors: { ...p.floors, [id]: fn(p.floors[id]) } } : p));
}

export function addFloor(svgText: string, title: string) {
  const svg = prepareUploadedSvg(svgText);
  const vb = parseFloor('tmp', { svg }).viewBox;
  const p = store.state.project;
  let minX = Infinity, maxB = -Infinity, maxLevel = 0;
  for (const f of Object.values(p.floors)) {
    const v = parseFloor('x', f).viewBox;
    minX = Math.min(minX, v.x + (f.ox ?? 0)); maxB = Math.max(maxB, v.y + v.h + (f.oy ?? 0)); maxLevel = Math.max(maxLevel, f.level ?? 0);
  }
  const id = 'floor-' + uid();
  const fs = { hiddenGroups: [], svg, title, groupCfg: { base: { walk: true } }, level: maxLevel + 1, ox: Number.isFinite(minX) ? minX - vb.x : 0, oy: Number.isFinite(maxB) ? maxB + 80 - vb.y : 0, custom: true };
  store.commit((pr) => ({ ...pr, floors: { ...pr.floors, [id]: fs }, floorOrder: [...(pr.floorOrder ?? []), id] }));
  store.set({ floorId: id });
  return id;
}

export function replaceFloorSvg(id: string, svgText: string) {
  const svg = prepareUploadedSvg(svgText);
  patchFloor(id, (f) => ({ ...f, svg, custom: true, rev: undefined }));
}

export function setFloor(id: string, patch: Partial<import('./types').FloorState>) { patchFloor(id, (f) => ({ ...f, ...patch })); }

export function moveFloor(id: string, dir: -1 | 1) {
  store.commit((p) => {
    const o = [...(p.floorOrder ?? Object.keys(p.floors))]; const i = o.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= o.length) return p;
    [o[i], o[j]] = [o[j], o[i]];
    return { ...p, floorOrder: o };
  });
}

export function deleteFloor(id: string) {
  store.commit((p) => {
    if (Object.keys(p.floors).length <= 1) return p;
    const gone = new Set(p.items.filter((i) => i.floorId === id).map((i) => i.id));
    const floors = { ...p.floors }; delete floors[id];
    const items = p.items.filter((i) => i.floorId !== id).map((i) => (i.nav && i.nav.links.some((l) => gone.has(l)) ? { ...i, nav: { ...i.nav, links: i.nav.links.filter((l) => !gone.has(l)) } } : i));
    const settings = p.settings.here?.floorId === id ? { ...p.settings, here: null } : p.settings;
    return { ...p, floors, items, settings, floorOrder: (p.floorOrder ?? []).filter((f) => f !== id) };
  });
  const st = store.state;
  if (st.floorId === id) store.set({ floorId: (st.project.floorOrder ?? [])[0] ?? 'floor-1', selection: [] });
}

export function setGroupCfg(floorId: string, groupId: string, cfg: GroupCfg) {
  patchFloor(floorId, (f) => ({ ...f, groupCfg: { ...(f.groupCfg ?? {}), [groupId]: { ...(f.groupCfg?.[groupId] ?? {}), ...cfg } } }));
}

export function addPlace(floorId: string, pl: Omit<Place, 'id'>) { patchFloor(floorId, (f) => ({ ...f, places: [...(f.places ?? []), { ...pl, id: 'place-' + uid() }] })); }
export function patchPlace(floorId: string, id: string, patch: Partial<Place>) { patchFloor(floorId, (f) => ({ ...f, places: (f.places ?? []).map((p) => (p.id === id ? { ...p, ...patch } : p)) })); }
export function deletePlace(floorId: string, id: string) { patchFloor(floorId, (f) => ({ ...f, places: (f.places ?? []).filter((p) => p.id !== id) })); }
