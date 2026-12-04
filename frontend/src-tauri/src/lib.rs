use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

const BACKEND_STARTUP_TIMEOUT: Duration = Duration::from_secs(90);

#[cfg(windows)]
const BACKEND_EXE: &str = "staff-planner-backend.exe";
#[cfg(not(windows))]
const BACKEND_EXE: &str = "staff-planner-backend";

struct BackendProcess {
    child: Child,
    // Held open so the backend sees EOF on its stdin and exits if this app dies.
    _stdin: Option<ChildStdin>,
}

struct Backend(Mutex<Option<BackendProcess>>);

fn free_port() -> std::io::Result<u16> {
    Ok(TcpListener::bind("127.0.0.1:0")?.local_addr()?.port())
}

fn wait_for_backend(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let deadline = Instant::now() + BACKEND_STARTUP_TIMEOUT;
    while Instant::now() < deadline {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    false
}

fn backend_exe(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let mut candidates = vec![app
        .path()
        .resource_dir()
        .map_err(|e| e.to_string())?
        .join("backend")
        .join(BACKEND_EXE)];
    if cfg!(debug_assertions) {
        candidates.push(
            PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("binaries")
                .join("backend")
                .join(BACKEND_EXE),
        );
    }
    candidates
        .into_iter()
        .find(|p| p.exists())
        .ok_or_else(|| "Backend executable not found. Run `yarn backend:build` first.".to_string())
}

fn start_backend(app: &tauri::AppHandle) -> Result<u16, Box<dyn std::error::Error>> {
    let port = free_port()?;
    let data_dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&data_dir)?;
    let exe = backend_exe(app)?;

    let mut cmd = Command::new(&exe);
    cmd.current_dir(exe.parent().unwrap())
        .args(["--port", &port.to_string(), "--data-dir"])
        .arg(&data_dir)
        .arg("--exit-on-stdin-close")
        .stdin(Stdio::piped());
    if !cfg!(debug_assertions) {
        cmd.stdout(Stdio::null()).stderr(Stdio::null());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }

    let mut child = cmd.spawn()?;
    let stdin = child.stdin.take();
    *app.state::<Backend>().0.lock().unwrap() = Some(BackendProcess { child, _stdin: stdin });
    Ok(port)
}

fn show_window(app: &tauri::AppHandle, port: u16) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("Staff Planner")
        .inner_size(1360.0, 860.0)
        .min_inner_size(960.0, 640.0)
        .initialization_script(format!(
            "window.__BACKEND_URL__ = 'http://127.0.0.1:{port}';"
        ))
        .build()?;
    Ok(())
}

fn fail(app: &tauri::AppHandle, message: &str) {
    app.dialog()
        .message(message)
        .title("Staff Planner")
        .kind(MessageDialogKind::Error)
        .blocking_show();
    app.exit(1);
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .manage(Backend(Mutex::new(None)))
        .setup(|app| {
            let handle = app.handle().clone();
            std::thread::spawn(move || match start_backend(&handle) {
                Ok(port) if wait_for_backend(port) => {
                    if let Err(e) = show_window(&handle, port) {
                        fail(&handle, &format!("Could not open the window: {e}"));
                    }
                }
                Ok(_) => fail(&handle, "The Staff Planner backend did not start in time."),
                Err(e) => fail(&handle, &format!("Could not start the backend: {e}")),
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Staff Planner");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(mut backend) = handle.state::<Backend>().0.lock().unwrap().take() {
                let _ = backend.child.kill();
            }
        }
    });
}
