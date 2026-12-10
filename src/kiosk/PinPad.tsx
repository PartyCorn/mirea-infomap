import { useEffect, useState } from 'react';
import { Icon } from '../ui/Icon';
import { store, useStore } from '../core/store';
import { hashPin } from '../core/defaults';
import { enterEditor } from './secret';

let failures = 0;
let lockedUntil = 0;

/** ввод PIN-кода для входа в редактор из киоска */
export function PinPad() {
  const settings = useStore((s) => s.project.settings);
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, []);
  const lock = Math.max(0, Math.ceil((lockedUntil - now) / 1000));

  const press = (d: string) => { if (!lock && pin.length < 8) { setPin(pin + d); setMsg(''); } };
  const submit = () => {
    if (lock || !pin) return;
    if (hashPin(pin, settings.pinSalt) === settings.pinHash) { failures = 0; enterEditor(); return; }
    failures++;
    setPin('');
    if (failures >= 5) { failures = 0; lockedUntil = Date.now() + 60000; setMsg('Слишком много попыток'); }
    else setMsg('Неверный PIN-код');
  };
  const close = () => store.openModal(null);

  return (
    <div className="modal-back kiosk-modal" onClick={close}>
      <div className="pinpad" role="dialog" aria-modal="true" aria-label="Вход в режим редактора" onClick={(e) => e.stopPropagation()}>
        <h3><Icon name="key" size={26} />Режим редактора</h3>
        <div className={'pin-dots' + (msg ? ' bad' : '')} aria-live="polite">
          {Array.from({ length: Math.max(4, pin.length) }, (_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}
        </div>
        <p className="pin-msg">{lock ? `Повторите через ${lock} с` : msg || 'Введите PIN-код'}</p>
        <div className="pin-grid">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} disabled={!!lock} onClick={() => press(d)}>{d}</button>)}
          <button aria-label="Стереть" disabled={!!lock} onClick={() => setPin(pin.slice(0, -1))}><Icon name="backspace" size={26} /></button>
          <button disabled={!!lock} onClick={() => press('0')}>0</button>
          <button className="ok" aria-label="Войти" disabled={!!lock || !pin} onClick={submit}><Icon name="check" size={28} /></button>
        </div>
        <button className="btn-flat" onClick={close}>Отмена</button>
      </div>
    </div>
  );
}
