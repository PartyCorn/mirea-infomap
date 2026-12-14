# Эксплуатация

## Перенос на другой компьютер
Редактор → «Настройки» → «Сохранить в файл» → один файл `.dodmap`. На другом ПК: «Загрузить из файла» (или перетащить файл в окно редактора). Внешний вид и данные совпадают.

## Обновление киоска без редактора
Положить новый `event.dodmap` в папку данных (путь показан в «Настройки»; Windows: `%APPDATA%\ru.mirea.infomap`, Linux: `~/.local/share/ru.mirea.infomap`) и перезапустить приложение.

## Запуск киоска
`mirea-infomap --kiosk` (полный экран, без рамки). Автозапуск — ярлык в автозагрузке (Windows) / `.desktop` в `~/.config/autostart` (Astra). Папка данных: `--data <путь>`.

## Срочная правка на месте
3 касания логотипа → 3 касания часов → PIN (по умолчанию `0000`, сменить в «Настройках» вне киоска) → править → «Выйти в киоск». Правки сохраняются автоматически.

## Сборка
Windows: `npm i && npm run build:win` (нужны Rust, MSVC Build Tools, WebView2). Astra Linux: `sudo apt install libwebkit2gtk-4.1-dev build-essential libssl-dev libgtk-3-dev librsvg2-dev` → `npm i && npm run build:astra` (получится `.deb`). Tauri v2 требует WebKitGTK 4.1 — проверьте версию в вашем выпуске Astra.

## Версии и релизы
Версия хранится в трёх местах: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`. Поднимать их разом: `npm run ver -- 0.2.0` (SemVer).

В GitHub Actions на каждый коммит гоняется CI (typecheck + сборка фронта), но в релизы ничего не попадает. Релиз создаётся только по тегу:

1. `npm run ver -- 0.2.0`, закоммитить.
2. `git tag v0.2.0 && git push origin main --follow-tags`.
3. Workflow «Релиз» сверит тег с версией проекта (не совпало — упадёт), соберёт Windows (`.exe`, NSIS) и Linux (`.deb` для Astra) и опубликует GitHub Release с установщиками и авто-списком изменений.
