import { askConfirm, store } from './store';
import { exportProject, importProject } from './io';
import { isTauri, pickProjectFile, saveFileAs } from './platform';
import { createProject } from './project';
import type { Project } from './types';

const safeName = (s: string) => (s || 'event').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);

/** сохранить всё мероприятие одним файлом .dodmap (карта, расписание, картинки, настройки) */
export async function exportToFile() {
  try {
    const blob = await exportProject(store.state.project);
    const r = await saveFileAs(blob, `${safeName(store.state.project.name)}.dodmap`);
    if (r === 'saved') store.toast('Файл сохранён. Скопируйте его на другой компьютер и откройте через «Загрузить».');
  } catch (e) { store.toast('Не удалось сохранить: ' + (e as Error).message); }
}

/** принять файл проекта: показать подтверждение и заменить текущий */
export async function importFile(file: File, silent = false) {
  try {
    const project: Project = await importProject(file);
    const apply = () => { store.commit(() => project); store.set({ selection: [] }); store.toast('Мероприятие загружено'); };
    if (silent) apply();
    else askConfirm({ title: 'Загрузить файл?', text: `Текущие данные будут заменены мероприятием «${project.name}» (меток: ${project.items.length}, событий: ${project.schedule.length}). Действие можно отменить кнопкой «Отменить».`, ok: 'Загрузить', run: apply });
  } catch (e) { store.toast('Не удалось открыть файл: ' + (e as Error).message); }
}

/** выбор файла: диалог ОС в Tauri, <input type=file> в браузере */
export async function chooseAndImport(browserInput?: HTMLInputElement | null) {
  if (isTauri()) {
    const f = await pickProjectFile();
    if (f) await importFile(f);
  } else browserInput?.click();
}

export function newEvent() {
  askConfirm({ title: 'Начать заново?', text: 'Текущие данные будут заменены новым проектом по шаблону. Действие можно отменить кнопкой «Отменить».', ok: 'Начать заново', run: () => { store.commit(() => createProject()); store.set({ selection: [] }); } });
}
