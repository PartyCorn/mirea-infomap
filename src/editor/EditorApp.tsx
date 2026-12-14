import { useEffect, useRef } from 'react';
import { MapCanvas, viewApi } from '../map/MapCanvas';
import { Icon } from '../ui/Icon';
import { IconBtn, Inspector, LeftPanel, addFiles } from './MapPanels';
import { Text } from './forms';
import { ScheduleEditor } from './ScheduleEditor';
import { ContentEditor } from './ContentEditor';
import { SettingsEditor } from './SettingsEditor';
import { StartScreen } from './StartScreen';
import { duplicateItems, patchItems, removeItems, store, useStore, type EditorSection } from '../core/store';
import { chooseAndImport, exportToFile, importFile } from '../core/transfer';
import { exitEditor } from '../kiosk/secret';
import { flushSave } from '../core/persist';
import { quitApp, isTauri } from '../core/platform';
import { checkUpdate } from '../core/update';
import { askConfirm } from '../core/store';
import mireaLogo from '../assets/mirea-logo.png';

const SECTIONS: Array<[EditorSection, string, string]> = [['map', 'Карта', 'map'], ['schedule', 'Программа', 'calendar'], ['content', 'Содержимое', 'list'], ['settings', 'Настройки', 'gear']];

export function EditorApp() {
  const section = useStore((s) => s.section);
  const kiosk = useStore((s) => s.kiosk);
  const floorId = useStore((s) => s.floorId);
  const floorIds = useStore((s) => s.project.floorOrder);
  const floorsMap = useStore((s) => s.project.floors);
  const name = useStore((s) => s.project.name);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const multi = useStore((s) => s.multi);
  const hasSel = useStore((s) => s.selection.length > 0);
  const showWalkable = useStore((s) => s.showWalkable);
  const pickHere = useStore((s) => s.nav.pick === 'here');
  const start = useStore((s) => s.start);
  const importRef = useRef<HTMLInputElement>(null);

  // один раз за сессию: тихо подсказываем, если на GitHub вышла новая версия
  const updChecked = useRef(false);
  useEffect(() => {
    if (updChecked.current) return;
    updChecked.current = true;
    const t = window.setTimeout(() => void checkUpdate(true), 5000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const textual = (t: HTMLElement | null) => !!t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'color', 'button', 'file'].includes((t as HTMLInputElement).type)));
    const onKey = (e: KeyboardEvent) => {
      if (textual(e.target as HTMLElement)) return;
      const st = store.state;
      if (st.start) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) store.redo(); else store.undo(); return; }
      if (mod && e.code === 'KeyY') { e.preventDefault(); store.redo(); return; }
      if (st.section !== 'map') return;
      if (mod && e.code === 'KeyD' && st.selection.length) { e.preventDefault(); duplicateItems(st.selection); }
      else if (mod && e.code === 'KeyA') { e.preventDefault(); store.set({ selection: st.project.items.filter((i) => (st.floorId === 'all' || i.floorId === st.floorId) && !st.project.floors[i.floorId]?.hidden && !i.hidden).map((i) => i.id) }); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && st.selection.length) { e.preventDefault(); removeItems(st.selection); }
      else if (e.key === 'Escape') store.set({ selection: [], nav: { ...st.nav, pick: null } });
      else if (e.key.startsWith('Arrow') && st.selection.length) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const movable = st.project.items.filter((it) => st.selection.includes(it.id) && !it.locked);
        if (!movable.length) return;
        patchItems(movable.map((it) => it.id), (it) => ({ x: it.x + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0), y: it.y + (e.key === 'ArrowDown' ? d : e.key === 'ArrowUp' ? -d : 0) }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      const files = e.dataTransfer?.files;
      if (!files?.length) return;
      e.preventDefault();
      const f = files[0];
      if (/\.(dodmap|zip)$/i.test(f.name)) void importFile(f);
      else if (store.state.section === 'map') void addFiles(files);
    };
    window.addEventListener('dragover', over); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);

  const toPreview = () => { store.set({ mode: 'view', selection: [], multi: false }); store.resetKiosk(); };
  const closeApp = () => askConfirm({ title: 'Закрыть приложение?', text: 'Киоск придётся запустить заново.', ok: 'Закрыть', run: async () => { if (await flushSave()) await quitApp(); } });
  const toStart = () => { void flushSave().then(() => store.set({ start: true, selection: [] })); };

  if (start) return <StartScreen />;

  return (
    <div className="app edit">
      <header className="topbar">
        <div className="brand">
          <span className="logo"><img src={mireaLogo} alt="" draggable={false} /></span>
        </div>
        <div className="segmented" role="tablist">
          {SECTIONS.map(([id, t, ic]) => <button key={id} role="tab" aria-selected={section === id} className={section === id ? 'on' : ''} onClick={() => store.set({ section: id })}><Icon name={ic} size={18} /><span className="lbl">{t}</span></button>)}
        </div>
        <div className="proj-name"><Text value={name} ariaLabel="Название проекта" onCommit={(value) => store.commit((p) => ({ ...p, name: value }))} /></div>
        <div className="spacer" />
        <div className="actions">
          <IconBtn icon="undo" title="Отменить (Ctrl+Z)" disabled={!canUndo} onClick={() => store.undo()} />
          <IconBtn icon="redo" title="Повторить (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => store.redo()} />
          {section === 'map' && <IconBtn icon="multi" title="Выбор нескольких объектов" active={multi} onClick={() => store.set({ multi: !multi })} />}
          <span className="sep" />
          <IconBtn icon="download" title="Сохранить в файл .dodmap" label="Сохранить" onClick={() => void exportToFile()} />
          <IconBtn icon="upload" title="Загрузить файл .dodmap" label="Загрузить" onClick={() => void chooseAndImport(importRef.current)} />
          <IconBtn icon="list" title="Все проекты" label="Проекты" onClick={toStart} />
          <input ref={importRef} type="file" hidden accept=".dodmap,.zip" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} />
        </div>
        <button className="btn primary" onClick={kiosk ? () => exitEditor() : toPreview}><Icon name={kiosk ? 'power' : 'view'} size={18} /><span className="lbl">{kiosk ? 'Выйти в киоск' : 'Просмотр'}</span></button>
        {kiosk && isTauri() && <IconBtn icon="close" title="Закрыть приложение" onClick={closeApp} />}
      </header>

      {section === 'map' && (
        <main className="workspace">
          <LeftPanel />
          <section className="stage">
            <MapCanvas />
            {pickHere ? (
              <div className="zones-hint">
                <span>Выберите место, где стоит этот экран</span>
                <button onClick={() => store.set({ nav: { ...store.state.nav, pick: null } })}>Отмена</button>
              </div>
            ) : showWalkable && (
              <div className="zones-hint">
                <span>Отображаются зоны навигации</span>
                <button onClick={() => store.set({ showWalkable: false })}>Отключить</button>
              </div>
            )}
            <nav className="floor-tabs" aria-label="Этажи">
              <button className={floorId === 'all' ? 'on' : ''} onClick={() => store.set({ floorId: 'all' })}>Все этажи</button>
              {[...(floorIds ?? [])].filter((id) => !floorsMap[id]?.hidden).reverse().map((id) => <button key={id} className={id === floorId ? 'on' : ''} onClick={() => store.set({ floorId: id, floorSel: id })}>{floorsMap[id]?.title ?? id}</button>)}
            </nav>
            <div className="zoom-controls">
              <IconBtn icon="plus" title="Приблизить" onClick={() => viewApi.zoom(1.4)} />
              <IconBtn icon="minus" title="Отдалить" onClick={() => viewApi.zoom(1 / 1.4)} />
              <IconBtn icon="fit" title="Вписать в экран" onClick={() => viewApi.fit()} />
            </div>
            {hasSel && <div className="quick-actions"><IconBtn icon="copy" title="Дублировать" onClick={() => duplicateItems(store.state.selection)} /><IconBtn icon="trash" title="Удалить" onClick={() => removeItems(store.state.selection)} /></div>}
          </section>
          <Inspector />
        </main>
      )}
      {section === 'schedule' && <main className="page"><ScheduleEditor /></main>}
      {section === 'content' && <main className="page"><ContentEditor /></main>}
      {section === 'settings' && <main className="page"><SettingsEditor /></main>}
    </div>
  );
}
