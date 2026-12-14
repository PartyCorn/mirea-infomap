import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../ui/Icon';
import { store, useStore } from '../core/store';
import { fold } from '../core/search';
import { partnerView } from '../core/career';
import { viewApi } from '../map/MapCanvas';
import { floorTitle, isPoint, pointFromItem, pointTitle, type NavPoint, type Route } from '../map/nav';
import { focusRoute } from '../map/routing';
import { eventsAt, isBackupFor, useEvents, type EventView } from '../core/schedule';
import { clearRoute, herePoint, quickGo, quickGoIcon, routeFrom, routeTo } from './actions';

/** подвиды туалетов: по тапу раскрываются отдельные кнопки */
const WC_SUBS: Array<[string, string]> = [['wcMan', 'Мужской'], ['wcWoman', 'Женский']];

export function QuickChips() {
  const quick = useStore((s) => s.project.quick);
  const route = useStore((s) => s.nav.route);
  const resetTick = useStore((s) => s.resetTick);
  const [wcOpen, setWcOpen] = useState(false);
  useEffect(() => { setWcOpen(false); }, [resetTick]);
  return (
    <div className="k-quick" role="toolbar" aria-label="Быстрый поиск">
      {quick.map((q) => {
        const on = !!route && fold(route.to.title).includes(fold(q.match));
        const isWc = q.match === 'wc';
        if (!isWc) return <button key={q.id} className={on ? 'on' : ''} onClick={() => quickGo(q)}><Icon name={q.icon} size={20} />{q.label}</button>;
        return (
          <span key={q.id} className="k-quick-set">
            <button className={on ? 'on' : ''} aria-expanded={wcOpen} onClick={() => setWcOpen(!wcOpen)}><Icon name={q.icon} size={20} />{q.label}<Icon name={wcOpen ? 'up' : 'down'} size={14} /></button>
            {wcOpen && (
              <span className="k-quick-subs">
                {WC_SUBS.map(([icon, label]) => <button key={icon} onClick={() => { setWcOpen(false); quickGoIcon(icon, label); }}><Icon name={icon} size={18} />{label}</button>)}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

export function FloorSwitch() {
  const floorId = useStore((s) => s.floorId);
  const order = useStore((s) => s.project.floorOrder) ?? [];
  const floors = useStore((s) => s.project.floors);
  const shown = order.filter((id) => !floors[id]?.hidden);
  const shortOf = (id: string) => floors[id]?.short || (floors[id]?.title ?? id).match(/[−-]?\d+/)?.[0] || id;
  return (
    <div className="k-side">
      <div className="k-floors" role="tablist" aria-label="Этажи">
        <small>ЭТАЖ</small>
        {[...shown].reverse().map((id) => <button key={id} role="tab" aria-selected={id === floorId} className={id === floorId ? 'on' : ''} onClick={() => store.set({ floorId: id })}>{shortOf(id)}</button>)}
        {shown.length > 1 && <button role="tab" aria-selected={floorId === 'all'} className={'all' + (floorId === 'all' ? ' on' : '')} onClick={() => store.set({ floorId: 'all' })}>Все</button>}
      </div>
      <div className="k-zoom">
        <button aria-label="К моему положению" onClick={() => { const h = herePoint(); if (h && store.state.floorId !== 'all') store.set({ floorId: h.floorId }); viewApi.fit(); }}><Icon name="locate" size={22} /></button>
        <button aria-label="Приблизить" onClick={() => viewApi.zoom(1.5)}><Icon name="plus" size={22} /></button>
        <button aria-label="Отдалить" onClick={() => viewApi.zoom(1 / 1.5)}><Icon name="minus" size={22} /></button>
      </div>
    </div>
  );
}

/** карточка выбранной точки на карте */
export function PointCard() {
  const selection = useStore((s) => s.selection);
  const placeSel = useStore((s) => s.placeSel);
  const project = useStore((s) => s.project);
  const events = useEvents();
  const it = selection.length === 1 ? project.items.find((i) => i.id === selection[0]) : undefined;
  const pt: NavPoint | null = it && isPoint(it) ? pointFromItem(it) : placeSel;
  const id = it?.id ?? placeSel?.placeId;
  const info = useMemo(() => (id ? eventsAt(events, id) : null), [events, id]);
  const raw = it ? project.career.partners.find((p) => p.itemId === it.id) : undefined;
  const partner = raw && partnerView(project, raw);
  if (!pt) return null;
  const evt = info?.live ?? info?.next;
  const zone = it?.zone ? `${floorTitle(pt.floorId)}, ${it.zone}` : floorTitle(pt.floorId);
  const close = () => store.set({ selection: [], placeSel: null });
  const code = it?.marker && (it.marker.variant === 'room' || it.marker.variant === 'badge') ? it.marker.label : '';
  return (
    <div className="k-point">
      <div className="k-point-head">
        {code && <span className="k-code">{code}</span>}
        <div><b>{it && code ? it.name : pt.title}</b><small>{zone}</small></div>
        <button className="k-x" aria-label="Закрыть" onClick={close}><Icon name="close" size={20} /></button>
      </div>
      {evt && (
        <div className="k-point-event">
          <span className={evt.st.phase === 'live' ? 'live' : ''}>{evt.st.phase === 'live' ? 'Сейчас' : 'Далее'}</span><em>{evt.ev.start}–{evt.ev.end}</em>
          <p>{evt.cat?.label ? `${evt.cat.label} «${evt.ev.title}»` : evt.ev.title}</p>
          {id && isBackupFor(evt, id) && <small className="k-point-backup">Резервная аудитория для этого мероприятия</small>}
        </div>
      )}
      {partner?.about && !evt && <p className="k-point-about">{partner.about}</p>}
      <div className="k-point-actions">
        <button className="k-btn primary" onClick={() => routeTo(pt)}><Icon name="route" size={20} />Сюда</button>
        <button className="k-btn" onClick={() => routeFrom(pt)}><Icon name="pin" size={20} />Я здесь</button>
      </div>
    </div>
  );
}

const fmtDist = (route: Route, mpu: number) => {
  const m = Math.max(10, Math.round((route.total * mpu) / 10) * 10);
  const min = Math.max(1, Math.round(m / 70));
  return `≈ ${m} м · ${min} мин пешком`;
};

export function RouteCard() {
  const route = useStore((s) => s.nav.route);
  const error = useStore((s) => s.nav.error);
  const floorId = useStore((s) => s.floorId);
  const mpu = useStore((s) => s.project.settings.metersPerUnit);
  if (!route && !error) return null;
  if (error) return <div className="k-route warn"><p>{error}</p><button className="k-btn" onClick={clearRoute}>Сбросить</button></div>;
  const legFloors = route!.legs.map((l) => l.floorId).filter((f, i, a) => i === 0 || a[i - 1] !== f);
  return (
    <div className="k-route">
      <div className="k-route-head"><div><b>Маршрут до «{route!.to.title}»</b><small>{fmtDist(route!, mpu || 0.06)}</small></div><button className="k-x" aria-label="Сбросить маршрут" onClick={clearRoute}><Icon name="close" size={20} /></button></div>
      {legFloors.length > 1 && <div className="k-legs">{legFloors.map((f, i) => <button key={i} className={f === floorId ? 'on' : ''} onClick={() => focusRoute(route!, f)}>{i + 1}. {floorTitle(f)}</button>)}</div>}
      <ol>{route!.steps.slice(1).map((st, i) => <li key={i}>{st}</li>)}</ol>
    </div>
  );
}

export function RouteBar() {
  const from = useStore((s) => s.nav.from);
  const to = useStore((s) => s.nav.to);
  const f = from ?? herePoint();
  const open = (which: 'from' | 'to') => store.openModal({ type: 'picker', which });
  return (
    <div className="k-routebar">
      <button className="k-end from" onClick={() => open('from')}><i /><span><small>Откуда</small><b>{f?.title ?? 'выбрать'}</b></span><Icon name="down" size={18} /></button>
      <button className="k-swap" aria-label="Поменять местами" disabled={!to} onClick={() => store.set({ nav: { ...store.state.nav, from: to, to: f } })}><Icon name="swap" size={20} /></button>
      <button className="k-end to" onClick={() => open('to')}><i /><span><small>Куда</small><b>{to?.title ?? 'выбрать'}</b></span><Icon name="down" size={18} /></button>
    </div>
  );
}

export { pointTitle };
