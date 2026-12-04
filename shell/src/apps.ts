// Finds installed applications (.desktop files) and launches them.
import Gio from 'gi://Gio';
import Gdk from 'gi://Gdk?version=4.0';
import GLib from 'gi://GLib';
import { STATE_DIR, readJson, writeText } from './util.js';

export const CATEGORIES = ['Internet', 'Development', 'Cybersecurity', 'System', 'Accessories', 'Multimedia', 'Games', 'Settings'] as const;
export type Category = typeof CATEGORIES[number];

// Apps that belong in "Cybersecurity" even if their .desktop file doesn't say so.
const CYBER_IDS = ['wireshark', 'zenmap', 'nmap', 'ettercap', 'gufw', 'burp', 'ghidra', 'hashcat', 'john', 'neonos-security'];

export interface App { id: string; name: string; description: string; info: any; category: Category; keywords: string; }

function categorize(id: string, cats: string): Category {
  const c = `;${cats};`;
  if (CYBER_IDS.some(k => id.toLowerCase().includes(k)) || c.includes(';Security;')) return 'Cybersecurity';
  if (c.includes(';Settings;') || c.includes(';DesktopSettings;')) return 'Settings';
  if (c.includes(';Game;')) return 'Games';
  if (c.includes(';Development;')) return 'Development';
  if (c.includes(';Network;') || c.includes(';WebBrowser;')) return 'Internet';
  if (c.includes(';AudioVideo;') || c.includes(';Audio;') || c.includes(';Video;') || c.includes(';Graphics;')) return 'Multimedia';
  if (c.includes(';System;') || c.includes(';Monitor;')) return 'System';
  return 'Accessories';
}

export function listApps(): App[] {
  const out: App[] = [];
  for (const info of Gio.AppInfo.get_all()) {
    if (!info.should_show()) continue;
    const id: string = info.get_id() ?? '';
    const cats: string = info.get_categories?.() ?? '';
    const kw: string[] = info.get_keywords?.() ?? [];
    out.push({
      id, info, name: info.get_display_name() ?? id,
      description: info.get_description() ?? '',
      category: categorize(id, cats),
      keywords: `${info.get_display_name()} ${info.get_description() ?? ''} ${kw.join(' ')} ${id}`.toLowerCase(),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function findApp(apps: App[], id: string): App | undefined {
  return apps.find(a => a.id === id);
}

const RECENT = GLib.build_filenamev([STATE_DIR, 'recent.json']);
export function recent(): string[] { return readJson<string[]>(RECENT, []); }

export function launch(app: App): void {
  try {
    const ctx = Gdk.Display.get_default().get_app_launch_context();
    app.info.launch([], ctx);
    const list = [app.id, ...recent().filter(i => i !== app.id)].slice(0, 12);
    writeText(RECENT, JSON.stringify(list));
  } catch (e) {
    logError(e, `NeonOS: failed to launch ${app.id}`);
  }
}
