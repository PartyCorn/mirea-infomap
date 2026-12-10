import { Icon } from './Icon';
import { store, useStore } from '../core/store';
import { fmtMin, patchSim, refreshClock, setSimTime, toMin, useClock } from '../core/time';

const SPEEDS = [1, 10, 60, 300];

/** симуляция времени: позволяет показать «Идёт сейчас» / «Скоро» / «Завершено» в любой момент */
export function SimBar({ compact }: { compact?: boolean }) {
  const sim = useStore((s) => s.sim);
  const ev = useStore((s) => s.project.event);
  const clock = useClock();
  const lo = Math.max(0, toMin(ev.start) - 60), hi = Math.min(1439, toMin(ev.end) + 60);
  const upd = (patch: Parameters<typeof patchSim>[0]) => { patchSim(patch); refreshClock(); };
  return (
    <div className={'simbar' + (compact ? ' compact' : '') + (sim.on ? ' on' : '')}>
      <button className={'sim-toggle' + (sim.on ? ' on' : '')} onClick={() => { if (sim.on) upd({ on: false }); else { setSimTime(clock.minutes); refreshClock(); } }} title="Симуляция времени">
        <Icon name="clock" size={20} /><span>{sim.on ? 'Симуляция' : 'Реальное время'}</span>
      </button>
      <b className="sim-time">{fmtMin(clock.minutes)}</b>
      {sim.on && (
        <>
          <input type="range" min={lo} max={hi} step={1} value={Math.min(hi, Math.max(lo, Math.floor(clock.minutes)))} aria-label="Время" onChange={(e) => { setSimTime(+e.target.value); refreshClock(); }} />
          <button className="sim-btn" aria-label={sim.paused ? 'Продолжить' : 'Пауза'} onClick={() => upd({ paused: !sim.paused })}><Icon name={sim.paused ? 'play' : 'pause'} size={18} /></button>
          <div className="sim-speeds">{SPEEDS.map((v) => <button key={v} className={sim.speed === v ? 'on' : ''} onClick={() => upd({ speed: v })}>×{v}</button>)}</div>
        </>
      )}
    </div>
  );
}

export const simActive = () => store.state.sim.on;
