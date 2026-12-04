// Desktop (dock + top bar + mouse) and Animations pages.
import Gtk from 'gi://Gtk?version=4.0';
import type { Effective } from '../config.js';
import { page, group, row, switchRow, comboRow, scaleRow, profile } from './ui.js';

export function desktopPage(eff: Effective): any {
  const { root, box } = page('Desktop', 'Dock, top bar, mouse and touchpad.');
  const d = group(box, 'Dock');
  comboRow(d, 'Position', '', [['bottom', 'Bottom'], ['top', 'Top'], ['left', 'Left'], ['right', 'Right']], eff.dock.position,
    v => profile('set-dock', 'position', v));
  scaleRow(d, 'Icon size', 'Pixels', 24, 96, 2, eff.dock.icon_size, v => profile('set-dock', 'icon_size', String(Math.round(v))));
  scaleRow(d, 'Spacing', 'Space between icons', 0, 32, 1, eff.dock.spacing, v => profile('set-dock', 'spacing', String(Math.round(v))));
  switchRow(d, 'Auto-hide', 'Dock hides until you move the mouse to the screen edge', eff.dock.autohide, on => profile('set-dock', 'autohide', on ? 'on' : 'off'));
  switchRow(d, 'Magnify on hover', 'Icons grow under the mouse (uses a bit more GPU)', eff.settings.dock_magnify, on => profile('override', 'dock_magnify', on ? 'on' : 'off'));
  scaleRow(d, 'Magnify amount', '', 1.0, 2.0, 0.05, eff.settings.dock_hover_scale, v => profile('override', 'dock_hover_scale', v.toFixed(2)), 2);

  const t = group(box, 'Top bar', 'Choose which items appear. The clock is always shown.');
  const items: [string, string][] = [['cpu', 'CPU usage'], ['ram', 'RAM usage'], ['network', 'Network'], ['volume', 'Volume'], ['battery', 'Battery'], ['profile', 'Performance badge']];
  const checks: Record<string, any> = {};
  const flow = new Gtk.FlowBox({ max_children_per_line: 3, selection_mode: Gtk.SelectionMode.NONE, css_classes: ['row'] });
  for (const [id, label] of items) {
    const c = new Gtk.CheckButton({ label, active: eff.topbar.modules.includes(id) });
    checks[id] = c;
    c.connect('toggled', () => {
      const on = items.map(i => i[0]).filter(i => checks[i].get_active());
      profile('set-topbar', [...on, 'clock'].join(','));
    });
    flow.append(c);
  }
  t.append(flow);

  const input = (eff as any).input ?? { tap_to_click: true, natural_scroll: false, mouse_speed: 0 };
  const m = group(box, 'Mouse & touchpad');
  scaleRow(m, 'Pointer speed', '-1 slow … 0 normal … 1 fast', -1, 1, 0.05, input.mouse_speed, v => profile('set-input', 'mouse_speed', v.toFixed(2)), 2);
  switchRow(m, 'Tap to click', 'Touchpad', input.tap_to_click, on => profile('set-input', 'tap_to_click', on ? 'on' : 'off'));
  switchRow(m, 'Natural scrolling', 'Content moves with your fingers (like phones)', input.natural_scroll, on => profile('set-input', 'natural_scroll', on ? 'on' : 'off'));
  row(m, 'Keyboard shortcuts', 'Super+Space launcher · Super+Enter terminal · Super+E files · Super+L lock · Super+Tab overview · Alt+Tab switch', null);
  return root;
}

export function animationsPage(eff: Effective): any {
  const { root, box } = page('Animations', `Settings here belong to your ${eff.profile === 'high' ? 'High-End' : 'Low-End'} profile. The other profile keeps its own.`);
  const a = group(box, 'Motion');
  comboRow(a, 'Animation level', 'Disabled is fastest. Advanced = zoom effects, overview, window scale.',
    [['disabled', 'Disabled'], ['minimal', 'Minimal'], ['balanced', 'Balanced'], ['advanced', 'Advanced']], eff.settings.animations,
    v => profile('override', 'animations', v));
  scaleRow(a, 'Animation speed', '1.0 = normal, 2.0 = twice as fast', 0.25, 3, 0.05, eff.settings.animation_speed,
    v => profile('override', 'animation_speed', v.toFixed(2)), 2);
  switchRow(a, 'Reduce motion', 'Turns every animation off (accessibility)', eff.settings.animations === 'disabled',
    on => profile('override', 'animations', on ? 'disabled' : (eff.profile === 'high' ? 'advanced' : 'minimal')));

  const w = group(box, 'Window effects', 'Blur and wobbly windows need a real GPU. Low-End has them off by default.');
  switchRow(w, 'Background blur', 'Frosted-glass blur behind see-through panels and windows', eff.settings.blur, on => profile('override', 'blur', on ? 'on' : 'off'));
  switchRow(w, 'Wobbly windows', 'Windows wobble like jelly when you drag them', (eff.settings as any).wobbly, on => profile('override', 'wobbly', on ? 'on' : 'off'));
  switchRow(w, 'Neon glow & shadows', 'Glow around the dock and launcher', eff.settings.shadows, on => profile('override', 'shadows', on ? 'on' : 'off'));
  return root;
}
