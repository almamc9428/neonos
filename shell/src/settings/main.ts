// NeonOS Settings.  neon-settings [--page appearance|desktop|animations|performance|users|network|devices|security|system]
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import System from 'system';
import { Effective, loadEffective, watchEffective } from '../config.js';
import { settingsCss } from '../style.js';
import { setMainWindow } from './ui.js';
import { appearancePage } from './appearance.js';
import { desktopPage, animationsPage } from './desktop.js';
import { performancePage } from './performance.js';
import { usersPage } from './users.js';
import { networkPage, devicesPage } from './network.js';
import { securityPage, systemPage } from './system.js';

type Builder = (eff: Effective, rebuild: () => void) => any;
const PAGES: [string, string, string, Builder][] = [
  ['appearance', 'Appearance', 'applications-graphics-symbolic', appearancePage],
  ['desktop', 'Desktop', 'preferences-desktop-display-symbolic', e => desktopPage(e)],
  ['animations', 'Animations', 'media-playlist-shuffle-symbolic', e => animationsPage(e)],
  ['performance', 'Performance', 'power-profile-performance-symbolic', performancePage],
  ['users', 'Users & Accounts', 'system-users-symbolic', (_e, r) => usersPage(r)],
  ['network', 'Network', 'network-wireless-symbolic', () => networkPage()],
  ['devices', 'Devices', 'audio-speakers-symbolic', () => devicesPage()],
  ['security', 'Privacy & Security', 'security-high-symbolic', e => securityPage(e)],
  ['system', 'System', 'computer-symbolic', systemPage],
];

const app = new Gtk.Application({ application_id: 'org.neonos.Settings', flags: Gio.ApplicationFlags.HANDLES_COMMAND_LINE });
let window: any = null;
let showPage: (id: string) => void = () => {};

function build(startPage: string): void {
  const css = new Gtk.CssProvider();
  Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), css, Gtk.STYLE_PROVIDER_PRIORITY_USER);
  let eff = loadEffective();
  css.load_from_string(settingsCss(eff));

  window = new Gtk.ApplicationWindow({ application: app, title: 'NeonOS Settings', default_width: 1080, default_height: 720, css_classes: ['settings'] });
  const outer = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
  const pane = new Gtk.Box({ vexpand: true });
  const msg = new Gtk.Label({ xalign: 0, visible: false, css_classes: ['msg'] });

  const side = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, width_request: 230, css_classes: ['sidebar'] });
  side.append(new Gtk.Label({ label: '◆ NEON SETTINGS', xalign: 0, css_classes: ['brand'] }));
  const list = new Gtk.ListBox({ selection_mode: Gtk.SelectionMode.SINGLE });
  for (const [, title, icon] of PAGES) {
    const r = new Gtk.Box({ spacing: 12 });
    const img = Gtk.Image.new_from_icon_name(icon); img.set_pixel_size(18);
    r.append(img); r.append(new Gtk.Label({ label: title, xalign: 0 }));
    list.append(r);
  }
  side.append(list);
  const stack = new Gtk.Box({ hexpand: true });
  pane.append(side); pane.append(stack);
  outer.append(pane); outer.append(msg);
  window.set_child(outer);
  setMainWindow(window, msg);

  let current = '';
  const render = () => {
    const entry = PAGES.find(p => p[0] === current) ?? PAGES[0];
    let c; while ((c = stack.get_first_child())) stack.remove(c);
    try {
      stack.append(entry[3](eff, rebuild));
    } catch (e) {
      logError(e);
      stack.append(new Gtk.Label({ label: `This page failed to load:\n${e}`, wrap: true }));
    }
  };
  // Rebuild after a change, once neon-profile has written the new settings.
  let waiting = false;
  function rebuild() { waiting = true; }
  watchEffective(newEff => {
    eff = newEff;
    css.load_from_string(settingsCss(eff));
    if (waiting) { waiting = false; render(); }
  });
  list.connect('row-selected', (_l: any, r: any) => {
    if (!r) return;
    const id = PAGES[r.get_index()][0];
    if (id !== current) { current = id; render(); }
  });
  showPage = (id: string) => {
    const i = Math.max(0, PAGES.findIndex(p => p[0] === id));
    list.select_row(list.get_row_at_index(i));
  };
  showPage(startPage);
  window.present();
}

app.connect('command-line', (_a: any, cmd: any) => {
  const argv: string[] = cmd.get_arguments().slice(1);
  const i = argv.indexOf('--page');
  const pageId = i >= 0 ? argv[i + 1] ?? 'appearance' : 'appearance';
  if (!window) build(pageId); else { showPage(pageId); window.present(); }
  return 0;
});
app.run([System.programInvocationName, ...System.programArgs]);
