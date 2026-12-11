import { useMemo, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Qr } from '../ui/Qr';
import { SearchBox } from '../ui/SearchBox';
import { store, useStore } from '../core/store';
import { floorTitle, listPoints, type NavPoint } from '../map/nav';
import { herePoint } from './actions';

const bare = (u: string) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
const close = () => store.openModal(null);

export function RegistrationModal() {
  const r = useStore((s) => s.project.registration);
  const [qr, setQr] = useState<number | null>(null);
  return (
    <div className="modal-back kiosk-modal corner" onClick={close}>
      <div className="k-reg" role="dialog" aria-modal="true" aria-label={r.title} onClick={(e) => e.stopPropagation()}>
        <button className="k-x floating" aria-label="Закрыть" onClick={close}><Icon name="close" size={24} /></button>
        <div className="k-reg-left">
          <h2>{r.title}</h2>
          <p>{r.text}</p>
          {r.items.length > 0 && <><h3>{r.listTitle}</h3><ul>{r.items.map((t, i) => <li key={i}>{t}</li>)}</ul></>}
          <div className="k-reg-qr"><Qr text={r.qrUrl} size="6rem" /><div><b>{r.qrTitle}</b><code>{bare(r.qrUrl)}</code></div></div>
        </div>
        <div className="k-reg-right">
          <div className="k-reg-col">
            <h2>{r.panelTitle}</h2>
            <p>{r.address}</p>
            <div className="k-reg-contacts">
              <Qr text={r.siteUrl} color="#0B3F8F" size="5rem" />
              <div><small>Сайт приёмной комиссии</small><code>{bare(r.siteUrl)}</code><code>{r.phone}</code><code>{r.email}</code></div>
            </div>
          </div>
          {r.links.length > 0 && (
            <div className="k-reg-links">
              {r.links.map((l, i) => (
                <div key={i} className="k-reg-link">
                  <span><b>{l.title}</b><code>{bare(l.url)}</code></span>
                  <button className={'k-reg-qrbtn' + (qr === i ? ' on' : '')} aria-label="Показать QR" aria-expanded={qr === i} onClick={() => setQr(qr === i ? null : i)}>
                    <Icon name="qr" size={16} />
                  </button>
                  {qr === i && <span className="k-reg-linkqr"><Qr text={l.url} size="5.4rem" /></span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function QrModal({ title, url }: { title: string; url: string }) {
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
  const list = points.filter((p) => !q.trim() || (p.title + ' ' + floorTitle(p.floorId)).toLowerCase().includes(q.trim().toLowerCase()));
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
