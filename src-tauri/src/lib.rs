use std::path::PathBuf;
use tauri::{ipc::{InvokeBody, Request, Response}, AppHandle, Manager};

const EVENT_FILE: &str = "event.dodmap";

#[derive(serde::Serialize)]
struct LaunchInfo {
    kiosk: bool,
    #[serde(rename = "dataDir")]
    data_dir: String,
}

/// Папка данных: `--data <путь>` или стандартная папка данных приложения.
fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let args: Vec<String> = std::env::args().collect();
    let dir = match args.iter().position(|a| a == "--data").and_then(|i| args.get(i + 1)) {
        Some(p) => PathBuf::from(p),
        None => app.path().app_data_dir().map_err(|e| e.to_string())?,
    };
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn is_kiosk() -> bool {
    std::env::args().any(|a| a == "--kiosk")
}

#[tauri::command]
fn launch_info(app: AppHandle) -> Result<LaunchInfo, String> {
    Ok(LaunchInfo { kiosk: is_kiosk(), data_dir: data_dir(&app)?.to_string_lossy().into_owned() })
}

#[tauri::command]
fn read_event(app: AppHandle) -> Result<Response, String> {
    let path = data_dir(&app)?.join(EVENT_FILE);
    match std::fs::read(&path) {
        Ok(bytes) if bytes.is_empty() => Err("event.dodmap пуст".into()),
        Ok(bytes) => Ok(Response::new(bytes)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Response::new(Vec::<u8>::new())),
        Err(e) => Err(e.to_string()),
    }
}

/// Запись через временный файл, чтобы обрыв питания не оставил повреждённый event.dodmap.
#[tauri::command]
fn write_event(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("ожидались бинарные данные".into()) };
    let dir = data_dir(&app)?;
    let tmp = dir.join(format!("{EVENT_FILE}.tmp"));
    std::fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, dir.join(EVENT_FILE)).map_err(|e| e.to_string())
}

fn percent_decode(s: &str) -> Result<String, String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Some(v) = s.get(i + 1..i + 3).and_then(|h| u8::from_str_radix(h, 16).ok()) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8(out).map_err(|e| e.to_string())
}

fn header_path(request: &Request<'_>) -> Result<PathBuf, String> {
    let raw = request.headers().get("path").and_then(|v| v.to_str().ok()).ok_or("не указан путь")?;
    Ok(PathBuf::from(percent_decode(raw)?))
}

#[tauri::command]
fn write_file(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("ожидались бинарные данные".into()) };
    std::fs::write(header_path(&request)?, bytes).map_err(|e| e.to_string())
}

#[tauri::command]
fn read_file(request: Request<'_>) -> Result<Response, String> {
    std::fs::read(header_path(&request)?).map(Response::new).map_err(|e| e.to_string())
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![launch_info, read_event, write_event, write_file, read_file, quit_app])
        .setup(|app| {
            if is_kiosk() {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.set_decorations(false);
                    let _ = w.set_fullscreen(true);
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("ошибка запуска приложения");
}
