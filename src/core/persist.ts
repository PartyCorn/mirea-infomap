import type { Project } from './types';
import { store } from './store';
import { exportProject, importProject } from './io';
import { sha256 } from './sha256';
import { readEventFile, writeEventFile, isTauri } from './platform';

const DB = 'mirea-infomap';
const STORE = 'kv';
let projectKey = 'project';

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
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(project, projectKey);
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

async function loadLocal(): Promise<Project | null> {
  const db = await open();
  try {
    return await new Promise<Project | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(projectKey);
      tx.oncomplete = () => resolve(req.result ?? null);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

let timer = 0;
let dirty = false;
let active: Promise<boolean> | null = null;
let protectEventFile = false;

export const hasPendingSave = () => dirty || active !== null;

async function drain(): Promise<boolean> {
  store.set({ saveState: 'saving' });
  try {
    while (dirty) {
      dirty = false;
      const project = store.state.project;
      await saveLocal(project);
      if (isTauri() && !protectEventFile) {
        const blob = await exportProject(project);
        if (!await writeEventFile(new Uint8Array(await blob.arrayBuffer()))) throw new Error('Не удалось записать event.dodmap');
      }
    }
    store.set({ saveState: 'saved' });
    return true;
  } catch (e) {
    dirty = true;
    console.warn('Сохранение', e);
    store.set({ saveState: 'error' });
    return false;
  } finally {
    active = null;
  }
}

export function flushSave(): Promise<boolean> {
  window.clearTimeout(timer);
  if (active) return active;
  if (!dirty) return Promise.resolve(true);
  active = drain();
  return active;
}

/** отложенное сохранение: браузерное хранилище + файл в папке данных (в Tauri) */
export function scheduleSave() {
  dirty = true;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { void flushSave(); }, 900);
}

async function bundledMap(): Promise<File> {
  const response = await fetch('/event.dodmap', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Не удалось загрузить стартовую карту event.dodmap');
  return new File([await response.blob()], 'event.dodmap');
}

export async function loadInitialProject(): Promise<{ project: Project; initialize: boolean }> {
  if (!isTauri()) {
    if (new URLSearchParams(location.search).has('previous')) {
      const previous = await loadLocal();
      if (!previous) throw new Error('В этом браузере нет прежней сохранённой карты.');
      return { project: previous, initialize: false };
    }
    // У каждой версии карты на сервере свои правки в браузере.
    const file = await bundledMap();
    const bytes = new Uint8Array(await file.arrayBuffer());
    projectKey = 'project:' + sha256(bytes);
    const local = await loadLocal();
    return { project: local ?? await importProject(file), initialize: false };
  }
  try {
    const bytes = await readEventFile();
    if (bytes) return { project: await importProject(new File([bytes as unknown as BlobPart], 'event.dodmap')), initialize: false };
  } catch (e) {
    const message = 'Не удалось открыть event.dodmap. ' + (e instanceof Error ? e.message : String(e));
    const local = await loadLocal();
    if (!local) throw new Error(message);
    protectEventFile = true;
    store.set({ recoveryNotice: message + ' Открыта локальная копия. Правки сохраняются только в ней.' });
    return { project: local, initialize: false };
  }
  const project = await loadLocal();
  return { project: project ?? await importProject(await bundledMap()), initialize: true };
}
