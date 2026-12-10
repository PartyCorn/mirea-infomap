import { useEffect, useRef } from 'react';
import { store, useStore } from '../core/store';
import { planRoute, type NavPoint, type Route } from './nav';
import { viewApi } from './MapCanvas';

function legBounds(route: Route, floorId: string) {
  const all = store.state.floorId === 'all';
  const fl = store.state.project.floors;
  const off = (f: string) => (all ? { x: fl[f]?.ox ?? 0, y: fl[f]?.oy ?? 0 } : { x: 0, y: 0 });
  const pts: { x: number; y: number }[] = [];
  const add = (f: string, x: number, y: number) => { const o = off(f); pts.push({ x: x + o.x, y: y + o.y }); };
  route.legs.filter((l) => all || l.floorId === floorId).forEach((l) => l.points.forEach((p) => add(l.floorId, p.x, p.y)));
  route.transitions.forEach((t) => { if (all || t.fromFloor === floorId) add(t.fromFloor, t.fromX, t.fromY); if (all || t.toFloor === floorId) add(t.toFloor, t.toX, t.toY); });
  if (!pts.length) return null;
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x)), y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function focusRoute(route: Route, floorId: string) {
  if (store.state.floorId !== 'all') store.set({ floorId });
  setTimeout(() => { const b = legBounds(route, floorId); if (b) viewApi.fitRect(b.x, b.y, b.w, b.h, 0); }, 80);
}

/** пересчёт маршрута при смене точек или карты; подключается один раз в корне приложения */
export function useRoutePlanner() {
  const from = useStore((s) => s.nav.from);
  const to = useStore((s) => s.nav.to);
  const items = useStore((s) => s.project.items);
  const floors = useStore((s) => s.project.floors);
  const lastKey = useRef('');

  useEffect(() => {
    const patch = (p: Partial<typeof store.state.nav>) => store.set({ nav: { ...store.state.nav, ...p } });
    if (!from || !to) {
      if (store.state.nav.route || store.state.nav.error) patch({ route: null, error: null });
      lastKey.current = '';
      return;
    }
    const t = window.setTimeout(() => {
      const cur = store.state.nav;
      if (!cur.from || !cur.to) return;
      let res: Route | { error: string };
      try { res = planRoute(store.state.project, cur.from, cur.to); } catch (e) { res = { error: 'Ошибка построения маршрута: ' + (e as Error).message }; }
      const key = pointKey(cur.from) + '>' + pointKey(cur.to);
      const fresh = key !== lastKey.current;
      lastKey.current = key;
      if ('error' in res) patch({ route: null, error: res.error });
      else {
        patch({ route: res, error: null });
        if (fresh) focusRoute(res, res.legs[0]?.floorId ?? res.from.floorId);
      }
    }, 100);
    return () => window.clearTimeout(t);
  }, [from, to, items, floors]);
}

const pointKey = (p: NavPoint) => p.itemId ?? p.placeId ?? `${p.floorId}:${Math.round(p.x)},${Math.round(p.y)}`;
