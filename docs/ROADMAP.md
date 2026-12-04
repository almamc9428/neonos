# Roadmap and honest status (v0.3.0)

## v0.3 visual upgrade ✅ (run + screenshotted)
- New default wallpaper "Synthwave Horizon" (neon sun, mountains, glowing grid), 4 wallpapers total
- High-End: floating glass top bar, neon glow, accent→accent2 gradients, breathing logo, pop-in launcher, slide-in menus
- Low-End: same colours and gradients, but no glow/keyframe animations (cheap to draw)
- Top bar: proper symbolic icons, live CPU mini-graph, battery icon by level
- Launcher: big clock + "Good evening, NAME" greeting header, glowing search box, gradient category pills
- Settings: gradient sidebar selection, glowing cards/switches/sliders, animated page change, avatar rings


✅ done and tested · 🟨 written but not yet tested on real hardware · ⬜ not started

**What "tested" means here:** 20 automated tests pass (profile engine, hardware detection, root helper). The TypeScript type-checks. The shell was actually **run** inside a headless Wayland compositor and screenshotted (see `preview-*.png`). That included switching profile, theme and dock position live, and opening the launcher from a second command.
**Not done yet:** booting the ISO. The first ISO build happens on GitHub (see INSTALL.md). Nothing has run on an N100 yet, and no performance numbers are claimed.

## Stage 1: Architecture ✅
- ✅ Debian 13 + Wayfire + GJS/GTK4 shell, explained in ARCHITECTURE.md
- ✅ Folder structure, live-build config, GitHub Actions build with tests
- 🟨 ISO build (config written, first build still to be run)

## Stage 2: Initial desktop 🟨
- ✅ Top bar: NEON menu (terminal, files, monitor, lock, log out, suspend, restart, shut down), clock + calendar, live CPU/RAM, Wi-Fi/Ethernet, volume, battery, profile badge
- ✅ Quick Settings: Wi-Fi, Bluetooth, Do Not Disturb, Light mode, Night mode, volume, brightness, Low/High/Auto, lock. Controls hide automatically when the hardware isn't present.
- ✅ Dock: pinned apps, hover magnify (High-End), right-click menu (open, move, remove), drag-and-drop reorder, 4 positions, size/spacing, auto-hide
- ✅ Launcher: search, All/Favorites/Recent + 8 categories (incl. Cybersecurity), descriptions in tooltips, keyboard (type, ↓, arrows, Enter, Esc), right-click pin/unpin, Super+Space
- 🟨 Window management via Wayfire: move, resize, snap (grid), Alt+Tab, workspaces, overview (Super+Tab)
- ⬜ Running-app indicators + active app name in the bar (needs Wayfire IPC, next step)
- ⬜ Dock folders/separators editing, desktop icons

## Stage 3: Accounts 🟨
- ✅ `neon-helper`: create/delete/rename users, admin/standard, display name, password. Real Linux accounts, polkit-protected, tested.
- ✅ Installer suggests `admin` / `Admin`, editable, own password required, first user is Administrator
- ✅ **Users & Accounts page** (v0.2): profile cards with avatar, display name, username, type, creation date; Add / Edit / Delete; change password (show/hide), picture, admin↔standard, rename; switch user, lock, log out. Tested for real: creating accounts, yescrypt-hashed passwords, groups, avatar, promote/demote, delete.
- 🟨 Login screen: LightDM greeter with NeonOS wallpaper + user pictures (temporary design)
- ⬜ NeonOS-designed login + lock screen, first-boot wizard

## Stage 4: Customization 🟨
- ✅ Theme engine: 10 themes, user themes folder, live switching, per user
- ✅ Per-user config, export/import, reset-to-default (`neon-profile`)
- ✅ **Settings app** (v0.2), 9 pages, each one opened and screenshotted:
  - Appearance: 10 themes, create/edit/import/export/delete your own themes with colour pickers, 3 built-in wallpapers + your own picture (changes live), transparency, rounded corners
  - Desktop: dock position/size/spacing/auto-hide/magnify, choose top-bar items, mouse speed, tap-to-click, natural scrolling
  - Animations: 4 levels, speed, reduce motion, blur, wobbly, glow
  - Performance: Low/High/Auto cards, hardware info, live RAM, reset tweaks, running services
  - Network: Wi-Fi on/off, network list with signal, connect with password, disconnect, all devices + IPs, VPN/advanced, Bluetooth
  - Devices: volume, mute, sound devices, brightness, display resolution/refresh rate (wdisplays), battery, power mode
  - Privacy & Security: firewall status/on/off, auto-lock timer, check/install updates, clear history
  - System: version, kernel, uptime, storage bars, export/import/reset settings, logs, safe settings
- ⬜ Wallpaper slideshow + per-workspace wallpapers, desktop widgets, printers page, startup-apps page, keyboard-layout changer

## Stage 5: Performance ✅ / 🟨
- ✅ Hardware detection, Low/High/Auto, separate saved overrides per profile, live switching
- ✅ 4 animation levels (disabled/minimal/balanced/advanced)
- 🟨 Real RAM/CPU measurements on the N100. The preview window used about 85–110 MB RSS in a test container, which is not a real-hardware number.

## Stage 6–9 ⬜
Software center (PackageKit), Cybersecurity Dashboard, NeonOS system monitor, notification history, update notifier, real-hardware tests, NVIDIA testing.

## Known limitations
- NVIDIA on Wayland needs the proprietary driver (`nvidia-driver` from non-free). Until it's tested, a High-End NVIDIA PC may need that installed first.
- In a VM, turn on 3D acceleration, or Wayfire falls back to slow software drawing.
