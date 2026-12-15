import { store } from './store';

/** очень простая аналитика киоска: счётчики и списки только текущего запуска приложения, ничего не сохраняется */
export interface KioskStat { uses: number; taps: number; routes: number; views: number; qr: number; }
export interface KioskLog { routes: string[]; views: string[]; qr: string[]; }

const stat: KioskStat = { uses: 0, taps: 0, routes: 0, views: 0, qr: 0 };
const log: KioskLog = { routes: [], views: [], qr: [] };
const startedAt = Date.now();
/** было ли взаимодействие с момента последнего сброса из-за неактивности */
let active = false;

const kioskOnly = () => store.state.kiosk;

export function noteTap(): void {
  if (!kioskOnly()) return;
  stat.taps++;
  active = true;
}

export function noteRoute(title: string): void {
  if (!kioskOnly()) return;
  stat.routes++;
  log.routes.push(title || '—');
  active = true;
}

export function noteCard(title: string): void {
  if (!kioskOnly()) return;
  stat.views++;
  log.views.push(title || '—');
  active = true;
}

/** QR засчитывается при открытии попапа и при смене ссылки в нём */
export function noteQr(title: string): void {
  if (!kioskOnly()) return;
  stat.qr++;
  log.qr.push(title || '—');
  active = true;
}

/** сброс из-за неактивности: если с прошлого раза было взаимодействие — это одно использование */
export function noteIdleReset(): void {
  if (!kioskOnly() || !active) return;
  stat.uses++;
  active = false;
}

/** переход в редактор из киоска — тоже использование */
export function noteEditorEnter(): void {
  if (!kioskOnly()) return;
  stat.uses++;
  active = false;
}

export function getStats(): KioskStat & { startedAt: number; log: KioskLog } {
  return { ...stat, startedAt, log: { routes: [...log.routes], views: [...log.views], qr: [...log.qr] } };
}

/** топ-N строк списка: [`название`, сколько раз], по убыванию частоты */
export function topOf(list: string[], n = 5): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const t of list) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
}
