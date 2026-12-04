// Puts shell widgets into "layer" windows (panels/docks that sit above or
// below normal windows) using gtk4-layer-shell. If layer-shell isn't
// available (e.g. preview mode on another desktop) we return null.
import Gtk from 'gi://Gtk?version=4.0';

let LS: any = null;
try {
  LS = (await import('gi://Gtk4LayerShell')).default;
  if (!LS.is_supported()) LS = null;
} catch (_e) {
  LS = null;
}

export const layerShellAvailable = (): boolean => LS !== null;

export type Edge = 'top' | 'bottom' | 'left' | 'right';
export interface LayerOpts {
  app: any; name: string; layer: 'top' | 'overlay';
  anchors: Edge[]; margins?: Partial<Record<Edge, number>>;
  exclusive?: boolean; keyboard?: 'none' | 'exclusive' | 'on_demand';
}

export function layerWindow(child: any, o: LayerOpts): any {
  // Note: must stay resizable, or GTK ignores the compositor's size and the
  // top bar shrinks to its content width instead of spanning the screen.
  const win = new Gtk.ApplicationWindow({ application: o.app, css_classes: ['neon-layer'] });
  win.set_child(child);
  LS.init_for_window(win);
  LS.set_namespace(win, `neonos-${o.name}`);
  LS.set_layer(win, o.layer === 'overlay' ? LS.Layer.OVERLAY : LS.Layer.TOP);
  const E: Record<Edge, any> = { top: LS.Edge.TOP, bottom: LS.Edge.BOTTOM, left: LS.Edge.LEFT, right: LS.Edge.RIGHT };
  for (const edge of Object.keys(E) as Edge[]) {
    LS.set_anchor(win, E[edge], o.anchors.includes(edge));
    LS.set_margin(win, E[edge], o.margins?.[edge] ?? 0);
  }
  if (o.exclusive) LS.auto_exclusive_zone_enable(win); else LS.set_exclusive_zone(win, 0);
  const K = { none: LS.KeyboardMode.NONE, exclusive: LS.KeyboardMode.EXCLUSIVE, on_demand: LS.KeyboardMode.ON_DEMAND };
  LS.set_keyboard_mode(win, K[o.keyboard ?? 'on_demand']);
  return win;
}

export function setAnchors(win: any, anchors: Edge[], margins: Partial<Record<Edge, number>> = {}): void {
  if (!LS) return;
  const E: Record<Edge, any> = { top: LS.Edge.TOP, bottom: LS.Edge.BOTTOM, left: LS.Edge.LEFT, right: LS.Edge.RIGHT };
  for (const edge of Object.keys(E) as Edge[]) {
    LS.set_anchor(win, E[edge], anchors.includes(edge));
    LS.set_margin(win, E[edge], margins[edge] ?? 0);
  }
}

export function setExclusive(win: any, on: boolean): void {
  if (!LS) return;
  if (on) LS.auto_exclusive_zone_enable(win); else LS.set_exclusive_zone(win, 0);
}
