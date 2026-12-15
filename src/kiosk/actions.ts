import { store } from '../core/store';
import { noteCard, noteRoute } from '../core/stats';
import { floorTitle, matchPoints, nearestRoute, pointFromItem, resolveRef, type NavPoint } from '../map/nav';
import { viewApi } from '../map/MapCanvas';
import { focusRoute } from '../map/routing';
import type { Partner, QuickChip } from '../core/types';

/** точка «Вы здесь» этого экрана */
export function herePoint(): NavPoint | null {
  const h = store.state.project.settings.here;
  return h ? { floorId: h.floorId, x: h.x, y: h.y, title: h.title || 'Вы здесь' } : null;
}

/** показать точку на карте: переключить этаж, выделить метку и приблизить */
export function showPoint(pt: NavPoint) {
  const { floorId } = store.state;
  if (floorId !== pt.floorId && floorId !== 'all') store.set({ floorId: pt.floorId });
  window.setTimeout(() => {
    if (pt.itemId) store.set({ selection: [pt.itemId], placeSel: null });
    else store.set({ placeSel: pt, selection: [] });
    const o = store.state.floorId === 'all' ? store.state.project.floors[pt.floorId] : undefined;
    viewApi.fitRect(pt.x + (o?.ox ?? 0) - 200, pt.y + (o?.oy ?? 0) - 130, 400, 260, 0);
  }, 60);
}

export function routeTo(pt: NavPoint) {
  const nav = store.state.nav;
  store.set({ nav: { ...nav, open: true, to: pt, from: nav.from ?? herePoint() }, selection: [], placeSel: null });
  noteRoute(pt.title);
}

export function routeFrom(pt: NavPoint) {
  store.set({ nav: { ...store.state.nav, open: true, from: pt }, selection: [], placeSel: null });
}

export function clearRoute() {
  store.set({ nav: { ...store.state.nav, from: null, to: null, route: null, error: null }, selection: [], placeSel: null });
}

export function openEvent(id: string) {
  const p = store.state.project;
  const ev = p.schedule.find((e) => e.id === id);
  store.patchUi({ eventId: id, partnerId: null, panelOpen: true, tab: 'program' });
  noteCard(ev?.title ?? '');
  const loc = ev ? resolveRef(p, ev.locationId) : null;
  if (loc) showPoint(loc);
}

export function routeToEvent(id: string) {
  const p = store.state.project;
  const ev = p.schedule.find((e) => e.id === id);
  const loc = ev ? resolveRef(p, ev.locationId) : null;
  if (loc) routeTo(loc);
}

export function openPartner(pt: Partner) {
  store.patchUi({ partnerId: pt.id, eventId: null, panelOpen: true, tab: 'career' });
  noteCard(pt.name);
  const loc = pt.itemId ? resolveRef(store.state.project, pt.itemId) : null;
  if (loc) showPoint(loc);
}

/** быстрая кнопка («Туалет», «Вход»…): маршрут до ближайшей подходящей точки */
export function quickGo(chip: QuickChip): boolean {
  return goNearby(matchPoints(store.state.project, chip.match), chip.label);
}

/** подвид туалета по иконке метки: мужской / женский / унисекс */
export function quickGoIcon(icon: string, label: string): boolean {
  const p = store.state.project;
  let targets = p.items.filter((i) => !i.hidden && !i.nav && i.marker?.icon === icon).map(pointFromItem);
  if (!targets.length) targets = matchPoints(p, 'wc');
  return goNearby(targets, label);
}

function goNearby(targets: NavPoint[], label: string): boolean {
  const p = store.state.project;
  const from = store.state.nav.from ?? herePoint();
  if (!from) return false;
  const best = nearestRoute(p, from, targets);
  if (!best) { store.toast(`«${label}» поблизости не найдено`); return false; }
  store.set({ nav: { ...store.state.nav, open: true, from, to: best.to, route: best, error: null }, selection: [], placeSel: null });
  focusRoute(best, best.legs[0]?.floorId ?? best.from.floorId);
  noteRoute(best.to.title);
  return true;
}

export function showRooms(ids: string[]) {
  const p = store.state.project;
  const pts = ids.map((id) => resolveRef(p, id)).filter(Boolean) as NavPoint[];
  store.patchUi({ highlight: ids });
  if (!pts.length) return;
  const f = pts[0].floorId;
  if (store.state.floorId !== f && store.state.floorId !== 'all') store.set({ floorId: f });
  window.setTimeout(() => {
    const same = pts.filter((q) => q.floorId === f);
    const x0 = Math.min(...same.map((q) => q.x)), x1 = Math.max(...same.map((q) => q.x)), y0 = Math.min(...same.map((q) => q.y)), y1 = Math.max(...same.map((q) => q.y));
    viewApi.fitRect(x0 - 80, y0 - 80, x1 - x0 + 160, y1 - y0 + 160, 0);
  }, 60);
}

export const floorLabel = (id: string) => floorTitle(id);
