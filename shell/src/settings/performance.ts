// Performance: Low-End / High-End / Auto, hardware info, per-profile tweaks,
// running background services.
import Gtk from 'gi://Gtk?version=4.0';
import type { Effective } from '../config.js';
import { run } from '../util.js';
import { memory } from '../sysinfo.js';
import { page, group, row, button, profile, toast } from './ui.js';

const MODES: [string, string, string][] = [
  ['low', '⚡ Low-End', 'Fast, efficient and optimized. Best for Intel N100 / 4 GB RAM laptops.'],
  ['high', '✦ High-End', 'Premium effects: blur, glass, zoom animations, wobbly windows. For gaming PCs.'],
  ['auto', '◎ Auto', 'NeonOS checks your hardware and picks the best one.'],
];

export function performancePage(eff: Effective, rebuild: () => void): any {
  const { root, box } = page('Performance', 'Switching never touches your files, apps or accounts, and it applies instantly.');

  const g = group(box, 'Performance mode');
  const cards = new Gtk.Box({ spacing: 12, homogeneous: true, css_classes: ['row'] });
  let first: any = null;
  for (const [id, title, desc] of MODES) {
    const b = new Gtk.ToggleButton({ css_classes: ['mode-card'], active: eff.choice === id });
    const inner = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6 });
    inner.append(new Gtk.Label({ label: title, xalign: 0, css_classes: ['mode-title'] }));
    inner.append(new Gtk.Label({ label: desc, xalign: 0, wrap: true, max_width_chars: 26, css_classes: ['dim'] }));
    b.set_child(inner);
    if (first) b.set_group(first); else first = b;
    b.connect('toggled', async () => {
      if (b.get_active() && eff.choice !== id && (await profile('set', id))) { toast(`Performance mode: ${title}`); rebuild(); }
    });
    cards.append(b);
  }
  g.append(cards);
  row(g, 'Active now', eff.choice === 'auto' ? `Auto chose ${eff.profile.toUpperCase()}: ${eff.auto_reasons.join('; ')}` : eff.profile_name, null);

  const t = group(box, 'Your tweaks for this profile',
    'Changes you make in Appearance/Desktop/Animations are saved separately for Low-End and High-End.');
  row(t, eff.overridden.length ? eff.overridden.join(', ') : 'No tweaks — using profile defaults', '',
    button('Reset tweaks', async () => { if (await profile('clear-override', '--all')) { toast('Profile tweaks reset'); rebuild(); } }));

  const h = group(box, 'This computer');
  const info = new Gtk.Label({ label: 'Detecting hardware…', xalign: 0, wrap: true, selectable: true, css_classes: ['mono'] });
  const ramLbl = new Gtk.Label({ label: '', xalign: 0, css_classes: ['dim'] });
  const lv = new Gtk.LevelBar({ min_value: 0, max_value: 1, hexpand: true });
  const r = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, css_classes: ['row'] });
  r.append(info); r.append(ramLbl); r.append(lv);
  h.append(r);
  const m = memory();
  ramLbl.set_label(`RAM in use right now: ${(m.usedMb / 1024).toFixed(2)} GB of ${(m.totalMb / 1024).toFixed(1)} GB`);
  lv.set_value(m.percent / 100);
  run(['neon-hwdetect', '--json']).then(out => {
    try {
      const hw = JSON.parse(out ?? '');
      const gpus = hw.gpus.map((x: any) => `${x.vendor.toUpperCase()} ${x.virtual ? 'virtual' : x.integrated ? 'integrated' : 'dedicated'} (driver: ${x.driver})`).join(', ') || 'none found';
      info.set_label(`CPU:  ${hw.cpu.model} — ${hw.cpu.threads} threads\nRAM:  ${(hw.ram.total_mb / 1024).toFixed(1)} GB\nGPU:  ${gpus}\nBattery: ${hw.battery ? 'yes' : 'no'}\nRecommended: ${hw.recommended.toUpperCase()} — ${hw.reasons.join('; ')}`);
    } catch (_e) { info.set_label('Hardware detection is not available (neon-hwdetect missing).'); }
  });

  const s = group(box, 'Background services', 'Programs running for your session right now (read-only).');
  const list = new Gtk.Label({ label: 'Loading…', xalign: 0, wrap: true, selectable: true, css_classes: ['mono', 'row'] });
  s.append(list);
  run(['systemctl', '--user', 'list-units', '--type=service', '--state=running', '--no-legend', '--plain']).then(out => {
    const names = (out ?? '').split('\n').map(l => l.split(/\s+/)[0]).filter(Boolean);
    list.set_label(names.length ? names.join('\n') : 'Could not read services.');
  });
  return root;
}
