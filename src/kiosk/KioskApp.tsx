import { useEffect, useState } from 'react';
import { MapCanvas } from '../map/MapCanvas';
import { Icon } from '../ui/Icon';
import { SimBar } from '../ui/SimBar';
import { store, useStore } from '../core/store';
import { Header, TopPills } from './Header';
import { FloorSwitch, PointCard, QuickChips, RouteBar, RouteCard } from './MapOverlays';
import { Panel } from './Panel';
import { Picker, QrModal, RegistrationModal } from './Modals';
import { PinPad } from './PinPad';
import { enterEditor } from './secret';
import { fmtMin, useClock } from '../core/time';

function BottomBar() {
  const links = useStore((s) => s.project.links);
  const reg = useStore((s) => s.project.registration);
  const [open, setOpen] = useState(false);
  return (
    <div className="k-bottom">
      <div className={'k-links' + (open ? ' open' : '')}>
        {links.map((l) => (
          <button key={l.id} onClick={() => store.openModal({ type: 'qr', title: l.label, url: l.url })}>
            <Icon name={l.icon} size={20} /><span className="k-lname"><i>{l.label}</i></span>
          </button>
        ))}
        {links.length > 1 && (
          <button className="k-toggle" aria-label={open ? 'Скрыть названия' : 'Показать названия'} aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon name="down" size={18} />
          </button>
        )}
      </div>
      <button className="k-register" onClick={() => store.openModal({ type: 'registration' })}><Icon name="qr" size={22} />{reg.title}</button>
    </div>
  );
}

function useIdleReset() {
  const idle = useStore((s) => s.project.settings.idleSeconds);
  useEffect(() => {
    if (!idle || idle < 5) return;
    let t = 0;
    const arm = () => { window.clearTimeout(t); t = window.setTimeout(() => store.resetKiosk(), idle * 1000); };
    const evs = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    evs.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    arm();
    return () => { window.clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, arm)); };
  }, [idle]);
}

export function KioskApp() {
  const ui = useStore((s) => s.ui);
  const kiosk = useStore((s) => s.kiosk);
  const hasCard = useStore((s) => s.selection.length > 0 || !!s.placeSel);
  useIdleReset();
  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = 'clamp(13px, calc(6px + 0.78vw), 30px)';
    return () => { root.style.fontSize = ''; };
  }, []);
  const [simOpen, setSimOpen] = useState(false);
  const clock = useClock();
  const m = ui.modal;
  return (
    <div className={'kiosk' + (ui.panelOpen ? '' : ' wide')}>
      <section className="k-stage">
        <MapCanvas />
        <Header />
        <TopPills />
        <QuickChips />
        <FloorSwitch />
        <button className="k-handle" aria-label={ui.panelOpen ? 'Скрыть панель' : 'Показать панель'} onClick={() => store.patchUi({ panelOpen: !ui.panelOpen })}>
          <Icon name={ui.panelOpen ? 'chevR' : 'chevL'} size={24} /><i />
        </button>
        {!kiosk && (
          <div className="k-dock">
            <button onClick={enterEditor}><Icon name="edit" size={18} />Редактор</button>
            <button onClick={() => setSimOpen(!simOpen)}><Icon name="clock" size={18} />{fmtMin(clock.minutes)}{clock.simulated ? ' · симуляция' : ''}</button>
            {simOpen && <div className="k-dock-pop"><SimBar compact /></div>}
          </div>
        )}
        <BottomBar />
        <div className="k-br">{hasCard ? <PointCard /> : <RouteCard />}<RouteBar /></div>
      </section>
      {ui.panelOpen && <Panel />}
      {m?.type === 'registration' && <RegistrationModal />}
      {m?.type === 'qr' && <QrModal title={m.title} url={m.url} />}
      {m?.type === 'picker' && <Picker which={m.which} />}
      {m?.type === 'pin' && <PinPad />}
    </div>
  );
}
