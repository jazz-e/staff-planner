// Bundles the FastAPI backend as a PyInstaller one-dir app and places it in
// src-tauri/binaries/backend, which Tauri ships as a resource. (One-dir avoids the
// slow per-launch extraction of a one-file executable.)
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const isWin = process.platform === "win32";
const backendDir = path.resolve(__dirname, "..", "..", "backend");
const outDir = path.resolve(__dirname, "..", "src-tauri", "binaries", "backend");
const venvDir = path.join(backendDir, "venv");
const venvPython = path.join(venvDir, isWin ? "Scripts" : "bin", isWin ? "python.exe" : "python");

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (r.status !== 0) {
    console.error(`Command failed: ${cmd} ${args.join(" ")}`);
    process.exit(r.status || 1);
  }
}

if (!fs.existsSync(venvPython)) {
  run(isWin ? "python" : "python3", ["-m", "venv", venvDir]);
}
run(venvPython, ["-m", "pip", "install", "-q", "-r", path.join(backendDir, "requirements-desktop.txt")]);

const name = "staff-planner-backend";
const work = path.join(backendDir, "build-pyinstaller");
run(
  venvPython,
  [
    "-m", "PyInstaller",
    "--noconfirm", "--clean",
    "--name", name,
    "--distpath", path.join(work, "dist"),
    "--workpath", path.join(work, "work"),
    "--specpath", work,
    "--collect-submodules", "uvicorn",
    "--collect-submodules", "mongomock",
    "--collect-submodules", "mongomock_motor",
    "--collect-data", "tzdata",
    "--collect-data", "reportlab",
    "desktop_main.py",
  ],
  { cwd: backendDir },
);

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.dirname(outDir), { recursive: true });
fs.cpSync(path.join(work, "dist", name), outDir, { recursive: true });
console.log(`Backend bundle ready: ${outDir}`);
