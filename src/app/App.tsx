import { useEffect, useState } from 'react';
import { KioskApp } from '../kiosk/KioskApp';
import { PointerTrail } from '../kiosk/PointerTrail';
import { EditorApp } from '../editor/EditorApp';
import { store, useStore } from '../core/store';
import { flushSave, hasPendingSave, loadInitialProject, scheduleSave } from '../core/persist';
import { isTauri, launchInfo, quitApp } from '../core/platform';
import { useRoutePlanner } from '../map/routing';

async function boot() {
  const info = await launchInfo();
  const previous = new URLSearchParams(location.search).has('previous');
  const { project, initialize, start } = await loadInitialProject({ kiosk: info.kiosk, previous });
  store.set({ kiosk: info.kiosk, dataDir: info.dataDir, start });
  store.loadProject(project);
  const pref = localStorage.getItem('dod.mode');
  store.set({ mode: info.kiosk || (!start && pref === 'view') ? 'view' : 'edit' });
  if (!info.kiosk) store.set({ sim: { on: true, paused: false, speed: 1, anchorReal: Date.now(), anchorMin: 12 * 60 + 15 } });
  store.resetKiosk();
  if (initialize) scheduleSave();
}

export function App() {
  const [bootError, setBootError] = useState('');
  const recoveryNotice = useStore((s) => s.recoveryNotice);
  const saveFailed = useStore((s) => s.saveState === 'error');
  const mode = useStore((s) => s.mode);
  const ready = useStore((s) => s.ready);
  const kiosk = useStore((s) => s.kiosk);
  const toast = useStore((s) => s.toast);
  const confirm = useStore((s) => s.confirm);
  useRoutePlanner();

  useEffect(() => { void boot().catch((e) => setBootError(String(e))); }, []);
  useEffect(() => {
    const commitField = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); };
    if (isTauri()) {
      const listener = import('@tauri-apps/api/window').then(({ getCurrentWindow }) =>
        getCurrentWindow().onCloseRequested(async (event) => {
          event.preventDefault();
          commitField();
          if (await flushSave()) await quitApp();
        }));
      return () => { void listener.then((unlisten) => unlisten()); };
    }
    const hide = () => {
      if (document.visibilityState === 'hidden') { commitField(); void flushSave(); }
    };
    const leave = (e: BeforeUnloadEvent) => {
      commitField();
      if (hasPendingSave()) { void flushSave(); e.preventDefault(); e.returnValue = true; }
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('beforeunload', leave);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('beforeunload', leave); };
  }, []);
  useEffect(() => { if (ready && !kiosk) localStorage.setItem('dod.mode', mode); }, [mode, ready, kiosk]);

  useEffect(() => {
    if (!kiosk) return;
    document.documentElement.classList.add('is-kiosk');
    const block = (e: Event) => e.preventDefault();
    const keys = (e: KeyboardEvent) => { if (e.key === 'F5' || e.key === 'F12' || (e.ctrlKey && ['r', 'p', 's', 'u'].includes(e.key.toLowerCase()))) e.preventDefault(); };
    window.addEventListener('contextmenu', block);
    window.addEventListener('keydown', keys);
    return () => { window.removeEventListener('contextmenu', block); window.removeEventListener('keydown', keys); document.documentElement.classList.remove('is-kiosk'); };
  }, [kiosk]);

  if (bootError) return <div className="splash" role="alert"><div><p>{bootError}</p><button className="btn" onClick={() => location.reload()}>Повторить загрузку</button></div></div>;
  if (!ready) return <div className="splash">Загрузка карты…</div>;
  return (
    <>
      {mode === 'view' ? <KioskApp /> : <EditorApp />}
      {kiosk && <PointerTrail />}
      {saveFailed ? <div className="toast" role="alert">Не удалось сохранить изменения. <button className="btn" onClick={() => void flushSave()}>Повторить</button></div>
        : recoveryNotice && mode === 'edit' ? <div className="recovery-notice" role="status">{recoveryNotice}</div> : null}
      {!saveFailed && toast && <div className="toast" role="status">{toast}</div>}
      {confirm && (
        <div className="modal-back" onClick={() => store.set({ confirm: null })}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>{confirm.title}</h3><p>{confirm.text}</p>
            <div className="modal-actions"><button className="btn" onClick={() => store.set({ confirm: null })}>Отмена</button><button className={'btn primary' + (/удал/i.test(confirm.ok) ? ' danger' : '')} onClick={() => { const run = confirm.run; store.set({ confirm: null }); run(); }}>{confirm.ok}</button></div>
          </div>
        </div>
      )}
    </>
  );
}
