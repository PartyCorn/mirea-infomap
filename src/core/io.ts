import { prepareUploadedSvg } from '../map/floors';
import JSZip from 'jszip';
import type { Asset, Item, Project } from './types';
import { SCHEMA } from './types';
import { createProject, normalizeProject } from './project';
import { uid } from './util';

/* ---------- импорт картинок и SVG в проект ---------- */

const MAX_RASTER = 2048;

function readAsDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const b64 = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** убираем исполняемое содержимое; SVG всё равно рисуется как изображение (скрипты там не выполняются) */
function cleanSvg(text: string): string {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('Файл не является корректным SVG');
  doc.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      if (/^on/i.test(a.name)) el.removeAttribute(a.name);
      if ((a.name === 'href' || a.name === 'xlink:href') && /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
    }
  });
  return new XMLSerializer().serializeToString(doc.documentElement);
}

function svgSize(text: string): { width: number; height: number } {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  const vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) return { width: vb[2], height: vb[3] };
  const w = parseFloat(root.getAttribute('width') || ''), h = parseFloat(root.getAttribute('height') || '');
  return { width: w > 0 ? w : 512, height: h > 0 ? h : 512 };
}

async function rasterToAsset(file: File): Promise<Asset> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_RASTER / Math.max(bmp.width, bmp.height));
  const width = Math.max(1, Math.round(bmp.width * k)), height = Math.max(1, Math.round(bmp.height * k));
  let data: string, mime: string;
  if (k === 1 && /^image\/(png|jpeg|webp)$/.test(file.type)) {
    data = await readAsDataURL(file); mime = file.type;
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, width, height);
    mime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    data = canvas.toDataURL(mime, 0.92);
  }
  bmp.close();
  return { id: uid(), name: file.name, mime, data, width, height };
}

export async function fileToAsset(file: File): Promise<Asset> {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    const text = cleanSvg(await file.text());
    const { width, height } = svgSize(text);
    return { id: uid(), name: file.name, mime: 'image/svg+xml', data: 'data:image/svg+xml;base64,' + b64(text), width, height };
  }
  if (file.type.startsWith('image/')) return rasterToAsset(file);
  throw new Error('Поддерживаются изображения и SVG');
}

/* ---------- экспорт / импорт проекта (.dodmap = zip) ---------- */

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

function dataToBytes(dataUrl: string): Uint8Array {
  const i = dataUrl.indexOf(',');
  const bin = atob(dataUrl.slice(i + 1));
  const out = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
  return out;
}

export async function exportProject(project: Project): Promise<Blob> {
  const zip = new JSZip();
  const assets: Record<string, Omit<Asset, 'data'> & { file: string }> = {};
  for (const a of Object.values(project.assets)) {
    const file = `assets/${a.id}.${EXT[a.mime] || 'bin'}`;
    zip.file(file, dataToBytes(a.data));
    assets[a.id] = { id: a.id, name: a.name, mime: a.mime, width: a.width, height: a.height, file };
  }
  const floors: Record<string, Record<string, unknown>> = {};
  for (const [id, f] of Object.entries(project.floors)) {
    const file = `floors/${id}.svg`;
    zip.file(file, f.svg);
    const { svg: _svg, ...rest } = f;
    floors[id] = { ...rest, file };
  }
  const { floors: _f, assets: _a, items, schema: _s, ...content } = project;
  const meta = { ...content, format: 'dodmap', schema: SCHEMA, exportedAt: new Date().toISOString(), floors, assets, items };
  zip.file('project.json', JSON.stringify(meta, null, 1));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 }, mimeType: 'application/zip' });
}

export async function importProject(file: File): Promise<Project> {
  const zip = await JSZip.loadAsync(file);
  const entry = zip.file('project.json');
  if (!entry) throw new Error('В архиве нет project.json — это не файл проекта');
  const meta = JSON.parse(await entry.async('string'));
  if (meta.format !== 'dodmap') throw new Error('Неизвестный формат файла');
  if (meta.schema > SCHEMA) throw new Error('Файл создан в более новой версии приложения. Обновите приложение.');

  const base = createProject();
  const { format: _fmt, exportedAt: _at, floors: _fl, assets: _as, items: _it, ...content } = meta;
  const project = { ...content, floors: {}, items: [], assets: {} } as Project;

  for (const [id, f] of Object.entries<any>(meta.floors || {})) {
    const svg = f.file ? zip.file(f.file) : null;
    const { file: _file, ...rest } = f;
    project.floors[id] = { ...rest, hiddenGroups: Array.isArray(f.hiddenGroups) ? f.hiddenGroups : [], svg: svg ? prepareUploadedSvg(await svg.async('string')) : base.floors[id]?.svg ?? '' };
  }
  if (!Object.keys(project.floors).length) project.floors = base.floors;
  for (const a of Object.values<any>(meta.assets || {})) {
    const f = zip.file(a.file);
    if (!f) continue;
    const blob = new Blob([await f.async('uint8array') as unknown as BlobPart], { type: a.mime });
    project.assets[a.id] = { id: a.id, name: a.name, mime: a.mime, width: a.width, height: a.height, data: await readAsDataURL(blob) };
  }
  project.items = (meta.items as Item[]).filter((it) => project.floors[it.floorId] && (it.type !== 'image' || project.assets[it.assetId || '']));
  return normalizeProject(project);
}
