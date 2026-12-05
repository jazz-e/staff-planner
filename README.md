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
yarn
`yarn backend:build` only rebuilds the backend bundle (`backend/requirements-desktop.txt` lists its
dependencies). Setting `MONGO_URL` and `DB_NAME` still runs the backend against a real MongoDB for web
deployments.

The standalone app stores its data locally in `staff_planner.json` and creates default `Admin` and
`Viewer` profiles. On first launch, select an active administrator and set a password of at least
12 characters. The first person able to reach the app can complete this setup, so do it before
exposing a new deployment to other users. An administrator can set or reset each profile's password
under Administration; profiles without a password cannot sign in. Resetting a password signs out that
profile's existing sessions. Viewer accounts can see only their own availability and published shifts.

Passwords are stored as salted PBKDF2 hashes in the application database. Sessions expire after 12
hours. Sign-in attempts are limited per client address in each backend process; use an additional
shared rate limiter for multi-process or public deployments. Passwords do not encrypt rota data:
protect the database file, backups, and the computer or MongoDB server with appropriate access
controls. For a web deployment, use HTTPS and restrict `CORS_ORIGINS` to trusted frontend origins.

To recover an administrator password, stop the desktop app before running the following command
from the repository root with the backend dependencies installed:

```powershell
python backend\reset_admin_password.py --data-dir "$env:APPDATA\com.staffplanner.desktop"
```

For MongoDB, run `python backend\reset_admin_password.py` with `MONGO_URL` and `DB_NAME` configured
for the deployment. The command lists active administrator IDs and prompts for the new password
without displaying it. Keep direct access to the database and this command restricted.

The live API regression suite changes test data and resets passwords for sample profiles. Run it
only against an isolated test MongoDB deployment, with `REACT_APP_BACKEND_URL`, `MONGO_URL`,
`DB_NAME`, and `STAFF_PLANNER_TEST_ADMIN_PASSWORD` set, and opt in with
`STAFF_PLANNER_TEST_RESET_PASSWORDS=1`. The administrator password must contain at least
12 characters; the suite sets it during initial setup if necessary.
