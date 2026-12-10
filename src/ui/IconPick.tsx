import { useMemo, useRef, useState } from 'react';
import { Icon, ICON_NAMES, assetIcon } from './Icon';
import { fileToAsset } from '../core/io';
import { store } from '../core/store';

/**
 * Выбор иконки: вся визуальная библиотека lucide-react с поиском плюс своя картинка
 * (грузится в библиотеку проекта и подставляется как `asset:<id>`).
 */
export function IconPick({ label, value, onChange, wide, reset }: { label?: string; value: string; onChange: (v: string) => void; wide?: boolean; reset?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? ICON_NAMES.filter((n) => n.includes(s)) : ICON_NAMES;
  }, [q]);
  const src = assetIcon(value);
  return (
    <>
      <div className={'f' + (wide ? ' wide' : '')}>
        {label && <span>{label}</span>}
        <button type="button" className="iconpick-btn" onClick={() => setOpen(true)}>
          <i className="iconpick-cur">{src ? <img src={src} alt="" draggable={false} /> : <Icon name={value} size={18} />}</i>
          <b>{src ? 'своя картинка' : value}</b>
          <Icon name="down" size={16} />
        </button>
      </div>
      {open && (
        <div className="iconpick-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="iconpick" role="dialog" aria-modal="true" aria-label={label ?? 'Иконка'}>
            <div className="iconpick-head">
              <h3>{label ?? 'Иконка'}</h3>
              <input autoFocus placeholder={`Поиск по ${ICON_NAMES.length} иконкам…`} value={q} onChange={(e) => setQ(e.target.value)} />
              <button className="mini" aria-label="Закрыть" onClick={() => setOpen(false)}><Icon name="close" size={18} /></button>
            </div>
            <div className="iconpick-grid">
              {list.map((n) => (
                <button key={n} type="button" className={n === value ? 'on' : ''} title={n} onClick={() => { onChange(n); setOpen(false); }}>
                  <Icon name={n} size={20} />
                </button>
              ))}
              {!list.length && <p className="muted">Ничего не найдено</p>}
            </div>
            <div className="iconpick-foot">
              <button className="btn" onClick={() => file.current?.click()}><Icon name="upload" size={18} />Своя картинка…</button>
              {value.startsWith('asset:') && reset && <button className="btn" onClick={() => { onChange(reset); setOpen(false); }}>Вернуть значок</button>}
            </div>
            <input ref={file} type="file" hidden accept="image/*,.svg" onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const a = await fileToAsset(f);
                store.commit((p) => ({ ...p, assets: { ...p.assets, [a.id]: a } }));
                onChange('asset:' + a.id);
                setOpen(false);
              } catch (err) { store.toast((err as Error).message); }
            }} />
          </div>
        </div>
      )}
    </>
  );
}
