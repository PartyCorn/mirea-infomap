/** Мост к Tauri. В браузере (dev) работают безопасные запасные варианты. */

export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export interface LaunchInfo { kiosk: boolean; dataDir: string }

const core = () => import('@tauri-apps/api/core');

export async function launchInfo(): Promise<LaunchInfo> {
  if (isTauri()) {
    try { return await (await core()).invoke<LaunchInfo>('launch_info'); } catch (e) { console.warn('launch_info', e); }
  }
  const q = new URLSearchParams(location.search);
  return { kiosk: q.has('kiosk'), dataDir: '' };
}

/** файл мероприятия в папке данных приложения (единственный источник правды на киоске) */
export async function readEventFile(): Promise<Uint8Array | null> {
  if (!isTauri()) return null;
  try {
    const buf = await (await core()).invoke<ArrayBuffer>('read_event');
    return buf.byteLength ? new Uint8Array(buf) : null;
  } catch (e) { console.warn('read_event', e); return null; }
}

export async function writeEventFile(bytes: Uint8Array): Promise<boolean> {
  if (!isTauri()) return false;
  try { await (await core()).invoke('write_event', bytes); return true; } catch (e) { console.warn('write_event', e); return false; }
}

export async function quitApp() {
  if (isTauri()) await (await core()).invoke('quit_app');
}

const pathHeader = (p: string) => ({ headers: { path: encodeURIComponent(p) } });

/** сохранить файл: в Tauri — диалог «Сохранить как», в браузере — обычная загрузка */
export async function saveFileAs(blob: Blob, name: string): Promise<'saved' | 'cancelled'> {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const ext = name.split('.').pop() || 'dodmap';
    const path = await save({ defaultPath: name, filters: [{ name: ext === 'dodmap' ? 'Проект карты' : 'Файл', extensions: [ext] }] });
    if (!path) return 'cancelled';
    await (await core()).invoke('write_file', new Uint8Array(await blob.arrayBuffer()), pathHeader(path));
    return 'saved';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'saved';
}

/** выбрать файл проекта (в браузере вместо этого используется <input type=file>) */
export async function pickProjectFile(): Promise<File | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const path = await open({ multiple: false, filters: [{ name: 'Проект карты', extensions: ['dodmap', 'zip'] }] });
  if (!path || Array.isArray(path)) return null;
  const buf = await (await core()).invoke<ArrayBuffer>('read_file', undefined, pathHeader(path as string));
  return new File([buf], String(path).split(/[\\/]/).pop() || 'project.dodmap');
}
