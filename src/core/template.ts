import json from './template.json';
import type { Project } from './types';

/** содержимое шаблона нового проекта: всё, кроме карты (подложки этажей всегда встроенные) */
export type ProjectTemplate = Omit<Project, 'schema' | 'rev' | 'floors' | 'floorOrder'>;

export const TEMPLATE = json as unknown as ProjectTemplate;

export function templateOf(p: Project): ProjectTemplate {
  const { schema: _s, rev: _r, floors: _f, floorOrder: _o, ...content } = p;
  return content;
}

/** dev: записать проект в шаблон — файл на диске пишет vite-плагин dev-сервера */
export async function saveTemplate(p: Project): Promise<boolean> {
  try {
    const r = await fetch('/__save-template', { method: 'POST', body: JSON.stringify(templateOf(p)) });
    return r.ok;
  } catch { return false; }
}
