# Floria SelfHub v1.4.3

## 🚀 New Features

### Per-Service Alerts
- Notifications now support **per-service enable/disable** — silence alerts for noisy services without disabling them globally
- **15-minute repeat window** — alerts don't re-fire for the same failure state within 15 minutes
- Alert toasts show the **service icon** so you know at a glance what changed

### Responsive Layout
- Navigation can now be collapsed/expanded for small screens
- Dialogs adapt to mobile viewport sizes
- 8 new component tests added (frontend suite now 88 tests)

### Settings Redesign
- New `SettingsPanel` replaces the old collapsible sections with a cleaner grouped layout

## ⚡ Performance

- Services are now **polled concurrently** (4 at a time) instead of one-by-one — multi-service dashboards load dramatically faster
- Every poll records **`response_time_ms`**, so you can see how slow a service is, not just whether it's up

## 🔧 Technical

- **Rust backend modernized**
  - `reqwest` 0.12 → 0.13 (TLS feature renamed `rustls-tls` → `rustls`)
  - `keyring` 3.6 → 4.2 (`db-keystore` replaces `linux-native-sync-persistent` on Linux)
  - New `PooledSqliteStore` for the server build — less lock contention on history writes
  - Credential writes now **roll back on failure** — a failed save can no longer corrupt stored credentials
- `@tauri-apps/plugin-http` 2.8.3 → 2.9.0
- App version (`VITE_APP_VERSION`) now sourced from `.env`, kept in sync by release-please

## 📦 Dependency Updates

- `recharts` 3.10.1 → 3.11.3 (chart fixes & performance)
- `@tauri-apps/cli` 2.12.4 → 2.13.0
- CI: `docker/login-action` 3 → 4, transitive lockfile refresh (postcss, parse5, flatted, unbash, enhanced-resolve, electron-to-chromium, @tybys/wasm-util)
- 13 Dependabot PRs resolved

## 🧪 Quality

- All checks pass: `pnpm check` (88 frontend tests), `cargo test --workspace` (152 Rust tests)
- Prettier, ESLint, TypeScript strict mode clean

---

## 🚀 Installation

### Linux
```bash
# AppImage (universal)
chmod +x Floria-SelfHub_1.4.3_amd64.AppImage
./Floria-SelfHub_1.4.3_amd64.AppImage

# Debian/Ubuntu
sudo dpkg -i floria-selfhub_1.4.3_amd64.deb

# Fedora/RHEL
sudo rpm -i floria-selfhub-1.4.3-1.x86_64.rpm
```

### Windows
Run the NSIS installer: `Floria-SelfHub_1.4.3_x64-setup.exe`

### macOS
Open `Floria-SelfHub_1.4.3_aarch64.dmg` and drag to Applications

### Docker
```bash
docker pull ghcr.io/floria-apps/floria-selfhub:v1.4.3
docker run -d -p 3000:3000 ghcr.io/floria-apps/floria-selfhub:v1.4.3
```

---

**Full Changelog**: https://github.com/Floria-Apps/Floria-selfhub/compare/v1.4.2...v1.4.3
