// Network (Wi-Fi, wired, VPN, Bluetooth) and Devices (sound, display, power, battery).
import Gtk from 'gi://Gtk?version=4.0';
import { run, runFull, spawn, have } from '../util.js';
import * as S from '../sysinfo.js';
import { page, group, row, switchRow, comboRow, scaleRow, button, toast, dialog, field } from './ui.js';

interface Wifi { inUse: boolean; ssid: string; signal: number; security: string }

/** nmcli -t escapes ':' inside values as '\:' */
const splitTerse = (line: string) => line.split(/(?<!\\):/).map(s => s.replace(/\\:/g, ':'));

async function wifiList(): Promise<Wifi[]> {
  const out = await run(['nmcli', '-t', '-f', 'IN-USE,SSID,SIGNAL,SECURITY', 'device', 'wifi', 'list', '--rescan', 'auto']);
  const seen = new Map<string, Wifi>();
  for (const line of (out ?? '').split('\n')) {
    const [inUse, ssid, signal, security] = splitTerse(line);
    if (!ssid) continue;
    const w = { inUse: inUse === '*', ssid, signal: Number(signal) || 0, security: security ?? '' };
    const old = seen.get(ssid);
    if (!old || w.inUse || (!old.inUse && w.signal > old.signal)) seen.set(ssid, w);
  }
  return [...seen.values()].sort((a, b) => Number(b.inUse) - Number(a.inUse) || b.signal - a.signal);
}

export function networkPage(): any {
  const { root, box } = page('Network', 'Wi-Fi, wired connections, VPN and Bluetooth.');
  if (!have('nmcli')) {
    group(box, 'Not available', 'NetworkManager is not installed, so network settings are unavailable.');
    return root;
  }
  const w = group(box, 'Wi-Fi');
  let syncing = false;
  const sw = switchRow(w, 'Wi-Fi', '', false, async on => { if (syncing) return; await S.setWifi(on); refresh(); });
  const list = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
  w.append(list);
  const actions = new Gtk.Box({ spacing: 8, css_classes: ['row'] });
  actions.append(button('Scan again', () => refresh(true)));
  w.append(actions);

  async function refresh(rescan = false) {
    const n = await S.network();
    syncing = true; sw.set_active(!!n?.wifiEnabled); syncing = false;
    let c; while ((c = list.get_first_child())) list.remove(c);
    if (!n?.wifiEnabled) { list.append(new Gtk.Label({ label: 'Wi-Fi is off.', css_classes: ['dim', 'row'], xalign: 0 })); return; }
    if (rescan) await run(['nmcli', 'device', 'wifi', 'rescan']);
    const nets = await wifiList();
    if (!nets.length) list.append(new Gtk.Label({ label: 'No Wi-Fi networks found (or no Wi-Fi adapter).', css_classes: ['dim', 'row'], xalign: 0 }));
    for (const net of nets.slice(0, 15)) {
      const bars = net.signal > 75 ? '▂▄▆█' : net.signal > 50 ? '▂▄▆_' : net.signal > 25 ? '▂▄__' : '▂___';
      const lock = net.security && net.security !== '--' ? '🔒 ' : '';
      const b = net.inUse
        ? button('Disconnect', async () => { await disconnectWifi(); refresh(); })
        : button('Connect', () => connectWifi(net, refresh), ['suggested']);
      row(list, `${lock}${net.ssid}${net.inUse ? '  ✓ connected' : ''}`, `${bars}  ${net.signal}%  ${net.security || 'open'}`, b);
    }
  }
  refresh();

  const d = group(box, 'All connections');
  const devs = new Gtk.Label({ label: 'Loading…', xalign: 0, selectable: true, css_classes: ['mono', 'row'] });
  d.append(devs);
  run(['nmcli', '-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device']).then(async out => {
    const lines: string[] = [];
    for (const l of (out ?? '').split('\n').filter(Boolean)) {
      const [dev, type, state, conn] = splitTerse(l);
      if (type === 'loopback' || type === 'wifi-p2p') continue;
      const ip = state === 'connected' ? (await run(['nmcli', '-g', 'IP4.ADDRESS', 'device', 'show', dev]))?.split('\n')[0] ?? '' : '';
      lines.push(`${dev.padEnd(12)} ${type.padEnd(10)} ${state.padEnd(14)} ${conn || ''} ${ip}`);
    }
    devs.set_label(lines.join('\n') || 'No network devices');
  });
  if (have('nm-connection-editor'))
    row(d, 'Advanced & VPN', 'Static IP, proxies, OpenVPN/WireGuard import', button('Open…', () => spawn(['nm-connection-editor'])));

  const bt = group(box, 'Bluetooth');
  S.bluetooth().then(on => {
    if (on === null) { row(bt, 'No Bluetooth adapter found', '', null); return; }
    switchRow(bt, 'Bluetooth', '', on, v => S.setBluetooth(v));
    if (have('blueman-manager')) row(bt, 'Devices', 'Pair headphones, mice, phones', button('Manage devices…', () => spawn(['blueman-manager'])));
  });
  return root;
}

async function disconnectWifi(): Promise<void> {
  const out = await run(['nmcli', '-t', '-f', 'DEVICE,TYPE', 'device']);
  const dev = (out ?? '').split('\n').map(splitTerse).find(p => p[1] === 'wifi')?.[0];
  if (dev) await run(['nmcli', 'device', 'disconnect', dev]);
}

function connectWifi(net: Wifi, done: () => void): void {
  const secure = net.security && net.security !== '--';
  const go = async (password: string | null) => {
    toast(`Connecting to ${net.ssid}…`);
    const argv = ['nmcli', '--wait', '20', 'device', 'wifi', 'connect', net.ssid];
    if (password) argv.push('password', password);
    const r = await runFull(argv);
    toast(r.ok ? `Connected to ${net.ssid}` : `Could not connect: ${r.err.replace(/^Error:\s*/, '')}`, !r.ok);
    done();
    return r.ok;
  };
  if (!secure) { go(null); return; }
  // Saved networks connect without asking again.
  run(['nmcli', '-t', '-f', 'NAME', 'connection', 'show']).then(saved => {
    if ((saved ?? '').split('\n').map(s => s.replace(/\\:/g, ':')).includes(net.ssid)) {
      runFull(['nmcli', '--wait', '20', 'connection', 'up', 'id', net.ssid]).then(r => {
        if (r.ok) { toast(`Connected to ${net.ssid}`); done(); } else askPassword();
      });
    } else askPassword();
  });
  function askPassword() {
    const pw = new Gtk.PasswordEntry({ show_peek_icon: true, activates_default: true });
    const w = dialog(`Connect to “${net.ssid}”`, field('Wi-Fi password', pw), 'Connect', async () => {
      if (pw.get_text().length < 8) { w.showError('Wi-Fi passwords are at least 8 characters.'); return false; }
      return go(pw.get_text());
    });
  }
}

export function devicesPage(): any {
  const { root, box } = page('Devices', 'Sound, display, power and battery.');

  const a = group(box, 'Sound');
  S.volume().then(v => {
    if (!v) { row(a, 'No sound system found', 'PipeWire is not running', null); return; }
    scaleRow(a, 'Output volume', '', 0, 100, 1, v.percent, p => S.setVolume(p));
    switchRow(a, 'Mute', '', v.muted, () => S.toggleMute());
    if (have('pavucontrol')) row(a, 'Advanced sound', 'Choose speakers/headphones/microphone, per-app volume', button('Open…', () => spawn(['pavucontrol'])));
  });

  const d = group(box, 'Display');
  S.brightness().then(b => {
    if (b === null) row(d, 'Brightness', 'No adjustable backlight (normal for desktop monitors)', null);
    else scaleRow(d, 'Brightness', '', 1, 100, 1, b, v => S.setBrightness(v));
    if (have('wdisplays')) row(d, 'Resolution & arrangement', 'Change resolution, refresh rate (e.g. 120 Hz), scaling, multiple monitors', button('Open…', () => spawn(['wdisplays'])));
  });

  const p = group(box, 'Power');
  const bat = S.battery();
  row(p, 'Battery', bat ? `${bat.percent}% — ${bat.charging ? 'charging / plugged in' : 'on battery'}` : 'No battery (desktop PC)', null);
  if (have('powerprofilesctl')) {
    run(['powerprofilesctl', 'get']).then(cur => {
      comboRow(p, 'Power mode', 'Battery saver lowers CPU speed to make the battery last longer',
        [['power-saver', 'Battery saver'], ['balanced', 'Balanced'], ['performance', 'Performance']], (cur ?? 'balanced').trim(),
        async v => { const r = await runFull(['powerprofilesctl', 'set', v]); if (!r.ok) toast(r.err || 'Not supported on this computer', true); });
    });
  }
  row(p, 'Suspend now', 'Sleep; wakes with the power button or lid', button('Suspend', () => spawn(['systemctl', 'suspend'])));
  return root;
}
