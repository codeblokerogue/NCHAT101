# NCHAT Forge Studio — Build Guide

## Overview

NCHAT Forge Studio ships as both a **browser app** (hosted on Replit) and a
**native desktop app** via Electron. This guide covers building the `.exe`
installer for Windows (and other platforms).

## Requirements (local machine)

| Tool | Version |
|------|---------|
| Node.js | 24+ |
| pnpm | 10+ |
| Git | any |

For **Windows cross-compilation on Linux/macOS** you only need the above —
electron-builder handles the rest automatically via its bundled NSIS tools.

---

## Quick Start — Windows `.exe`

```bash
# 1. Clone the repo
git clone <your-repo-url>
cd <repo>

# 2. Install dependencies
pnpm install

# 3. Build the Windows installer
pnpm --filter @workspace/nvrc-chat run electron:build:win
```

The output will be in:
```
artifacts/nvrc-chat/dist/electron-release/
  NCHAT Forge Studio-1.0.0-Setup.exe      ← full NSIS installer
  NCHAT Forge Studio-1.0.0-Portable.exe   ← single-file portable .exe
```

---

## All Build Commands

Run from inside `artifacts/nvrc-chat/` or prefix with `pnpm --filter @workspace/nvrc-chat`:

| Command | Output |
|---------|--------|
| `pnpm run build:standalone` | Vite bundle only (no Electron) |
| `pnpm run electron:pack` | Unpacked app dir (fast, for testing) |
| `pnpm run electron:build:win` | Windows `.exe` installer + portable |
| `pnpm run electron:build:mac` | macOS `.dmg` + `.zip` |
| `pnpm run electron:build:linux` | Linux `.AppImage` + `.deb` |
| `pnpm run electron:build` | All platforms (auto-detects OS) |

---

## GitHub Actions (Automated CI)

Push a version tag to trigger automatic cross-platform builds:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Or go to **Actions → Build Electron Installer → Run workflow** and choose
the target platform. Artifacts are uploaded and retained for 14 days.

The workflow produces:
- `nchat-forge-windows/` → `.exe` installer + portable
- `nchat-forge-mac/` → `.dmg`
- `nchat-forge-linux/` → `.AppImage` + `.deb`

---

## How It Works (Electron Architecture)

```
┌─────────────────────────────────────────┐
│  Electron Main Process (electron/main.cjs)  │
│                                         │
│  app:// protocol handler:               │
│  ┌─────────────────────────────────┐   │
│  │ /nim-api/*  → NVIDIA NIM API   │   │
│  │ /nim-poll/* → NVCF polling     │   │
│  │ /deepseek-api/* → DeepSeek     │   │
│  │ /moonshot-api/* → Moonshot     │   │
│  │ /* → dist/standalone/          │   │
│  └─────────────────────────────────┘   │
└─────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│  Renderer (React + Vite standalone)     │
│  • IndexedDB via Dexie (forge-studio)   │
│  • All state local — no server needed   │
│  • API calls use same /nim-api/ paths   │
└─────────────────────────────────────────┘
```

The app registers a custom `app://` protocol scheme. All fetch calls the
React app already makes to `/nim-api/...` are transparently intercepted by
the main process and forwarded to the real NVIDIA/DeepSeek/Moonshot APIs
with full streaming support. **Zero code changes** needed between the browser
and Electron versions.

---

## API Key Storage

API keys are stored in the **browser's IndexedDB** (Dexie database named
`forge-studio`). In the Electron app they are stored in the same database
inside the app's user data directory:

- Windows: `%APPDATA%\NCHAT Forge Studio\`
- macOS: `~/Library/Application Support/NCHAT Forge Studio/`
- Linux: `~/.config/NCHAT Forge Studio/`

Keys never leave the device except when making API calls.

---

## Customising the App Icon

Replace `build/icon.png` with your own 512×512 PNG before building.
`electron-builder` auto-converts it to `.ico` (Windows) and `.icns` (macOS).

---

## Version Bumping

```bash
# bump version in artifacts/nvrc-chat/package.json
pnpm --filter @workspace/nvrc-chat version patch   # 1.0.0 → 1.0.1
pnpm --filter @workspace/nvrc-chat version minor   # 1.0.0 → 1.1.0
pnpm --filter @workspace/nvrc-chat version major   # 1.0.0 → 2.0.0
```
