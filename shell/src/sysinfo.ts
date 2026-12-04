// Reads real system status. Everything here comes from /proc, /sys or
// standard Linux tools (nmcli, wpctl, brightnessctl, bluetoothctl).
import GLib from 'gi://GLib';
import { readText, run, have } from './util.js';

let lastIdle = 0, lastTotal = 0;
/** CPU usage % since the previous call. */
export function cpuPercent(): number {
  const line = (readText('/proc/stat') ?? '').split('\n')[0];
  const v = line.trim().split(/\s+/).slice(1).map(Number);
  if (v.length < 4) return 0;
  const idle = v[3] + (v[4] ?? 0);
  const total = v.reduce((a, b) => a + b, 0);
  const dIdle = idle - lastIdle, dTotal = total - lastTotal;
  lastIdle = idle; lastTotal = total;
  return dTotal > 0 ? Math.max(0, Math.min(100, 100 * (1 - dIdle / dTotal))) : 0;
}

export function memory(): { usedMb: number; totalMb: number; percent: number } {
  const t = readText('/proc/meminfo') ?? '';
  const get = (k: string) => Number((t.match(new RegExp(`^${k}:\\s+(\\d+)`, 'm')) ?? [])[1] ?? 0) / 1024;
  const total = get('MemTotal'), avail = get('MemAvailable');
  return { usedMb: Math.round(total - avail), totalMb: Math.round(total), percent: total ? (100 * (total - avail)) / total : 0 };
}

export function battery(): { percent: number; charging: boolean } | null {
  const dir = '/sys/class/power_supply';
  let d: any;
  try { d = GLib.Dir.open(dir, 0); } catch (_e) { return null; }
  for (let n = d.read_name(); n !== null; n = d.read_name()) {
    if ((readText(`${dir}/${n}/type`) ?? '').trim() !== 'Battery') continue;
    const cap = Number((readText(`${dir}/${n}/capacity`) ?? '').trim());
    const st = (readText(`${dir}/${n}/status`) ?? '').trim();
    if (!Number.isNaN(cap)) return { percent: cap, charging: st === 'Charging' || st === 'Full' };
  }
  return null;
}

export interface NetState { kind: 'wifi' | 'ethernet' | 'none'; name: string; wifiEnabled: boolean | null }
export async function network(): Promise<NetState | null> {
  if (!have('nmcli')) return null;
  const dev = await run(['nmcli', '-t', '-f', 'TYPE,STATE,CONNECTION', 'device']);
  const radio = await run(['nmcli', '-t', '-f', 'WIFI', 'radio']);
  const wifiEnabled = radio === null ? null : radio.trim() === 'enabled';
  for (const line of (dev ?? '').split('\n')) {
    const [type, state, ...conn] = line.split(':');
    if (state === 'connected' && (type === 'wifi' || type === 'ethernet'))
      return { kind: type, name: conn.join(':'), wifiEnabled };
  }
  return { kind: 'none', name: '', wifiEnabled };
}

export async function volume(): Promise<{ percent: number; muted: boolean } | null> {
  if (!have('wpctl')) return null;
  const out = await run(['wpctl', 'get-volume', '@DEFAULT_AUDIO_SINK@']);
  const m = out?.match(/Volume:\s*([\d.]+)/);
  if (!m) return null;
  return { percent: Math.round(Number(m[1]) * 100), muted: out!.includes('MUTED') };
}
export const setVolume = (pct: number) => run(['wpctl', 'set-volume', '-l', '1.0', '@DEFAULT_AUDIO_SINK@', `${Math.round(pct)}%`]);
export const toggleMute = () => run(['wpctl', 'set-mute', '@DEFAULT_AUDIO_SINK@', 'toggle']);

export async function brightness(): Promise<number | null> {
  if (!have('brightnessctl')) return null;
  const out = await run(['brightnessctl', '-m', '--class=backlight']);
  const m = out?.match(/,(\d+)%,/);
  return m ? Number(m[1]) : null;
}
export const setBrightness = (pct: number) => run(['brightnessctl', '--class=backlight', 'set', `${Math.max(1, Math.round(pct))}%`]);

export async function bluetooth(): Promise<boolean | null> {
  if (!have('bluetoothctl')) return null;
  const out = await run(['bluetoothctl', 'show']);
  if (!out || !out.includes('Controller')) return null; // no adapter
  return /Powered:\s*yes/.test(out);
}
export const setBluetooth = (on: boolean) => run(['bluetoothctl', 'power', on ? 'on' : 'off']);
export const setWifi = (on: boolean) => run(['nmcli', 'radio', 'wifi', on ? 'on' : 'off']);

export async function dndOn(): Promise<boolean | null> {
  if (!have('makoctl')) return null;
  const out = await run(['makoctl', 'mode']);
  return out === null ? null : out.includes('do-not-disturb');
}
export const toggleDnd = () => run(['makoctl', 'mode', '-t', 'do-not-disturb']);
