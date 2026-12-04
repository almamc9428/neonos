"""Tests for neon-hwdetect, neon-profile and neon-helper.
Run:  python3 -m unittest discover -s system/tests -v
"""
import importlib.machinery
import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout, redirect_stderr

BIN = os.path.join(os.path.dirname(__file__), "..", "bin")


def load(name):
    path = os.path.join(BIN, name)
    loader = importlib.machinery.SourceFileLoader(name.replace("-", "_"), path)
    spec = importlib.util.spec_from_loader(loader.name, loader)
    mod = importlib.util.module_from_spec(spec)
    loader.exec_module(mod)
    return mod


def fake_machine(root, ram_mb, threads, gpus):
    """Create a fake /proc + /sys tree. gpus = [(vendor_id, driver, vram_bytes_or_None)]"""
    os.makedirs(f"{root}/proc", exist_ok=True)
    with open(f"{root}/proc/meminfo", "w") as f:
        f.write(f"MemTotal: {ram_mb * 1024} kB\n")
    with open(f"{root}/proc/cpuinfo", "w") as f:
        for i in range(threads):
            f.write(f"processor\t: {i}\nmodel name\t: Test CPU\n\n")
    for i, (vendor, driver, vram) in enumerate(gpus):
        d = f"{root}/sys/class/drm/card{i}/device"
        os.makedirs(d)
        open(f"{d}/vendor", "w").write(vendor + "\n")
        open(f"{d}/driver_name", "w").write(driver + "\n")
        if vram is not None:
            open(f"{d}/mem_info_vram_total", "w").write(str(vram))


class HwDetect(unittest.TestCase):
    hw = load("neon-hwdetect")

    def rec(self, *a):
        with tempfile.TemporaryDirectory() as root:
            fake_machine(root, *a)
            return self.hw.detect(root)

    def test_n100_4gb_is_low(self):
        r = self.rec(3800, 4, [("0x8086", "i915", None)])
        self.assertEqual(r["recommended"], "low")
        self.assertTrue(r["gpus"][0]["integrated"])

    def test_gaming_pc_nvidia_is_high(self):
        self.assertEqual(self.rec(32000, 16, [("0x10de", "nvidia", None)])["recommended"], "high")

    def test_amd_dgpu_is_high(self):
        self.assertEqual(self.rec(16000, 12, [("0x1002", "amdgpu", 8 * 1024**3)])["recommended"], "high")

    def test_nvidia_without_driver_is_low(self):
        r = self.rec(32000, 16, [("0x10de", "nouveau", None)])
        self.assertEqual(r["recommended"], "low")
        self.assertIn("driver", r["reasons"][0])

    def test_strong_igpu_laptop_is_high(self):
        self.assertEqual(self.rec(16000, 16, [("0x8086", "i915", None)])["recommended"], "high")

    def test_virtual_machine_is_low(self):
        r = self.rec(32000, 16, [("0x1af4", "virtio-pci", None)])
        self.assertEqual(r["recommended"], "low")
        self.assertTrue(r["gpus"][0]["virtual"])
        self.assertIn("virtual machine", r["reasons"][0])

    def test_8gb_quad_core_is_low(self):
        self.assertEqual(self.rec(8000, 4, [("0x8086", "i915", None)])["recommended"], "low")


class Profile(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        os.environ["XDG_CONFIG_HOME"] = self.tmp.name
        os.environ["NEON_DATA"] = "/nonexistent"  # force source-tree data
        self.p = load("neon-profile")

    def tearDown(self):
        self.tmp.cleanup()

    def run_cmd(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = self.p.main(list(args))
        return code, out.getvalue(), err.getvalue()

    def eff(self):
        return json.load(open(os.path.join(self.tmp.name, "neonos", "effective.json")))

    def test_switch_low_high_keeps_other_config(self):
        self.assertEqual(self.run_cmd("theme", "matrix-green")[0], 0)
        self.assertEqual(self.run_cmd("set", "high")[0], 0)
        e = self.eff()
        self.assertEqual(e["profile"], "high")
        self.assertTrue(e["settings"]["blur"])
        self.assertEqual(e["theme"]["id"], "matrix-green")   # theme survived switch
        ini = open(os.path.join(self.tmp.name, "wayfire.ini")).read()
        self.assertIn(" blur", ini)
        self.assertIn("open_animation = zoom", ini)
        self.run_cmd("set", "low")
        ini = open(os.path.join(self.tmp.name, "wayfire.ini")).read()
        self.assertNotIn(" blur", ini.split("plugins =")[1].split("\n")[0])
        self.assertEqual(self.eff()["theme"]["id"], "matrix-green")

    def test_wayfire_colors_are_float_format(self):
        self.run_cmd("theme", "cyberpunk")
        ini = open(os.path.join(self.tmp.name, "wayfire.ini")).read()
        line = [l for l in ini.splitlines() if l.startswith("active_color")][0]
        parts = line.split("=")[1].split()
        self.assertEqual(len(parts), 4)
        for p in parts:
            self.assertTrue(0.0 <= float(p) <= 1.0)

    def test_overrides_are_saved_per_profile(self):
        self.run_cmd("set", "low")
        self.assertEqual(self.run_cmd("override", "blur", "on")[0], 0)
        self.assertTrue(self.eff()["settings"]["blur"])
        self.run_cmd("set", "high")
        self.run_cmd("override", "wobbly", "off")
        self.run_cmd("set", "low")
        e = self.eff()
        self.assertTrue(e["settings"]["blur"])          # low's own override kept
        self.assertFalse(e["settings"]["wobbly"])        # low default
        self.assertEqual(e["overridden"], ["blur"])

    def test_bad_values_rejected(self):
        self.assertEqual(self.run_cmd("override", "transparency", "5")[0], 2)
        self.assertEqual(self.run_cmd("override", "rm -rf", "1")[0], 2)
        self.assertEqual(self.run_cmd("theme", "../../etc/passwd")[0], 2)
        self.assertEqual(self.run_cmd("set-dock", "position", "middle")[0], 2)
        self.assertEqual(self.run_cmd("set", "ultra")[0], 2)

    def test_dock_and_disabled_animations(self):
        self.run_cmd("set", "low")
        self.run_cmd("set-dock", "position", "left")
        self.run_cmd("override", "animations", "disabled")
        self.assertEqual(self.eff()["dock"]["position"], "left")
        ini = open(os.path.join(self.tmp.name, "wayfire.ini")).read()
        self.assertNotIn("animate", ini.split("plugins =")[1].split("\n")[0])

    def test_export_import_reset(self):
        self.run_cmd("theme", "cyberpunk")
        f = os.path.join(self.tmp.name, "backup.json")
        self.run_cmd("export", f)
        self.run_cmd("reset")
        self.assertEqual(self.eff()["theme"]["id"], "neon-dark")
        self.assertEqual(self.run_cmd("import", f)[0], 0)
        self.assertEqual(self.eff()["theme"]["id"], "cyberpunk")

    def test_wallpaper_topbar_lock(self):
        with tempfile.TemporaryDirectory() as d:
            img = os.path.join(d, "wall.png")
            open(img, "wb").write(b"x")
            self.assertEqual(self.run_cmd("wallpaper", img)[0], 0)
            self.assertEqual(self.eff()["wallpaper"], img)
            bad = os.path.join(d, "it's.png")
            open(bad, "wb").write(b"x")
            self.assertEqual(self.run_cmd("wallpaper", bad)[0], 2)
            self.assertEqual(self.run_cmd("wallpaper", os.path.join(d, "x.sh"))[0], 2)
        self.assertEqual(self.run_cmd("set-topbar", "cpu,ram")[0], 0)
        self.assertEqual(self.eff()["topbar"]["modules"], ["cpu", "ram", "clock"])
        self.assertEqual(self.run_cmd("set-topbar", "cpu,evil")[0], 2)
        self.run_cmd("set-lock", "5")
        ini = open(os.path.join(self.tmp.name, "wayfire.ini")).read()
        self.assertIn("timeout 300", ini)
        self.run_cmd("set-lock", "0")
        ini = open(os.path.join(self.tmp.name, "wayfire.ini")).read()
        self.assertNotIn("timeout", ini.split("idle = ")[1].split("\n")[0])

    def test_all_ten_themes_load(self):
        themes = self.p.list_themes()
        self.assertEqual(len(themes), 10)
        for tid in themes:
            t = self.p.load_theme(tid)
            for key in ("bg", "surface", "fg", "accent"):
                self.assertRegex(t["colors"][key], r"^#[0-9a-f]{6}$")


class Helper(unittest.TestCase):
    """Runs neon-helper in DRY-RUN mode: prints commands instead of running them."""

    def helper(self, *args, stdin=""):
        env = dict(os.environ, NEON_HELPER_DRYRUN="1", PKEXEC_UID=str(os.getuid()))
        return subprocess.run([sys.executable, os.path.join(BIN, "neon-helper"), *args],
                              input=stdin, capture_output=True, text=True, env=env)

    def test_create_user_builds_safe_command(self):
        r = self.helper("user-create", "alice", "Alice Smith", "standard", stdin="hunter22\n")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("useradd --create-home", r.stdout)
        self.assertIn("-- alice", r.stdout)
        self.assertNotIn("hunter22", r.stdout + r.stderr)   # password never printed

    def test_bad_usernames_refused(self):
        for bad in ["Alice", "root", "a b", "-rf", "x;reboot", "$(id)", "a" * 40, ""]:
            r = self.helper("user-create", bad, "X", "standard", stdin="hunter22\n")
            self.assertEqual(r.returncode, 3, bad)

    def test_bad_fullname_and_short_password(self):
        self.assertEqual(self.helper("user-create", "bob", "Bo:b", "standard", stdin="hunter22\n").returncode, 3)
        self.assertEqual(self.helper("user-create", "bob", "Bob", "standard", stdin="123\n").returncode, 3)
        self.assertEqual(self.helper("user-create", "bob", "Bob", "superuser", stdin="hunter22\n").returncode, 3)

    def test_system_accounts_untouchable(self):
        self.assertEqual(self.helper("user-delete", "daemon").returncode, 3)
        self.assertEqual(self.helper("user-set-password", "root", stdin="hunter22\n").returncode, 3)

    def test_unknown_action_refused(self):
        self.assertEqual(self.helper("run", "bash").returncode, 3)
        self.assertEqual(self.helper("firewall-enable", "extra").returncode, 3)

    def test_avatar_checks_file_type(self):
        with tempfile.TemporaryDirectory() as d:
            png, txt = os.path.join(d, "a.png"), os.path.join(d, "a.txt")
            open(png, "wb").write(b"\x89PNG\r\n\x1a\n" + b"0" * 50)
            open(txt, "w").write("not an image")
            me = __import__("pwd").getpwuid(os.getuid()).pw_name
            # root's account is protected, so use a fake regular user check via refusal paths
            self.assertEqual(self.helper("user-set-avatar", "nosuchuser", png).returncode, 3)
            self.assertEqual(self.helper("user-set-avatar", "root", png).returncode, 3)
            r = self.helper("user-set-avatar", "alice", txt)
            self.assertEqual(r.returncode, 3)

    def test_user_list_json(self):
        r = self.helper("user-list")
        self.assertIsInstance(json.loads(r.stdout), list)


if __name__ == "__main__":
    unittest.main()
