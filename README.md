# GlassSSH

**GlassSSH** (`com.glassssh.app`, v0.1.0) is a cross-platform **Windows & Android** SSH / SFTP client featuring a **Midnight Liquid Glass** UI, built with **Tauri v2**, **React 18**, **TypeScript**, **Vite 6**, **xterm.js**, and **Rust** (`ssh2` + `tokio`).

---

## Features

- **SSH Terminal (Desktop & Mobile)**
  - Powered by **xterm.js** (`@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-web-links`) with live theme, font family, font size, and cursor style updates.
  - Multi-tab sessions with live status dots (`connected`, `connecting`, `disconnected`, `error`).
  - **Mobile SSH Quick Keys dock** (`Esc`, `Tab`, `Ctrl`, `Alt`, `↑`, `↓`, `←`, `→`, `/`, `-`, `|`, `~`) with sticky modifier toggles and `visualViewport` keyboard-aware resizing.
  - Robust Rust PTY handling with multi-byte UTF-8 split buffering, 12s TCP connect timeout, `TCP_NODELAY`, and 15s handshake timeout.

- **SFTP / SCP Browser & Remote File Editor**
  - Browse remote directories with breadcrumbs, search/filter, create folder, rename, delete (recursive), upload, download, and drag-and-drop uploads (scoped to the active tab).
  - Built-in **Remote File Editor** modal with line-number gutter, dirty-state tracking, `Ctrl+S` / `Cmd+S` save shortcut, and full-height mobile layout.
  - Live transfer progress bar for uploads and downloads.

- **Host Profiles & Folder Tree**
  - Save and organize hosts with groups, favorites, color tags, and Quick Connect (`user@host:port`).
  - Interactive remote **Folder Tree** sidebar synced with the terminal (`cd`) and SFTP pane.
  - Atomic JSON persistence (`.json.tmp` rename) using `dirs::config_dir()` on desktop and `app.path().app_data_dir()` on Android.

- **SSH Key Manager & Port Forwarding**
  - Manage SSH keys (generate via `ssh-keygen` on desktop, import existing private keys on Windows & Android, copy public keys, view fingerprints).
  - Local and remote **Port Forwarding / Tunnels** manager backed by non-blocking TCP forwarding.

- **Snippets & Live Server Telemetry**
  - One-click **Command Snippets** bar with category filters and inline creation.
  - **Server Stats Strip** displaying live CPU, RAM, Disk, Uptime, and Load Average.

- **Midnight Liquid Glass Customization**
  - Presets: **Midnight Glass**, **Obsidian**, **Aurora**, and **Custom** (`src/styles/themes.ts`).
  - Live sliders for blur intensity, glass opacity, accent color, terminal color theme (`macOS Dark`, `Nord`, `Dracula`, `Solarized Dark`), and split-pane orientation.
  - Responsive layout: side-by-side resizable split panes on desktop (`> 900px`); edge-to-edge safe-area layout with a floating bottom pill switcher (**Hosts**, **Terminal**, **SFTP**) and floating `+` FAB on Android (`<= 900px`).

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Shell / Runtime** | Tauri v2 (`@tauri-apps/cli` ^2.2.0, `tauri` 2) |
| **Frontend** | React 18, TypeScript 5.7, Vite 6, `lucide-react`, xterm.js |
| **Backend** | Rust (Edition 2021), `tokio`, `ssh2` (`vendored-openssl`), `serde`, `uuid`, `chrono` |
| **Plugins** | `tauri-plugin-dialog`, `tauri-plugin-fs` |

---

## Prerequisites & Build

> **Windows PowerShell note:** If `npm.ps1` is blocked by execution policy, use `npm.cmd`.

### Windows Desktop

**Prerequisites:**
- Node.js & npm
- Rust (`rustup`, `cargo`)
- Visual Studio 2022 Build Tools (`VCTools` + Windows SDK)
- Perl (e.g., Strawberry Perl at `C:\Strawberry\perl\bin`) for building `openssl-sys`

**Commands:**
```powershell
# Install frontend dependencies
npm.cmd install

# Run frontend typecheck + Vite production build
npm.cmd run build

# Launch in development mode
npm.cmd run tauri dev

# Build release executable and installers (.exe, .msi, NSIS setup)
npm.cmd run tauri build
```

Release artifacts are output to:
- `src-tauri/target/release/glass-ssh.exe`
- `src-tauri/target/release/bundle/msi/GlassSSH_0.1.0_x64_en-US.msi`
- `src-tauri/target/release/bundle/nsis/GlassSSH_0.1.0_x64-setup.exe`

---

### Android APK

**Prerequisites:**
- JDK 17 (`JAVA_HOME`)
- Android SDK (`ANDROID_HOME`), Platform Tools (`adb`), Build Tools `35.0.0`, Platforms `android-35`, and NDK `27.2.12479018` (`NDK_HOME`)
- Rust Android target: `rustup target add aarch64-linux-android`
- Perl accessible for `openssl-sys` cross-compilation (on Windows, Git's Cygwin Perl with pure-Perl modules or a wrapper shim)

**Commands:**
```powershell
# 1. Initialize Android project (first time only; already generated in src-tauri/gen/android/)
npm.cmd run tauri -- android init

# 2. Build unsigned arm64-v8a release APK
npm.cmd run tauri -- android build --apk --target aarch64

# 3. Zipalign & sign with your keystore (example)
zipalign -f 4 `
  src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release-unsigned.apk `
  src-tauri\gen\android\app\build\outputs\apk\universal\release\GlassSSH-aligned.apk

apksigner sign `
  --ks <path-to-keystore.jks> `
  --ks-key-alias <alias> `
  --out src-tauri\gen\android\app\build\outputs\apk\universal\release\GlassSSH-signed.apk `
  src-tauri\gen\android\app\build\outputs\apk\universal\release\GlassSSH-aligned.apk

# 4. Install onto a connected device via ADB
adb install -r src-tauri\gen\android\app\build\outputs\apk\universal\release\GlassSSH-signed.apk
```

> **Manifest note:** `src-tauri/gen/android/app/src/main/AndroidManifest.xml` includes `<uses-permission android:name="android.permission.INTERNET" />` for SSH/SFTP connectivity.

---

## Project Structure

```text
glass-ssh/
├── index.html                  # App entry HTML (includes viewport-fit=cover)
├── package.json                # Frontend scripts & dependencies
├── src/
│   ├── App.tsx                 # Root app shell, tab state, modals & IPC bootstrap
│   ├── components/             # TitleBar, TabBar, HomeView, WorkspaceSplit,
│   │                           # SshTerminalPane, ScpPane, FolderTreePane,
│   │                           # ServerStatsStrip, SnippetsBar & modals
│   ├── services/tauriApi.ts    # Typed Tauri IPC wrapper (+ browser preview mocks)
│   ├── styles/
│   │   ├── liquid-glass.css    # Midnight Liquid Glass system & mobile breakpoints
│   │   └── themes.ts           # Glass presets & xterm.js terminal themes
│   └── types/index.ts          # Shared TypeScript interfaces
├── src-tauri/
│   ├── Cargo.toml              # Rust dependencies & library crate config
│   ├── tauri.conf.json         # Tauri v2 window, build & bundle configuration
│   ├── capabilities/           # Tauri permission capabilities
│   ├── icons/                  # Desktop & Android app icons
│   ├── gen/android/            # Generated Android Gradle project
│   └── src/
│       ├── lib.rs              # Tauri entry point (desktop & mobile)
│       ├── main.rs             # Desktop binary entry point
│       ├── commands.rs         # Tauri IPC commands
│       ├── ssh_manager.rs      # SSH PTY sessions & live telemetry
│       ├── sftp_manager.rs     # SFTP/SCP file operations & transfer progress
│       ├── tunnel_manager.rs   # Local & remote port forwarding
│       └── storage.rs          # Atomic JSON persistence & SSH key helpers
└── stitch-screens/             # Reference Midnight Liquid Glass HTML designs
    ├── GlassSSHWorkspace.html  # Desktop workspace (1360×860)
    ├── MobileHosts.html        # Android Hosts & Quick Connect
    ├── MobileTerminal.html     # Android SSH Terminal + Quick Keys dock
    └── MobileSFTP.html         # Android SFTP Browser
```
