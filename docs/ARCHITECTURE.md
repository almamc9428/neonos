# NeonOS architecture (and why)

```
┌─────────────────────────────── your session ───────────────────────────────┐
│  neon-shell   (TypeScript → JavaScript, runs on GJS + native GTK4)        │
│     top bar · dock · launcher · quick settings                            │
│  neon-settings (same TypeScript code base, normal GTK4 window)            │
│        │ reads ~/.config/neonos/effective.json, reloads live on change    │
│        │ runs fixed programs only: wpctl, nmcli, bluetoothctl,            │
│        │ brightnessctl, makoctl, neon-profile   (never a shell string)    │
│  neon-profile (per-user, no root)  → writes wayfire.ini + effective.json   │
│  mako (notifications) · swaybg (wallpaper) · swaylock/swayidle (lock)      │
├────────────────────────────────────────────────────────────────────────────┤
│  Wayfire compositor  (draws windows, animations, blur, wobbly…)           │
├────────────────────────────────────────────────────────────────────────────┤
│  pkexec + polkit  →  neon-helper (ONLY root part, fixed action list)      │
│  NetworkManager · PipeWire · BlueZ · logind · ufw · PackageKit · LightDM  │
├────────────────────────────────────────────────────────────────────────────┤
│  Debian 13 "trixie" · Linux kernel · firmware                             │
└────────────────────────────────────────────────────────────────────────────┘
```

## Decisions

**Debian 13 (trixie) base.** Stable, gets security updates, and kernel 6.12 supports the Intel N100. The ISO is built by Debian's own `live-build` tool and installs with Calamares, the same installer Debian's live images use.

**Wayfire as the compositor (one compositor for both editions).** Wayfire is a lightweight Wayland compositor with built-in plugins for blur, zoom/fade animations, wobbly windows, an overview (expo) and window scaling. Every effect is a plugin you can switch on or off in a text config. Wayfire also reloads that config **live**, so switching Low-End and High-End takes effect right away with no logout and no reinstall. Low-End loads only the cheap plugins, and High-End adds blur, wobbly, expo and scale.

**GJS + GTK4 for the TypeScript UI. No Electron, no Tauri.** Electron bundles Chromium, and Tauri on Linux uses WebKitGTK. Either way you'd have a full browser engine running just to draw a dock, and that's the wrong trade on 4 GB of RAM. GJS runs JavaScript directly against native GTK4 widgets. We write TypeScript, `esbuild` bundles it into one file, and the theme is GTK CSS. `gtk4-layer-shell` makes the bar and dock real desktop panels: they reserve screen space and sit above windows.

**Profiles are only settings.** `neon-profile` merges `profiles/low.json` or `high.json` with your own overrides (kept separately per profile) and writes:
- `~/.config/neonos/effective.json`, which the shell watches and live-reloads
- `~/.config/wayfire.ini`, which Wayfire live-reloads
- `~/.config/mako/config`, for notification colours

Your files, apps and accounts are never touched, which is why switching is instant and safe.

**Auto mode.** `neon-hwdetect` reads `/proc` and `/sys`: RAM, CPU threads, GPU vendor, and which driver is active. The rules are simple and explainable. For example, "less than 8 GB RAM → Low", and "NVIDIA/AMD GPU with its full driver → High". The reasons are shown in Quick Settings.

**Security model.**
- The UI is never root. The only root program is `neon-helper`, started through `pkexec`. polkit asks for an administrator password first (policy `org.neonos.helper`).
- `neon-helper` has a fixed list of actions. Usernames and display names are checked against strict patterns. Commands run as argument lists, never through a shell. Passwords come in on stdin, go straight to `chpasswd`, and are never logged or printed (there's a test for this). It refuses to delete or demote yourself, remove the last administrator, or touch system accounts.
- Wi-Fi, Bluetooth, power and audio go through their own services (NetworkManager, BlueZ, logind, PipeWire), which do their own permission checks. A button in the UI is never treated as proof of permission.
- There is no hardcoded password on the installed system: the installer makes you choose one. The **live USB** uses Debian live's standard auto-login live user, renamed to `admin`. That account only exists while running from the USB.

## Folder structure
```
neonos/
├── VERSION
├── shell/                 TypeScript desktop shell
│   ├── src/               main, topbar, dock, launcher, apps, sysinfo, style, config, layer, util
│   ├── src/settings/      Settings app: ui kit + 9 pages
│   ├── themes/            10 theme files (JSON)
│   └── build.mjs          bundles to dist/neon-shell.js
├── system/
│   ├── bin/               neon-profile, neon-hwdetect, neon-helper (root), neon-session, neon-shell, neon-settings
│   ├── profiles/          low.json, high.json
│   ├── polkit/            permission rules for neon-helper
│   ├── wallpapers/
│   └── tests/             20 automated tests
├── session/               login-screen entry for NeonOS
├── iso/                   live-build config + build.sh (makes the ISO)
├── docs/                  this file, INSTALL, ROADMAP
└── .github/workflows/     builds + tests the ISO on GitHub's computers
```

## Per-user files
```
~/.config/neonos/config.json      your choices (profile, theme, dock, overrides)
~/.config/neonos/effective.json   generated; read by the shell
~/.config/neonos/themes/*.json    your own themes (same format as shell/themes)
~/.config/wayfire.ini             generated; don't edit by hand
~/.local/state/neonos/            session.log, recent apps
```
