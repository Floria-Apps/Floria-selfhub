# Floria SelfHub v1.4.2

## 🎉 What's New

### Redesigned "Add Service" Modal

- **Single grouped Select** with search — all 18 service types in one dropdown, organized by category (Media, Monitoring, Network, Download)
- **Visual service identification** — each option shows the service icon + category color badge
- **Category icons**: 🎬 Media (blue), 📊 Monitoring (green), 🌐 Network (purple), ⬇️ Download (orange)
- **Portal-based dropdown** — fixed positioning, no more clipping inside the dialog
- **Keyboard accessible** — full arrow-key navigation, Enter to select, Escape to close

### CI/CD Fixes

- **Fixed Rust toolchain action** — replaced deprecated `dtolnay/rust-action` with `dtolnay/rust-toolchain@stable`
- **Fixed pnpm-lock.yaml formatting** — prettier formatting now passes CI checks
- **Updated vitest to 5.1.2** via Dependabot

### Platform Support (Release Artifacts)

| Platform    | Formats                          |
| ----------- | -------------------------------- |
| **Linux**   | AppImage, .deb, .rpm             |
| **Windows** | .exe (NSIS installer)            |
| **macOS**   | .app bundle, .dmg                |
| **Docker**  | Multi-arch (amd64/arm64) on GHCR |

> **Note:** Flatpak removed temporarily — requires manifest creation first.

## 🐛 Fixed

- Select dropdown portal rendering (was clipped inside modal)
- Rust CI build failure (deprecated action)
- pnpm-lock.yaml formatting CI failure

## 📦 Services Supported (18)

**Media:** Jellyfin, Navidrome, Sonarr, Radarr, Lidarr, Readarr, Prowlarr, Bazarr, Jellyseerr, Immich  
**Monitoring:** Uptime Kuma, Gatus, Speedtest Tracker, AdGuard Home, Pi-hole  
**Network:** What's Up Docker, Multi-Scrobbler  
**Download:** qBittorrent, Cup

## 🔧 Technical

- Tauri v2 + Rust + React + TypeScript
- M3E Design System (Material 3 Expressive tokens)
- i18n: English + Portuguese (Brazil)
- 70 frontend tests + 144 backend tests passing

---

## 🚀 Installation

### Linux

```bash
# AppImage (universal)
chmod +x Floria-SelfHub_1.4.2_amd64.AppImage
./Floria-SelfHub_1.4.2_amd64.AppImage

# Debian/Ubuntu
sudo dpkg -i floria-selfhub_1.4.2_amd64.deb

# Fedora/RHEL
sudo rpm -i floria-selfhub-1.4.2-1.x86_64.rpm
```

### Windows

Run the NSIS installer: `Floria-SelfHub_1.4.2_x64-setup.exe`

### macOS

Open `Floria-SelfHub_1.4.2_aarch64.dmg` and drag to Applications

### Docker

```bash
docker pull ghcr.io/floria-apps/floria-selfhub:v1.4.2
docker run -d -p 3000:3000 ghcr.io/floria-apps/floria-selfhub:v1.4.2
```

---

**Full Changelog**: https://github.com/Floria-Apps/Floria-selfhub/compare/v1.4.1...v1.4.2
