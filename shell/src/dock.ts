// The macOS-style dock: pinned apps, hover magnify, right-click menu,
// drag-and-drop reordering, 4 positions, optional auto-hide.
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import type { Effective } from './config.js';
import { setPinned } from './config.js';
import { App, findApp, launch } from './apps.js';

export class Dock {
  widget: any;      // outer widget placed in the layer window / preview
  private eff: Effective;
  private apps: App[];
  private onLauncher: () => void;

  constructor(eff: Effective, apps: App[], onLauncher: () => void) {
    this.eff = eff;
    this.apps = apps;
    this.onLauncher = onLauncher;
    const vertical = eff.dock.position === 'left' || eff.dock.position === 'right';
    const orient = vertical ? Gtk.Orientation.VERTICAL : Gtk.Orientation.HORIZONTAL;

    const dock = new Gtk.Box({ orientation: orient, spacing: eff.dock.spacing, css_classes: ['dock'] });
    dock.append(this.launcherButton());
    dock.append(new Gtk.Separator({ orientation: vertical ? Gtk.Orientation.HORIZONTAL : Gtk.Orientation.VERTICAL, css_classes: ['dock-sep'] }));
    for (const id of eff.dock.pinned) {
      const app = findApp(apps, id);
      if (app) dock.append(this.item(app));
    }

    // Room for the magnified icons to grow into (they're drawn outside the dock box).
    const grow = Math.ceil((eff.settings.dock_magnify ? eff.settings.dock_hover_scale - 1 : 0.1) * eff.dock.icon_size) + 6;
    const pad = { bottom: [grow, 0, 0, 0], top: [0, 0, grow, 0], left: [0, grow, 0, 0], right: [0, 0, 0, grow] }[eff.dock.position];
    dock.set_margin_top(pad[0]); dock.set_margin_end(pad[1]); dock.set_margin_bottom(pad[2]); dock.set_margin_start(pad[3]);

    if (!eff.dock.autohide) { this.widget = dock; return; }

    // Auto-hide: a thin strip stays on screen; hovering it reveals the dock.
    const trans = { bottom: Gtk.RevealerTransitionType.SLIDE_UP, top: Gtk.RevealerTransitionType.SLIDE_DOWN,
      left: Gtk.RevealerTransitionType.SLIDE_RIGHT, right: Gtk.RevealerTransitionType.SLIDE_LEFT }[eff.dock.position];
    const rev = new Gtk.Revealer({ child: dock, transition_type: trans, reveal_child: false,
      transition_duration: eff.settings.animations === 'disabled' ? 0 : 180 });
    const outer = new Gtk.Box({ orientation: vertical ? Gtk.Orientation.HORIZONTAL : Gtk.Orientation.VERTICAL, css_classes: ['dock-handle'] });
    outer.append(rev);
    const motion = new Gtk.EventControllerMotion();
    motion.connect('enter', () => rev.set_reveal_child(true));
    motion.connect('leave', () => rev.set_reveal_child(false));
    outer.add_controller(motion);
    this.widget = outer;
  }

  private icon(gicon: any): any {
    const img = gicon ? Gtk.Image.new_from_gicon(gicon) : Gtk.Image.new_from_icon_name('application-x-executable');
    img.set_pixel_size(this.eff.dock.icon_size);
    return img;
  }

  private launcherButton(): any {
    const b = new Gtk.Button({ css_classes: ['dock-item', 'flat'] });
    b.set_child(this.icon(Gio.ThemedIcon.new('view-app-grid-symbolic')));
    b.set_tooltip_text('All applications');
    b.connect('clicked', () => this.onLauncher());
    return b;
  }

  private item(app: App): any {
    const b = new Gtk.Button({ css_classes: ['dock-item', 'flat'] });
    b.set_child(this.icon(app.info.get_icon()));
    b.set_tooltip_text(app.description ? `${app.name}\n${app.description}` : app.name);
    b.connect('clicked', () => launch(app));

    // Right-click menu
    const pinned = this.eff.dock.pinned;
    const menu = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 2 });
    const pop = new Gtk.Popover({ child: menu });
    pop.set_parent(b);
    b.connect('destroy', () => pop.unparent());
    const entry = (text: string, fn: () => void) => {
      const e = new Gtk.Button({ label: text, css_classes: ['menu-row'] });
      e.connect('clicked', () => { pop.popdown(); fn(); });
      menu.append(e);
    };
    entry('Open', () => launch(app));
    entry('New Window', () => launch(app));
    const idx = pinned.indexOf(app.id);
    if (idx > 0) entry('Move Earlier', () => setPinned(move(pinned, idx, idx - 1)));
    if (idx >= 0 && idx < pinned.length - 1) entry('Move Later', () => setPinned(move(pinned, idx, idx + 1)));
    entry('Remove from Dock', () => setPinned(pinned.filter(p => p !== app.id)));
    const rc = new Gtk.GestureClick({ button: 3 });
    rc.connect('pressed', () => pop.popup());
    b.add_controller(rc);

    // Drag-and-drop reordering: drag one icon onto another.
    const src = new Gtk.DragSource({ actions: Gdk.DragAction.MOVE });
    src.connect('prepare', () => Gdk.ContentProvider.new_for_value(app.id));
    b.add_controller(src);
    const dst = Gtk.DropTarget.new(GObject.TYPE_STRING, Gdk.DragAction.MOVE);
    dst.connect('enter', () => { b.add_css_class('drop-target'); return Gdk.DragAction.MOVE; });
    dst.connect('leave', () => b.remove_css_class('drop-target'));
    dst.connect('drop', (_t: any, value: string) => {
      b.remove_css_class('drop-target');
      const from = pinned.indexOf(value), to = pinned.indexOf(app.id);
      if (from < 0 || to < 0 || from === to) return false;
      setPinned(move(pinned, from, to));
      return true;
    });
    b.add_controller(dst);
    return b;
  }
}

function move<T>(list: T[], from: number, to: number): T[] {
  const out = list.slice();
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x);
  return out;
}
