import { useSyncExternalStore } from 'react';
import type { EventInfo, ScheduleEvent } from './types';
import { store } from './store';

export const toMin = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  return m ? Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]) : 0;
};
export const fmtMin = (min: number) => {
  const t = Math.max(0, Math.min(1439, Math.floor(min)));
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
};
export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface SimState { on: boolean; paused: boolean; speed: number; anchorReal: number; anchorMin: number }
export const defaultSim = (): SimState => ({ on: false, paused: false, speed: 1, anchorReal: Date.now(), anchorMin: 12 * 60 + 15 });

export interface Clock { minutes: number; date: string; simulated: boolean }

/** текущее время приложения: реальное или симулированное */
export function readClock(): Clock {
  const { sim, project } = store.state;
  if (sim.on) {
    const adv = sim.paused ? 0 : ((Date.now() - sim.anchorReal) / 60000) * sim.speed;
    return { minutes: Math.min(1439.99, sim.anchorMin + adv), date: project.event.date, simulated: true };
  }
  const n = new Date();
  return { minutes: n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60, date: isoDate(n), simulated: false };
}

export function setSimTime(min: number) {
  const { sim } = store.state;
  store.set({ sim: { ...sim, on: true, anchorMin: Math.max(0, Math.min(1439, min)), anchorReal: Date.now() } });
}
export function patchSim(patch: Partial<SimState>) {
  const cur = readClock();
  const { sim } = store.state;
  store.set({ sim: { ...sim, anchorMin: sim.on ? cur.minutes : sim.anchorMin, anchorReal: Date.now(), ...patch } });
}

/* ---- общий тикер: один таймер на всё приложение ---- */
let snapshot: Clock = { minutes: 0, date: '', simulated: false };
let snapKey = '';
const listeners = new Set<() => void>();
let timer = 0;
const tick = () => {
  const c = readClock();
  const key = c.date + '|' + Math.floor(c.minutes * 2) + c.simulated;
  if (key !== snapKey) { snapKey = key; snapshot = c; listeners.forEach((l) => l()); }
};
function subscribe(l: () => void) {
  listeners.add(l);
  if (!timer) timer = window.setInterval(tick, 500);
  tick();
  return () => { listeners.delete(l); if (!listeners.size) { window.clearInterval(timer); timer = 0; } };
}
/** подписка на часы: перерисовка не чаще двух раз в секунду и только при смене значения */
export const useClock = (): Clock => useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
/** принудительно пересчитать часы (после смены симуляции) */
export const refreshClock = () => { snapKey = ''; tick(); };

/* ---- статус события ---- */
export type Phase = 'live' | 'soon' | 'later' | 'done';
export interface EventState { phase: Phase; label: string; minsLeft: number }

export function phaseOf(ev: Pick<ScheduleEvent, 'start' | 'end'>, clock: Clock, info: EventInfo, soonMinutes: number): EventState {
  const s = toMin(ev.start), e = Math.max(toMin(ev.end), s + 1);
  if (info.date && clock.date !== info.date) {
    return clock.date < info.date ? { phase: 'later', label: 'Позже', minsLeft: 9999 } : { phase: 'done', label: 'Завершено', minsLeft: 0 };
  }
  const now = clock.minutes;
  if (now >= e) return { phase: 'done', label: 'Завершено', minsLeft: 0 };
  if (now >= s) return { phase: 'live', label: 'Идёт сейчас', minsLeft: Math.ceil(e - now) };
  const left = Math.ceil(s - now);
  if (left <= soonMinutes) return { phase: 'soon', label: `Через ${left} мин`, minsLeft: left };
  return { phase: 'later', label: 'Позже', minsLeft: left };
}
