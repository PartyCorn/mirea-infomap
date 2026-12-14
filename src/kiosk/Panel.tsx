import { useMemo } from 'react';
import { Icon } from '../ui/Icon';
import { SearchBox } from '../ui/SearchBox';
import { store, useStore, type PanelTab } from '../core/store';
import { filterTabs, isActual, useEvents, type EventView } from '../core/schedule';
import { fold } from '../core/search';
import { floorTitle, pointTitle, resolveRef } from '../map/nav';
import { openEvent, openPartner, routeToEvent, showPoint, routeTo } from './actions';
import { partnerView, partnerViews } from '../core/career';
import type { Partner } from '../core/types';

const TABS: Array<{ id: PanelTab; label: string; icon: string }> = [
  { id: 'program', label: 'Программа', icon: 'calendar' },
  { id: 'directions', label: 'Направления', icon: 'grad' },
  { id: 'career', label: 'Карьера', icon: 'case' },
];

export function Panel() {
  const ui = useStore((s) => s.ui);
  return (
    <aside className="k-panel">
      <SearchBox value={ui.query} onChange={(v) => store.patchUi({ query: v })} placeholder="Поиск лекции, программы или стенда..." />
      <div className="k-panel-body">
        {ui.query.trim() ? <SearchResults q={ui.query.trim()} /> : ui.tab === 'program' ? <ProgramTab /> : ui.tab === 'directions' ? <DirectionsTab /> : <CareerTab />}
        {!ui.query.trim() && ui.tab === 'program' && ui.eventId && <EventSheet id={ui.eventId} />}
        {!ui.query.trim() && ui.tab === 'career' && ui.partnerId && <PartnerSheet id={ui.partnerId} />}
      </div>
      <nav className="k-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={ui.tab === t.id && !ui.query} className={ui.tab === t.id && !ui.query ? 'on' : ''} onClick={() => store.patchUi({ tab: t.id, query: '' })}><Icon name={t.icon} size={22} />{t.label}</button>
        ))}
      </nav>
    </aside>
  );
}

/* ---------- Программа ---------- */

const badgeKind = (e: EventView) => (e.ev.status === 'moved' ? 'moved' : e.ev.status === 'cancelled' ? 'done' : e.st.phase);
const placeCode = (e: EventView) => {
  const it = store.state.project.items.find((i) => i.id === e.ev.locationId);
  return it ? pointTitle(it) : e.loc?.title ?? '';
};
/** подпись резервной аудитории: имя метки или название места подложки */
const backupTitle = (e: EventView) => {
  const id = e.ev.backupLocationId;
  if (!id) return '';
  const p = store.state.project;
  const it = p.items.find((i) => i.id === id);
  return it ? pointTitle(it) : resolveRef(p, id)?.title ?? '';
};

function EventRow({ e, selected }: { e: EventView; selected: boolean }) {
  return (
    <button className={'k-ev ' + badgeKind(e) + (selected ? ' sel' : '')} onClick={() => openEvent(e.ev.id)}>
      <div className="k-ev-top">
        <span className="k-ev-time">{e.ev.start}–{e.ev.end}</span>
        <span className={'k-badge ' + badgeKind(e)}>{e.badge}</span>
      </div>
      <h3>{e.cat && e.cat.id !== 'presentation' && e.cat.id !== 'masterclass' && e.ev.title[0] !== '«' ? `«${e.ev.title}»` : e.ev.title}</h3>
      <p>{e.ev.status === 'moved' ? '→ ' : ''}{[placeCode(e), e.where].filter(Boolean).join(' · ') || 'место не указано'}{e.ev.status === 'moved' && e.ev.movedFrom ? ` (было ${e.ev.movedFrom})` : ''}{backupTitle(e) ? ` · резерв: ${backupTitle(e)}` : ''}</p>
    </button>
  );
}

function ProgramTab() {
  const ui = useStore((s) => s.ui);
  const categories = useStore((s) => s.project.categories);
  const tabs = useMemo(() => filterTabs({ categories } as never), [categories]);
  const events = useEvents();
  const list = useMemo(() => events.filter((e) => {
    if (ui.filter === '@moved') return e.ev.status === 'moved';
    if (ui.filter && e.cat?.filter !== ui.filter) return false;
    if (ui.program && !(e.ev.programs ?? []).includes(ui.program)) return false;
    return true;
  }), [events, ui.filter, ui.program]);
  const now = list.filter(isActual), later = list.filter((e) => e.st.phase === 'later'), done = list.filter((e) => e.st.phase === 'done');
  const section = (title: string, rows: EventView[], live?: boolean) => rows.length > 0 && (
    <section key={title}>
      <h4 className={live ? 'live' : ''}>{live && <i />}{title}</h4>
      {rows.map((e) => <EventRow key={e.ev.id} e={e} selected={ui.eventId === e.ev.id} />)}
    </section>
  );
  return (
    <div className="k-tab">
      <h2>Деловая программа</h2>
      <div className="k-chips">
        <button className={!ui.filter ? 'on' : ''} onClick={() => store.patchUi({ filter: '', eventId: null })}>Все</button>
        {tabs.map((t) => <button key={t} className={ui.filter === t ? 'on' : ''} onClick={() => store.patchUi({ filter: t, eventId: null })}>{t}</button>)}
      </div>
      {(ui.program || ui.filter === '@moved') && (
        <div className="k-banner">{ui.program ? `Программа: ${ui.program}` : 'Только переносы'}<button aria-label="Сбросить фильтр" onClick={() => store.patchUi({ program: null, filter: ui.filter === '@moved' ? '' : ui.filter })}><Icon name="close" size={18} /></button></div>
      )}
      <div className="k-scroll">
        {section('Актуально сейчас', now, true)}
        {section('Позже', later)}
        {section('Завершено', done)}
        {!list.length && <p className="k-empty">{ui.program ? 'Для этой программы пока нет мероприятий' : 'Мероприятий нет'}</p>}
      </div>
    </div>
  );
}

function EventSheet({ id }: { id: string }) {
  const events = useEvents();
  const e = events.find((x) => x.ev.id === id);
  if (!e) return null;
  const close = () => store.patchUi({ eventId: null });
  return (
    <div className="k-sheet">
      <button className="k-back" onClick={close}><Icon name="chevL" size={22} />К программе</button>
      <span className={'k-badge ' + badgeKind(e)}>{e.badge}</span>
      <h2>{e.ev.title}</h2>
      <dl>
        <div><dt>Время</dt><dd>{e.ev.start}–{e.ev.end}</dd></div>
        <div><dt>Место</dt><dd>{placeCode(e) ? `${placeCode(e)}, ` : ''}{e.where}{e.ev.status === 'moved' && e.ev.movedFrom ? ` (перенесено из ${e.ev.movedFrom})` : ''}</dd></div>
        {backupTitle(e) && <div><dt>Резерв</dt><dd>{backupTitle(e)}</dd></div>}
        {e.ev.speaker && <div><dt>Спикер</dt><dd>{e.ev.speaker}</dd></div>}
      </dl>
      {e.ev.description && <p className="k-desc">{e.ev.description}</p>}
      {!!e.ev.programs?.length && <div className="k-chips static">{e.ev.programs.map((p) => <span key={p}>{p}</span>)}</div>}
      <div className="k-sheet-actions">
        {e.loc && <button className="k-btn primary big" onClick={() => routeToEvent(e.ev.id)}><Icon name="route" size={22} />Построить маршрут</button>}
        {e.loc && <button className="k-btn big" onClick={() => showPoint(e.loc!)}><Icon name="pin" size={22} />На карте</button>}
      </div>
    </div>
  );
}

/* ---------- Направления ---------- */

function DirectionsTab() {
  const dir = useStore((s) => s.project.directions);
  const pick = (name: string) => store.patchUi({ tab: 'program', program: name, filter: '', eventId: null, query: '' });
  return (
    <div className="k-tab">
      <div className="k-scroll">
        <h2>Образовательные программы</h2>
        {dir.groups.map((g) => (
          <section key={g.id} className="k-group">
            {g.title.trim() ? <div className="k-group-head"><h4>{g.title}</h4></div> : null}
            <div className="k-programs">{g.programs.map((p) => <button key={p} onClick={() => pick(p)}>{p}</button>)}</div>
          </section>
        ))}
        {dir.institutes.length > 0 && <h2 className="gap">Учебные подразделения</h2>}
        <ul className="k-inst-list">
          {dir.institutes.map((i) => (
            <li key={i.id}>
              <span className="k-abbr" style={{ background: i.color }}>{i.abbr}</span>
              <b>{i.title}</b>
              {i.url && <button aria-label={`QR: ${i.title}`} onClick={() => store.openModal({ type: 'qr', title: i.title, url: i.url! })}><Icon name="qr" size={20} /></button>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------- Карьера ---------- */

function Logo({ p, size = 48 }: { p: Partner; size?: number }) {
  const asset = useStore((s) => (p.assetId ? s.project.assets[p.assetId] : undefined));
  if (asset) return <img className="k-plogo" src={asset.data} alt={p.name} width={size} height={size} draggable={false} />;
  const words = p.name.trim().split(/\s+/).filter(Boolean);
  const mono = words.slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  return <span className="k-plogo text" style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }} aria-hidden="true">{mono}</span>;
}

function CareerTab() {
  const project = useStore((s) => s.project);
  const partners = partnerViews(project);
  const floorTitleOf = (p: Partner) => p.zone;
  return (
    <div className="k-tab">
      <div className="k-scroll">
        <h2>Карьерные перспективы в ИТ</h2>
        <div className="k-chips static">{project.career.professions.map((p) => <span key={p}>{p}</span>)}</div>
        <h2 className="gap">Стенды партнёров</h2>
        <div className="k-partners">
          {partners.map((p) => (
            <button key={p.id} onClick={() => openPartner(p)}><Logo p={p} /><span><b>{p.name}</b><small>{floorTitleOf(p)}</small></span></button>
          ))}
        </div>
      </div>
    </div>
  );
}

function PartnerSheet({ id }: { id: string }) {
  const project = useStore((s) => s.project);
  const events = useEvents();
  const raw = project.career.partners.find((x) => x.id === id);
  const p = raw && partnerView(project, raw);
  if (!p) return null;
  const mine = events.filter((e) => e.ev.partnerId === p.id || (p.itemId && e.ev.locationId === p.itemId));
  const loc = p.itemId ? project.items.find((i) => i.id === p.itemId) : undefined;
  return (
    <div className="k-sheet">
      <button className="k-back" onClick={() => store.patchUi({ partnerId: null })}><Icon name="chevL" size={22} />К партнёрам</button>
      <div className="k-partner-head"><Logo p={p} size={72} /><div><h2>{p.name}</h2><small>{p.zone}</small></div></div>
      {p.about && <p className="k-desc">{p.about}</p>}
      {mine.length > 0 && <><h4 className="k-sub">Активности</h4>{mine.map((e) => <EventRow key={e.ev.id} e={e} selected={false} />)}</>}
      {loc && <div className="k-sheet-actions"><button className="k-btn primary big" onClick={() => routeTo({ floorId: loc.floorId, x: loc.x, y: loc.y, title: p.name, itemId: loc.id })}><Icon name="route" size={22} />Построить маршрут</button></div>}
    </div>
  );
}

/* ---------- Поиск ---------- */

function SearchResults({ q }: { q: string }) {
  const project = useStore((s) => s.project);
  const events = useEvents();
  const n = fold(q);
  const evs = events.filter((e) => [e.ev.title, e.ev.speaker, e.where, backupTitle(e), e.cat?.label, ...(e.ev.programs ?? [])].some((s) => !!s && fold(s).includes(n)));
  const progs = project.directions.groups.flatMap((g) => g.programs).filter((p) => fold(p).includes(n));
  const partners = partnerViews(project).filter((p) => fold(p.name).includes(n));
  const rooms = project.items.filter((i) => !i.hidden && i.marker && ['room', 'badge', 'pill'].includes(i.marker.variant) && (fold(pointTitle(i)).includes(n) || fold(i.name).includes(n)) && !project.career.partners.some((p) => p.itemId === i.id));
  const nothing = !evs.length && !progs.length && !partners.length && !rooms.length;
  return (
    <div className="k-tab"><div className="k-scroll">
      {evs.length > 0 && <section><h4>Мероприятия</h4>{evs.slice(0, 12).map((e) => <EventRow key={e.ev.id} e={e} selected={false} />)}</section>}
      {progs.length > 0 && <section><h4>Программы</h4><div className="k-programs">{progs.map((p) => <button key={p} onClick={() => store.patchUi({ tab: 'program', program: p, filter: '', eventId: null, query: '' })}>{p}</button>)}</div></section>}
      {rooms.length > 0 && <section><h4>Аудитории и места на карте</h4>{rooms.slice(0, 12).map((i) => <button key={i.id} className="k-place" onClick={() => { store.patchUi({ query: '' }); showPoint({ floorId: i.floorId, x: i.x, y: i.y, title: pointTitle(i), itemId: i.id }); }}><Icon name="pin" size={20} /><b>{i.name}</b><small>{i.zone ?? floorTitle(i.floorId)}</small></button>)}</section>}
      {partners.length > 0 && <section><h4>Стенды</h4><div className="k-partners">{partners.map((p) => <button key={p.id} onClick={() => { store.patchUi({ query: '' }); openPartner(p); }}><Logo p={p} /><span><b>{p.name}</b><small>{p.zone}</small></span></button>)}</div></section>}
      {nothing && <p className="k-empty">Ничего не найдено. Попробуйте другое слово.</p>}
    </div></div>
  );
}
