import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';

/** текстовое поле: значение фиксируется при уходе фокуса или Enter (без записи в историю на каждую букву) */
export function Text({ label, value, onCommit, placeholder, wide }: { label?: string; value: string; onCommit: (v: string) => void; placeholder?: string; wide?: boolean }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const done = () => { if (v !== value) onCommit(v); };
  return (
    <label className={'f' + (wide ? ' wide' : '')}>
      {label && <span>{label}</span>}
      <input value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </label>
  );
}

export function Area({ label, value, onCommit, rows = 3 }: { label?: string; value: string; onCommit: (v: string) => void; rows?: number }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <label className="f wide">
      {label && <span>{label}</span>}
      <textarea rows={rows} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)} />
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

export function Card({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return <section className="ecard"><header><h3>{title}</h3>{actions}</header>{children}</section>;
}

export function Add({ label, onClick }: { label: string; onClick: () => void }) {
  return <button className="btn" onClick={onClick}><Icon name="plus" size={18} />{label}</button>;
}

export function Del({ onClick, title = 'Удалить' }: { onClick: () => void; title?: string }) {
  return <button className="mini" aria-label={title} title={title} onClick={onClick}><Icon name="trash" size={18} /></button>;
}

/** пересортировка списка */
export function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const out = list.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
