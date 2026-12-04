// Users & Accounts: real Linux accounts managed through neon-helper
// (administrator password required for every change, checked by polkit).
import Gtk from 'gi://Gtk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { HELPER_BIN } from '../config.js';
import { runFull, spawn, have } from '../util.js';
import { win, page, group, row, button, helper, toast, confirm, dialog, field, pickFile } from './ui.js';

interface Account { username: string; uid: number; fullname: string; type: 'admin' | 'standard'; home: string; created: number | null; avatar: string | null }
const USERNAME = /^[a-z_][a-z0-9_-]{0,31}$/;

async function listUsers(): Promise<Account[]> {
  // user-list needs no root, so call the helper directly (no pkexec).
  const bin = HELPER_BIN.split(' ').filter((p: string) => p !== 'pkexec');
  const r = await runFull([...bin, 'user-list']);
  try { return JSON.parse(r.out); } catch (_e) { return []; }
}

function avatar(a: Account, size: number): any {
  const img = a.avatar && GLib.file_test(a.avatar, GLib.FileTest.EXISTS)
    ? Gtk.Image.new_from_gicon(Gio.FileIcon.new(Gio.File.new_for_path(a.avatar)))
    : Gtk.Image.new_from_icon_name('avatar-default-symbolic');
  img.set_pixel_size(size);
  img.add_css_class('avatar');
  return img;
}

export function usersPage(rebuild: () => void): any {
  const { root, box } = page('Users & Accounts', 'Real Linux accounts. Each person gets their own files, theme, dock and settings. Changes need an administrator password.');
  const me = GLib.get_user_name();

  const g = group(box, 'Accounts');
  const listBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
  g.append(listBox);
  listBox.append(new Gtk.Label({ label: 'Loading accounts…', css_classes: ['dim', 'row'] }));
  listUsers().then(users => {
    listBox.remove(listBox.get_first_child());
    if (!users.length) listBox.append(new Gtk.Label({ label: 'Could not read accounts.', css_classes: ['dim', 'row'] }));
    for (const u of users) {
      const card = new Gtk.Box({ spacing: 14, css_classes: ['row', 'user-card'] });
      card.append(avatar(u, 56));
      const text = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, hexpand: true, valign: Gtk.Align.CENTER, spacing: 2 });
      text.append(new Gtk.Label({ label: `${u.fullname}${u.username === me ? '  (you)' : ''}`, xalign: 0, css_classes: ['row-title'] }));
      const created = u.created ? GLib.DateTime.new_from_unix_local(u.created).format('%e %b %Y') : 'unknown';
      text.append(new Gtk.Label({ label: `@${u.username} · ${u.type === 'admin' ? 'Administrator' : 'Standard user'} · created ${created}`, xalign: 0, css_classes: ['dim'] }));
      card.append(text);
      const edit = button('Edit…', () => editUser(u, me, rebuild)); edit.set_valign(Gtk.Align.CENTER); card.append(edit);
      if (u.username !== me) { const del = button('Delete…', () => deleteUser(u, rebuild), ['destructive']); del.set_valign(Gtk.Align.CENTER); card.append(del); }
      listBox.append(card);
    }
  });
  const add = new Gtk.Box({ css_classes: ['row'] });
  add.append(button('＋ Add User…', () => addUser(rebuild), ['suggested']));
  g.append(add);

  const s = group(box, 'Session');
  row(s, 'Lock screen', 'Super+L', button('Lock', () => spawn(['loginctl', 'lock-session'])));
  if (have('dm-tool')) row(s, 'Switch user', 'Opens the login screen; your apps keep running', button('Switch…', () => spawn(['dm-tool', 'switch-to-greeter'])));
  row(s, 'Log out', 'Closes all your apps', button('Log Out', async () => {
    if (await confirm('Log out?', 'Unsaved work in open apps will be lost.', 'Log Out')) {
      const sid = GLib.getenv('XDG_SESSION_ID');
      if (sid) spawn(['loginctl', 'terminate-session', sid]);
    }
  }, ['destructive']));
  return root;
}

function passwordFields(): { box: any; get: () => string | null; error: () => string } {
  const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8 });
  const p1 = new Gtk.PasswordEntry({ show_peek_icon: true });
  const p2 = new Gtk.PasswordEntry({ show_peek_icon: true });
  box.append(field('Password (at least 6 characters)', p1));
  box.append(field('Type it again', p2));
  return {
    box,
    get: () => p1.get_text(),
    error: () => p1.get_text().length < 6 ? 'Password must be at least 6 characters.' : p1.get_text() !== p2.get_text() ? 'The two passwords are different.' : '',
  };
}

function addUser(rebuild: () => void): void {
  const form = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10 });
  const full = new Gtk.Entry({ placeholder_text: 'e.g. Alex Kovács', max_length: 64 });
  const user = new Gtk.Entry({ placeholder_text: 'e.g. alex', max_length: 32 });
  let touched = false;
  user.connect('changed', () => { if (user.has_focus) touched = true; });
  full.connect('changed', () => {
    if (touched) return;
    user.set_text(full.get_text().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/)[0]?.replace(/[^a-z0-9_-]/g, '') ?? '');
  });
  const type = Gtk.DropDown.new_from_strings(['Standard user', 'Administrator']);
  const pw = passwordFields();
  form.append(field('Display name', full));
  form.append(field('Username (lowercase, no spaces)', user));
  form.append(field('Account type', type));
  form.append(pw.box);
  const w = dialog('Add a new account', form, 'Create', async () => {
    const name = user.get_text().trim();
    if (!full.get_text().trim()) { w.showError('Enter a display name.'); return false; }
    if (!USERNAME.test(name)) { w.showError('Username: lowercase letters, digits, - or _, starting with a letter.'); return false; }
    if (pw.error()) { w.showError(pw.error()); return false; }
    const r = await helper(['user-create', name, full.get_text().trim(), type.get_selected() === 1 ? 'admin' : 'standard'], `${pw.get()}\n`);
    if (r.ok) { toast(`Account ${name} created`); rebuild(); }
    return r.ok;
  });
}

function editUser(u: Account, me: string, rebuild: () => void): void {
  const form = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10 });
  let newAvatar: string | null = null;
  const avBox = new Gtk.Box({ spacing: 12 });
  let av = avatar(u, 64);
  avBox.append(av);
  avBox.append(button('Change picture…', async () => {
    const p = await pickFile('Choose a profile picture', ['png', 'jpg', 'jpeg']);
    if (!p) return;
    newAvatar = p;
    avBox.remove(av);
    av = avatar({ ...u, avatar: p }, 64);
    avBox.prepend(av);
  }));
  form.append(avBox);
  const full = new Gtk.Entry({ text: u.fullname, max_length: 64 });
  form.append(field('Display name', full));
  const uname = new Gtk.Entry({ text: u.username, max_length: 32, sensitive: u.username !== me });
  form.append(field(u.username === me ? 'Username (log in as another admin to change your own)' : 'Username', uname));
  const type = Gtk.DropDown.new_from_strings(['Standard user', 'Administrator']);
  type.set_selected(u.type === 'admin' ? 1 : 0);
  form.append(field('Account type', type));
  const change = new Gtk.CheckButton({ label: 'Change password' });
  const pw = passwordFields();
  pw.box.set_visible(false);
  change.connect('toggled', () => pw.box.set_visible(change.get_active()));
  form.append(change); form.append(pw.box);

  const w = dialog(`Edit ${u.fullname}`, form, 'Save', async () => {
    if (change.get_active() && pw.error()) { w.showError(pw.error()); return false; }
    const newName = uname.get_text().trim();
    if (!USERNAME.test(newName)) { w.showError('Username: lowercase letters, digits, - or _, starting with a letter.'); return false; }
    let name = u.username;
    // Each step asks polkit; after the first, polkit remembers for a few minutes.
    if (full.get_text().trim() !== u.fullname && !(await helper(['user-set-fullname', name, full.get_text().trim()])).ok) return false;
    const wantType = type.get_selected() === 1 ? 'admin' : 'standard';
    if (wantType !== u.type && !(await helper(['user-set-type', name, wantType])).ok) return false;
    if (change.get_active() && !(await helper(['user-set-password', name], `${pw.get()}\n`)).ok) return false;
    if (newAvatar && !(await helper(['user-set-avatar', name, newAvatar])).ok) return false;
    if (newName !== name) { if (!(await helper(['user-rename', name, newName])).ok) return false; name = newName; }
    toast(`Saved ${name}`);
    rebuild();
    return true;
  });
}

async function deleteUser(u: Account, rebuild: () => void): Promise<void> {
  const keep = await new Promise<boolean | null>(resolve => {
    const d = new Gtk.AlertDialog({
      message: `Delete ${u.fullname} (@${u.username})?`,
      detail: 'Their account is removed. You can keep their files in /home or delete them too.',
      buttons: ['Cancel', 'Keep files', 'Delete files too'], cancel_button: 0, default_button: 0, modal: true,
    });
    d.choose(win(), null).then((i: number) => resolve(i === 0 ? null : i === 1)).catch(() => resolve(null));
  });
  if (keep === null) return;
  const r = await helper(['user-delete', u.username, ...(keep ? ['--keep-home'] : [])]);
  if (r.ok) { toast(`Deleted ${u.username}`); rebuild(); }
}
