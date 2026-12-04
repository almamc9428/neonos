// Application launcher: search, categories, favourites, recent, keyboard
// navigation (type to search, arrows to move, Enter to open, Esc to close),
// right-click to pin/unpin from the dock.
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
import GLib from 'gi://GLib';
import type { Effective } from './config.js';
import { setPinned } from './config.js';
import { App, CATEGORIES, launch, recent } from './apps.js';

type Filter = 'All' | 'Favorites' | 'Recent' | typeof CATEGORIES[number];

export class Launcher {
  widget: any;
  onClose: () => void = () => {};
  private eff: Effective;
  private apps: App[];
  private entry: any;
  private flow: any;
  private empty: any;
  private filter: Filter = 'All';
  private shown: App[] = [];
  private time = new Gtk.Label({ xalign: 0, css_classes: ['l-time'] });
  private hello = new Gtk.Label({ xalign: 0, css_classes: ['l-hello'] });

  constructor(eff: Effective, apps: App[]) {
    this.eff = eff;
    this.apps = apps;
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 12, css_classes: ['launcher'],
      width_request: 780, height_request: 600 });

    // Header: big clock + greeting
    const head = new Gtk.Box({ spacing: 18, css_classes: ['l-head'] });
    head.append(this.time);
    const hb = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, valign: Gtk.Align.CENTER, spacing: 2 });
    hb.append(this.hello);
    hb.append(new Gtk.Label({ label: `${apps.length} apps installed · ${eff.profile === 'high' ? '✦ High-End' : '⚡ Low-End'} mode`, xalign: 0, css_classes: ['hint'] }));
    head.append(hb);
    box.append(head);
    this.updateHeader();

    this.entry = new Gtk.SearchEntry({ placeholder_text: 'Search apps…  (type, ↑↓←→, Enter)' });
    box.append(this.entry);

    const cats = new Gtk.Box({ spacing: 4 });
    let group: any = null;
    for (const f of ['All', 'Favorites', 'Recent', ...CATEGORIES] as Filter[]) {
      const b = new Gtk.ToggleButton({ label: f, css_classes: ['cat'], active: f === 'All' });
      if (group) b.set_group(group); else group = b;
      b.connect('toggled', () => { if (b.get_active()) { this.filter = f; this.refresh(); } });
      cats.append(b);
    }
    const catScroll = new Gtk.ScrolledWindow({ child: cats, vscrollbar_policy: Gtk.PolicyType.NEVER });
    box.append(catScroll);

    this.flow = new Gtk.FlowBox({ valign: Gtk.Align.START, max_children_per_line: 6, min_children_per_line: 6,
      selection_mode: Gtk.SelectionMode.SINGLE, activate_on_single_click: true, homogeneous: true,
      row_spacing: 4, column_spacing: 4 });
    this.flow.connect('child-activated', (_f: any, child: any) => this.open(this.shown[child.get_index()]));
    const scroll = new Gtk.ScrolledWindow({ child: this.flow, vexpand: true, hscrollbar_policy: Gtk.PolicyType.NEVER });
    box.append(scroll);
    this.empty = new Gtk.Label({ label: 'No apps found', css_classes: ['empty'], visible: false, vexpand: true });
    box.append(this.empty);
    box.append(new Gtk.Label({ label: 'Right-click an app to pin it to the dock · Esc closes', css_classes: ['hint'] }));

    this.entry.connect('search-changed', () => this.refresh());
    this.entry.connect('activate', () => { if (this.shown[0]) this.open(this.shown[0]); });
    this.entry.connect('stop-search', () => this.onClose());
    // Down arrow from the search box jumps into the grid.
    const keys = new Gtk.EventControllerKey();
    keys.connect('key-pressed', (_c: any, keyval: number) => {
      if (keyval === Gdk.KEY_Escape) { this.onClose(); return true; }
      if (keyval === Gdk.KEY_Down && this.entry.has_focus) {
        const first = this.flow.get_child_at_index(0);
        if (first) { this.flow.select_child(first); first.grab_focus(); }
        return true;
      }
      return false;
    });
    box.add_controller(keys);
    this.widget = box;
    this.refresh();
  }

  /** Called every time the launcher is shown. */
  private updateHeader(): void {
    const now = GLib.DateTime.new_now_local();
    const h = now.get_hour();
    const part = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const real = String(GLib.get_real_name() ?? '').split(',')[0].trim();
    const name = (real && real !== 'Unknown' && !/live user/i.test(real) ? real : GLib.get_user_name()).split(' ')[0];
    this.time.set_label(now.format('%H:%M'));
    this.hello.set_label(`${part}, ${name} — ${now.format('%A, %-d %B')}`);
  }

  reset(): void {
    this.updateHeader();
    this.entry.set_text('');
    this.refresh();
    this.entry.grab_focus();
  }

  private open(app?: App): void {
    if (!app) return;
    launch(app);
    this.onClose();
  }

  private refresh(): void {
    const q = this.entry.get_text().trim().toLowerCase();
    let list = this.apps;
    if (this.filter === 'Favorites') list = this.eff.dock.pinned.map(id => this.apps.find(a => a.id === id)).filter(Boolean) as App[];
    else if (this.filter === 'Recent') list = recent().map(id => this.apps.find(a => a.id === id)).filter(Boolean) as App[];
    else if (this.filter !== 'All') list = list.filter(a => a.category === this.filter);
    if (q) {
      const words = q.split(/\s+/);
      list = list.filter(a => words.every((w: string) => a.keywords.includes(w)))
        .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)));
    }
    this.shown = list;
    this.flow.remove_all();
    for (const app of list) this.flow.append(this.tile(app));
    this.empty.set_visible(list.length === 0);
    const first = this.flow.get_child_at_index(0);
    if (first && q) this.flow.select_child(first);
  }

  private tile(app: App): any {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6 });
    const img = app.info.get_icon() ? Gtk.Image.new_from_gicon(app.info.get_icon()) : Gtk.Image.new_from_icon_name('application-x-executable');
    img.set_pixel_size(52);
    box.append(img);
    box.append(new Gtk.Label({ label: app.name, css_classes: ['tile-label'], ellipsize: 3, max_width_chars: 12, justify: Gtk.Justification.CENTER }));
    box.set_tooltip_text(`${app.name} · ${app.category}${app.description ? `\n${app.description}` : ''}`);

    const pinned = this.eff.dock.pinned;
    const isPinned = pinned.includes(app.id);
    const pop = new Gtk.Popover({ child: new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL }) });
    const btn = new Gtk.Button({ label: isPinned ? 'Unpin from Dock' : 'Pin to Dock', css_classes: ['menu-row'] });
    btn.connect('clicked', () => {
      pop.popdown();
      setPinned(isPinned ? pinned.filter(p => p !== app.id) : [...pinned, app.id]);
    });
    pop.get_child().append(btn);
    pop.set_parent(box);
    box.connect('destroy', () => pop.unparent());
    const rc = new Gtk.GestureClick({ button: 3 });
    rc.connect('pressed', () => pop.popup());
    box.add_controller(rc);
    return box;
  }
}
