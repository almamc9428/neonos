// The top menu bar: logo menu, clock, CPU/RAM, network, volume, battery,
// performance profile, and the Quick Settings panel.
import Gtk from 'gi://Gtk?version=4.0';
import GLib from 'gi://GLib';
import type { Effective } from './config.js';
import { profileCmd } from './config.js';
import { run, spawn, have, every } from './util.js';
import * as S from './sysinfo.js';

const label = (text = '', classes: string[] = []) => new Gtk.Label({ label: text, css_classes: classes });

/** One status item in the bar: a symbolic icon + text. */
class Stat {
  box = new Gtk.Box({ spacing: 5, css_classes: ['stat'] });
  img = new Gtk.Image({ pixel_size: 14 });
  lbl = new Gtk.Label({ css_classes: ['stat-text'] });
  constructor(icon: string) { this.img.set_from_icon_name(icon); this.box.append(this.img); this.box.append(this.lbl); this.box.set_visible(false); }
  set(text: string, icon?: string, state = '') {
    this.lbl.set_label(text);
    this.box.set_visible(true);
    if (icon) this.img.set_from_icon_name(icon);
    this.box.set_css_classes(['stat', ...(state ? [state] : [])]);
  }
}

/** Tiny live CPU graph (last 30 samples), drawn with Cairo. */
class Sparkline {
  area = new Gtk.DrawingArea({ content_width: 44, content_height: 16, valign: Gtk.Align.CENTER, css_classes: ['spark'] });
  private data: number[] = [];
  constructor(hex: string) {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    this.area.set_draw_func((_a: any, cr: any, w: number, h: number) => {
      if (this.data.length < 2) return;
      const step = w / 29;
      const pts = this.data.map((v, i) => [w - (this.data.length - 1 - i) * step, h - 1 - (v / 100) * (h - 2)]);
      cr.moveTo(pts[0][0], h);
      for (const [x, y] of pts) cr.lineTo(x, y);
      cr.lineTo(w, h); cr.closePath();
      cr.setSourceRGBA(r, g, b, 0.22); cr.fill();
      cr.moveTo(pts[0][0], pts[0][1]);
      for (const [x, y] of pts) cr.lineTo(x, y);
      cr.setSourceRGBA(r, g, b, 0.95); cr.setLineWidth(1.4); cr.stroke();
    });
  }
  push(v: number) { this.data.push(v); if (this.data.length > 30) this.data.shift(); this.area.queue_draw(); }
}

function rowButton(text: string, onClick: () => void): any {
  const b = new Gtk.Button({ css_classes: ['menu-row'] });
  b.set_child(new Gtk.Label({ label: text, xalign: 0 }));
  b.connect('clicked', onClick);
  return b;
}

export class TopBar {
  widget: any;
  private eff: Effective;
  private cpu = new Stat('computer-symbolic');
  private ram = new Stat('drive-harddisk-solidstate-symbolic');
  private net = new Stat('network-wireless-signal-excellent-symbolic');
  private vol = new Stat('audio-volume-high-symbolic');
  private bat = new Stat('battery-full-symbolic');
  private prof = new Stat('power-profile-performance-symbolic');
  private spark!: Sparkline;
  private clock = label('', ['clock']);
  private timers: number[] = [];
  private qs: QuickSettings;
  private onLauncher: () => void;

  constructor(eff: Effective, onLauncher: () => void) {
    this.eff = eff;
    this.onLauncher = onLauncher;
    const bar = new Gtk.CenterBox({ css_classes: ['topbar'] });
    this.spark = new Sparkline(eff.theme.colors.accent);
    this.cpu.box.append(this.spark.area);

    // Left: logo menu + launcher button
    const left = new Gtk.Box({ spacing: 2 });
    left.append(this.logoMenu());
    const apps = new Gtk.Button({ css_classes: ['apps-btn'] });
    const appsBox = new Gtk.Box({ spacing: 6 });
    appsBox.append(new Gtk.Image({ icon_name: 'view-app-grid-symbolic', pixel_size: 14 }));
    appsBox.append(new Gtk.Label({ label: 'Apps' }));
    apps.set_child(appsBox);
    apps.set_tooltip_text('Application launcher (Super+Space)');
    apps.connect('clicked', () => this.onLauncher());
    left.append(apps);
    bar.set_start_widget(left);

    // Centre: clock (click = calendar)
    const clockBtn = new Gtk.MenuButton({ popover: new Gtk.Popover({ child: new Gtk.Calendar() }) });
    clockBtn.set_child(this.clock);
    bar.set_center_widget(clockBtn);

    // Right: status items, all open Quick Settings
    this.qs = new QuickSettings(eff);
    const right = new Gtk.Box({ spacing: 10 });
    const items: Record<string, any> = { cpu: this.cpu, ram: this.ram, network: this.net, volume: this.vol, battery: this.bat, profile: this.prof };
    const statusBox = new Gtk.Box({ spacing: 12 });
    for (const m of eff.topbar.modules) if (items[m]) statusBox.append(items[m].box);
    const qsBtn = new Gtk.MenuButton({ popover: this.qs.popover });
    qsBtn.set_child(statusBox);
    qsBtn.set_tooltip_text('Quick Settings');
    right.append(qsBtn);
    bar.set_end_widget(right);

    this.widget = bar;
    this.start();
  }

  private logoMenu(): any {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 2, width_request: 220 });
    const pop = new Gtk.Popover({ child: box });
    const close = (fn: () => void) => () => { pop.popdown(); fn(); };
    box.append(label('NeonOS', ['title']));
    box.append(label(`${this.eff.profile_name}`, ['dim']));
    box.append(new Gtk.Separator());
    box.append(rowButton('Settings', close(() => spawn(['neon-settings']))));
    box.append(rowButton('Terminal', close(() => spawn(['foot']))));
    box.append(rowButton('Files', close(() => spawn(['thunar']))));
    box.append(rowButton('System Monitor', close(() => spawn(['foot', '-e', 'htop']))));
    box.append(new Gtk.Separator());
    box.append(rowButton('Lock Screen', close(() => lockScreen(this.eff))));
    box.append(rowButton('Log Out', close(() => {
      const sid = GLib.getenv('XDG_SESSION_ID');
      if (sid) spawn(['loginctl', 'terminate-session', sid]);
    })));
    box.append(rowButton('Suspend', close(() => spawn(['systemctl', 'suspend']))));
    box.append(rowButton('Restart', close(() => spawn(['systemctl', 'reboot']))));
    box.append(rowButton('Shut Down', close(() => spawn(['systemctl', 'poweroff']))));
    const btn = new Gtk.MenuButton({ popover: pop });
    btn.set_child(label('◆ NEON', ['logo']));
    return btn;
  }

  private start(): void {
    const fast = () => {
      const c = S.cpuPercent();
      this.cpu.set(`${String(Math.round(c)).padStart(2, ' ')}%`, undefined, c > 85 ? 'hot' : '');
      this.spark.push(c);
      const m = S.memory();
      this.ram.set(`${(m.usedMb / 1024).toFixed(1)}G`, undefined, m.percent > 85 ? 'hot' : '');
      this.ram.box.set_tooltip_text(`RAM ${(m.usedMb / 1024).toFixed(2)} of ${(m.totalMb / 1024).toFixed(1)} GB in use`);
      const b = S.battery();
      this.bat.box.set_visible(b !== null);
      if (b) {
        const lvl = b.percent > 80 ? 'full' : b.percent > 50 ? 'good' : b.percent > 20 ? 'low' : 'caution';
        this.bat.set(`${b.percent}%`, `battery-${lvl}${b.charging ? '-charging' : ''}-symbolic`, b.percent <= 15 && !b.charging ? 'hot' : '');
      }
      this.clock.set_label(GLib.DateTime.new_now_local().format('%a %-d %b   %H:%M'));
    };
    const slow = async () => {
      const n = await S.network();
      this.net.box.set_visible(n !== null);
      if (n) {
        if (n.kind === 'wifi') this.net.set(n.name, 'network-wireless-signal-excellent-symbolic');
        else if (n.kind === 'ethernet') this.net.set('Wired', 'network-wired-symbolic');
        else this.net.set('Offline', 'network-offline-symbolic', 'dim');
      }
      const v = await S.volume();
      this.vol.box.set_visible(v !== null);
      if (v) this.vol.set(v.muted ? 'mute' : `${v.percent}%`,
        v.muted ? 'audio-volume-muted-symbolic' : v.percent > 66 ? 'audio-volume-high-symbolic' : v.percent > 33 ? 'audio-volume-medium-symbolic' : 'audio-volume-low-symbolic');
    };
    this.prof.set(this.eff.profile === 'high' ? 'HIGH' : 'LOW',
      this.eff.profile === 'high' ? 'power-profile-performance-symbolic' : 'power-profile-power-saver-symbolic', `profile-${this.eff.profile}`);
    this.prof.box.set_tooltip_text(`${this.eff.profile_name}${this.eff.choice === 'auto' ? ' (chosen automatically)' : ''}`);
    fast(); slow();
    this.timers.push(every(this.eff.settings.stats_interval_ms, fast));
    this.timers.push(every(Math.max(3000, this.eff.settings.stats_interval_ms * 2), () => { slow(); }));
  }

  destroy(): void {
    for (const t of this.timers) GLib.source_remove(t);
    this.timers = [];
  }
}

export function lockScreen(eff: Effective): void {
  if (have('swaylock')) spawn(['swaylock', '-f', '-c', eff.theme.colors.bg.replace('#', '')]);
  else spawn(['loginctl', 'lock-session']);
}

/** Quick Settings panel. Each control is only shown if the hardware/tool exists. */
class QuickSettings {
  popover: any;
  private eff: Effective;
  private busy = false;

  constructor(eff: Effective) {
    this.eff = eff;
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10, width_request: 320 });
    this.popover = new Gtk.Popover({ child: box });
    box.append(label('Quick Settings', ['title']));

    const grid = new Gtk.Grid({ column_spacing: 8, row_spacing: 8, column_homogeneous: true });
    box.append(grid);
    const tiles: any[] = [];
    const tile = (name: string, read: () => Promise<boolean | null>, write: (on: boolean) => any) => {
      const t = new Gtk.ToggleButton({ label: name, css_classes: ['qs-tile'] });
      t.set_visible(false);
      let sync = false;
      const refresh = async () => {
        const on = await read();
        t.set_visible(on !== null);
        sync = true; t.set_active(!!on); sync = false;
      };
      t.connect('toggled', async () => { if (!sync) { await write(t.get_active()); refresh(); } });
      tiles.push(refresh);
      grid.attach(t, (tiles.length - 1) % 2, Math.floor((tiles.length - 1) / 2), 1, 1);
    };
    tile('Wi-Fi', async () => (await S.network())?.wifiEnabled ?? null, S.setWifi);
    tile('Bluetooth', S.bluetooth, S.setBluetooth);
    tile('Do Not Disturb', S.dndOn, () => S.toggleDnd());
    tile('Light Mode', async () => !this.eff.theme.dark,
      on => run(profileCmd('theme', on ? 'neon-light' : 'neon-dark')));
    let sunset: any = null;
    tile('Night Mode', async () => (have('wlsunset') ? sunset !== null : null), on => {
      if (on && !sunset) sunset = spawn(['wlsunset', '-t', '3800', '-T', '6500']);
      if (!on && sunset) { sunset.force_exit(); sunset = null; }
    });

    // Sliders
    const slider = (name: string, read: () => Promise<number | null>, write: (v: number) => any) => {
      const row = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 2 });
      row.append(new Gtk.Label({ label: name, xalign: 0, css_classes: ['dim'] }));
      const sc = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, 0, 100, 1);
      sc.set_draw_value(true);
      row.append(sc);
      row.set_visible(false);
      box.append(row);
      let sync = false;
      sc.connect('value-changed', () => { if (!sync) write(sc.get_value()); });
      tiles.push(async () => {
        const v = await read();
        row.set_visible(v !== null);
        if (v !== null) { sync = true; sc.set_value(v); sync = false; }
      });
    };
    slider('Volume', async () => (await S.volume())?.percent ?? null, S.setVolume);
    slider('Brightness', S.brightness, S.setBrightness);

    // Performance profile
    box.append(new Gtk.Label({ label: 'Performance', xalign: 0, css_classes: ['dim'] }));
    const perf = new Gtk.Box({ spacing: 6, homogeneous: true });
    let group: any = null;
    for (const [id, text] of [['low', '⚡ Low-End'], ['high', '✦ High-End'], ['auto', '◎ Auto']]) {
      const b = new Gtk.ToggleButton({ label: text, css_classes: ['qs-tile'], active: eff.choice === id });
      if (group) b.set_group(group); else group = b;
      b.connect('toggled', () => { if (b.get_active() && !this.busy && eff.choice !== id) run(profileCmd('set', id)); });
      perf.append(b);
    }
    box.append(perf);
    if (eff.choice === 'auto' && eff.auto_reasons.length)
      box.append(new Gtk.Label({ label: `Auto picked ${eff.profile.toUpperCase()}: ${eff.auto_reasons[0]}`, wrap: true, xalign: 0, css_classes: ['dim'], max_width_chars: 40 }));

    const bottom = new Gtk.Box({ spacing: 6, homogeneous: true });
    const lock = new Gtk.Button({ label: '🔒 Lock', css_classes: ['qs-tile'] });
    lock.connect('clicked', () => { this.popover.popdown(); lockScreen(eff); });
    const all = new Gtk.Button({ label: '⚙ All Settings', css_classes: ['qs-tile'] });
    all.connect('clicked', () => { this.popover.popdown(); spawn(['neon-settings']); });
    bottom.append(lock); bottom.append(all);
    box.append(bottom);

    // Refresh real states every time the panel opens.
    this.popover.connect('show', () => { for (const r of tiles) r(); });
    for (const r of tiles) r();
  }
}
