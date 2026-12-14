import { useMemo } from 'react';
import type { Category, Project, ScheduleEvent } from './types';
import { phaseOf, toMin, useClock, type Clock, type EventState } from './time';
import { floorTitle, resolveRef, type NavPoint } from '../map/nav';
import { useStore } from './store';

export interface EventView {
  ev: ScheduleEvent;
  st: EventState;
  loc: NavPoint | null;
  where: string;
  cat?: Category;
  /** подпись статуса для бейджа: «Лекция • Идёт сейчас» */
  badge: string;
}

export function whereText(p: Project, ev: ScheduleEvent, loc: NavPoint | null): string {
  if (ev.locationText) return ev.locationText;
  if (!loc) return '';
  const it = loc.itemId ? p.items.find((i) => i.id === loc.itemId) : undefined;
  return it?.zone ? `${floorTitle(loc.floorId)}, ${it.zone}` : floorTitle(loc.floorId);
}

export function buildEvents(p: Project, clock: Clock): EventView[] {
  return p.schedule
    .map((ev): EventView => {
      const loc = resolveRef(p, ev.locationId);
      const cat = p.categories.find((c) => c.id === ev.category);
      const st = ev.status === 'cancelled' ? { phase: 'done' as const, label: 'Отменено', minsLeft: 0 } : phaseOf(ev, clock, p.event, p.settings.soonMinutes);
      const extra = ev.status === 'moved' ? 'Перенос' : st.label;
      return { ev, st, loc, where: whereText(p, ev, loc), cat, badge: [cat?.label, extra].filter(Boolean).join(' • ') };
    })
    .sort((a, b) => toMin(a.ev.start) - toMin(b.ev.start) || toMin(a.ev.end) - toMin(b.ev.end) || a.ev.title.localeCompare(b.ev.title, 'ru'));
}

/** события с учётом текущего времени; пересчитывается при смене проекта и минуты */
export function useEvents(): EventView[] {
  const project = useStore((s) => s.project);
  const clock = useClock();
  const key = Math.floor(clock.minutes) + clock.date;
  return useMemo(() => buildEvents(project, clock), [project.schedule, project.categories, project.items, project.floors, project.event, project.settings.soonMinutes, key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** события, привязанные к точке: основное место или резервная аудитория */
export function eventsAt(events: EventView[], itemOrPlaceId: string) {
  const here = events.filter((e) => (e.ev.locationId === itemOrPlaceId || e.ev.backupLocationId === itemOrPlaceId) && e.ev.status !== 'cancelled');
  return { live: here.find((e) => e.st.phase === 'live'), next: here.find((e) => e.st.phase === 'soon' || e.st.phase === 'later'), all: here };
}

/** точка — резервная аудитория этого события, а не основное место */
export const isBackupFor = (e: EventView, itemOrPlaceId: string) => e.ev.locationId !== itemOrPlaceId && e.ev.backupLocationId === itemOrPlaceId;

export const isActual = (e: EventView) => e.st.phase === 'live' || e.st.phase === 'soon';

export function filterTabs(p: Project): string[] {
  const out: string[] = [];
  for (const c of p.categories) if (c.filter && !out.includes(c.filter)) out.push(c.filter);
  return out;
}
