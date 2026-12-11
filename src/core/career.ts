import { pointTitle } from '../map/nav';
import type { Item, Partner, Project } from './types';

/** логотип стенда: картинка-объект на карте либо значок-картинка на метке */
function standAssetId(it: Item): string | undefined {
  if (it.type === 'image' && it.assetId) return it.assetId;
  const ic = it.marker?.icon;
  return ic && ic.startsWith('asset:') ? ic.slice(6) : undefined;
}

/**
 * У связанного партнёра всё берётся со стенда на карте (название, буквы, цвет, крыло, логотип) —
 * в проекте хранится только привязка и «О компании». Стенд всегда важнее сохранённой копии.
 */
export function partnerView(project: Project, p: Partner): Partner {
  const it = p.itemId ? project.items.find((i) => i.id === p.itemId) : undefined;
  if (!it) return p;
  const label = (it.marker?.label || it.name).trim();
  const words = label.split(/\s+/);
  const abbr = (words.length > 1 ? words.map((w) => w[0]).join('') : label).toUpperCase().slice(0, 5);
  return { ...p, name: pointTitle(it), abbr: abbr || p.abbr, color: it.marker?.color ?? p.color, zone: it.zone ?? p.zone, assetId: standAssetId(it) ?? p.assetId };
}

export const partnerViews = (project: Project): Partner[] => project.career.partners.map((p) => partnerView(project, p));
