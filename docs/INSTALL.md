# Build, test and install NeonOS

You don't need Linux to build it. GitHub's computers build the ISO for free.

## 1. Put the project on GitHub (one time)
1. Make a free account at github.com, then click **+ → New repository**. Name it `neonos`, choose Public, and click **Create repository**.
2. On the new repo page, click **uploading an existing file**.
3. Unzip `neonos.zip` on your PC. Open the `neonos` folder, select **everything inside it** (including the `.github` folder), and drag it into the browser. Click **Commit changes**.
   - Windows hides folders that start with a dot. In Explorer, go to **View → Show → Hidden items** so you can see `.github`.

## 2. Build the ISO
1. In your repo, click the **Actions** tab. If asked, click **I understand… enable them**.
2. Click **Build NeonOS ISO** on the left, then **Run workflow**.
3. Keyboard box: type `hu` for a Hungarian keyboard, `us` for US, and so on. Click the green **Run workflow** button.
4. Wait about 30–50 minutes. A green tick means it worked.
5. Click the finished run. Under **Artifacts**, download **neonos-iso**, then unzip it. You get `neonos-0.1.0-amd64.iso` (about 2 GB) and a `.sha256` file.
   - A red ✕ means it failed. Download **build-log** and send me the last ~50 lines.
   - The ISO must be over 1 GB. If it's tiny, the build failed.

## 3. Test it in a virtual machine first (safe, nothing on your PC changes)
**VirtualBox (Windows):**
1. New VM → Type: Linux, Version: Debian (64-bit). Give it 4096 MB RAM (the same as the N100 laptop) and 2–4 CPUs.
2. Settings → System → tick **Enable EFI**.
3. Settings → Display → Graphics Controller **VMSVGA**, Video Memory 128 MB, tick **Enable 3D Acceleration**.
4. Settings → Storage → click the empty CD → choose the NeonOS ISO.
5. Start the VM. Pick **NeonOS Live** in the boot menu.

To test High-End mode in the VM: click the **⚡ LOW** badge (top right) → **✦ High-End**. VMs are slower than real GPUs, so some lag here is normal.

## 4. Try it on a real laptop from USB (no install)
1. Download **Rufus** (rufus.ie) and plug in a USB stick of 8 GB or more. **Everything on the stick is erased.**
2. In Rufus, select the ISO and click START. When it asks, choose **Write in DD Image mode**.
3. Restart the laptop and open its boot menu. On Lenovo it's usually F12, Fn+F12 or the Novo button. Choose the USB stick.
4. **Only use computers you own or have permission to change.** Don't try to get around school/work laptop locks or Secure Boot policies.

## 5. Install to the disk (optional, when you're happy)
1. Boot the USB. Open the launcher (Super+Space) and search **Install**. If you can't find it, open Terminal and run `sudo calamares`.
2. Choose your language, keyboard and disk.
3. Account page: the suggested name is **Admin**, username **admin**. Change them if you want. **Type your own password.** There's no default one.
4. **Erase disk** removes everything on that disk. Back up first.

## Settings
Open **Settings** from the dock, the ◆ NEON menu, Quick Settings → ⚙ All Settings, or Super+I.
Command-line versions, if you ever need them:
```
neon-profile status               # what profile/theme/effects are active
neon-profile set low              # or: high / auto
neon-profile theme matrix-green   # see all: neon-profile themes
neon-profile set-dock position left
neon-profile override blur on     # change one effect only for the current profile
neon-profile reset                # back to defaults (makes a backup first)
neon-hwdetect                     # what NeonOS thinks your hardware is
```

## Keyboard shortcuts
| Keys | Does |
|---|---|
| Super + Space | App launcher |
| Super + Enter | Terminal |
| Super + E | Files |
| Super + L | Lock |
| Super + I | Settings |
| Super + Tab | Overview of all workspaces |
| Super + W | Show all windows |
| Alt + Tab | Switch windows |
| Ctrl + Super + ← / → | Switch workspace |
| Print Screen | Screenshot to ~/Pictures |

## Troubleshooting and recovery
- **Black screen after login.** Press Ctrl+Alt+F2, log in, and run `cat ~/.local/state/neonos/session.log`. Then run `neon-profile set low` and reboot.
- **Desktop looks broken after changing settings.** Run `neon-profile reset` in a terminal.
- **Dock/top bar disappeared.** Run `neon-shell &` in a terminal. It also restarts itself after a crash.
- **NVIDIA PC shows a black screen.** Boot the USB, press `e` in the boot menu, and add `nomodeset` at the end of the `linux` line to get in. Then install the NVIDIA driver.
- **Wi-Fi not found.** Some chips need extra firmware. Run `nmcli device` in Terminal and send me the output.
