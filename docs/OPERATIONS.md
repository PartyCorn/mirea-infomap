# Эксплуатация

## Перенос на другой компьютер
Редактор → «Настройки и перенос» → «Сохранить в файл» → один файл `.dodmap`. На другом ПК: «Загрузить из файла» (или перетащить файл в окно редактора). Внешний вид и данные совпадают.

## Обновление киоска без редактора
Положить новый `event.dodmap` в папку данных (путь показан в «Настройки и перенос»; Windows: `%APPDATA%\ru.mirea.infomap`, Linux: `~/.local/share/ru.mirea.infomap`) и перезапустить приложение.

## Запуск киоска
`mirea-infomap --kiosk` (полный экран, без рамки). Автозапуск — ярлык в автозагрузке (Windows) / `.desktop` в `~/.config/autostart` (Astra). Папка данных: `--data <путь>`.

## Срочная правка на месте
3 касания логотипа → 3 касания часов → PIN (по умолчанию `0000`, сменить в «Настройках» вне киоска) → править → «Выйти в киоск». Правки сохраняются автоматически.

## Сборка
Windows: `npm i && npm run build:win` (нужны Rust, MSVC Build Tools, WebView2). Astra Linux: `sudo apt install libwebkit2gtk-4.1-dev build-essential libssl-dev libgtk-3-dev librsvg2-dev` → `npm i && npm run build:astra` (получится `.deb`). Tauri v2 требует WebKitGTK 4.1 — проверьте версию в вашем выпуске Astra.
