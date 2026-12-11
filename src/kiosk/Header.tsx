import { Icon } from '../ui/Icon';
import { fmtMin, useClock } from '../core/time';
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

export function Header() {
  const ev = useStore((s) => s.project.event);
  return (
    <header className="k-header">
      <button className="k-logo" aria-label="Логотип" onClick={() => secretTap('logo')}><Logo /></button>
      <div className="k-title">
        <h1>{ev.title}</h1>
        <p>{ev.subtitle}</p>
      </div>
    </header>
  );
}

export function TopPills() {
  const clock = useClock();
  const events = useEvents();
  const moved = events.filter((e) => e.ev.status === 'moved' && e.st.phase !== 'done');
  const label = moved.length === 1 ? `Перенос → ${moved[0].loc ? pointTitle(store.state.project.items.find((i) => i.id === moved[0].ev.locationId) ?? { name: moved[0].loc.title, type: 'text' } as never) : moved[0].where}` : `Переносы: ${moved.length}`;
  const open = () => {
    if (moved.length === 1) openEvent(moved[0].ev.id);
    else store.patchUi({ tab: 'program', filter: '@moved', eventId: null, program: null, panelOpen: true, query: '' });
  };
  return (
    <div className="k-pills">
      {moved.length > 0 && <button className="k-pill warn" onClick={open}><Icon name="megaphone" size={18} />{label}</button>}
      <button className="k-pill clock" onClick={() => secretTap('clock')} aria-label="Время"><i className={'dot' + (clock.simulated ? ' sim' : '')} />{fmtMin(clock.minutes)}</button>
    </div>
  );
}
