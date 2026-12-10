import type { Project } from './types';
import { store } from './store';
import { exportProject, importProject } from './io';
import { readEventFile, writeEventFile, isTauri } from './platform';

const DB = 'mirea-infomap';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveLocal(project: Project): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(project, 'project');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function loadLocal(): Promise<Project | null> {
  try {
    const db = await open();
    const value = await new Promise<Project | null>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get('project');
      req.onsuccess = () => resolve((req.result as Project) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  } catch { return null; }
}

let timer = 0;
let busy = false;
let again = false;

async function flush() {
  if (busy) { again = true; return; }
  busy = true;
  store.set({ saveState: 'saving' });
  try {
    const project = store.state.project;
    await saveLocal(project);
    if (isTauri()) {
      const blob = await exportProject(project);
      const ok = await writeEventFile(new Uint8Array(await blob.arrayBuffer()));
      if (!ok) throw new Error('не удалось записать файл мероприятия');
    }
    store.set({ saveState: 'saved' });
  } catch (e) {
    console.warn('Сохранение', e);
    store.set({ saveState: 'error' });
  }
  busy = false;
  if (again) { again = false; void flush(); }
}

/** отложенное сохранение: браузерное хранилище + файл в папке данных (в Tauri) */
export function scheduleSave() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { void flush(); }, 900);
}

/** при запуске: файл мероприятия из папки данных главнее браузерного хранилища */
export async function loadInitialProject(): Promise<Project | null> {
  const bytes = await readEventFile();
  if (bytes) {
    try { return await importProject(new File([bytes as unknown as BlobPart], 'event.dodmap')); } catch (e) { console.warn('event.dodmap повреждён, берём локальную копию', e); }
  }
  return loadLocal();
}
