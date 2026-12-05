# Install Staff Planner on Windows

## What you need

- A 64-bit Windows device.
- One of the Windows setup files below. The app includes its backend and does not
  need Python, Node.js, Rust, or MongoDB installed on the device.
- Microsoft Edge WebView2 Runtime. If it is missing, the installer may need an
  internet connection to install it.

## Install

1. Copy **one** of these setup files to the Windows device:
   - `frontend\src-tauri\target\release\bundle\nsis\Staff Planner_0.1.0_x64-setup.exe`
   - `frontend\src-tauri\target\release\bundle\msi\Staff Planner_0.1.0_x64_en-US.msi`
2. Double-click the copied file and follow the installation prompts. Approve a
   Windows permissions prompt if one appears and you trust the installer.
3. Open **Staff Planner** from the Start menu.

Only one installer is needed. The filenames can change when a new version is
built. If Windows blocks the installer or the device is managed by your
organisation, ask your administrator to verify and install it.

## First use

1. Choose an active administrator profile and set its password. Use at least
   12 characters. The first person with access can complete this setup, so do
   this before others use the app.
2. Sign in, open **Administration**, and set passwords for the other profiles.
   A profile cannot sign in until an administrator sets its password.

The app stores its data on the device in
`%APPDATA%\com.staffplanner.desktop\staff_planner.json`. Passwords do not
encrypt this data, so protect the Windows account and backups. For password
recovery instructions, see [README.md](README.md).

## Updates and removal

To update, close Staff Planner and run the newer installer. Back up the data
file first. To remove the app, use **Settings > Apps > Installed apps** (or
**Apps & features**), select **Staff Planner**, and choose **Uninstall**.
Check the app data folder separately if you also want to remove local data.

The setup files contain the version that was built when they were created;
source changes are not included until the installers are rebuilt. See
[README.md](README.md) for the build instructions.
