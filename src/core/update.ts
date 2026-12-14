import pkg from '../../package.json';
import { store } from './store';
import { isTauri } from './platform';

const REPO = 'PartyCorn/mirea-infomap';

export const appVersion = pkg.version;

const REPO_URL = `https://github.com/${REPO}`;

/** страница релизов (тег — конкретный релиз, без него — список) */
export const releasesUrl = (tag?: string | null) => `${REPO_URL}/releases${tag ? `/tag/${tag}` : ''}`;

/** открыть страницу релизов в браузере: в Tauri — системный браузер, в браузере — новая вкладка */
export async function openReleases(tag?: string | null): Promise<void> {
  const url = releasesUrl(tag);
  if (isTauri()) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

/** новее ли тег, чем установленная версия (сравнение X.Y.Z, лишние сегменты игнорируются) */
const isNewer = (tag: string) => {
  const a = tag.replace(/^v/, '').split(/[.-]/).map(Number);
  const b = appVersion.split(/[.-]/).map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
};

/**
 * Проверка последнего релиза на GitHub.
 * auto=true — сообщаем только о найденном обновлении (без сети и когда версия свежая молчим),
 * иначе результат любого результата — тостом.
 */
export async function checkUpdate(auto = false): Promise<boolean> {
  let http = 0;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) { http = r.status; throw new Error(String(r.status)); }
    const tag = String(((await r.json()) as { tag_name?: string }).tag_name ?? '');
    if (!tag) throw new Error('пустой ответ');
    if (isNewer(tag)) {
      store.set({ updateTag: tag });
      // на стартовом экране вместо тоста — кнопка «Обновить»
      if (!auto || !store.state.start) store.toast(`Доступна версия ${tag} — github.com/${REPO}/releases`);
      return true;
    }
    if (!auto) store.toast(`Обновлений нет — установлена ${appVersion}`);
  } catch {
    if (!auto) store.toast(http === 404 ? 'На GitHub ещё нет релизов' : http ? `Не удалось проверить обновления (HTTP ${http})` : 'Не удалось проверить обновления: нет соединения');
  }
  return false;
}
