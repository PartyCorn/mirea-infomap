import { store } from '../core/store';
import { noteEditorEnter } from '../core/stats';

/** секретная последовательность касаний: логотип ×3, затем часы ×3 (пауза между касаниями не более 2 с) */
const SEQ = ['logo', 'logo', 'logo', 'clock', 'clock', 'clock'] as const;
let idx = 0;
let last = 0;

export function secretTap(token: 'logo' | 'clock') {
  const now = Date.now();
  if (now - last > 2000) idx = 0;
  last = now;
  if (token === SEQ[idx]) idx++;
  else idx = token === SEQ[0] ? 1 : 0;
  if (idx === SEQ.length) { idx = 0; store.openModal({ type: 'pin' }); }
}

export function enterEditor() {
  noteEditorEnter();
  store.resetKiosk();
  store.set({ mode: 'edit' });
}

export function exitEditor() {
  store.set({ mode: 'view', selection: [], multi: false });
  store.resetKiosk();
}
