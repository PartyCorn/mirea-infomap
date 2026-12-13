import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';

/** текстовое поле: значение фиксируется при уходе фокуса или Enter (без записи в историю на каждую букву) */
export function Text({ label, ariaLabel, value, onCommit, placeholder, wide }: { label?: string; ariaLabel?: string; value: string; onCommit: (v: string) => void; placeholder?: string; wide?: boolean }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const done = () => { if (v !== value) onCommit(v); };
  return (
    <label className={'f' + (wide ? ' wide' : '')}>
      {label && <span>{label}</span>}
      <input value={v} aria-label={ariaLabel} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </label>
  );
}

export function Area({ label, value, onCommit, rows = 3 }: { label?: string; value: string; onCommit: (v: string) => void; rows?: number }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const box = useRef<HTMLTextAreaElement>(null);
  /** высота под содержимое, но не меньше rows строк */
  const grow = () => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(rows * 22 + 16, el.scrollHeight)}px`;
  };
  useEffect(grow, [v, rows]);
  return (
    <label className="f wide">
      {label && <span>{label}</span>}
      <textarea ref={box} rows={rows} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)} />
    </label>
  );
}

export function Num({ label, value, onCommit, min, max, step }: { label: string; value: number; onCommit: (v: number) => void; min?: number; max?: number; step?: number }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const done = () => {
    let n = parseFloat(v.replace(',', '.'));
    if (!Number.isFinite(n)) { setV(String(value)); return; }
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    if (n !== value) onCommit(n); else setV(String(value));
  };
  return (
    <label className="f"><span>{label}</span><input inputMode="decimal" step={step} value={v} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></label>
  );
}

export function Pick({ label, value, onChange, options, wide }: { label?: string; value: string; onChange: (v: string) => void; options: Array<[string, string]>; wide?: boolean }) {
  return (
    <label className={'f' + (wide ? ' wide' : '')}>
      {label && <span>{label}</span>}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {!options.some(([k]) => k === value) && <option value={value}>{value || '—'}</option>}
        {options.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select>
    </label>
  );
}

export function Time({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  return <label className="f"><span>{label}</span><input type="time" value={value} onChange={(e) => e.target.value && onCommit(e.target.value)} /></label>;
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="check compact"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

/**
 * Выпадающий список со своей кнопкой: в меню можно встроить «Добавить» и «Изменить»,
 * чтобы не уходить в другой раздел ради правки одного значения.
 */
export function Select({ label, value, onChange, options, onAdd, onEdit, wide, placeholder }: {
  label?: string; value: string; onChange: (v: string) => void; options: Array<[string, string]>;
  onAdd?: (name: string) => void; onEdit?: (name: string) => void; wide?: boolean; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'add' | 'edit' | null>(null);
  const [txt, setTxt] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setMode(null); } };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open]);
  const cur = options.find(([k]) => k === value)?.[1] ?? value;
  const submit = () => {
    const v = txt.trim();
    if (v && mode) (mode === 'add' ? onAdd : onEdit)?.(v);
    setMode(null); setTxt(''); setOpen(false);
  };
  return (
    <div className={'f' + (wide ? ' wide' : '')}>
      {label && <span>{label}</span>}
      <div className="sel" ref={box}>
        <button type="button" className="sel-btn" onClick={() => { setOpen(!open); setMode(null); }} aria-haspopup="listbox" aria-expanded={open}>
          <b className={cur ? '' : 'ph'}>{cur || placeholder || '—'}</b><Icon name="down" size={16} />
        </button>
        {open && (
          <div className="sel-menu">
            <div className="sel-opts">
              {options.map(([k, t]) => (
                <button key={k} type="button" className={k === value ? 'on' : ''} onClick={() => { onChange(k); setOpen(false); }}>
                  <span>{t}</span>{k === value && <Icon name="check" size={15} />}
                </button>
              ))}
              {!options.length && <i className="muted">Пусто</i>}
            </div>
            {(onAdd || (onEdit && value)) && (
              <div className="sel-foot">
                {mode ? (
                  <input autoFocus value={txt} placeholder={mode === 'add' ? 'Новое название' : 'Новое название'} onChange={(e) => setTxt(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } if (e.key === 'Escape') { setMode(null); setTxt(''); } }} />
                ) : (
                  <>
                    {onAdd && <button type="button" onClick={() => { setMode('add'); setTxt(''); }}><Icon name="plus" size={16} />Добавить</button>}
                    {onEdit && value && <button type="button" onClick={() => { setMode('edit'); setTxt(cur); }}><Icon name="edit" size={16} />Изменить</button>}
                  </>
                )}
                {mode && <button type="button" className="go" aria-label="Готово" onClick={submit}><Icon name="check" size={16} /></button>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** строка чипов с полем ввода: значение вводится вручную, Enter добавляет */
export function ChipInput({ value, onChange, suggestions = [], placeholder }: { value: string[]; onChange: (v: string[]) => void; suggestions?: string[]; placeholder?: string }) {
  const [txt, setTxt] = useState('');
  const listId = useId();
  const add = () => {
    const v = txt.trim();
    setTxt('');
    if (v && !value.includes(v)) onChange([...value, v]);
  };
  return (
    <div className="chips-in">
      <div className="chips">
        {value.map((t) => (
          <span key={t} className="chip">{t}<button type="button" aria-label={`Убрать «${t}»`} onClick={() => onChange(value.filter((x) => x !== t))}><Icon name="close" size={11} /></button></span>
        ))}
      </div>
      <input list={listId} value={txt} placeholder={placeholder ?? 'Добавить, затем Enter'} onChange={(e) => setTxt(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } if (e.key === 'Backspace' && !txt && value.length) onChange(value.slice(0, -1)); }}
        onBlur={add} />
      <datalist id={listId}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
    </div>
  );
}

export function Card({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return <section className="ecard"><header><h3>{title}</h3>{actions}</header>{children}</section>;
}

export function Add({ label, onClick }: { label: string; onClick: () => void }) {
  return <button className="btn" onClick={onClick}><Icon name="plus" size={18} />{label}</button>;
}

export function Del({ onClick, title = 'Удалить' }: { onClick: () => void; title?: string }) {
  return <button className="mini danger" aria-label={title} title={title} onClick={onClick}><Icon name="trash" size={18} /></button>;
}

/** пересортировка списка */
export function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const out = list.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
