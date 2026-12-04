// Reads the settings produced by `neon-profile` and reloads when they change.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { CONFIG_DIR, readJson, writeText, run, after } from './util.js';

export type AnimLevel = 'disabled' | 'minimal' | 'balanced' | 'advanced';
export interface Theme {
  id: string; name: string; dark: boolean; glow: boolean; font: string; mono_font: string;
  colors: Record<'bg' | 'surface' | 'fg' | 'muted' | 'accent' | 'accent2' | 'danger' | 'ok' | 'warn', string>;
}
export interface Effective {
  choice: 'auto' | 'low' | 'high'; profile: 'low' | 'high'; profile_name: string;
  auto_reasons: string[];
  overridden: string[];
  lock_minutes: number;
  input: { tap_to_click: boolean; natural_scroll: boolean; mouse_speed: number };
  settings: {
    animations: AnimLevel; animation_speed: number; blur: boolean; shadows: boolean; wobbly: boolean;
    transparency: number; dock_magnify: boolean; dock_hover_scale: number;
    stats_interval_ms: number; corner_radius: number;
  };
  theme: Theme;
  dock: { position: 'bottom' | 'top' | 'left' | 'right'; icon_size: number; spacing: number; autohide: boolean; pinned: string[] };
  topbar: { modules: string[] };
  wallpaper: string;
}

const EFFECTIVE = GLib.build_filenamev([CONFIG_DIR, 'effective.json']);
const USER_CFG = GLib.build_filenamev([CONFIG_DIR, 'config.json']);
export const HELPER_BIN = GLib.getenv('NEON_HELPER') ?? 'pkexec /usr/lib/neonos/neon-helper';
export const PROFILE_BIN = GLib.getenv('NEON_PROFILE_BIN') ?? 'neon-profile';

export function profileCmd(...args: string[]): string[] {
  // NEON_PROFILE_BIN may be "python3 /path/neon-profile" in dev mode
  return [...PROFILE_BIN.split(' '), ...args];
}

export function loadEffective(): Effective {
  let eff = readJson<Effective | null>(EFFECTIVE, null);
  if (!eff) {
    // First run: ask neon-profile to generate everything, synchronously.
    try { GLib.spawn_sync(null, profileCmd('apply', '--quiet'), null, GLib.SpawnFlags.SEARCH_PATH, null); } catch (_e) { /* handled below */ }
    eff = readJson<Effective | null>(EFFECTIVE, null);
  }
  if (!eff) throw new Error('NeonOS: no settings found and neon-profile failed. Is NeonOS installed correctly?');
  return eff;
}

/** Call fn whenever effective.json is rewritten. */
export function watchEffective(fn: (e: Effective) => void): void {
  GLib.mkdir_with_parents(CONFIG_DIR, 0o755);
  const mon = Gio.File.new_for_path(CONFIG_DIR).monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
  let pending = 0;
  mon.connect('changed', (_m: any, file: any, other: any) => {
    const names = [file?.get_basename(), other?.get_basename()];
    if (!names.includes('effective.json') || pending) return;
    pending = after(150, () => { pending = 0; try { fn(loadEffective()); } catch (e) { logError(e); } });
  });
  (globalThis as any).__neonMonitor = mon; // keep a reference so it isn't garbage-collected
}

/** Change the user's pinned dock apps, then let neon-profile regenerate effective.json. */
export async function setPinned(pinned: string[]): Promise<void> {
  const cfg = readJson<any>(USER_CFG, { version: 1 });
  cfg.dock = { ...(cfg.dock ?? {}), pinned };
  writeText(USER_CFG, JSON.stringify(cfg, null, 2) + '\n');
  await run(profileCmd('apply', '--quiet'));
}
