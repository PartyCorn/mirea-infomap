import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { MapCanvas } from '../map/MapCanvas';
import { Icon } from '../ui/Icon';
import { SimBar } from '../ui/SimBar';
import { store, useStore } from '../core/store';
import { Header, TopPills } from './Header';
import { FloorSwitch, PointCard, QuickChips, RouteBar, RouteCard } from './MapOverlays';
import { Panel } from './Panel';
import { Picker, QrModal } from './Modals';
import { PinPad } from './PinPad';
import { enterEditor } from './secret';
import { fmtMin, useClock } from '../core/time';
import { noteIdleReset, noteTap } from '../core/stats';

function BottomBar() {
  const links = useStore((s) => s.project.links);
  return (
    <div className="k-bottom">
      <div className="k-links">
        {links.map((l) => (
          <button key={l.id} aria-label={l.label} onClick={() => store.openModal({ type: 'qr', title: l.label, url: l.url })}>
            <Icon name={l.icon} size={20} />
          </button>
        ))}
      </div>
    </div>
  );
}

function useIdleReset() {
  const idle = useStore((s) => s.project.settings.idleSeconds);
  useEffect(() => {
    if (!idle || idle < 5) return;
    let t = 0;
    const arm = () => { window.clearTimeout(t); t = window.setTimeout(() => { noteIdleReset(); store.resetKiosk(); store.toast('Возвращено в исходное состояние из-за неактивности'); }, idle * 1000); };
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
    if (!kiosk) return;
    const tap = () => noteTap();
    window.addEventListener('pointerdown', tap, { passive: true });
    return () => window.removeEventListener('pointerdown', tap);
  }, [kiosk]);
  useEffect(() => {
    const root = document.documentElement;
    // масштаб от длинной стороны: на вертикальном экране такой же, как на горизонтальном того же физического размера
    root.style.fontSize = 'clamp(13px, calc(6px + max(0.78vw, 0.78vh)), 30px)';
    return () => { root.style.fontSize = ''; };
  }, []);
  const [simOpen, setSimOpen] = useState(false);
  const resetTick = useStore((s) => s.resetTick);
  useEffect(() => { setSimOpen(false); }, [resetTick]);
  const clock = useClock();
  const m = ui.modal;

  const [dockPos, setDockPos] = useState<{ l: number; t: number } | null>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('kioskDock') ?? 'null');
      return v && Number.isFinite(v.l) && Number.isFinite(v.t) ? (v as { l: number; t: number }) : null;
    } catch { return null; }
  });
  const dockRef = useRef<HTMLDivElement>(null);
  const posRef = useRef<{ l: number; t: number } | null>(null);
  const dragRef = useRef<{ px: number; py: number; l: number; t: number; w: number; h: number; moved: boolean } | null>(null);
  const gripDown = (e: RPointerEvent<HTMLButtonElement>) => {
    const dock = dockRef.current;
    if (!dock?.parentElement) return;
    const d = dock.getBoundingClientRect(), s = dock.parentElement.getBoundingClientRect();
    dragRef.current = { px: e.clientX, py: e.clientY, l: d.left - s.left, t: d.top - s.top, w: d.width, h: d.height, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* без захвата — перетаскивание по-прежнему работает */ }
  };
  const gripMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const g = dragRef.current, dock = dockRef.current;
    if (!g || !dock?.parentElement) return;
    const s = dock.parentElement.getBoundingClientRect();
    const p = {
      l: Math.min(Math.max(0, g.l + e.clientX - g.px), Math.max(0, s.width - g.w)),
      t: Math.min(Math.max(0, g.t + e.clientY - g.py), Math.max(0, s.height - g.h)),
    };
    g.moved = true;
    posRef.current = p;
    setDockPos(p);
  };
  const gripUp = () => {
    const g = dragRef.current;
    dragRef.current = null;
    if (g?.moved && posRef.current) { try { localStorage.setItem('kioskDock', JSON.stringify(posRef.current)); } catch { /* приватный режим */ } }
  };

  return (
    <div className={'kiosk' + (ui.panelOpen ? '' : ' wide')}>
      <section className="k-stage">
        <MapCanvas />
        <div className="k-top">
          <Header />
          <TopPills />
        </div>
        <QuickChips />
        <FloorSwitch />
        <button className="k-handle" aria-label={ui.panelOpen ? 'Скрыть панель' : 'Показать панель'} onClick={() => store.patchUi({ panelOpen: !ui.panelOpen })}>
          <Icon name={ui.panelOpen ? 'chevR' : 'chevL'} size={24} /><i />
        </button>
        {!kiosk && (
          <div className="k-dock" ref={dockRef} style={dockPos ? { left: dockPos.l, top: dockPos.t, bottom: 'auto' } : undefined}>
            <button className="k-dock-grip" aria-label="Переместить панель" onPointerDown={gripDown} onPointerMove={gripMove} onPointerUp={gripUp} onPointerCancel={gripUp}><i /></button>
            <button onClick={enterEditor}><Icon name="edit" size={18} />Редактор</button>
            <button onClick={() => setSimOpen(!simOpen)}><Icon name="clock" size={18} />{fmtMin(clock.minutes)}{clock.simulated ? ' · симуляция' : ''}</button>
            {simOpen && <div className="k-dock-pop"><SimBar compact /></div>}
          </div>
        )}
        <div className="k-foot">
          <BottomBar />
          <div className="k-br">{hasCard ? <PointCard /> : <RouteCard />}<RouteBar /></div>
        </div>
      </section>
      {ui.panelOpen && <Panel />}
      {m?.type === 'qr' && <QrModal title={m.title} url={m.url} />}
      {m?.type === 'picker' && <Picker which={m.which} />}
      {m?.type === 'pin' && <PinPad />}
    </div>
  );
}
