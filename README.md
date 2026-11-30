# Floria SelfHub

<p align="center">
  <img src="src-tauri/icons/floria-selfhub/floria-selfhub-256.png" width="160" alt="Floria SelfHub logo">
</p>

<p align="center">
  <strong>Your services. One place.</strong><br>
  A fast desktop dashboard for self-hosted services.
</p>

<p align="center">
  <a href="https://github.com/Floria-Apps/Floria-selfhub/releases/latest">
    <img src="https://img.shields.io/github/v/release/Floria-Apps/Floria-selfhub?display_name=tag&style=flat-square&label=release" alt="Latest release">
  </a>
  <a href="https://github.com/Floria-Apps/Floria-selfhub/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Floria-Apps/Floria-selfhub/ci.yml?branch=main&style=flat-square&label=CI" alt="CI status">
  </a>
  <a href="https://github.com/Floria-Apps/Floria-selfhub/blob/main/LICENSE.md">
    <img src="https://img.shields.io/github/license/Floria-Apps/Floria-selfhub?style=flat-square" alt="License">
  </a>
  <a href="https://github.com/Floria-Apps/Floria-selfhub">
    <img src="https://img.shields.io/github/stars/Floria-Apps/Floria-selfhub?style=flat-square&label=GitHub%20stars" alt="GitHub stars">
  </a>
</p>

Floria SelfHub brings the services in your homelab or self-hosted environment together in one focused application. Keep your Jellyfin, Navidrome, Docker, DNS, monitoring and other dashboards organized without maintaining dozens of browser tabs.

## Highlights

- **Unified dashboard** for self-hosted services.
- **Tabbed workspace** with one view for each service.
- **Service groups and ordering** shared across the dashboard, sidebar and settings.
- **Health and availability history** to identify services that need attention.
- **Service-specific integrations** for sessions, libraries, monitors, DNS, containers and more.
- **System tray support** to keep the application running in the background.
- **Start on login** option for desktop environments that support autostart.
- **Dark and light themes** with localized interface text.
- **Local-first storage** for services, preferences and configuration data.

## Supported services

| Service                                                                                                                                                                                                 | Integration                         | API / protocol                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------- |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/jellyfin.svg" width="18" alt="Jellyfin"> Jellyfin](https://jellyfin.org/)                                                        | Sessions and library information    | REST (no explicit version)                        |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/navidrome.svg" width="18" alt="Navidrome"> Navidrome](https://www.navidrome.org/)                                                | Now playing and library information | Subsonic API 1.16.1                               |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/uptime-kuma.svg" width="18" alt="Uptime Kuma"> Uptime Kuma](https://github.com/louislam/uptime-kuma)                             | Monitor status                      | Status page API (no explicit version)             |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/gatus.svg" width="18" alt="Gatus"> Gatus](https://github.com/TwiN/gatus)                                                         | Endpoint health                     | API v1 (with legacy-route fallback)               |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/speedtest-tracker.svg" width="18" alt="Speedtest Tracker"> Speedtest Tracker](https://github.com/alexjustesen/speedtest-tracker) | Internet speed history              | API v1                                            |
| [📦 Cup](https://github.com/sergi0g/cup)                                                                                                                                                                | Container image updates             | API v3                                            |
| [🐳 What's Up Docker](https://getwud.github.io/wud/)                                                                                                                                                    | Container updates                   | REST (no explicit version)                        |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/adguard-home.svg" width="18" alt="AdGuard Home"> AdGuard Home](https://adguard.com/adguard-home/overview.html)                   | DNS and blocking information        | Control API (no explicit version)                 |
| [<img src="https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/pi-hole.png" width="18" alt="Pi-hole"> Pi-hole](https://pi-hole.net/)                                                              | DNS blocking and query statistics   | REST API v6                                       |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/qbittorrent.svg" width="18" alt="qBittorrent"> qBittorrent](https://www.qbittorrent.org/)                                        | Download information                | Web API v2                                        |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/jellyseerr.svg" width="18" alt="Jellyseerr"> Jellyseerr](https://github.com/Fallenbagel/jellyseerr)                              | Media requests                      | API v1                                            |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/radarr.svg" width="18" alt="Radarr"> Radarr](https://radarr.video/)                                                              | Arr ecosystem information           | API v3                                            |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/sonarr.svg" width="18" alt="Sonarr"> Sonarr](https://sonarr.tv/)                                                                 | Arr ecosystem information           | API v3                                            |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/lidarr.svg" width="18" alt="Lidarr"> Lidarr](https://lidarr.audio/)                                                              | Arr ecosystem information           | API v1                                            |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/readarr.svg" width="18" alt="Readarr"> Readarr](https://github.com/Readarr/Readarr)                                              | Arr ecosystem information           | API v1                                            |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/prowlarr.svg" width="18" alt="Prowlarr"> Prowlarr](https://prowlarr.com/)                                                        | Arr ecosystem information           | API v1                                            |
| [🎬 Bazarr](https://www.bazarr.media/)                                                                                                                                                                  | Arr ecosystem information           | REST (no explicit version)                        |
| [<img src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/immich.svg" width="18" alt="Immich"> Immich](https://immich.app/)                                                                | Photo service information           | REST (no explicit version)                        |
| [📊 Multi-scrobbler](https://github.com/muety/multi-scrobbler)                                                                                                                                          | Media scrobbling information        | Prometheus metrics endpoint (no explicit version) |

> More integrations are planned. Service availability may depend on the API version and permissions configured on your instance.

## Screenshots

### Overview

<p align="center">
  <img src="gallery/overview-green.png" width="80%" alt="Floria SelfHub overview dashboard with a green theme">
</p>

<p align="center">
  <img src="gallery/home-strong-color.png" width="80%" alt="Floria SelfHub home screen with a vibrant theme">
</p>

### Service integrations

<p align="center">
  <img src="gallery/navidrome-vibrant-color.png" width="49%" alt="Navidrome integration with a vibrant theme">
  <img src="gallery/multi-scrobbler.png" width="49%" alt="Multi-Scrobbler integration in Floria SelfHub">
</p>

<p align="center">
  <img src="gallery/cup.png" width="49%" alt="Cup integration in Floria SelfHub">
  <img src="gallery/cup-natural-colors.png" width="49%" alt="Cup integration with natural colors">
</p>

<p align="center">
  <img src="gallery/adguard-add-ip.png" width="80%" alt="AdGuard Home service configuration">
</p>

### Settings

<p align="center">
  <img src="gallery/settings-auto-contrast-custom-color.png" width="80%" alt="Settings for automatic contrast and custom colors">
</p>

<p align="center">
  <img src="gallery/settings-groups-and-services.png" width="80%" alt="Settings for service groups and organization">
</p>

## Installation

Download the latest release from the [GitHub Releases page](https://github.com/Floria-Apps/Floria-selfhub/releases).

### Docker (Server Mode)

Floria SelfHub can run as a headless server in Docker, serving the web frontend over HTTP. This mode shares the same core logic as the desktop app but uses a session-based authentication system instead of OS keyrings.

**Quick start:**

```bash
# Build and start
docker compose up -d --build

# Or with a custom admin password
SELFHUB_ADMIN_PASSWORD=your-secure-password docker compose up -d --build
```

**Environment variables:**

| Variable                 | Default        | Description                                                                 |
| ------------------------ | -------------- | --------------------------------------------------------------------------- |
| `SELFHUB_ADMIN_PASSWORD` | (required)     | Admin password for web login (server refuses to start with default 'admin') |
| `SELFHUB_DATA_DIR`       | `./data`       | Directory for SQLite database                                               |
| `SELFHUB_STATIC_DIR`     | `./dist`       | Directory with built frontend assets                                        |
| `SELFHUB_BIND`           | `0.0.0.0:8080` | Address and port to bind                                                    |
| `SELFHUB_POLL_INTERVAL`  | `60`           | Polling interval in seconds                                                 |
| `SELFHUB_SECRETS_FILE`   | (optional)     | Path to JSON file with service secrets                                      |
| `SELFHUB_SECRETS_KEY`    | (optional)     | 64 hex chars (32 bytes) to enable the encrypted secrets file                |
| `SELFHUB_COOKIE_SECURE`  | `false`        | Mark the session cookie `Secure` when TLS ends at a reverse proxy           |
| `SELFHUB_TRUST_PROXY`    | `false`        | Trust `X-Forwarded-For`/`X-Real-IP` (set when behind a reverse proxy)       |

**Using Docker secrets for credentials:**

```bash
# Create a secrets file
cat > secrets.json <<'EOF'
{
  "navidrome-1": {"token": "your-api-token"},
  "jellyfin-1": {"token": "your-jellyfin-token"}
}
EOF

# Run with secrets file
docker run -d \
  -v ./data:/data \
  -v ./secrets.json:/run/secrets/floria-secrets.json:ro \
  -e SELFHUB_SECRETS_FILE=/run/secrets/floria-secrets.json \
  -e SELFHUB_ADMIN_PASSWORD=your-password \
  -p 8080:8080 \
  floria-selfhub
```

**Behind your own reverse proxy (recommended for production):**

Terminate TLS with whatever proxy you already run (Traefik, Nginx, Caddy, HAProxy…) and point it at `http://<host>:8080`. When TLS ends at the proxy, set `SELFHUB_COOKIE_SECURE=true` so the session cookie is marked `Secure`.

**Security notes for server mode:**

- Always set a strong `SELFHUB_ADMIN_PASSWORD`
- Use your own reverse proxy with TLS termination
- Set `SELFHUB_COOKIE_SECURE=true` when TLS is terminated by a reverse proxy
- The database and secrets are stored in a Docker volume (`floria-data`)
- Consider running behind a VPN (Tailscale, WireGuard) instead of public exposure
- SSRF protection blocks cloud metadata endpoints (169.254.169.254, `metadata.google.internal`)
- State-changing requests require a matching `Origin` header (CSRF defense)
- Every response includes security headers (CSP, `nosniff`, `frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`)
- HSTS is sent when TLS is enabled directly or `SELFHUB_COOKIE_SECURE=true`
- Login is rate limited to 5 attempts per minute per client IP (HTTP `429`)
- Set `SELFHUB_TRUST_PROXY=true` only when a reverse proxy sits in front, so the real client IP is used for rate limiting

### Linux

Available packages include:

- **Debian/Ubuntu:** `.deb`
- **Fedora/openSUSE:** `.rpm`
- **Portable Linux:** `.AppImage`
- **Arch Linux:** build with the included `PKGBUILD`

For Debian-based distributions:

```bash
sudo dpkg -i SelfHub_<version>_amd64.deb
```

For Arch Linux, build the package from the repository root:

```bash
makepkg -si
```

### Windows

Download and run the `.exe` NSIS installer from the release assets.

### macOS

Download the `.dmg`, open it, and drag **Floria SelfHub** to the Applications folder. Builds are produced for the macOS runner architecture configured in the release workflow.

## Development

### Requirements

- Node.js 26 or newer
- pnpm 12 or newer
- Rust stable toolchain
- Tauri v2 system dependencies

Install the JavaScript dependencies:

```bash
pnpm install
```

Start the frontend development server:

```bash
pnpm dev
```

Start the Tauri desktop application in development mode:

```bash
pnpm tauri dev
```

### Useful commands

| Command                                     | Description                                  |
| ------------------------------------------- | -------------------------------------------- |
| `pnpm dev`                                  | Start the Vite development server            |
| `pnpm tauri dev`                            | Run the desktop application in development   |
| `pnpm build`                                | Type-check and build the frontend            |
| `pnpm test:run`                             | Run the Vitest test suite                    |
| `pnpm check:icons`                          | Verify generated icon data                   |
| `pnpm check`                                | Run type, lint, format, icon and test checks |
| `pnpm tauri build`                          | Build the desktop application and bundles    |
| `cargo check --locked`                      | Check the Rust backend                       |
| `cargo test --locked`                       | Run Rust tests                               |
| `cargo fmt --all -- --check`                | Validate Rust formatting                     |
| `cargo clippy --all-targets --all-features` | Run Rust lint checks                         |

## Project structure

```text
.
├── src/                       # React frontend
│   ├── components/            # App components and M3E primitives
│   ├── lib/                   # Config, format, history and M3E helpers
│   ├── locales/               # i18n JSON files (en, pt-BR)
│   ├── react/                 # React views, stores and layout
│   └── services/              # Service integrations and registry
├── public/                    # Frontend static assets
├── crates/
│   ├── core/                  # Shared core library (storage, polling, adapters, secrets)
│   └── server/                # Axum HTTP server for Docker mode
├── src-tauri/
│   ├── src/                   # Rust/Tauri backend (thin consumer of core)
│   ├── icons/floria-selfhub/  # Application logos and platform icons
│   ├── Cargo.toml             # Rust package and dependencies
│   └── tauri.conf.json        # Tauri application and bundle settings
├── .github/workflows/         # CI and release workflows
├── Dockerfile                 # Multi-stage Docker build
├── docker-compose.yml         # Docker Compose for the server mode
├── PKGBUILD                   # Arch Linux package recipe
└── package.json               # Frontend scripts and dependencies
```

### Architecture

- **`crates/core`**: Shared library with SQLite storage, Navidrome adapter, polling logic, secrets trait, and error types. Used by both desktop and server.
- **`crates/server`**: Axum HTTP server with session authentication, CSRF protection, SSRF-hardened HTTP client, and API routes matching the frontend transport contract.
- **`src-tauri`**: Thin Tauri v2 desktop app that calls into `crates/core` and adds tray/window/keyring integrations.
- **Frontend**: React + TypeScript with TanStack Query. Uses `invoke` (Tauri) or `fetch` (web/server) via a unified transport layer.

## Data and privacy

Service configuration, preferences and local application data are stored on the device. Tauri builds use a local SQLite database in the app data directory and import existing data from the previous JSON store on first launch. Browser builds use `localStorage`. Floria SelfHub does not provide a hosted service and does not require an account. Network requests are made to the service endpoints configured by the user; opening Settings also checks GitHub's public API for updates.

In desktop and iOS builds, API tokens, usernames and passwords are stored in the operating system's credential store (Secret Service on Linux, Keychain on macOS/iOS and Credential Manager on Windows); they are not stored in SQLite. Credentials saved by older versions are migrated to the system store on first launch. Android and browser builds keep credentials with local app data without app-level encryption.

Exported configuration files omit the dedicated token, username and password fields. Treat service addresses and exported configuration files as sensitive, and do not commit them.

## Releases

Releases are created from version tags such as `v1.4.1`. GitHub Actions builds the release assets for Linux, Windows and macOS and attaches them to the corresponding GitHub Release.

The project uses:

- `pnpm` for frontend dependencies;
- Cargo for the Rust/Tauri backend;
- Dependabot for dependency update proposals;
- Release Please for changelog and version management.

## Contributing

Issues and pull requests are welcome. Before opening a pull request, run the relevant checks locally:

```bash
pnpm check
pnpm build
cargo check --locked
```

Please describe the operating system, package format and steps to reproduce when reporting a platform-specific problem.

## License

**Floria SelfHub is licensed under the GNU General Public License, version 3 only (GPL-3.0-only).**

Read the [full license text](LICENSE.md) in this repository or the [official GPL-3.0 text](https://www.gnu.org/licenses/gpl-3.0.txt).

<p align="center">
  <strong>Floria SelfHub</strong><br>
  <em>Your services. One place.</em><br><br>
  Built by <a href="https://github.com/FloriaApps">FloriaApps</a>
</p>
