import { useRef, useState } from 'react';
import { Icon } from './Icon';
import { Keyboard } from './Keyboard';
import { useStore } from '../core/store';

const coarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

interface Props { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean; className?: string }

/** поле поиска; в киоске и на сенсорных экранах показывает экранную клавиатуру */
export function SearchBox({ value, onChange, placeholder, autoFocus, className }: Props) {
  const kiosk = useStore((s) => s.kiosk);
  const virtual = kiosk || coarse();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <label className={'searchbox ' + (className ?? '')}>
        <Icon name="search" size={20} />
        <input ref={ref} value={value} autoFocus={autoFocus} placeholder={placeholder} inputMode={virtual ? 'none' : 'text'}
          onFocus={() => virtual && setOpen(true)} onBlur={() => setOpen(false)} onChange={(e) => onChange(e.target.value)} />
        {value && <button className="searchbox-clear" aria-label="Очистить" onPointerDown={(e) => e.preventDefault()} onClick={() => onChange('')}><Icon name="close" size={18} /></button>}
      </label>
      {virtual && open && (
        <div className="kb-dock">
          <Keyboard onType={(s) => onChange(value + s)} onBackspace={() => onChange(value.slice(0, -1))} onClear={() => onChange('')} onDone={() => { setOpen(false); ref.current?.blur(); }} />
        </div>
      )}
    </>
  );
}
