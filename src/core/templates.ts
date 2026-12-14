import type { Project } from './types';
import { exportProject, importProject } from './io';
import { createProject } from './project';
import { templateName } from './template';
import { isTauri, listTemplateFiles, readTemplateFile, writeTemplateFile, deleteTemplateFile, renameTemplateFile } from './platform';
import { kvGet, kvSet, kvDel, kvKeys } from './kv';
import { uid } from './util';

/** шаблон: встроенный или сохранённый локально (файл в Tauri, запись в IndexedDB в браузере) */
export interface TemplateInfo { id: string; name: string; updated: number; builtin: boolean }

const K_PREFIX = 'tpl:';
const safe = (s: string) => (s || 'Шаблон').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Шаблон';
const builtin = (): TemplateInfo => ({ id: 'builtin', name: templateName(), updated: 0, builtin: true });

export async function listTemplates(): Promise<TemplateInfo[]> {
  const rest: TemplateInfo[] = [];
  if (isTauri()) {
    for (const f of await listTemplateFiles()) rest.push({ id: f.id, name: f.name, updated: f.updated * 1000, builtin: false });
  } else {
    for (const k of await kvKeys()) {
      if (!k.startsWith(K_PREFIX)) continue;
      const rec = await kvGet<{ name: string; updated: number }>(k);
      if (rec) rest.push({ id: k.slice(K_PREFIX.length), name: rec.name, updated: rec.updated, builtin: false });
    }
  }
  return [builtin(), ...rest.sort((a, b) => b.updated - a.updated)];
}

/** имя файла шаблона: уникальное, без запрещённых символов */
async function freeId(name: string): Promise<string> {
  const used = new Set((await listTemplateFiles()).map((f) => f.id));
  const base = safe(name);
  let id = `${base}.dodmap`;
  for (let n = 2; used.has(id); n++) id = `${base} (${n}).dodmap`;
  return id;
}

/** сохранить проект как шаблон: в Tauri — файл templates/<имя>.dodmap, в браузере — запись */
export async function saveAsTemplate(project: Project, name: string): Promise<TemplateInfo> {
  const title = safe(name);
  const bytes = new Uint8Array(await (await exportProject(project)).arrayBuffer());
  if (isTauri()) {
    const id = await freeId(title);
    await writeTemplateFile(id, bytes);
    return { id, name: id.slice(0, -'.dodmap'.length), updated: Date.now(), builtin: false };
  }
  const id = uid() + '.dodmap';
  const rec = { name: title, updated: Date.now(), data: bytes };
  await kvSet(K_PREFIX + id, rec);
  return { id, name: title, updated: rec.updated, builtin: false };
}

export async function renameTemplate(t: TemplateInfo, name: string): Promise<TemplateInfo> {
  const title = safe(name);
  if (isTauri()) {
    const id = await freeId(title);
    await renameTemplateFile(t.id, id);
    return { ...t, id, name: id.slice(0, -'.dodmap'.length) };
  }
  const rec = await kvGet<{ name: string; updated: number; data: Uint8Array }>(K_PREFIX + t.id);
  if (!rec) throw new Error('Шаблон не найден');
  rec.name = title;
  await kvSet(K_PREFIX + t.id, rec);
  return { ...t, name: title };
}

export async function deleteTemplate(t: TemplateInfo): Promise<void> {
  if (isTauri()) await deleteTemplateFile(t.id);
  else await kvDel(K_PREFIX + t.id);
}

/** проект из шаблона: обычный импорт файла, имя — как в списке шаблонов */
export async function projectFromTemplate(t: TemplateInfo): Promise<Project> {
  if (t.builtin) return createProject();
  const bytes = isTauri()
    ? await readTemplateFile(t.id)
    : (await kvGet<{ data: Uint8Array }>(K_PREFIX + t.id))?.data;
  if (!bytes) throw new Error('Шаблон не найден');
  const p = await importProject(new File([bytes as unknown as BlobPart], `${t.name}.dodmap`));
  return { ...p, name: t.name };
}
