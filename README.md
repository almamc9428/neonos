# NeonOS

**One OS. Two performance experiences. Multiple user accounts.**
A Debian 13–based Linux distribution with a futuristic desktop: a macOS-style dock and top bar, written in TypeScript and drawn with native GTK4. Low-End mode is made for Intel N100 / 4 GB laptops, and High-End mode adds blur, glass and advanced animations for gaming PCs.

![High-End preview](docs/preview-high.png)
![Settings](docs/settings-users.png)

## Status: v0.3.0
These parts are written and tested: the desktop shell (top bar, quick settings, dock, launcher), the **Settings app (9 pages)** with **real user-account management**, the performance-profile engine with Auto hardware detection, 10 themes, the secure account/firewall helper, and the ISO build setup.
**The ISO hasn't been booted yet.** Build it with GitHub Actions and test it in a VM first. Full honest status is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Start here
- **Build and try it:** [docs/INSTALL.md](docs/INSTALL.md)
- **How it works:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **What's done and what's next:** [docs/ROADMAP.md](docs/ROADMAP.md)

## For developers
```
python3 -m unittest discover -s system/tests -v   # 20 tests
cd shell && npm ci && npm run check                # type-check + build
# Run the shell inside any Wayland/X11 Linux desktop (needs gjs + GTK4):
NEON_PROFILE_BIN="python3 $PWD/../system/bin/neon-profile" NEON_DATA=/x gjs -m dist/neon-shell.js --preview
```
