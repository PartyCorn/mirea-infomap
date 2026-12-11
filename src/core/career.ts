import { pointTitle } from '../map/nav';
import type { Item, Partner, Project } from './types';

/** логотип стенда: картинка-объект на карте либо значок-картинка на метке */
function standAssetId(it: Item): string | undefined {
  if (it.type === 'image' && it.assetId) return it.assetId;
  const ic = it.marker?.icon;
  return ic && ic.startsWith('asset:') ? ic.slice(6) : undefined;
}

/** «Стенд VK», «Компания КРОК» → «VK», «КРОК»: служебные слова из названия убираются */
export const parsePartnerName = (s: string): string =>
  s.split(/\s+/)
    .filter((w) => !/^(стенд|компани)/i.test(w.replace(/^[«"'(\[]+|[»"'),.:;]+$/g, '')))
    .join(' ')
    .trim();

/**
 * У связанного партнёра аббревиатура, цвет, крыло и логотип всегда читаются с метки стенда —
 * в проекте хранится только привязка, «О компании» и имя. Имя следует за стендом,
 * пока его не поправили вручную (nameCustom).
 */
export function partnerView(project: Project, p: Partner): Partner {
  const it = p.itemId ? project.items.find((i) => i.id === p.itemId) : undefined;
  if (!it) return p;
  const parsed = parsePartnerName(pointTitle(it));
  const standName = parsed || p.name || 'Партнёр';
  const words = standName.split(/\s+/).filter(Boolean);
  const abbr = (words.length > 1 ? words.map((w) => w[0]).join('') : standName).toUpperCase().slice(0, 5);
  return {
    ...p,
    name: p.nameCustom ? p.name || standName : standName,
    abbr: abbr || p.abbr,
    color: it.marker?.color ?? p.color,
    zone: it.zone ?? p.zone,
    assetId: standAssetId(it) ?? p.assetId,
  };
}

export const partnerViews = (project: Project): Partner[] => project.career.partners.map((p) => partnerView(project, p));
