import { useEffect } from 'react';
import { KioskApp } from '../kiosk/KioskApp';
import { EditorApp } from '../editor/EditorApp';
import { store, useStore } from '../core/store';
import { createProject } from '../core/project';
import { loadInitialProject, scheduleSave } from '../core/persist';
import { launchInfo } from '../core/platform';
import { useRoutePlanner } from '../map/routing';

async function boot() {
  const info = await launchInfo();
  const saved = await loadInitialProject();
  store.set({ kiosk: info.kiosk, dataDir: info.dataDir });
  store.loadProject(saved && saved.schema ? saved : createProject());
  const pref = localStorage.getItem('dod.mode');
  store.set({ mode: info.kiosk ? 'view' : pref === 'view' ? 'view' : 'edit' });
  if (!info.kiosk) store.set({ sim: { on: true, paused: false, speed: 1, anchorReal: Date.now(), anchorMin: 12 * 60 + 15 } });
  store.resetKiosk();
  if (!saved) scheduleSave();
}

export function App() {
  const mode = useStore((s) => s.mode);
  const ready = useStore((s) => s.ready);
  const kiosk = useStore((s) => s.kiosk);
  const toast = useStore((s) => s.toast);
  const confirm = useStore((s) => s.confirm);
  useRoutePlanner();

  useEffect(() => { void boot(); }, []);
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

  if (!ready) return <div className="splash">Загрузка карты…</div>;
  return (
    <>
      {mode === 'view' ? <KioskApp /> : <EditorApp />}
      {toast && <div className="toast" role="status">{toast}</div>}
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
