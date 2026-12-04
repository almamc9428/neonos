// Privacy & Security, and System (about, storage, updates, config, logs, recovery).
import Gtk from 'gi://Gtk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type { Effective } from '../config.js';
import { readText, run, runFull, spawn, have, STATE_DIR, dataDir } from '../util.js';
import { page, group, row, comboRow, button, helper, profile, toast, confirm, pickFile } from './ui.js';

export function securityPage(eff: Effective): any {
  const { root, box } = page('Privacy & Security', 'Firewall, screen lock, updates and privacy.');

  const f = group(box, 'Firewall', 'Blocks other computers from connecting to yours. Outgoing traffic (web, games) still works. On by default.');
  const status = new Gtk.Label({ label: 'Status hidden — checking needs the admin password.', xalign: 0, wrap: true, css_classes: ['mono', 'row'] });
  f.append(status);
  const fa = new Gtk.Box({ spacing: 8, css_classes: ['row'] });
  fa.append(button('Check status', async () => { const r = await helper(['firewall-status']); if (r.ok) status.set_label(r.out.trim()); }));
  fa.append(button('Turn on', async () => { const r = await helper(['firewall-enable']); if (r.ok) { toast('Firewall on'); status.set_label(r.out.trim() || 'Firewall is active'); } }, ['suggested']));
  fa.append(button('Turn off', async () => {
    if (!(await confirm('Turn the firewall off?', 'Your computer will accept incoming connections from the network.', 'Turn off'))) return;
    const r = await helper(['firewall-disable']); if (r.ok) { toast('Firewall off'); status.set_label(r.out.trim() || 'Firewall is inactive'); }
  }, ['destructive']));
  f.append(fa);

  const l = group(box, 'Screen lock');
  comboRow(l, 'Lock automatically after', 'Also locks every time the computer sleeps',
    [['0', 'Never'], ['1', '1 minute'], ['5', '5 minutes'], ['10', '10 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 hour']],
    String((eff as any).lock_minutes ?? 10), v => profile('set-lock', v));
  row(l, 'Lock now', 'Super+L', button('Lock', () => spawn(['loginctl', 'lock-session'])));

  const u = group(box, 'Security updates', 'Updates come from Debian’s official servers, signed and verified.');
  updatesRows(u);

  const p = group(box, 'Privacy');
  row(p, 'Recent apps', 'The “Recent” list in the launcher', button('Clear', () => {
    GLib.unlink(GLib.build_filenamev([STATE_DIR, 'recent.json'])); toast('Recent apps cleared');
  }));
  row(p, 'Recent files', 'Recently opened files remembered by apps', button('Clear', () => {
    GLib.unlink(GLib.build_filenamev([GLib.get_user_data_dir(), 'recently-used.xbel'])); toast('Recent files cleared');
  }));
  row(p, 'NeonOS sends no data', 'Hardware detection and all settings stay on this computer. Nothing is uploaded.', null);
  return root;
}

function updatesRows(g: any): void {
  if (!have('pkcon')) { row(g, 'Updates', 'PackageKit is not installed', null); return; }
  const lbl = new Gtk.Label({ label: 'Not checked yet.', xalign: 0, wrap: true, css_classes: ['dim'] });
  const r = row(g, 'Available updates', '', lbl);
  r.append(button('Check now', async () => {
    lbl.set_label('Checking… (can take a minute)');
    await runFull(['pkcon', 'refresh']);
    const res = await runFull(['pkcon', 'get-updates', '--plain']);
    const n = res.out.split('\n').filter(x => /^(Normal|Security|Important|Bugfix|Enhancement|Low)\s/.test(x.trim())).length;
    const sec = res.out.split('\n').filter(x => x.trim().startsWith('Security')).length;
    lbl.set_label(res.ok || n === 0 ? (n ? `${n} updates (${sec} security)` : 'Up to date ✓') : 'Could not check (offline?)');
  }));
  row(g, 'Install all updates', 'Opens a window that shows progress. Asks for the admin password.',
    button('Install…', () => spawn(['foot', '--title', 'NeonOS Updates', 'sh', '-c', 'pkcon update; echo; echo "Done. Press Enter to close."; read x'])));
}

export function systemPage(eff: Effective, rebuild: () => void): any {
  const { root, box } = page('System', 'About this computer, storage, updates, backups and recovery.');

  const a = group(box, 'About');
  const ver = (readText(GLib.build_filenamev([dataDir(), 'VERSION'])) ?? 'dev').trim();
  const deb = (readText('/etc/debian_version') ?? '?').trim();
  const kernel = (readText('/proc/sys/kernel/osrelease') ?? '?').trim();
  const up = Number((readText('/proc/uptime') ?? '0').split(' ')[0]);
  row(a, 'NeonOS', `Version ${ver} · based on Debian ${deb}`, null);
  row(a, 'Computer name', GLib.get_host_name(), null);
  row(a, 'Linux kernel', kernel, null);
  row(a, 'Running for', `${Math.floor(up / 3600)} h ${Math.floor((up % 3600) / 60)} min`, null);
  row(a, 'Performance mode', eff.profile_name, null);

  const s = group(box, 'Storage');
  for (const [label, path] of [['System disk', '/'], ['Your home folder', GLib.get_home_dir()]] as [string, string][]) {
    try {
      const info = Gio.File.new_for_path(path).query_filesystem_info('filesystem::size,filesystem::free', null);
      const size = info.get_attribute_uint64('filesystem::size'), free = info.get_attribute_uint64('filesystem::free');
      const gb = (x: number) => (x / 1024 ** 3).toFixed(1);
      const r = row(s, label, `${gb(size - free)} GB used of ${gb(size)} GB · ${gb(free)} GB free`, null);
      const lv = new Gtk.LevelBar({ min_value: 0, max_value: 1, value: size ? (size - free) / size : 0, width_request: 220, valign: Gtk.Align.CENTER });
      r.append(lv);
    } catch (_e) { /* skip */ }
  }
  if (have('baobab')) row(s, 'What is using space?', '', button('Disk Usage Analyzer…', () => spawn(['baobab'])));

  const c = group(box, 'Your settings', 'Back up or move your NeonOS look & settings to another computer or account.');
  row(c, 'Export settings', 'Saves profile, theme, dock, top bar and tweaks to one file', button('Export…', async () => {
    const p = await pickFile('Export NeonOS settings', ['json'], true, 'neonos-settings.json');
    if (p && (await profile('export', p))) toast(`Saved ${p}`);
  }));
  row(c, 'Import settings', '', button('Import…', async () => {
    const p = await pickFile('Import NeonOS settings', ['json']);
    if (p && (await profile('import', p))) { toast('Settings imported'); rebuild(); }
  }));
  row(c, 'Reset to defaults', 'Undo every customization (a backup is kept)', button('Reset…', async () => {
    if (await confirm('Reset all NeonOS settings?', 'Theme, dock, top bar and tweaks go back to default. Your files are not touched. A backup copy is saved.', 'Reset')) {
      if (await profile('reset')) { toast('Settings reset'); rebuild(); }
    }
  }, ['destructive']));

  const l = group(box, 'Logs & recovery');
  const logPath = GLib.build_filenamev([STATE_DIR, 'session.log']);
  row(l, 'Desktop session log', logPath, button('Open', () => spawn(['mousepad', logPath])));
  row(l, 'System log', 'Messages from this boot (read-only)', button('Open', () => spawn(['foot', '--title', 'System log', 'journalctl', '-b', '-e'])));
  row(l, 'Safe settings', 'Switch to Low-End with no tweaks — use this if the screen glitches or is slow', button('Use safe settings', async () => {
    if ((await profile('set', 'low')) && (await profile('clear-override', '--all'))) { toast('Safe settings applied'); rebuild(); }
  }));
  return root;
}
