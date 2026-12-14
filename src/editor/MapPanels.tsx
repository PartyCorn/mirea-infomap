import { useEffect, useRef, useState } from 'react';
import type { Asset, Item, MarkerVariant } from '../core/types';
import { Icon } from '../ui/Icon';
import { IconPick } from '../ui/IconPick';
import { parseFloor } from '../map/floors';
import { PRESETS, type Preset } from '../map/markerIcons';
import { floorLevel, floorOrder, floorTitle, placeDefs } from '../map/nav';
import { addFloor, addItem, addPlace, align, askConfirm, defaultFrame, deleteFloor, deletePlace, moveFloor, patchPlace, replaceFloorSvg, setFloor, setGroupCfg, deleteAssets, distribute, duplicateItems, linkConnectors, patchItems, removeItems, reorder, replaceAsset, store, toggleGroup, uid, unlinkConnectors, useStore } from '../core/store';
import { fileToAsset } from '../core/io';
import { partnerView } from '../core/career';
import { viewApi } from '../map/MapCanvas';
import { round1 } from '../core/geometry';

/* ---------- мелкие контролы ---------- */

/**
 * Пока поле в фокусе, его текст не перезаписывается новым значением. Если пользователь
 * увёл курсор на другой объект, не дожидаясь Enter/blur, незакоммиченный текст должен
 * уйти в тот объект, в котором его набирали, — поэтому у поля есть `owner`, а не только `value`.
 */
function useLiveField(owner: string, value: string, focused: { current: boolean }) {
  const [txt, setTxt] = useState(value);
  const pend = useRef<{ owner: string; base: string; v: string; flush: (v: string) => void } | null>(null);
  useEffect(() => {
    const p = pend.current;
    if (p && p.owner !== owner) {
      pend.current = null;
      if (p.v !== p.base) p.flush(p.v);
      setTxt(value);
      return;
    }
    if (!focused.current) { pend.current = null; setTxt(value); }
  }, [owner, value, focused]);
  const type = (v: string, flush: (v: string) => void) => { setTxt(v); pend.current = { owner, base: value, v, flush }; };
  /** незакоммиченный текст, если он принадлежит текущему объекту */
  const take = (): { v: string; flush: (v: string) => void } | null => {
    const p = pend.current;
    pend.current = null;
    return p && p.owner === owner && p.v !== p.base ? p : null;
  };
  return { txt, setTxt, type, take };
}

export function NumField({ label, value, owner, onCommit, step = 1, min, max }: { label: string; value: number; owner: string; onCommit: (v: number) => void; step?: number; min?: number; max?: number }) {
  const focused = useRef(false);
  const f = useLiveField(owner, String(round1(value)), focused);
  const parse = (txt: string) => {
    let v = parseFloat(txt.replace(',', '.'));
    if (!Number.isFinite(v)) return null;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    return v;
  };
  const flush = (raw: string) => { const v = parse(raw); if (v !== null && v !== value) onCommit(v); };
  const commit = () => {
    focused.current = false;
    const p = f.take();
    if (p) p.flush(p.v);
    else f.setTxt(String(round1(parse(f.txt) ?? value)));
  };
  return (
    <label className="field">
      <span>{label}</span>
      <input inputMode="decimal" value={f.txt} step={step} onFocus={(e) => { focused.current = true; e.currentTarget.select(); }} onChange={(e) => f.type(e.target.value, flush)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </label>
  );
}

function TextField({ label, value, owner, onCommit }: { label: string; value: string; owner: string; onCommit: (v: string) => void }) {
  const focused = useRef(false);
  const f = useLiveField(owner, value, focused);
  return (
    <label className="field wide">
      <span>{label}</span>
      <input value={f.txt} onFocus={() => (focused.current = true)} onChange={(e) => f.type(e.target.value, onCommit)} onBlur={() => { focused.current = false; const p = f.take(); if (p) p.flush(p.v); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </label>
  );
}

export function IconBtn({ icon, title, onClick, active, disabled, label }: { icon: string; title: string; onClick: () => void; active?: boolean; disabled?: boolean; label?: string }) {
  return (
    <button className={'btn icon' + (active ? ' active' : '') + (label ? ' with-label' : '')} title={title} aria-label={title} onClick={onClick} disabled={disabled}>
      <Icon name={icon} />{label && <span>{label}</span>}
    </button>
  );
}

/* ---------- создание объектов ---------- */

function floorScale() {
  const fid = viewApi.centerLocal().floorId;
  return parseFloor(fid, store.state.project.floors[fid]).viewBox;
}

function newBase(): Pick<Item, 'id' | 'floorId' | 'x' | 'y' | 'rot' | 'opacity' | 'flipX' | 'locked' | 'hidden'> {
  const c = viewApi.centerLocal();
  return { id: uid(), floorId: c.floorId, x: c.x, y: c.y, rot: 0, opacity: 1, flipX: false, locked: false, hidden: false };
}

const MARKER_D = (vbw: number) => Math.max(14, vbw * 0.0195);

export function addMarker(variant: MarkerVariant) {
  const vb = floorScale();
  const d = MARKER_D(vb.w);
  const count = store.state.project.items.filter((i) => i.type === 'marker' && i.marker?.variant === variant).length + 1;
  const label = variant === 'room' ? 'А' + count : variant === 'badge' ? 'А' : variant === 'pill' ? 'Стенд' : '';
  const pill = variant === 'pill';
  addItem({ ...newBase(), type: 'marker', name: variant === 'room' ? 'Аудитория ' + label : variant === 'badge' ? 'Корпус' : pill ? 'Плашка' : 'Точка', w: pill ? d * 3 : variant === 'dot' ? d * 0.6 : d, h: pill ? d * 0.9 : variant === 'dot' ? d * 0.6 : d, marker: { variant, label, color: '#0B3F8F', shape: pill ? 'square' : undefined } });
}

export function addPreset(p: Preset) {
  const d = MARKER_D(floorScale().w) * (p.shape === 'outline' ? 1 : 1.2);
  addItem({
    ...newBase(), type: 'marker', name: p.title, w: d, h: d,
    marker: { variant: 'icon', label: '', color: p.shape === 'outline' ? '#7C8085' : '#2460A8', icon: p.icon, shape: p.shape },
    nav: p.connector ? { kind: 'stairs', links: [] } : undefined,
    tag: p.key === 'stairs' ? 'stairs' : p.key.startsWith('wc') ? 'wc' : p.key === 'canteen' ? 'canteen' : undefined,
  });
}

export function addText() {
  const vb = floorScale();
  const size = Math.max(10, vb.w * 0.016);
  addItem({ ...newBase(), type: 'text', name: 'Текст', w: size * 6, h: size * 1.4, text: { value: 'Надпись', size, color: '#1f2d3d', weight: 600 } });
}

let frameDefault = localStorage.getItem('dod.frame') !== '0';
export const getFrameDefault = () => frameDefault;
export const setFrameDefault = (v: boolean) => { frameDefault = v; localStorage.setItem('dod.frame', v ? '1' : '0'); };

function imageItem(asset: Asset, cx: number, cy: number): Item {
  const vb = floorScale();
  const framed = frameDefault;
  const w = framed ? Math.max(40, vb.w * 0.034) : vb.w * 0.12;
  const h = framed ? w : (w * asset.height) / asset.width;
  return { ...newBase(), x: cx, y: cy, type: 'image', name: asset.name.replace(/\.[^.]+$/, ''), w, h, assetId: asset.id, frame: framed ? defaultFrame() : undefined };
}

/** разместить файлы из библиотеки в ряд по центру экрана */
export function placeAssets(ids: string[]) {
  const assets = store.state.project.assets;
  const list = ids.map((i) => assets[i]).filter(Boolean);
  if (!list.length) return;
  const c = viewApi.centerLocal();
  const items = list.map((a) => ({ ...imageItem(a, c.x, c.y), floorId: c.floorId }));
  const step = Math.max(...items.map((i) => i.w)) * 1.25;
  items.forEach((it, k) => { it.x = c.x + (k - (items.length - 1) / 2) * step; });
  store.commit((p) => ({ ...p, items: [...p.items, ...items] }));
  store.set({ selection: items.map((i) => i.id), mode: 'edit' });
}

export async function addFiles(files: FileList | File[]) {
  const list = Array.from(files);
  const added: string[] = [];
  for (const file of list) {
    try {
      const asset = await fileToAsset(file);
      store.commit((p) => ({ ...p, assets: { ...p.assets, [asset.id]: asset } }));
      added.push(asset.id);
    } catch (e) {
      store.toast(`${file.name}: ${(e as Error).message}`);
    }
  }
  if (added.length === 1) placeAssets(added);
  else if (added.length > 1) store.toast(`В библиотеку добавлено файлов: ${added.length}. Выберите их ниже и разместите на карте.`);
}

/* ---------- левая панель ---------- */

type Tab = 'floor' | 'add' | 'nav' | 'layers';

export function LeftPanel() {
  const [tab, setTab] = useState<Tab>('floor');
  return (
    <aside className="panel left">
      <div className="tabs">
        <button className={tab === 'floor' ? 'on' : ''} onClick={() => setTab('floor')}><Icon name="map" size={18} />Этажи</button>
        <button className={tab === 'add' ? 'on' : ''} onClick={() => setTab('add')}><Icon name="plus" size={18} />Добавить</button>
        <button className={tab === 'nav' ? 'on' : ''} onClick={() => setTab('nav')}><Icon name="route" size={18} />Навигация</button>
        <button className={tab === 'layers' ? 'on' : ''} onClick={() => setTab('layers')}><Icon name="layers" size={18} />Слои</button>
      </div>
      <div className="panel-body">{tab === 'floor' ? <FloorsTab /> : tab === 'add' ? <AddTab /> : tab === 'nav' ? <NavTab /> : <LayersTab />}</div>
    </aside>
  );
}

function PresetTile({ p }: { p: Preset }) {
  const blue = p.shape !== 'outline';
  return (
    <button className="btn tile" onClick={() => addPreset(p)}>
      <span className={'pswatch ' + p.shape} style={{ color: blue ? '#fff' : '#4d535c' }}>
        <Icon name={p.icon} size={24} />
      </span>
      <span className="tile-title">{p.title}</span>
    </button>
  );
}

function AddTab() {
  const input = useRef<HTMLInputElement>(null);
  const [frame, setFrame] = useState(getFrameDefault());
  return (
    <>
      <h3>Картинки и SVG</h3>
      <button className="btn primary block" onClick={() => input.current?.click()}><Icon name="upload" />Загрузить файлы…</button>
      <input ref={input} type="file" hidden multiple accept="image/*,.svg" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ''; }} />
      <label className="check compact"><input type="checkbox" checked={frame} onChange={(e) => { setFrame(e.target.checked); setFrameDefault(e.target.checked); }} />Ставить логотипы в рамке (скруглённый квадрат 1:1)</label>

      <h3>Метки программы</h3>
      <div className="grid2">{PRESETS.filter((p) => p.group === 'program').map((p) => <PresetTile key={p.key} p={p} />)}</div>

      <h3>Базовые метки</h3>
      <div className="grid2">
        {PRESETS.filter((p) => p.group === 'base').map((p) => <PresetTile key={p.key} p={p} />)}
        <button className="btn tile" onClick={() => addMarker('room')}><span className="swatch room">А1</span><span className="tile-title">Аудитория</span></button>
        <button className="btn tile" onClick={() => addMarker('pill')}><span className="swatch pill">Стенд</span><span className="tile-title">Плашка</span></button>
        <button className="btn tile" onClick={() => addMarker('badge')}><span className="swatch badge">А</span><span className="tile-title">Корпус</span></button>
        <button className="btn tile" onClick={() => addMarker('dot')}><span className="swatch dot" /><span className="tile-title">Точка</span></button>
        <button className="btn tile" onClick={addText}><Icon name="text" size={26} /><span className="tile-title">Текст</span></button>
      </div>

      <Library />
    </>
  );
}

function Library() {
  const assets = useStore((s) => s.project.assets);
  const items = useStore((s) => s.project.items);
  const [sel, setSel] = useState<string[]>([]);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceId = useRef<string>('');
  const list = Object.values(assets);
  const used = (id: string) => items.filter((i) => i.assetId === id).length;
  const live = sel.filter((id) => assets[id]);

  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const askDelete = (ids: string[]) => {
    const n = ids.reduce((s, id) => s + used(id), 0);
    askConfirm({
      title: ids.length > 1 ? `Удалить файлы (${ids.length})?` : 'Удалить файл?',
      text: n ? `Файл используется на карте (объектов: ${n}) — они тоже будут удалены. Можно отменить кнопкой «Отменить».` : 'Файл будет удалён из библиотеки. Можно отменить кнопкой «Отменить».',
      ok: 'Удалить',
      run: () => { deleteAssets(ids); setSel([]); },
    });
  };

  return (
    <>
      <h3>Загруженные файлы{list.length ? ` (${list.length})` : ''}</h3>
      {live.length > 0 && (
        <div className="lib-actions">
          <button className="btn primary" onClick={() => { placeAssets(live); setSel([]); }}>Разместить ({live.length})</button>
          <button className="btn" onClick={() => askDelete(live)}><Icon name="trash" size={18} />Удалить</button>
          <button className="btn" onClick={() => setSel([])}>Снять</button>
        </div>
      )}
      <div className="lib-grid">
        {list.map((a) => (
          <div key={a.id} className={'lib-tile' + (sel.includes(a.id) ? ' sel' : '')} title={a.name}>
            <button className="lib-img" onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) toggle(a.id); else placeAssets([a.id]); }}>
              <img src={a.data} alt={a.name} draggable={false} />
            </button>
            <button className="lib-check" aria-label="Выбрать" onClick={() => toggle(a.id)}>{sel.includes(a.id) ? '✓' : ''}</button>
            <div className="lib-tools">
              <button aria-label="Заменить файл" title="Заменить файл" onClick={() => { replaceId.current = a.id; replaceInput.current?.click(); }}><Icon name="upload" size={16} /></button>
              <button aria-label="Удалить" title="Удалить" onClick={() => askDelete([a.id])}><Icon name="trash" size={16} /></button>
            </div>
            <div className="lib-name">{a.name.replace(/\.[^.]+$/, '')}{used(a.id) ? <b>×{used(a.id)}</b> : null}</div>
          </div>
        ))}
      </div>
      <input ref={replaceInput} type="file" hidden accept="image/*,.svg" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f || !replaceId.current) return;
        try { replaceAsset(replaceId.current, await fileToAsset(f)); store.toast('Файл заменён везде, где он использован'); } catch (err) { store.toast((err as Error).message); }
      }} />
    </>
  );
}

/* ---------- вкладка «Навигация» (редактор) ---------- */

function NavTab() {
  const items = useStore((s) => s.project.items);
  const project = useStore((s) => s.project);
  const showWalkable = useStore((s) => s.showWalkable);
  const conns = items.filter((i) => i.nav && !project.floors[i.floorId]?.hidden);
  const unlinked = conns.filter((i) => !i.nav!.links.length).length;
  const closed = conns.filter((i) => i.nav!.closed).length;
  const byFloor = floorOrder(project).map((id) => ({ f: { id, title: floorTitle(id) }, list: conns.filter((c) => c.floorId === id) })).filter((g) => g.list.length).reverse();
  return (
    <>
      <h3>Переходы между этажами</h3>
      <button className="btn primary block" onClick={() => addPreset(PRESETS.find((p) => p.key === 'stairs')!)}><Icon name="plus" />Добавить лестницу на этот этаж</button>
      {unlinked > 0 && <p className="warn">Без связи: {unlinked}. Такие лестницы маршрут не использует.</p>}
      {closed > 0 && <p className="warn">Закрыты для посетителей: {closed}. Маршрут через них не строится.</p>}
      {byFloor.map(({ f, list }) => (
        <div key={f.id}>
          <h4>{f.title}</h4>
          <ul className="list layers">
            {list.map((c) => (
              <li key={c.id}>
                <button className="name" onClick={() => { store.set({ floorId: c.floorId, selection: [c.id] }); setTimeout(() => viewApi.focus(c.id), 50); }}>
                  <Icon name="link" size={18} /><span>{c.name}</span>
                </button>
                <span className={'chip' + (c.nav!.closed || !c.nav!.links.length ? ' bad' : '')}>{c.nav!.closed ? 'закрыта' : c.nav!.links.length ? `связей: ${c.nav!.links.length}` : 'нет связи'}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <label className="check"><input type="checkbox" checked={showWalkable} onChange={(e) => store.set({ showWalkable: e.target.checked })} />Показать проходимую область (по ней строятся маршруты)</label>
    </>
  );
}

function LayersTab() {
  const floorId = useStore((s) => s.floorId);
  const project = useStore((s) => s.project);
  const items = useStore((s) => s.project.items);
  const selection = useStore((s) => s.selection);
  const all = floorId === 'all';
  const list = items.filter((i) => all || i.floorId === floorId);
  if (!list.length) return <p className="muted">Здесь пока нет объектов.</p>;
  const row = (it: Item) => (
    <li key={it.id} className={selection.includes(it.id) ? 'sel' : ''}>
      <button className="name" onClick={() => { if (all) store.set({ floorId: it.floorId }); store.set({ selection: [it.id] }); viewApi.focus(it.id); }}>
        <Icon name={it.type === 'image' ? 'image' : it.type === 'text' ? 'text' : 'pin'} size={18} /><span>{it.name}</span>
      </button>
      <button className="mini" aria-label="Показать/скрыть" onClick={() => patchItems([it.id], { hidden: !it.hidden })}><Icon name={it.hidden ? 'eyeoff' : 'eye'} size={18} /></button>
      <button className="mini" aria-label="Заблокировать" onClick={() => patchItems([it.id], { locked: !it.locked })}><Icon name={it.locked ? 'lock' : 'unlock'} size={18} /></button>
    </li>
  );
  if (all) {
    const order = floorOrder(project).slice().reverse();
    return (
      <>
        {order.map((fid) => {
          const g = list.filter((i) => i.floorId === fid);
          if (!g.length) return null;
          return <div key={fid}><h4>{floorTitle(fid)}</h4><ul className="list layers">{g.map(row)}</ul></div>;
        })}
      </>
    );
  }
  return <ul className="list layers">{list.slice().reverse().map(row)}</ul>;
}

/* ---------- правая панель: свойства ---------- */

export function Inspector() {
  const selection = useStore((s) => s.selection);
  const items = useStore((s) => s.project.items);
  const sel = items.filter((i) => selection.includes(i.id));
  if (!sel.length) return <aside className="panel right empty"><h3>Свойства</h3></aside>;
  const ids = sel.map((i) => i.id);

  if (sel.length > 1) {
    return (
      <aside className="panel right">
        <h3>Выбрано: {sel.length}</h3>
        <div className="btn-row">
          <IconBtn icon="alignL" title="По левому краю" onClick={() => align(ids, 'left')} />
          <IconBtn icon="alignH" title="По центру по горизонтали" onClick={() => align(ids, 'hcenter')} />
          <IconBtn icon="alignR" title="По правому краю" onClick={() => align(ids, 'right')} />
          <IconBtn icon="alignT" title="По верхнему краю" onClick={() => align(ids, 'top')} />
          <IconBtn icon="alignV" title="По центру по вертикали" onClick={() => align(ids, 'vcenter')} />
          <IconBtn icon="alignB" title="По нижнему краю" onClick={() => align(ids, 'bottom')} />
        </div>
        <button className="btn block" disabled={sel.length < 3} onClick={() => distribute(ids)}><Icon name="distribute" />Равные промежутки</button>
        <div className="btn-row">
          <IconBtn icon="copy" title="Дублировать" onClick={() => duplicateItems(ids)} />
          <IconBtn icon="lock" title="Заблокировать" onClick={() => patchItems(ids, { locked: true })} />
          <IconBtn icon="trash" title="Удалить" onClick={() => removeItems(ids)} />
        </div>
      </aside>
    );
  }

  const it = sel[0];
  const set = (patch: Partial<Item>) => patchItems([it.id], patch);
  return (
    <aside className="panel right">
      <h3>Свойства</h3>
      <TextField label="Название" owner={it.id} value={it.name} onCommit={(v) => set({ name: v })} />
      <div className="fields">
        <NumField label="X" owner={it.id} value={it.x} onCommit={(v) => set({ x: v })} />
        <NumField label="Y" owner={it.id} value={it.y} onCommit={(v) => set({ y: v })} />
        <NumField label="Ширина" owner={it.id} value={it.w} min={4} onCommit={(v) => set({ w: v })} />
        <NumField label="Высота" owner={it.id} value={it.h} min={4} onCommit={(v) => set({ h: v })} />
        <NumField label="Поворот °" owner={it.id} value={it.rot} onCommit={(v) => set({ rot: v })} />
        <NumField label="Прозрачн. %" owner={it.id} value={it.opacity * 100} min={0} max={100} onCommit={(v) => set({ opacity: v / 100 })} />
      </div>
      <label className="range"><span>Прозрачность</span><input type="range" min={0} max={100} value={Math.round(it.opacity * 100)} onChange={(e) => patchItems([it.id], { opacity: +e.target.value / 100 }, true)} onPointerDown={() => store.beginGesture()} onPointerUp={() => store.endGesture()} /></label>

      {it.type === 'marker' && it.marker && (
        <>
          <h4>Метка</h4>
          {(it.marker.variant === 'room' || it.marker.variant === 'badge' || it.marker.variant === 'meet' || it.marker.variant === 'pill') && <TextField label="Подпись" owner={it.id} value={it.marker.label} onCommit={(v) => set({ marker: { ...it.marker!, label: v } })} />}
          <label className="field wide"><span>Цвет</span><input type="color" value={it.marker.color} onChange={(e) => set({ marker: { ...it.marker!, color: e.target.value } })} /></label>
          {(it.marker.variant === 'room' || it.marker.variant === 'badge' || it.marker.variant === 'dot') && (
            <div className="seg">
              {(['room', 'badge', 'dot'] as MarkerVariant[]).map((v) => (
                <button key={v} className={it.marker!.variant === v ? 'on' : ''} onClick={() => set({ marker: { ...it.marker!, variant: v } })}>{v === 'room' ? 'Контур' : v === 'badge' ? 'Заливка' : 'Точка'}</button>
              ))}
            </div>
          )}
          {it.marker.variant === 'pill' && (
            <div className="seg">
              {([['square', 'Заливка'], ['outline', 'Контур']] as const).map(([v, t]) => <button key={v} className={(it.marker!.shape || 'square') === v ? 'on' : ''} onClick={() => set({ marker: { ...it.marker!, shape: v } })}>{t}</button>)}
            </div>
          )}
          {((it.marker.variant === 'pill') || (it.marker.variant === 'icon' && (it.marker.shape || 'square') === 'square')) && (
            <label className="range">
              <span>Скругление углов</span>
              <input type="range" min={0} max={50} value={Math.round((it.marker!.radius ?? (it.marker!.variant === 'pill' ? 0.5 : 0.2)) * 100)}
                onChange={(e) => patchItems([it.id], { marker: { ...it.marker!, radius: +e.target.value / 100 } }, true)}
                onPointerDown={() => store.beginGesture()} onPointerUp={() => store.endGesture()} />
            </label>
          )}
          {it.marker.variant === 'icon' && (
            <>
              <div className="seg">
                {([['square', 'Квадрат'], ['circle', 'Круг'], ['outline', 'Контур']] as const).map(([v, t]) => (
                  <button key={v} className={(it.marker!.shape || 'square') === v ? 'on' : ''} onClick={() => set({ marker: { ...it.marker!, shape: v, color: v === 'outline' ? '#7C8085' : it.marker!.color === '#7C8085' ? '#2460A8' : it.marker!.color } })}>{t}</button>
                ))}
              </div>
              <h4>Значок</h4>
              <IconPick value={it.marker!.icon || 'stairs'} reset="stairs" onChange={(v) => set({ marker: { ...it.marker!, icon: v } })} />
            </>
          )}
          <NavSection item={it} />
        </>
      )}
      {it.type !== 'text' && <LinkSection item={it} />}
      {it.type === 'image' && <FrameSection item={it} />}
      {it.type === 'text' && it.text && (
        <>
          <h4>Текст</h4>
          <TextField label="Содержимое" owner={it.id} value={it.text.value} onCommit={(v) => set({ text: { ...it.text!, value: v }, w: Math.max(it.w, it.text!.size * v.length * 0.62) })} />
          <div className="fields">
            <NumField label="Размер" owner={it.id} value={it.text.size} min={4} onCommit={(v) => set({ text: { ...it.text!, size: v }, h: v * 1.4, w: v * Math.max(2, it.text!.value.length * 0.62) })} />
            <label className="field"><span>Цвет</span><input type="color" value={it.text.color} onChange={(e) => set({ text: { ...it.text!, color: e.target.value } })} /></label>
          </div>
          <div className="seg">
            {[400, 600, 800].map((w) => <button key={w} className={it.text!.weight === w ? 'on' : ''} onClick={() => set({ text: { ...it.text!, weight: w } })}>{w === 400 ? 'Обычный' : w === 600 ? 'Полужирный' : 'Жирный'}</button>)}
          </div>
        </>
      )}

      <h4>Действия</h4>
      <div className="btn-row">
        <IconBtn icon="copy" title="Дублировать" onClick={() => duplicateItems([it.id])} />
        {it.type === 'image' && <IconBtn icon="flip" title="Отразить" active={it.flipX} onClick={() => set({ flipX: !it.flipX })} />}
        <IconBtn icon={it.locked ? 'lock' : 'unlock'} title="Заблокировать" active={it.locked} onClick={() => set({ locked: !it.locked })} />
        <IconBtn icon="eyeoff" title="Скрыть" onClick={() => set({ hidden: true })} />
        <IconBtn icon="trash" title="Удалить" onClick={() => removeItems([it.id])} />
      </div>
      <div className="btn-row">
        <IconBtn icon="top" title="На передний план" onClick={() => reorder([it.id], 'top')} />
        <IconBtn icon="up" title="Выше" onClick={() => reorder([it.id], 'up')} />
        <IconBtn icon="down" title="Ниже" onClick={() => reorder([it.id], 'down')} />
        <IconBtn icon="bottom" title="На задний план" onClick={() => reorder([it.id], 'bottom')} />
      </div>
    </aside>
  );
}

/* ---------- связь с программой ---------- */

const TAGS: Array<[string, string]> = [['', 'нет'], ['wc', 'Туалет'], ['canteen', 'Буфет'], ['stairs', 'Лестница']];

function LinkSection({ item }: { item: Item }) {
  const schedule = useStore((s) => s.project.schedule);
  const project = useStore((s) => s.project);
  const here = schedule.filter((e) => e.locationId === item.id);
  const raw = project.career.partners.find((p) => p.itemId === item.id);
  const partner = raw && partnerView(project, raw);
  return (
    <>
      <h4>Связи</h4>
      <TextField label="Зона (например: правое крыло)" owner={item.id} value={item.zone ?? ''} onCommit={(v) => patchItems([item.id], { zone: v || undefined })} />
      <label className="field wide"><span>Тег быстрой кнопки</span>
        <select value={item.tag ?? ''} onChange={(e) => patchItems([item.id], { tag: e.target.value || undefined })}>
          {TAGS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          {item.tag && !TAGS.some(([k]) => k === item.tag) && <option value={item.tag}>{item.tag}</option>}
        </select>
      </label>
      <p className="muted">{here.length} мероприятий{partner && `, стенд «${partner.name}»`}</p>
      <div className="btn-row">
        <button className="btn" onClick={() => { const id = uid(); store.commit((p) => ({ ...p, schedule: [...p.schedule, { id, title: 'Новое мероприятие', start: p.event.start, end: p.event.start, category: p.categories[0]?.id ?? '', locationId: item.id, status: 'normal' }] })); store.set({ section: 'schedule', scheduleSel: id }); }}><Icon name="calendar" size={18} />Добавить мероприятие</button>
        {here.length > 0 && <button className="btn" onClick={() => store.set({ section: 'schedule', scheduleSel: here[0].id })}>К программе</button>}
      </div>
    </>
  );
}

/* ---------- рамка вокруг картинки ---------- */

function FrameSection({ item }: { item: Item }) {
  const fr = item.frame;
  const asset = useStore((s) => (item.assetId ? s.project.assets[item.assetId] : undefined));
  const toggle = () => {
    if (fr?.on) {
      patchItems([item.id], { frame: { ...fr, on: false }, h: asset ? (item.w * asset.height) / asset.width : item.h });
    } else {
      const d = Math.max(item.w, item.h);
      patchItems([item.id], { frame: { ...defaultFrame(), ...(fr || {}), on: true }, w: d, h: d });
    }
  };
  const set = (patch: Partial<NonNullable<Item['frame']>>) => patchItems([item.id], { frame: { ...(fr || defaultFrame()), ...patch } });
  return (
    <>
      <h4>Обводка</h4>
      <button className={'btn block' + (fr?.on ? ' active' : '')} onClick={toggle}><Icon name="frame" />{fr?.on ? 'Рамка включена' : 'Добавить рамку 1:1'}</button>
      {fr?.on && (
        <>
          <div className="fields">
            <NumField label="Скругление %" owner={item.id} value={fr.radius * 100} min={0} max={50} onCommit={(v) => set({ radius: v / 100 })} />
            <NumField label="Отступ %" owner={item.id} value={fr.padding * 100} min={0} max={40} onCommit={(v) => set({ padding: v / 100 })} />
            <label className="field"><span>Фон</span><input type="color" value={fr.fill} onChange={(e) => set({ fill: e.target.value })} /></label>
            <label className="field"><span>Линия</span><input type="color" value={fr.stroke} onChange={(e) => set({ stroke: e.target.value })} /></label>
          </div>
          <label className="check compact"><input type="checkbox" checked={fr.shadow} onChange={(e) => set({ shadow: e.target.checked })} />Мягкая тень</label>
        </>
      )}
    </>
  );
}

/* ---------- переход между этажами (лестница / лифт) ---------- */

function NavSection({ item }: { item: Item }) {
  const items = useStore((s) => s.project.items);
  const nav = item.nav;
  const [pick, setPick] = useState('');
  if (!nav) {
    return (
      <>
        <h4>Навигация</h4>
        <label className="check compact"><input type="checkbox" checked={false} onChange={() => patchItems([item.id], { nav: { kind: 'stairs', links: [] } })} />Это переход между этажами (лестница, лифт)</label>
      </>
    );
  }
  const others = items.filter((i) => i.nav && i.id !== item.id && !nav.links.includes(i.id) && !store.state.project.floors[i.floorId]?.hidden);
  const linked = nav.links.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[];
  const dir = (o: Item) => { const d = floorLevel(o.floorId) - floorLevel(item.floorId); return d > 0 ? '↑' : d < 0 ? '↓' : '→'; };
  return (
    <>
      <h4>Переход между этажами</h4>
      <div className="seg">
        {([['stairs', 'Лестница'], ['elevator', 'Лифт'], ['passage', 'Переход']] as const).map(([k, t]) => (
          <button key={k} className={nav.kind === k ? 'on' : ''} onClick={() => patchItems([item.id], { nav: { ...nav, kind: k } })}>{t}</button>
        ))}
      </div>
      <label className="check compact"><input type="checkbox" checked={!!nav.closed} onChange={(e) => patchItems([item.id], { nav: { ...nav, closed: e.target.checked || undefined } })} />Закрыта для посетителей</label>
      {linked.length === 0 && <p className="warn">Пока ни с чем не связана — маршрут через неё не пойдёт.</p>}
      <ul className="list">
        {linked.map((o) => (
          <li key={o.id}>
            <span className="grow">{dir(o)} {floorTitle(o.floorId)} · {o.name}</span>
            <button className="mini" aria-label="Убрать связь" onClick={() => unlinkConnectors(item.id, o.id)}><Icon name="close" size={16} /></button>
          </li>
        ))}
      </ul>
      <label className="field wide">
        <span>Связать с…</span>
        <select value={pick} onChange={(e) => { if (e.target.value) linkConnectors(item.id, e.target.value); setPick(''); }}>
          <option value="">— выберите метку —</option>
          {floorOrder(store.state.project).slice().reverse().map((fid) => {
            const list = others.filter((o) => o.floorId === fid);
            return list.length ? <optgroup key={fid} label={floorTitle(fid)}>{list.map((o) => <option key={o.id} value={o.id}>{dir(o)} {o.name}</option>)}</optgroup> : null;
          })}
        </select>
      </label>
      <button className="btn block" onClick={() => { unlinkAll(item); patchItems([item.id], { nav: undefined }); }}>Это не переход</button>
    </>
  );
}

function unlinkAll(item: Item) { item.nav?.links.forEach((l) => unlinkConnectors(item.id, l)); }


/* ---------- вкладка «Этажи»: видимость блоков, свои подложки, конфиг ---------- */

const ROLE_LABEL: Record<string, string> = { base: 'Основа', block: 'Блок (скрываемый)', walkable: 'Проходимая область', obstacle: 'Перегородки', places: 'Места', ignore: 'Не использовать' };

function FloorsTab() {
  const project = useStore((s) => s.project);
  const floorId = useStore((s) => s.floorId);
  const floorSel = useStore((s) => s.floorSel);
  const showWalkable = useStore((s) => s.showWalkable);
  const order = floorOrder(project);
  const onAll = floorId === 'all';
  const cur = (onAll && floorSel && project.floors[floorSel] ? floorSel : null) ?? (onAll ? order[0] : floorId);
  const fileNew = useRef<HTMLInputElement>(null);
  const fileRep = useRef<HTMLInputElement>(null);
  const [cfgOpen, setCfgOpen] = useState(false);

  const readSvg = async (f: File) => {
    if (!/svg/i.test(f.type) && !/\.svg$/i.test(f.name)) throw new Error('Нужен файл SVG');
    return f.text();
  };
  const fs = cur ? project.floors[cur] : undefined;
  const blocks = fs && cur ? parseFloor(cur, fs).groups.filter((g) => g.role === 'block' || g.role === 'base') : [];
  return (
    <>
      <h3>Этажи проекта</h3>
      <ul className="list floors-list">
        {order.slice().reverse().map((id) => {
          const fs = project.floors[id];
          return (
            <li key={id} className={(id === cur ? 'sel' : '') + (fs.hidden ? ' off' : '')}>
              <button className="name" onClick={() => store.set(onAll ? { floorSel: id } : { floorId: id, floorSel: id })}><Icon name="layers" size={18} /><span>{fs.title}</span></button>
              <button className="mini" aria-label={fs.hidden ? 'Показать этаж' : 'Скрыть этаж'} title={fs.hidden ? 'Показать этаж' : 'Скрыть этаж'} onClick={() => { if (!fs.hidden && floorId === id) store.set({ floorId: 'all' }); setFloor(id, { hidden: !fs.hidden }); }}><Icon name={fs.hidden ? 'eyeoff' : 'eye'} size={16} /></button>
              <button className="mini" aria-label="Выше" title="Поднять этаж" onClick={() => moveFloor(id, 1)}><Icon name="up" size={16} /></button>
              <button className="mini" aria-label="Удалить этаж" disabled={order.length <= 1} onClick={() => askConfirm({ title: `Удалить «${fs.title}»?`, text: 'Подложка и все объекты на этом этаже будут удалены. Можно отменить кнопкой «Отменить».', ok: 'Удалить', run: () => deleteFloor(id) })}><Icon name="trash" size={16} /></button>
            </li>
          );
        })}
      </ul>
      <button className="btn block" onClick={() => fileNew.current?.click()}><Icon name="plus" />Загрузить подложку этажа (SVG)</button>
      <input ref={fileNew} type="file" hidden accept=".svg,image/svg+xml" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        try { addFloor(await readSvg(f), f.name.replace(/\.[^.]+$/, '')); } catch (err) { store.toast((err as Error).message); }
      }} />

      {fs && cur && (
        <div>
          <h3>{onAll ? `Блоки подложки «${fs.title}»` : 'Блоки подложки'}</h3>
          <ul className="list">
            {blocks.map((g) => (
              <li key={g.id}>
                <span className="grow">{g.title}</span>
                {g.role === 'base' ? <span className="chip">основа</span> : (
                  <button className={'switch' + (fs.hiddenGroups.includes(g.id) ? '' : ' on')} role="switch" aria-checked={!fs.hiddenGroups.includes(g.id)} aria-label={g.title} onClick={() => toggleGroup(cur, g.id)}><i /></button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <label className="check compact"><input type="checkbox" checked={showWalkable} onChange={(e) => store.set({ showWalkable: e.target.checked })} />Показать зоны навигации</label>

      {fs && cur && (
        <>
          <button className={'btn block' + (cfgOpen ? ' active' : '')} onClick={() => setCfgOpen(!cfgOpen)}>Настройка этажа «{fs.title}»</button>
          {cfgOpen && <FloorConfig floorId={cur} onReplace={() => fileRep.current?.click()} />}
          <input ref={fileRep} type="file" hidden accept=".svg,image/svg+xml" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            try { replaceFloorSvg(cur, await readSvg(f)); store.toast('Подложка заменена'); } catch (err) { store.toast((err as Error).message); }
          }} />
        </>
      )}
    </>
  );
}

function FloorConfig({ floorId, onReplace }: { floorId: string; onReplace: () => void }) {
  const project = useStore((s) => s.project);
  const fs = project.floors[floorId];
  const parsed = parseFloor(floorId, fs);
  const blockIds = parsed.groups.filter((g) => g.role === 'block');
  const userPlaces = fs.places ?? [];
  const svgPlaces = placeDefs(project, floorId).filter((p) => !userPlaces.some((u) => u.id === p.id));
  return (
    <div className="cfg">
      <details className="cfg-sec" open>
        <summary>Параметры</summary>
        <TextField label="Название этажа" owner={floorId} value={fs.title ?? ''} onCommit={(v) => setFloor(floorId, { title: v })} />
        <div className="fields">
          <NumField label="Уровень (−1, 1, 2…)" owner={floorId} value={fs.level ?? 0} onCommit={(v) => setFloor(floorId, { level: Math.round(v) })} />
          <TextField label="Подпись на кнопке" owner={floorId} value={fs.short ?? ''} onCommit={(v) => setFloor(floorId, { short: v || undefined })} />
          <NumField label="Сдвиг X (все этажи)" owner={floorId} value={fs.ox ?? 0} onCommit={(v) => setFloor(floorId, { ox: v })} />
          <NumField label="Сдвиг Y (все этажи)" owner={floorId} value={fs.oy ?? 0} onCommit={(v) => setFloor(floorId, { oy: v })} />
        </div>
        <button className="btn block" onClick={onReplace}><Icon name="upload" />Заменить файл подложки</button>
      </details>

      <details className="cfg-sec">
        <summary>Группы SVG<i>{parsed.groups.length}</i></summary>
        {parsed.groups.map((g) => (
          <div key={g.id} className="grp-cfg">
            <TextField label={g.id || '(без id)'} owner={floorId + ':' + g.id} value={g.title} onCommit={(v) => setGroupCfg(floorId, g.id, { title: v })} />
            {(g.role === 'base' || g.role === 'block') && <label className="check compact"><input type="checkbox" checked={g.walk} onChange={(e) => setGroupCfg(floorId, g.id, { walk: e.target.checked })} />Проходимая по заливке</label>}
            <div className="two">
              <select value={g.role} onChange={(e) => setGroupCfg(floorId, g.id, { role: e.target.value as never })}>
                {Object.entries(ROLE_LABEL).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>
              {(g.role === 'walkable' || g.role === 'obstacle' || g.role === 'places') && (
                <select value={g.forGroup} onChange={(e) => setGroupCfg(floorId, g.id, { for: e.target.value })}>
                  <option value="">всегда</option>
                  {blockIds.map((b) => <option key={b.id} value={b.id}>с блоком: {b.title}</option>)}
                </select>
              )}
            </div>
          </div>
        ))}
      </details>

      <details className="cfg-sec">
        <summary>Места для навигатора<i>{svgPlaces.length + userPlaces.length}</i></summary>
        {svgPlaces.map((p) => <div key={p.id} className="place-ro"><b>{p.title}</b><span>из SVG</span></div>)}
      {userPlaces.map((p) => (
        <div key={p.id} className="place-row">
          <TextField label="Название" owner={floorId + ':' + p.id} value={p.title} onCommit={(v) => patchPlace(floorId, p.id, { title: v })} />
          <div className="fields">
            <NumField label="X" owner={floorId + ':' + p.id} value={p.x} onCommit={(v) => patchPlace(floorId, p.id, { x: v })} />
            <NumField label="Y" owner={floorId + ':' + p.id} value={p.y} onCommit={(v) => patchPlace(floorId, p.id, { y: v })} />
            <NumField label="Радиус" owner={floorId + ':' + p.id} value={p.r} min={5} onCommit={(v) => patchPlace(floorId, p.id, { r: v })} />
            <label className="field"><span>Блок</span>
              <select value={p.group ?? ''} onChange={(e) => patchPlace(floorId, p.id, { group: e.target.value || undefined })}>
                <option value="">всегда</option>
                {blockIds.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
              </select>
            </label>
          </div>
          <button className="btn block" onClick={() => deletePlace(floorId, p.id)}><Icon name="trash" size={18} />Удалить место</button>
        </div>
      ))}
      <button className="btn block" onClick={() => {
        const c = viewApi.centerLocal(); const vb = parsed.viewBox;
        addPlace(floorId, { title: 'Новое место', x: c.floorId === floorId ? c.x : vb.x + vb.w / 2, y: c.floorId === floorId ? c.y : vb.y + vb.h / 2, r: Math.max(30, vb.w * 0.025) });
        store.set({ showWalkable: true });
      }}><Icon name="pin" size={18} />Добавить место</button>
      </details>
    </div>
  );
}
