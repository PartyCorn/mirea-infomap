import { Icon } from '../ui/Icon';
import { fmtMin, useClock } from '../core/time';
import type { EventInfo } from '../core/types';
import { store, useStore } from '../core/store';
import { useEvents } from '../core/schedule';
import { pointTitle } from '../map/nav';
import { openEvent } from './actions';
import { secretTap } from './secret';
import mireaLogo from '../assets/mirea-logo.png';

export function Logo({ size = 44 }: { size?: number }) {
  const logoId = useStore((s) => s.project.event.logoAssetId);
  const asset = useStore((s) => (logoId ? s.project.assets[logoId] : undefined));
  const src = asset?.data ?? mireaLogo;
  return <img src={src} width={size} height={size} alt="" draggable={false} style={{ objectFit: 'contain', borderRadius: size * 0.22 }} />;
}

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** подзаголовок шапки: «Кампус в78 • 15 ноября • 11:00–15:00» — пустые части пропускаются */
function subtitleOf(e: EventInfo): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.date);
  const time = e.start && e.end ? `${e.start}–${e.end}` : e.start || e.end;
  return [e.campus?.trim(), d ? `${+d[3]} ${MONTHS[+d[2] - 1] ?? ''}`.trim() : '', time].filter(Boolean).join(' • ');
}

export function Header() {
  const ev = useStore((s) => s.project.event);
  const sub = subtitleOf(ev);
  return (
    <header className="k-header">
      <button className="k-logo" aria-label="Логотип" onClick={() => secretTap('logo')}><Logo /></button>
      <div className="k-title">
        <h1>{ev.title}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </header>
  );
}

export function TopPills() {
  const clock = useClock();
  const events = useEvents();
  const printUrl = useStore((s) => s.project.event.printMapUrl?.trim() ?? '');
  const moved = events.filter((e) => e.ev.status === 'moved' && e.st.phase !== 'done');
  const label = moved.length === 1 ? `Перенос → ${moved[0].loc ? pointTitle(store.state.project.items.find((i) => i.id === moved[0].ev.locationId) ?? { name: moved[0].loc.title, type: 'text' } as never) : moved[0].where}` : `Переносы: ${moved.length}`;
  const open = () => {
    if (moved.length === 1) openEvent(moved[0].ev.id);
    else store.patchUi({ tab: 'program', filter: '@moved', eventId: null, program: null, panelOpen: true, query: '' });
  };
  return (
    <div className="k-pills">
      {moved.length > 0 && <button className="k-pill warn" onClick={open}><Icon name="megaphone" size={18} />{label}</button>}
      {printUrl && <button className="k-pill qr" onClick={() => store.openModal({ type: 'qr', title: 'Карта на телефон', url: printUrl })}><Icon name="smartphone" size={18} /><span>Карта на телефон</span></button>}
      <button className="k-pill clock" onClick={() => secretTap('clock')} aria-label="Время"><i className={'dot' + (clock.simulated ? ' sim' : '')} />{fmtMin(clock.minutes)}</button>
    </div>
  );
}
