# Staff Planner

## Desktop app (Tauri)

The app can be packaged as a standalone desktop app. The Tauri shell (Rust) opens the React UI and
launches the bundled FastAPI backend on a free `127.0.0.1` port. In desktop mode the backend uses an
embedded database (no MongoDB needed) that is saved to `staff_planner.json` in the app data folder
(`%APPDATA%\com.staffplanner.desktop` on Windows).

Prerequisites: Rust (stable), Node + Yarn, Python 3.10+, and the Tauri platform prerequisites
(on Windows: MSVC Build Tools and WebView2).

```bash
cd frontend
yarn install
yarn desktop:build   # bundles backend (PyInstaller) + frontend, then builds installers
yarn desktop:dev     # run in development mode
```

Installers are written to `frontend/src-tauri/target/release/bundle/` (`.msi` and `-setup.exe` on Windows).

`yarn backend:build` only rebuilds the backend bundle (`backend/requirements-desktop.txt` lists its
dependencies). Setting `MONGO_URL` and `DB_NAME` still runs the backend against a real MongoDB for web
deployments.
