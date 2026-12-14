import type { Project } from './types';
import { store } from './store';
import { exportProject, importProject } from './io';
import { createProject } from './project';
import { readEventFile, writeEventFile, isTauri } from './platform';
import { kvGet, kvSet, kvDel, kvKeys } from './kv';
import { uid } from './util';

const K_INDEX = 'index';
const K_ACTIVE = 'active';
const keyOf = (id: string) => 'p:' + id;

/** запись в списке проектов: чтобы не открывать сам проект ради списка */
export interface ProjectMeta { id: string; name: string; updated: number; created: number; events: number; items: number; }

let activeId: string | null = null;
let metas: ProjectMeta[] = [];
let indexLoaded = false;

async function readIndex(): Promise<ProjectMeta[]> {
  if (!indexLoaded) { metas = (await kvGet<ProjectMeta[]>(K_INDEX)) ?? []; indexLoaded = true; }
  return metas;
}

async function writeIndex(): Promise<void> { await kvSet(K_INDEX, metas); }

/** старые версии хранили один проект под ключом `project` / `project:<sha>` — переносим в список */
async function migrateLegacy(): Promise<void> {
  const keys = await kvKeys();
  if (keys.includes(K_INDEX)) return;
  const legacy = keys.filter((k) => k === 'project' || k.startsWith('project:'));
  const now = Date.now();
  const migrated: ProjectMeta[] = [];
  for (const key of legacy) {
    const p = await kvGet<Project>(key);
    if (!p) continue;
    await kvSet(keyOf(key), p);
    migrated.push({ id: key, name: p.name ?? 'Проект', updated: now, created: now, events: p.schedule?.length ?? 0, items: p.items?.length ?? 0 });
  }
  if (migrated.length) {
    const active = legacy.includes('project') ? 'project' : legacy[0];
    await kvSet(K_INDEX, migrated);
    await kvSet(K_ACTIVE, active);
    for (const key of legacy) await kvDel(key);
  }
  metas = migrated;
  indexLoaded = true;
}

export const activeProjectId = () => activeId;

/** все проекты, свежие сверху */
export async function listProjects(): Promise<ProjectMeta[]> {
  await readIndex();
  return [...metas].sort((a, b) => b.updated - a.updated);
}

export async function readProject(id: string): Promise<Project | null> {
  return (await kvGet<Project>(keyOf(id))) ?? null;
}

/** сделать проект активным: текущий сначала досохраняется под своим id */
export async function beginProject(id: string): Promise<void> {
  await flushSave();
  activeId = id;
  await kvSet(K_ACTIVE, id);
}

/** новый проект: id, запись в список, активный */
export async function beginFresh(p: Project): Promise<string> {
  await flushSave();
  const id = uid();
  activeId = id;
  const now = Date.now();
  metas = [...metas.filter((m) => m.id !== id), { id, name: p.name, updated: now, created: now, events: p.schedule.length, items: p.items.length }];
  await kvSet(keyOf(id), p);
  await kvSet(K_ACTIVE, id);
  await writeIndex();
  return id;
}

/** правка проекта из истории (переименование): содержимое и список, дата обновления не двигается */
export async function putProject(id: string, p: Project): Promise<void> {
  await kvSet(keyOf(id), p);
  await readIndex();
  metas = metas.map((m) => (m.id === id ? { ...m, name: p.name, events: p.schedule.length, items: p.items.length } : m));
  await writeIndex();
}

export async function forgetProject(id: string): Promise<void> {
  await readIndex();
  await kvDel(keyOf(id));
  metas = metas.filter((m) => m.id !== id);
  await writeIndex();
  if (activeId === id) { activeId = null; await kvSet(K_ACTIVE, null); }
}

let timer = 0;
let dirty = false;
let active: Promise<boolean> | null = null;
let protectEventFile = false;

export const hasPendingSave = () => dirty || active !== null;

async function saveLocal(project: Project): Promise<void> {
  await readIndex();
  const id = activeId ?? (activeId = uid());
  await kvSet(keyOf(id), project);
  const prev = metas.find((m) => m.id === id);
  const meta: ProjectMeta = { id, name: project.name, updated: Date.now(), created: prev?.created ?? Date.now(), events: project.schedule.length, items: project.items.length };
  metas = prev ? metas.map((m) => (m.id === id ? meta : m)) : [...metas, meta];
  await writeIndex();
  await kvSet(K_ACTIVE, id);
}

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

/** перезаписать event.dodmap открытым проектом (смена проекта в Tauri) */
export async function rewriteEventFile(project: Project): Promise<boolean> {
  if (!isTauri() || protectEventFile) return true;
  try {
    const blob = await exportProject(project);
    await writeEventFile(new Uint8Array(await blob.arrayBuffer()));
    return true;
  } catch (e) {
    console.warn('event.dodmap', e);
    store.toast('Не удалось записать event.dodmap');
    return false;
  }
}

async function bundledMap(): Promise<File> {
  const response = await fetch('/event.dodmap', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Не удалось загрузить стартовую карту event.dodmap');
  return new File([await response.blob()], 'event.dodmap');
}

const byUpdated = (a: ProjectMeta, b: ProjectMeta) => b.updated - a.updated;

/**
 * Загрузка при старте. Редактор всегда показывает список проектов (start),
 * киоск открывает активный проект напрямую. В Tauri источник активного
 * проекта — файл event.dodmap (его можно заменить снаружи), история — IndexedDB.
 */
export async function loadInitialProject(opts: { kiosk: boolean; previous: boolean }): Promise<{ project: Project; initialize: boolean; start: boolean }> {
  await migrateLegacy();
  const idx = await readIndex();
  const active = await kvGet<string>(K_ACTIVE);
  if (active && idx.some((m) => m.id === active)) activeId = active;
  else activeId = null;

  const openActive = async (): Promise<Project | null> => (activeId ? await readProject(activeId) : null);
  const openLatest = async (): Promise<Project | null> => {
    const latest = [...idx].sort(byUpdated)[0];
    if (!latest) return null;
    const p = await readProject(latest.id);
    if (p) { activeId = latest.id; await kvSet(K_ACTIVE, latest.id); }
    return p;
  };

  if (isTauri()) {
    try {
      const bytes = await readEventFile();
      if (bytes) {
        const project = await importProject(new File([bytes as unknown as BlobPart], 'event.dodmap'));
        if (activeId && idx.some((m) => m.id === activeId)) {
          // файл — источник активного проекта: имя и размеры в списке сверяем с ним
          metas = metas.map((m) => (m.id === activeId ? { ...m, name: project.name, events: project.schedule.length, items: project.items.length } : m));
          await writeIndex();
        } else {
          // файла ещё нет в истории — регистрируем как активный проект
          const id = uid();
          activeId = id;
          const now = Date.now();
          metas = [...metas, { id, name: project.name, updated: now, created: now, events: project.schedule.length, items: project.items.length }];
          await kvSet(keyOf(id), project);
          await kvSet(K_ACTIVE, id);
          await writeIndex();
        }
        return { project, initialize: false, start: !opts.kiosk && !opts.previous };
      }
    } catch (e) {
      const message = 'Не удалось открыть event.dodmap. ' + (e instanceof Error ? e.message : String(e));
      const local = await openActive();
      if (!local) throw new Error(message);
      protectEventFile = true;
      store.set({ recoveryNotice: message + ' Открыта локальная копия. Правки сохраняются только в ней.' });
      return { project: local, initialize: false, start: !opts.kiosk && !opts.previous };
    }
  }

  const local = await openActive() ?? await openLatest();
  if (local) return { project: local, initialize: false, start: !opts.kiosk && !opts.previous };
  if (opts.kiosk) {
    const project = await importProject(await bundledMap());
    return { project, initialize: true, start: false };
  }
  return { project: createProject(), initialize: false, start: true };
}