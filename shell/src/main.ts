// NeonOS shell entry point.
//
//   neon-shell                    start the desktop shell (top bar + dock + launcher)
//   neon-shell --toggle-launcher  open/close the launcher in the running shell
//   neon-shell --preview          everything in one normal window (test on any Linux desktop)
//   neon-shell --preview --show-launcher
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';
import { Effective, loadEffective, watchEffective } from './config.js';
import { buildCss } from './style.js';
import { listApps } from './apps.js';
import { TopBar } from './topbar.js';
import { Dock } from './dock.js';
import { Launcher } from './launcher.js';
import { layerShellAvailable, layerWindow, Edge } from './layer.js';

class Shell {
  app: any;
  private css = new Gtk.CssProvider();
  private eff!: Effective;
  private preview: boolean;
  private showLauncherAtStart: boolean;
  private windows: any[] = [];
  private topbar: TopBar | null = null;
  private launcher: Launcher | null = null;
  private launcherWin: any = null;
  private previewLauncherSlot: any = null;
  private started = false;

  constructor(app: any, preview: boolean, showLauncher: boolean) {
    this.app = app;
    this.preview = preview || !layerShellAvailable();
    this.showLauncherAtStart = showLauncher;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.app.hold(); // keep running even when no window is focused
    Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_USER);
    this.eff = loadEffective();
    this.build();
    watchEffective(eff => { this.eff = eff; this.rebuild(); });
    // Rebuild app list when software is installed/removed.
    const mon = Gio.AppInfoMonitor.get();
    mon.connect('changed', () => this.rebuild());
    (globalThis as any).__neonAppMon = mon;
    // Screen resolution / monitor changes (VirtualBox window resize, new monitor):
    // recreate the panels so they fit the new size.
    const display = Gdk.Display.get_default();
    const monitors = display.get_monitors();
    let pending = 0;
    const later = () => {
      if (pending) GLib.source_remove(pending);
      pending = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => { pending = 0; this.rebuild(); return GLib.SOURCE_REMOVE; });
    };
    const watch = () => {
      for (let i = 0; i < monitors.get_n_items(); i++) {
        const m = monitors.get_item(i);
        if (!(m as any).__neonWatched) { (m as any).__neonWatched = true; m.connect('notify::geometry', later); }
      }
    };
    monitors.connect('items-changed', () => { watch(); later(); });
    watch();
  }

  private rebuild(): void {
    this.topbar?.destroy();
    for (const w of this.windows) w.destroy();
    this.windows = [];
    this.launcherWin = null;
    this.build();
  }

  private build(): void {
    this.css.load_from_string(buildCss(this.eff));
    const apps = listApps();
    const toggle = () => this.toggleLauncher();
    this.topbar = new TopBar(this.eff, toggle);
    const dock = new Dock(this.eff, apps, toggle);
    this.launcher = new Launcher(this.eff, apps);
    this.launcher.onClose = () => this.setLauncher(false);

    if (this.preview) return this.buildPreview(dock);

    const pos = this.eff.dock.position;
    const bar = layerWindow(this.topbar.widget, { app: this.app, name: 'topbar', layer: 'top',
      anchors: ['top', 'left', 'right'], exclusive: true, keyboard: 'on_demand' });
    const dockWin = layerWindow(dock.widget, { app: this.app, name: 'dock', layer: 'top',
      anchors: [pos as Edge], margins: { [pos]: this.eff.dock.autohide ? 0 : 6 },
      exclusive: !this.eff.dock.autohide, keyboard: 'none' });
    this.launcherWin = layerWindow(this.launcher.widget, { app: this.app, name: 'launcher', layer: 'overlay',
      anchors: [], keyboard: 'exclusive' });
    this.windows.push(bar, dockWin, this.launcherWin);
    bar.present();
    dockWin.present();
  }

  /** Preview: wallpaper + bar + dock (+ launcher) inside one ordinary window. */
  private buildPreview(dock: Dock): void {
    const win = new Gtk.ApplicationWindow({ application: this.app, title: 'NeonOS Preview',
      default_width: 1280, default_height: 760, css_classes: ['neon-preview'] });
    const overlay = new Gtk.Overlay();
    const pic = this.eff.wallpaper ? Gtk.Picture.new_for_filename(this.eff.wallpaper) : new Gtk.Picture();
    pic.set_content_fit(Gtk.ContentFit.COVER);
    overlay.set_child(pic);
    this.topbar!.widget.set_valign(Gtk.Align.START);
    overlay.add_overlay(this.topbar!.widget);
    const p = this.eff.dock.position;
    dock.widget.set_halign(p === 'left' ? Gtk.Align.START : p === 'right' ? Gtk.Align.END : Gtk.Align.CENTER);
    dock.widget.set_valign(p === 'top' ? Gtk.Align.START : p === 'bottom' ? Gtk.Align.END : Gtk.Align.CENTER);
    if (p === 'top') dock.widget.set_margin_top(36);
    if (p === 'bottom') dock.widget.set_margin_bottom(8);
    overlay.add_overlay(dock.widget);
    this.previewLauncherSlot = this.launcher!.widget;
    this.launcher!.widget.set_halign(Gtk.Align.CENTER);
    this.launcher!.widget.set_valign(Gtk.Align.CENTER);
    this.launcher!.widget.set_visible(false);
    overlay.add_overlay(this.launcher!.widget);
    win.set_child(overlay);
    this.windows.push(win);
    win.present();
    if (this.showLauncherAtStart) { this.showLauncherAtStart = false; this.setLauncher(true); }
  }

  toggleLauncher(): void {
    const visible = this.preview ? this.previewLauncherSlot?.get_visible() : this.launcherWin?.get_visible();
    this.setLauncher(!visible);
  }

  private setLauncher(show: boolean): void {
    if (show) this.launcher?.reset();
    if (this.preview) { this.previewLauncherSlot?.set_visible(show); return; }
    if (!this.launcherWin) return;
    if (show) this.launcherWin.present(); else this.launcherWin.set_visible(false);
  }
}

const args: string[] = System.programArgs;
const app = new Gtk.Application({ application_id: 'org.neonos.Shell', flags: Gio.ApplicationFlags.HANDLES_COMMAND_LINE });
let shell: Shell | null = null;

app.connect('command-line', (_a: any, cmd: any) => {
  const argv: string[] = cmd.get_arguments().slice(1);
  if (!shell) shell = new Shell(app, argv.includes('--preview'), argv.includes('--show-launcher'));
  try {
    shell.start();
  } catch (e) {
    logError(e);
    cmd.printerr(`${e}\n`);
    return 1;
  }
  if (argv.includes('--toggle-launcher')) shell.toggleLauncher();
  return 0;
});

app.run([System.programInvocationName, ...args]);
