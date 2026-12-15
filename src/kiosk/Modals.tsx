import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Qr } from '../ui/Qr';
import { SearchBox } from '../ui/SearchBox';
import { store, useStore } from '../core/store';
import { noteQr } from '../core/stats';
import { fold } from '../core/search';
import { floorTitle, listPoints, type NavPoint } from '../map/nav';
import { herePoint } from './actions';

const bare = (u: string) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
const close = () => store.openModal(null);

export function QrModal({ title, url }: { title: string; url: string }) {
  // засчитываем открытие и каждую смену ссылки в уже открытом попапе
  useEffect(() => { noteQr(title || url); }, [title, url]);
  return (
    <div className="modal-back kiosk-modal corner" onClick={close}>
      <div className="k-qr-mini" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <button className="k-x floating" aria-label="Закрыть" onClick={close}><Icon name="close" size={20} /></button>
        <h2>{title}</h2>
        <Qr text={url} size="11rem" />
        <code>{bare(url)}</code>
        <p>Наведите камеру телефона</p>
      </div>
    </div>
  );
}

export function Picker({ which }: { which: 'from' | 'to' }) {
  const project = useStore((s) => s.project);
  const [q, setQ] = useState('');
  const points = useMemo(() => listPoints(project), [project]);
  const fq = q.trim() ? fold(q.trim()) : '';
  const list = points.filter((p) => !fq || fold(p.title + ' ' + floorTitle(p.floorId)).includes(fq));
  const choose = (p: NavPoint) => { store.set({ nav: { ...store.state.nav, [which]: p, open: true, from: which === 'to' ? store.state.nav.from ?? herePoint() : p }, ui: { ...store.state.ui, modal: null } }); };
  const here = herePoint();
  return (
    <div className="modal-back kiosk-modal top" onClick={close}>
      <div className="k-picker" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="k-picker-head"><h2>{which === 'from' ? 'Откуда' : 'Куда'}</h2><button className="k-x" aria-label="Закрыть" onClick={close}><Icon name="close" size={22} /></button></div>
        <SearchBox value={q} onChange={setQ} placeholder="Аудитория, стенд, вход…" autoFocus />
        <div className="k-picker-actions">
          {which === 'from' && here && <button className="k-btn" onClick={() => choose(here)}><Icon name="locate" size={20} />Я здесь: {here.title}</button>}
          <button className="k-btn" onClick={() => store.set({ nav: { ...store.state.nav, pick: which }, ui: { ...store.state.ui, modal: null } })}><Icon name="pin" size={20} />Указать на карте</button>
        </div>
        <ul className="k-picker-list">
          {list.map((p, i) => <li key={(p.itemId ?? p.placeId ?? 'x') + i}><button onClick={() => choose(p)}><b>{p.title}</b><span>{floorTitle(p.floorId)}</span></button></li>)}
          {!list.length && <li className="k-empty">Ничего не найдено</li>}
        </ul>
      </div>
    </div>
  );
}
