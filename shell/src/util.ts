// Small helpers: run programs safely, read/write files.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');

const dec = new TextDecoder();
const enc = new TextEncoder();

/** True if a program exists in PATH. Used to hide controls for missing hardware/tools. */
export function have(program: string): boolean {
  return GLib.find_program_in_path(program) !== null;
}

/** Run a program (argument list, never a shell string) and return stdout, or null on failure. */
export async function run(argv: string[]): Promise<string | null> {
  try {
    const p = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
    const [out] = await p.communicate_utf8_async(null, null);
    return p.get_successful() ? (out ?? '') : null;
  } catch (_e) {
    return null;
  }
}

/** Start a program and don't wait for it. */
export function spawn(argv: string[]): any {
  try {
    return Gio.Subprocess.new(argv, Gio.SubprocessFlags.NONE);
  } catch (e) {
    logError(e, `NeonOS: could not start ${argv[0]}`);
    return null;
  }
}

export function readText(path: string): string | null {
  try {
    const [ok, bytes] = GLib.file_get_contents(path);
    return ok ? dec.decode(bytes) : null;
  } catch (_e) {
    return null;
  }
}

export function writeText(path: string, text: string): void {
  GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
  GLib.file_set_contents(path, enc.encode(text)); // atomic (temp file + rename)
}

export function readJson<T>(path: string, fallback: T): T {
  const t = readText(path);
  if (t === null) return fallback;
  try { return JSON.parse(t) as T; } catch (_e) { return fallback; }
}

export const HOME = GLib.get_home_dir();
export const CONFIG_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), 'neonos']);
export const STATE_DIR = GLib.build_filenamev([GLib.get_user_state_dir(), 'neonos']);

/** Repeating timer. Return false from fn to stop. */
export function every(ms: number, fn: () => boolean | void): number {
  return GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => (fn() === false ? GLib.SOURCE_REMOVE : GLib.SOURCE_CONTINUE));
}

export function after(ms: number, fn: () => void): number {
  return GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { fn(); return GLib.SOURCE_REMOVE; });
}

export interface RunResult { ok: boolean; out: string; err: string }
/** Like run(), but also returns stderr, and can send text to the program's stdin (used for passwords). */
export async function runFull(argv: string[], input: string | null = null): Promise<RunResult> {
  try {
    let flags = Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE;
    if (input !== null) flags |= Gio.SubprocessFlags.STDIN_PIPE;
    const p = Gio.Subprocess.new(argv, flags);
    const [out, err] = await p.communicate_utf8_async(input, null);
    return { ok: p.get_successful(), out: out ?? '', err: (err ?? '').trim() };
  } catch (e) {
    return { ok: false, out: '', err: String(e) };
  }
}

/** Where NeonOS data (themes, wallpapers, profiles) is installed. */
export function dataDir(): string {
  return GLib.getenv('NEON_DATA_DIR') ?? '/usr/share/neonos';
}

export function listDir(path: string): string[] {
  const out: string[] = [];
  try {
    const d = GLib.Dir.open(path, 0);
    for (let n = d.read_name(); n !== null; n = d.read_name()) out.push(n);
    d.close();
  } catch (_e) { /* folder missing */ }
  return out.sort();
}
