import { useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { SimBar } from '../ui/SimBar';
import { Card, Num, Pick } from './forms';
import { store, useStore } from '../core/store';
import { getStats, topOf } from '../core/stats';
import { chooseAndImport, exportToFile, importFile, newEvent } from '../core/transfer';
import { appVersion, checkUpdate } from '../core/update';
import { DEFAULT_PIN, hashPin, newSalt } from '../core/defaults';
import { floorTitle, listPoints } from '../map/nav';
import type { Project, Settings } from '../core/types';

const up = (patch: Partial<Settings>) => store.commit((p: Project) => ({ ...p, settings: { ...p.settings, ...patch } }));

export function SettingsEditor() {
  const s = useStore((st) => st.project.settings);
  const project = useStore((st) => st.project);
  const kiosk = useStore((st) => st.kiosk);
  const dataDir = useStore((st) => st.dataDir);
  const input = useRef<HTMLInputElement>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [url, setUrl] = useState('');
  const pts = listPoints(project);
  const hereKey = s.here ? pts.find((p) => Math.abs(p.x - s.here!.x) < 1 && Math.abs(p.y - s.here!.y) < 1 && p.floorId === s.here!.floorId) : undefined;
  const isDefault = s.pinHash === hashPin(DEFAULT_PIN, s.pinSalt);
  const st = getStats();
  /** топ строк списка в одну строку: «Название ×3, Название» */
  const topLine = (list: string[]) => topOf(list, 6).map(([t, c]) => (c > 1 ? `${t} ×${c}` : t)).join(', ');

  const savePin = () => {
    if (!/^\d{4,8}$/.test(a)) { store.toast('PIN: от 4 до 8 цифр'); return; }
    if (a !== b) { store.toast('PIN-коды не совпадают'); return; }
    const salt = newSalt();
    up({ pinSalt: salt, pinHash: hashPin(a, salt) });
    setA(''); setB(''); store.toast('PIN-код изменён');
  };

  /** скачать .dodmap по прямой ссылке и загрузить как обычно */
  const loadUrl = async () => {
    const u = url.trim();
    if (!/^https?:\/\/\S+$/i.test(u)) { store.toast('Нужна прямая ссылка http(s) на файл .dodmap'); return; }
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error(`сервер ответил ${r.status}`);
      const blob = await r.blob();
      await importFile(new File([blob], u.split(/[?#]/)[0].split('/').pop() || 'event.dodmap'));
      setUrl('');
    } catch (e) { store.toast('Не удалось загрузить по ссылке: ' + (e as Error).message); }
  };

  return (
    <div className="settings">
      <Card title="Перенос на другой компьютер">
        <p className="muted">Всё мероприятие (карта, метки, расписание, картинки, настройки) хранится в одном файле <b>.dodmap</b>. Сохраните его на флешку, на другом компьютере нажмите «Загрузить» — приложение выглядит точно так же. Можно перетащить файл прямо в окно редактора.</p>
        <div className="btn-row wrap">
          <button className="btn primary" onClick={() => void exportToFile()}><Icon name="download" size={18} />Сохранить в файл</button>
          <button className="btn" onClick={() => void chooseAndImport(input.current)}><Icon name="upload" size={18} />Загрузить из файла</button>
          <button className="btn" onClick={newEvent}><Icon name="fresh" size={18} />Начать заново</button>
          <input ref={input} type="file" hidden accept=".dodmap,.zip" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} />
        </div>
        <div className="f-row">
          <label className="f"><span>Загрузить по прямой ссылке</span>
            <input type="url" inputMode="url" placeholder="https://…/event.dodmap" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void loadUrl(); }} />
          </label>
          <button className="btn" onClick={() => void loadUrl()}><Icon name="link" size={18} />Загрузить</button>
        </div>
        {dataDir && <p className="muted">Файл приложения: <code>{dataDir}</code> (<b>event.dodmap</b>). Заменили его и перезапустили приложение — киоск покажет новые данные.</p>}
      </Card>

      <Card title="Время (симуляция для проверки)"><SimBar /><p className="muted">Симуляция действует только до перезапуска и не меняет сохранённые данные. В режиме киоска всегда идёт реальное время.</p></Card>

      <Card title="Киоск">
        <div className="fields3">
          <Num label="Сброс через (сек, 0 — выкл.)" value={s.idleSeconds} min={0} max={3600} onCommit={(v) => up({ idleSeconds: Math.round(v) })} />
          <Num label="«Скоро» за (мин)" value={s.soonMinutes} min={1} max={180} onCommit={(v) => up({ soonMinutes: Math.round(v) })} />
          <Num label="Метров в единице чертежа" value={s.metersPerUnit} min={0.005} max={1} step={0.005} onCommit={(v) => up({ metersPerUnit: v })} />
        </div>
        <div className="f-row">
          <Pick label="Где стоит этот экран" wide value={hereKey ? (hereKey.itemId ?? hereKey.placeId ?? '') : ''}
            onChange={(v) => { const pt = pts.find((q) => (q.itemId ?? q.placeId) === v); if (pt) up({ here: { floorId: pt.floorId, x: pt.x, y: pt.y, title: pt.title } }); }}
            options={[['', s.here ? `${s.here.title} (текущая)` : '— не задано —'], ...pts.map((q) => [q.itemId ?? q.placeId ?? '', `${q.title} · ${floorTitle(q.floorId)}`] as [string, string])]} />
          <button className="btn" onClick={() => store.set({ section: 'map', nav: { ...store.state.nav, pick: 'here' } })}><Icon name="locate" size={18} />Указать на карте</button>
          <button className="btn" disabled={!s.here} onClick={() => up({ here: null })}><Icon name="close" size={18} />Убрать</button>
        </div>
        <p className="muted">Запуск киоска: <code>mirea-infomap --kiosk</code>. Секретный вход в редактор: 3 касания логотипа, затем 3 касания часов, затем PIN-код.</p>
      </Card>

      <Card title="Аналитика киоска">
        <p className="muted">Только режим <code>--kiosk</code> и только текущий запуск приложения — после перезапуска счёт начинается заново.</p>
        <div className="stat-score">
          <b>{st.uses}</b>
          <span>использований<br />с момента запуска в {new Date(st.startedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div className="stat-tot">
          <span><b>{st.taps}</b> касаний</span>
          <span><b>{st.routes}</b> маршрутов</span>
          <span><b>{st.views}</b> открытых карточек</span>
          <span><b>{st.qr}</b> QR-кодов</span>
        </div>
        {st.log.qr.length > 0 && <p className="stat-line"><b>Чаще всего по QR:</b> {topLine(st.log.qr)}</p>}
        {st.log.routes.length > 0 && <p className="stat-line"><b>Маршруты:</b> {topLine(st.log.routes)}</p>}
        {st.log.views.length > 0 && <p className="stat-line"><b>Карточки:</b> {topLine(st.log.views)}</p>}
      </Card>

      {!kiosk ? (
        <Card title="PIN-код входа в редактор из киоска">
          {isDefault && <p className="warnline"><Icon name="warn" size={18} />Сейчас стоит PIN по умолчанию ({DEFAULT_PIN}). Смените его.</p>}
          <div className="fields3">
            <label className="f"><span>Новый PIN (4–8 цифр)</span><input type="password" inputMode="numeric" value={a} onChange={(e) => setA(e.target.value.replace(/\D/g, ''))} /></label>
            <label className="f"><span>Повторите</span><input type="password" inputMode="numeric" value={b} onChange={(e) => setB(e.target.value.replace(/\D/g, ''))} /></label>
            <div className="f"><span>&nbsp;</span><button className="btn primary" onClick={savePin}>Сохранить PIN</button></div>
          </div>
        </Card>
      ) : <Card title="PIN-код"><p className="muted">Менять PIN можно только в обычном режиме (без флага --kiosk).</p></Card>}
      <div className="about">
        <span>Версия {appVersion}</span>
        <button className="btn" onClick={() => void checkUpdate()}><Icon name="refresh-cw" size={16} />Проверить обновления</button>
      </div>
      <p className="credit">Андрей Курилов · 2026</p>
    </div>
  );
}
