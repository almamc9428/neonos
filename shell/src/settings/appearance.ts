// Appearance: themes (pick, create, edit, import, export, delete), wallpaper,
// transparency and rounded corners.
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
import GLib from 'gi://GLib';
import type { Effective, Theme } from '../config.js';
import { CONFIG_DIR, dataDir, listDir, readJson, writeText } from '../util.js';
import { page, group, row, scaleRow, button, profile, toast, pickFile, confirm, dialog, field } from './ui.js';

const USER_THEMES = GLib.build_filenamev([CONFIG_DIR, 'themes']);
const COLOR_KEYS: [keyof Theme['colors'], string][] = [
  ['bg', 'Background'], ['surface', 'Panels'], ['fg', 'Text'], ['muted', 'Dim text'], ['accent', 'Accent'], ['accent2', 'Second accent'],
];
const HEX = /^#[0-9a-fA-F]{6}$/;

interface ThemeEntry { id: string; theme: Theme; custom: boolean }

export function loadThemes(): ThemeEntry[] {
  const map = new Map<string, ThemeEntry>();
  for (const [dir, custom] of [[GLib.build_filenamev([dataDir(), 'themes']), false], [USER_THEMES, true]] as [string, boolean][]) {
    for (const f of listDir(dir)) {
      if (!f.endsWith('.json')) continue;
      const t = readJson<Theme | null>(`${dir}/${f}`, null);
      if (t && validTheme(t)) map.set(f.slice(0, -5), { id: f.slice(0, -5), theme: t, custom });
    }
  }
  return [...map.values()];
}

function validTheme(t: any): boolean {
  return t && typeof t.name === 'string' && t.colors && ['bg', 'surface', 'fg', 'accent'].every(k => HEX.test(t.colors[k] ?? ''));
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'my-theme';

function hex(rgba: any): string {
  const h = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${h(rgba.red)}${h(rgba.green)}${h(rgba.blue)}`;
}

function swatch(t: Theme, active: boolean): any {
  const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6, css_classes: ['swatch', ...(active ? ['active'] : [])] });
  const strip = new Gtk.Box({ homogeneous: true, height_request: 46, css_classes: ['swatch-strip'] });
  for (const k of ['bg', 'surface', 'accent', 'accent2'] as const) {
    const da = new Gtk.DrawingArea({ hexpand: true });
    const c = new Gdk.RGBA(); c.parse(t.colors[k]);
    da.set_draw_func((_a: any, cr: any, w: number, h: number) => { cr.setSourceRGB(c.red, c.green, c.blue); cr.rectangle(0, 0, w, h); cr.fill(); });
    strip.append(da);
  }
  box.append(strip);
  box.append(new Gtk.Label({ label: t.name, css_classes: ['swatch-name'] }));
  return box;
}

export function appearancePage(eff: Effective, rebuild: () => void): any {
  const { root, box } = page('Appearance', 'Themes, colours, wallpaper and transparency. Changes apply instantly.');

  // ---- Themes ----
  const g = group(box, 'Theme', 'Click a theme to use it. Custom themes are saved only for your account.');
  const themes = loadThemes();
  const flow = new Gtk.FlowBox({ max_children_per_line: 5, min_children_per_line: 2, selection_mode: Gtk.SelectionMode.NONE,
    row_spacing: 10, column_spacing: 10, homogeneous: true, css_classes: ['swatch-grid'] });
  for (const te of themes) {
    const sw = swatch(te.theme, te.id === eff.theme.id);
    const click = new Gtk.GestureClick();
    click.connect('released', async () => { if (await profile('theme', te.id)) { toast(`Theme: ${te.theme.name}`); rebuild(); } });
    sw.add_controller(click);
    sw.set_tooltip_text(te.custom ? `${te.theme.name} (your theme)` : te.theme.name);
    flow.append(sw);
  }
  g.append(flow);
  const current = themes.find(t => t.id === eff.theme.id);
  const actions = new Gtk.Box({ spacing: 8, css_classes: ['row'] });
  actions.append(button('Create from current…', () => themeEditor(eff.theme, false, rebuild)));
  if (current?.custom) actions.append(button('Edit…', () => themeEditor(eff.theme, true, rebuild)));
  actions.append(button('Import…', () => importTheme(rebuild)));
  actions.append(button('Export…', () => exportTheme(eff.theme)));
  if (current?.custom) actions.append(button('Delete', async () => {
    if (!(await confirm(`Delete “${eff.theme.name}”?`, 'This removes your custom theme. NeonOS switches back to Neon Dark.', 'Delete'))) return;
    GLib.unlink(GLib.build_filenamev([USER_THEMES, `${eff.theme.id}.json`]));
    await profile('theme', 'neon-dark');
    rebuild();
  }, ['destructive']));
  g.append(actions);

  // ---- Wallpaper ----
  const wg = group(box, 'Wallpaper', 'Pick a built-in wallpaper or any picture of your own.');
  const wflow = new Gtk.FlowBox({ max_children_per_line: 4, min_children_per_line: 3, homogeneous: true, selection_mode: Gtk.SelectionMode.NONE, row_spacing: 10, column_spacing: 10, css_classes: ['swatch-grid'] });
  const wdir = GLib.build_filenamev([dataDir(), 'wallpapers']);
  for (const f of listDir(wdir).filter(n => /\.(png|jpe?g|webp)$/i.test(n))) {
    const path = `${wdir}/${f}`;
    const pic = Gtk.Picture.new_for_filename(path);
    pic.set_content_fit(Gtk.ContentFit.COVER);
    pic.set_can_shrink(true);
    pic.set_size_request(180, 100);
    const frame = new Gtk.Box({ halign: Gtk.Align.START, valign: Gtk.Align.START, css_classes: ['wall', ...(path === eff.wallpaper ? ['active'] : [])] });
    frame.append(pic);
    const click = new Gtk.GestureClick();
    click.connect('released', async () => { if (await profile('wallpaper', path)) { toast('Wallpaper changed'); rebuild(); } });
    frame.add_controller(click);
    wflow.append(frame);
  }
  wg.append(wflow);
  row(wg, 'Your own picture', eff.wallpaper ? `Now: ${GLib.path_get_basename(eff.wallpaper)}` : '', button('Choose picture…', async () => {
    const p = await pickFile('Choose a wallpaper', ['png', 'jpg', 'jpeg', 'webp']);
    if (p && (await profile('wallpaper', p))) { toast('Wallpaper changed'); rebuild(); }
  }));

  // ---- Look ----
  const lg = group(box, 'Look', `These tweak the current ${eff.profile === 'high' ? 'High-End' : 'Low-End'} profile only.`);
  scaleRow(lg, 'Panel transparency', 'Lower = more see-through (glass). 1.0 = solid.', 0.3, 1.0, 0.02, eff.settings.transparency,
    v => profile('override', 'transparency', v.toFixed(2)), 2);
  scaleRow(lg, 'Rounded corners', 'Corner roundness of panels, dock and menus.', 0, 32, 1, eff.settings.corner_radius,
    v => profile('override', 'corner_radius', String(Math.round(v))));
  return root;
}

function themeEditor(base: Theme, editing: boolean, rebuild: () => void): void {
  const form = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10 });
  const name = new Gtk.Entry({ text: editing ? base.name : `${base.name} (mine)`, max_length: 40 });
  form.append(field('Theme name', name));
  const grid = new Gtk.Grid({ column_spacing: 12, row_spacing: 8 });
  const buttons: Record<string, any> = {};
  COLOR_KEYS.forEach(([k, label], i) => {
    const c = new Gdk.RGBA(); c.parse(base.colors[k]);
    const b = new Gtk.ColorDialogButton({ dialog: new Gtk.ColorDialog({ with_alpha: false }), rgba: c });
    buttons[k] = b;
    grid.attach(new Gtk.Label({ label: label, xalign: 0 }), (i % 2) * 2, Math.floor(i / 2), 1, 1);
    grid.attach(b, (i % 2) * 2 + 1, Math.floor(i / 2), 1, 1);
  });
  form.append(grid);
  const dark = new Gtk.CheckButton({ label: 'Dark theme', active: base.dark });
  const glow = new Gtk.CheckButton({ label: 'Neon glow (High-End shadows)', active: base.glow });
  form.append(dark); form.append(glow);

  const w = dialog(editing ? 'Edit theme' : 'Create theme', form, 'Save & use', async () => {
    const title = name.get_text().trim();
    if (!title) { w.showError('Give your theme a name.'); return false; }
    const id = editing ? (base as any).id : slug(title);
    const theme: any = { ...base, name: title, dark: dark.get_active(), glow: glow.get_active(), colors: { ...base.colors } };
    delete theme.id;
    for (const [k] of COLOR_KEYS) theme.colors[k] = hex(buttons[k].get_rgba());
    writeText(GLib.build_filenamev([USER_THEMES, `${id}.json`]), JSON.stringify(theme, null, 2) + '\n');
    if (await profile('theme', id)) { toast(`Saved theme “${title}”`); rebuild(); return true; }
    return false;
  });
}

async function importTheme(rebuild: () => void): Promise<void> {
  const p = await pickFile('Import a NeonOS theme', ['json']);
  if (!p) return;
  const t = readJson<any>(p, null);
  if (!validTheme(t)) { toast('That file is not a NeonOS theme (needs a name and hex colours).', true); return; }
  const clean = {
    name: String(t.name).slice(0, 40), version: 1, dark: !!t.dark, glow: !!t.glow,
    font: typeof t.font === 'string' ? t.font.replace(/[^\w \-]/g, '') : 'Inter',
    mono_font: typeof t.mono_font === 'string' ? t.mono_font.replace(/[^\w \-]/g, '') : 'JetBrains Mono',
    colors: Object.fromEntries(['bg', 'surface', 'fg', 'muted', 'accent', 'accent2', 'danger', 'ok', 'warn']
      .map(k => [k, HEX.test(t.colors[k] ?? '') ? t.colors[k] : t.colors.accent])),
  };
  const id = slug(clean.name);
  writeText(GLib.build_filenamev([USER_THEMES, `${id}.json`]), JSON.stringify(clean, null, 2) + '\n');
  if (await profile('theme', id)) { toast(`Imported “${clean.name}”`); rebuild(); }
}

async function exportTheme(t: Theme): Promise<void> {
  const p = await pickFile('Export theme', ['json'], true, `${slug(t.name)}.json`);
  if (!p) return;
  const out: any = { ...t }; delete out.id;
  writeText(p, JSON.stringify(out, null, 2) + '\n');
  toast(`Exported to ${p}`);
}
