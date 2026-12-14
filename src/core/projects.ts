import { store } from './store';
import { beginFresh, beginProject, flushSave, forgetProject, putProject, readProject, rewriteEventFile, scheduleSave, activeProjectId } from './persist';
import { projectFromTemplate, type TemplateInfo } from './templates';

/** открыть проект из истории: текущий досохраняется под своим id, файл киоска перезаписывается */
export async function openProject(id: string): Promise<void> {
  if (id === activeProjectId()) { store.set({ start: false }); return; }
  const p = await readProject(id);
  if (!p) throw new Error('Проект не найден');
  await beginProject(id);
  store.loadProject(p);
  await rewriteEventFile(p);
  store.set({ start: false });
}

/** новый проект из шаблона (встроенного или сохранённого локально) */
export async function createFromTemplate(t: TemplateInfo): Promise<void> {
  const p = await projectFromTemplate(t);
  await beginFresh(p);
  store.loadProject(p);
  scheduleSave();
  await flushSave();
  await rewriteEventFile(store.state.project);
  store.set({ start: false });
}

export async function renameProject(id: string, name: string): Promise<void> {
  const v = name.trim();
  if (!v) return;
  if (id === activeProjectId()) { store.commit((p) => ({ ...p, name: v })); return; }
  const p = await readProject(id);
  if (!p) throw new Error('Проект не найден');
  await putProject(id, { ...p, name: v });
}

/** удалить проект из истории; активный удаляется последним — выбор станет обязателен */
export async function removeProject(id: string): Promise<void> {
  await flushSave();
  await forgetProject(id);
}
