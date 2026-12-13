interface ImportMetaEnv {
  /** dev-режим: в настройках доступна кнопка сохранения шаблона */
  readonly DEV: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
