// Small UI kit shared by all Settings pages: groups, rows, switches,
// sliders, dropdowns, dialogs and the message bar.
import Gtk from 'gi://Gtk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { HELPER_BIN, profileCmd } from '../config.js';
import { runFull, RunResult } from '../util.js';

Gio._promisify(Gtk.FileDialog.prototype, 'open', 'open_finish');
Gio._promisify(Gtk.FileDialog.prototype, 'save', 'save_finish');
Gio._promisify(Gtk.AlertDialog.prototype, 'choose', 'choose_finish');

let mainWindow: any = null;
let messageBar: any = null;
export function setMainWindow(w: any, bar: any): void { mainWindow = w; messageBar = bar; }
export const win = () => mainWindow;

let msgTimer = 0;
/** Show a short message at the bottom of the window. */
export function toast(text: string, error = false): void {
  if (!messageBar) return;
  messageBar.set_label(text);
  messageBar.set_css_classes(['msg', error ? 'error' : 'ok']);
  messageBar.set_visible(true);
  if (msgTimer) GLib.source_remove(msgTimer);
  msgTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, error ? 8000 : 3500, () => { messageBar.set_visible(false); msgTimer = 0; return GLib.SOURCE_REMOVE; });
}

/** Run neon-profile and report errors to the user. */
export async function profile(...args: string[]): Promise<boolean> {
  const r = await runFull(profileCmd(...args));
  if (!r.ok) toast(r.err.replace(/^neon-profile:\s*/, '') || 'Could not apply setting', true);
  return r.ok;
}

/** Run the root helper (asks for the admin password through polkit). */
export async function helper(args: string[], stdin: string | null = null): Promise<RunResult> {
  const r = await runFull([...HELPER_BIN.split(' '), ...args], stdin);
  if (!r.ok) {
    const msg = /126|127|dismissed|Not authorized/i.test(r.err) || r.err === ''
      ? 'Cancelled, or the administrator password was wrong'
      : r.err.replace(/^neon-helper:\s*/, '');
    toast(msg, true);
  }
  return r;
}

export function page(title: string, subtitle: string): { root: any; box: any } {
  const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 18, margin_top: 24, margin_bottom: 32, margin_start: 32, margin_end: 32, css_classes: ['page'] });
  box.append(new Gtk.Label({ label: title, xalign: 0, css_classes: ['page-title'] }));
  box.append(new Gtk.Box({ halign: Gtk.Align.START, css_classes: ['page-bar'] }));
  box.append(new Gtk.Label({ label: subtitle, xalign: 0, wrap: true, css_classes: ['dim'] }));
  const clamp = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, halign: Gtk.Align.FILL, hexpand: true });
  clamp.append(box);
  const root = new Gtk.ScrolledWindow({ child: clamp, hscrollbar_policy: Gtk.PolicyType.NEVER, vexpand: true, hexpand: true });
  return { root, box };
}

export function group(parent: any, title: string, note = ''): any {
  parent.append(new Gtk.Label({ label: title, xalign: 0, css_classes: ['group-title'] }));
  if (note) parent.append(new Gtk.Label({ label: note, xalign: 0, wrap: true, css_classes: ['dim'] }));
  const g = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, css_classes: ['group'] });
  parent.append(g);
  return g;
}

export function row(g: any, title: string, subtitle: string, widget: any): any {
  const r = new Gtk.Box({ spacing: 16, css_classes: ['row'] });
  const text = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, hexpand: true, valign: Gtk.Align.CENTER });
  text.append(new Gtk.Label({ label: title, xalign: 0, css_classes: ['row-title'] }));
  if (subtitle) text.append(new Gtk.Label({ label: subtitle, xalign: 0, wrap: true, css_classes: ['dim'] }));
  r.append(text);
  if (widget) { widget.set_valign(Gtk.Align.CENTER); r.append(widget); }
  g.append(r);
  return r;
}

export function switchRow(g: any, title: string, subtitle: string, active: boolean, onChange: (on: boolean) => any): any {
  const sw = new Gtk.Switch({ active });
  sw.connect('notify::active', () => onChange(sw.get_active()));
  row(g, title, subtitle, sw);
  return sw;
}

export function comboRow(g: any, title: string, subtitle: string, options: [string, string][], current: string, onChange: (id: string) => any): any {
  const dd = Gtk.DropDown.new_from_strings(options.map(o => o[1]));
  const idx = options.findIndex(o => o[0] === current);
  dd.set_selected(idx < 0 ? 0 : idx);
  dd.connect('notify::selected', () => onChange(options[dd.get_selected()][0]));
  row(g, title, subtitle, dd);
  return dd;
}

/** Slider that only applies the value once you stop dragging (saves CPU). */
export function scaleRow(g: any, title: string, subtitle: string, min: number, max: number, step: number, value: number,
  onChange: (v: number) => any, digits = 0): any {
  const sc = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, min, max, step);
  sc.set_value(value);
  sc.set_digits(digits);
  sc.set_draw_value(true);
  sc.set_size_request(240, -1);
  let t = 0;
  sc.connect('value-changed', () => {
    if (t) GLib.source_remove(t);
    t = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 450, () => { t = 0; onChange(sc.get_value()); return GLib.SOURCE_REMOVE; });
  });
  row(g, title, subtitle, sc);
  return sc;
}

export function button(label: string, onClick: () => any, classes: string[] = []): any {
  const b = new Gtk.Button({ label, css_classes: ['btn', ...classes] });
  b.connect('clicked', onClick);
  return b;
}

export function buttonRow(g: any, title: string, subtitle: string, label: string, onClick: () => any, classes: string[] = []): any {
  return row(g, title, subtitle, button(label, onClick, classes));
}

export async function confirm(message: string, detail: string, action: string): Promise<boolean> {
  const d = new Gtk.AlertDialog({ message, detail, buttons: ['Cancel', action], cancel_button: 0, default_button: 0, modal: true });
  try { return (await d.choose(mainWindow, null)) === 1; } catch (_e) { return false; }
}

export async function pickFile(title: string, patterns: string[], save = false, initialName = ''): Promise<string | null> {
  const f = new Gtk.FileFilter();
  f.set_name(patterns.join(', '));
  for (const p of patterns) f.add_suffix(p);
  const store = new Gio.ListStore({ item_type: Gtk.FileFilter });
  store.append(f);
  const d = new Gtk.FileDialog({ title, modal: true, filters: store, default_filter: f });
  if (initialName) d.set_initial_name(initialName);
  try {
    const file = save ? await d.save(mainWindow, null) : await d.open(mainWindow, null);
    return file?.get_path() ?? null;
  } catch (_e) {
    return null; // user pressed Cancel
  }
}

/** A small modal window with a form and Cancel/OK buttons. onOk returns true to close. */
export function dialog(title: string, content: any, okLabel: string, onOk: () => Promise<boolean> | boolean): any {
  const w = new Gtk.Window({ title, transient_for: mainWindow, modal: true, default_width: 440, resizable: false, css_classes: ['neon-dialog'] });
  const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 14, margin_top: 20, margin_bottom: 20, margin_start: 20, margin_end: 20 });
  box.append(new Gtk.Label({ label: title, xalign: 0, css_classes: ['group-title'] }));
  box.append(content);
  const err = new Gtk.Label({ xalign: 0, wrap: true, css_classes: ['error-text'], visible: false });
  box.append(err);
  const btns = new Gtk.Box({ spacing: 8, halign: Gtk.Align.END });
  const cancel = button('Cancel', () => w.close());
  const ok = button(okLabel, async () => {
    ok.set_sensitive(false);
    try { if (await onOk()) w.close(); } catch (e) { err.set_label(String(e)); err.set_visible(true); }
    ok.set_sensitive(true);
  }, ['suggested']);
  btns.append(cancel); btns.append(ok);
  box.append(btns);
  w.set_child(box);
  (w as any).showError = (t: string) => { err.set_label(t); err.set_visible(true); };
  w.present();
  return w;
}

export function field(labelText: string, widget: any): any {
  const b = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 });
  b.append(new Gtk.Label({ label: labelText, xalign: 0, css_classes: ['dim'] }));
  b.append(widget);
  return b;
}
