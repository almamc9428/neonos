#!/usr/bin/env python3
"""
Boots a NeonOS ISO in QEMU (no display), waits for the desktop, then:
  * takes screenshots (desktop, launcher open, Settings open)
  * logs in on the serial console and collects logs/diagnostics
Results go to OUTDIR (png + txt). Used by .github/workflows/boot-test.yml.

usage: boot-test.py ISO OUTDIR GPU     (GPU: vmware = like VirtualBox VMSVGA without 3D, std, virtio)
"""
import os, re, socket, subprocess, sys, threading, time

ISO, OUT, GPU = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)
WORK = f"/tmp/bt-{GPU}"
os.makedirs(WORK, exist_ok=True)
SER, MON = f"{WORK}/serial.sock", f"{WORK}/mon.sock"
report = open(f"{OUT}/{GPU}-report.txt", "w")


def log(msg):
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    report.write(line + "\n"); report.flush()


# ---------- start QEMU ----------
subprocess.run(["xorriso", "-osirrox", "on", "-indev", ISO, "-extract", "/live/vmlinuz", f"{WORK}/vmlinuz",
                "-extract", "/live/initrd.img", f"{WORK}/initrd.img"], check=True, capture_output=True)
kvm = os.access("/dev/kvm", os.W_OK)
cmd = ["qemu-system-x86_64", "-m", "4096", "-smp", "2",
       *(["-enable-kvm", "-cpu", "host"] if kvm else ["-cpu", "max"]),
       "-cdrom", ISO, "-kernel", f"{WORK}/vmlinuz", "-initrd", f"{WORK}/initrd.img",
       "-append", "boot=live components quiet username=admin hostname=neonos locales=en_US.UTF-8 "
                  "keyboard-layouts=hu console=tty0 console=ttyS0,115200",
       "-vga", GPU, "-nic", "user", "-display", "none",
       "-serial", f"unix:{SER},server,nowait", "-monitor", f"unix:{MON},server,nowait"]
log(f"starting QEMU gpu={GPU} kvm={kvm}")
qemu = subprocess.Popen(cmd, stdout=open(f"{OUT}/{GPU}-qemu.txt", "w"), stderr=subprocess.STDOUT)
for _ in range(50):
    if os.path.exists(SER) and os.path.exists(MON):
        break
    time.sleep(0.2)

# ---------- serial console reader ----------
ser = socket.socket(socket.AF_UNIX); ser.connect(SER)
buf = {"text": ""}
serial_file = open(f"{OUT}/{GPU}-serial.txt", "w")


def reader():
    while True:
        try:
            data = ser.recv(4096)
        except OSError:
            return
        if not data:
            return
        t = data.decode("utf-8", "replace")
        buf["text"] += t
        serial_file.write(t); serial_file.flush()


threading.Thread(target=reader, daemon=True).start()


def wait_for(pattern, timeout):
    end = time.time() + timeout
    start_len = len(buf["text"]) if pattern != "login:" else 0
    while time.time() < end:
        if re.search(pattern, buf["text"][start_len:]):
            return True
        time.sleep(0.5)
    return False


def send(s):
    ser.send(s.encode())


def run(command, timeout=60):
    marker = f"__DONE_{int(time.time()*1000)}__"
    mark = len(buf["text"])
    send(f"{command}; echo {marker}\r")
    end = time.time() + timeout
    while time.time() < end:
        chunk = buf["text"][mark:]
        if chunk.count(marker) >= 2 or (chunk.count(marker) == 1 and not chunk.lstrip().startswith(command[:20])):
            break
        time.sleep(0.5)
    out = buf["text"][mark:]
    out = re.sub(r"\x1b\[[0-9;?]*[a-zA-Z]", "", out)
    return out


def monitor(cmd_):
    m = socket.socket(socket.AF_UNIX); m.connect(MON)
    time.sleep(0.3); m.recv(65536)
    m.send((cmd_ + "\n").encode()); time.sleep(2)
    m.close()


def shot(name):
    ppm = f"{WORK}/{name}.ppm"
    monitor(f"screendump {ppm}")
    time.sleep(1.5)
    try:
        from PIL import Image
        Image.open(ppm).save(f"{OUT}/{GPU}-{name}.png")
        log(f"screenshot {GPU}-{name}.png")
    except Exception as e:
        log(f"screenshot {name} failed: {e}")


# ---------- the test ----------
booted = wait_for("login:", 600 if not kvm else 300)
log(f"serial login prompt seen: {booted}")
log("waiting 75s for the desktop to start")
time.sleep(75)
shot("1-desktop")

send("\r"); time.sleep(2)
if re.search(r"login:\s*$", buf["text"][-200:]):
    send("admin\r"); wait_for("Password", 20); send("live\r")
ok = wait_for(r"admin@neonos", 60)
log(f"serial shell login ok: {ok}")
send("stty cols 250 -echo; export PAGER=cat SYSTEMD_PAGER=cat; export XDG_RUNTIME_DIR=/run/user/$(id -u)\r"); time.sleep(2)

checks = [
    ("loginctl sessions", "loginctl list-sessions --no-pager"),
    ("graphics", "lsmod | grep -E 'vmwgfx|bochs|virtio_gpu|qxl'; ls -la /dev/dri; systemd-detect-virt"),
    ("desktop processes", "ps -eo pid,user,rss,etime,args | grep -E 'wayfire|labwc|gjs|swaybg|mako|lightdm|Xorg|neon' | grep -v grep"),
    ("session.log", "tail -n 80 /home/admin/.local/state/neonos/session.log"),
    ("session.log.old", "tail -n 40 /home/admin/.local/state/neonos/session.log.old 2>/dev/null"),
    ("lightdm journal", "journalctl -b --no-pager -u lightdm | tail -n 30"),
    ("lightdm logs", "sudo tail -n 40 /var/log/lightdm/lightdm.log; sudo tail -n 20 /var/log/lightdm/seat0-greeter.log 2>/dev/null"),
    ("lightdm config", "cat /etc/lightdm/lightdm.conf.d/*.conf"),
    ("warnings this boot", "journalctl -b --no-pager -p warning | grep -v -E 'kernel: (ACPI|PCI)' | tail -n 60"),
    ("memory", "free -m"),
    ("wayland sockets", "ls -la /run/user/*/ 2>/dev/null | head -n 30"),
    ("effective profile", "head -c 600 /home/admin/.config/neonos/effective.json"),
]
for title, c in checks:
    report.write(f"\n===== {title}: {c}\n{run(c, 60)}\n"); report.flush()

# Interact with the running desktop as the logged-in user.
user_env = ("timeout 20 sudo -u admin env XDG_RUNTIME_DIR=/run/user/$(id -u admin) "
            "DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$(id -u admin)/bus "
            "WAYLAND_DISPLAY=$(basename $(ls /run/user/$(id -u admin)/wayland-? 2>/dev/null | head -n1) 2>/dev/null) ")
report.write("\n===== toggle launcher\n" + run(user_env + "neon-shell --toggle-launcher", 30) + "\n")
time.sleep(6)
shot("2-launcher")
report.write("\n===== toggle launcher again\n" + run(user_env + "neon-shell --toggle-launcher", 30) + "\n")
report.write("\n===== open settings\n" + run(user_env.replace("timeout 20 ", "") + "setsid -f neon-settings --page performance >/tmp/settings.log 2>&1", 30) + "\n")
time.sleep(15)
shot("3-settings")
report.write("\n===== settings log\n" + run("cat /tmp/settings.log", 20) + "\n")
report.write("\n===== close settings\n" + run("pkill -f neon-settings.js", 10) + "\n")
plain_env = user_env.replace("timeout 20 ", "")
report.write("\n===== switch to High-End\n" + run(plain_env + "neon-profile set high", 40) + "\n")
time.sleep(12)
shot("4-highend")
report.write("\n===== theme cyberpunk + dock left\n" + run(plain_env + "sh -c 'neon-profile theme cyberpunk && neon-profile set-dock position left'", 40) + "\n")
time.sleep(12)
shot("5-cyberpunk-left")
report.write("\n===== back to defaults\n" + run(plain_env + "neon-profile reset", 40) + "\n")
report.write("\n===== shell memory (RSS kB)\n" + run("ps -o rss=,args= -C gjs; ps -o rss=,args= -C wayfire; ps -o rss=,args= -C labwc; free -m", 20) + "\n")
report.write("\n===== session.log after interaction\n" + run("tail -n 40 /home/admin/.local/state/neonos/session.log", 30) + "\n")

log("done")
qemu.kill()
