import { Icon } from './Icon';
import { store, useStore } from '../core/store';
import { fmtMin, patchSim, refreshClock, setSimTime, toMin, useClock } from '../core/time';

const SPEEDS = [1, 10, 60, 300];
const STEP = 15;

/** симуляция времени: показать «Идёт сейчас» / «Скоро» / «Завершено» в любой момент */
export function SimBar({ compact }: { compact?: boolean }) {
  const sim = useStore((s) => s.sim);
  const ev = useStore((s) => s.project.event);
  const clock = useClock();
  const lo = Math.max(0, toMin(ev.start) - 60), hi = Math.min(1439, toMin(ev.end) + 60);
  const upd = (patch: Parameters<typeof patchSim>[0]) => { patchSim(patch); refreshClock(); };
  const set = (min: number) => { setSimTime(Math.max(lo, Math.min(hi, min))); refreshClock(); };
  const toggle = () => { if (sim.on) upd({ on: false }); else { setSimTime(clock.minutes); refreshClock(); } };
  return (
    <div className={'simbar' + (compact ? ' compact' : '') + (sim.on ? ' on' : '')}>
      <span className="sim-sw">
        <button className={'switch' + (sim.on ? ' on' : '')} role="switch" aria-checked={sim.on} aria-label="Симуляция времени" onClick={toggle}><i /></button>
        <span>Симуляция времени</span>
      </span>
      <b className="sim-time">{fmtMin(clock.minutes)}</b>
      {sim.on ? (
        <>
          <input className="sim-input" type="time" step={60} value={fmtMin(clock.minutes)} aria-label="Время симуляции"
            onChange={(e) => { if (e.target.value) set(toMin(e.target.value)); }} />
          <button className="sim-btn" aria-label={`Минус ${STEP} минут`} onClick={() => set(clock.minutes - STEP)}><Icon name="minus" size={18} /></button>
          <button className="sim-btn" aria-label={`Плюс ${STEP} минут`} onClick={() => set(clock.minutes + STEP)}><Icon name="plus" size={18} /></button>
          <button className="sim-btn" aria-label={sim.paused ? 'Продолжить' : 'Пауза'} onClick={() => upd({ paused: !sim.paused })}><Icon name={sim.paused ? 'play' : 'pause'} size={18} /></button>
          <div className="sim-speeds">{SPEEDS.map((v) => <button key={v} className={sim.speed === v ? 'on' : ''} onClick={() => upd({ speed: v })}>×{v}</button>)}</div>
        </>
      ) : (
        <span className="sim-real">идёт настоящее время</span>
      )}
    </div>
  );
}

export const simActive = () => store.state.sim.on;
