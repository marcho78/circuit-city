"""Private Omarchy theme activation and Sway capture, invoked by capture.py."""
import configparser
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import tomllib
from zlib import crc32

ROOT = Path("/frame")
HOME = ROOT / "home"
RUNTIME = ROOT / "run"
if not (Path.home() == HOME and os.environ.get("XDG_RUNTIME_DIR") == str(RUNTIME)
        and os.environ.get("OMARCHY_THEME_HEADLESS") == "1"
        and os.environ.get("WLR_BACKENDS") == "headless" and not Path("/home").exists()
        and not any(os.environ.get(k) for k in ("SWAYSOCK", "WAYLAND_DISPLAY", "DISPLAY"))):
    raise SystemExit("Only run via capture.py.")

slug, size, variant, take = sys.argv[1:]
width = int(size)
height = width * 9 // 16
factor = width // 1920
current = HOME / ".local/state/omarchy/current"
theme = current / "theme"
current.mkdir(parents=True)
(current / "icons.name").write_text("original\n")
subprocess.run(["omarchy", "theme", "set", slug], check=True, timeout=16)
background = (current / "background").resolve(strict=True)
if not background.is_relative_to(theme / "backgrounds"):
    raise ValueError("Headless Omarchy did not select the installed export.")
if (current / "theme.name").read_text().strip() != slug:
    raise ValueError("Headless Omarchy selected an unexpected theme.")
colors = tomllib.loads((theme / "colors.toml").read_text())
config = configparser.ConfigParser()
config.read(theme / "foot.ini")
palette = config["colors-dark"]
ansi = ("red", "green", "yellow", "blue", "magenta", "cyan")
for key in ("foreground", "background"):
    if palette[key].lower() != colors[key][1:].lower():
        raise ValueError(f"Mismatch in terminal {key}")
for i, key in enumerate(ansi, 1):
    for role, prefix in (("regular", ""), ("bright", "bright_")):
        if palette[f"{role}{i}"].lower() != colors[prefix + key][1:].lower():
            raise ValueError(f"Mismatch in terminal {role}{i}")

columns = min(39, max(33, len(slug) + 1))
rows = (8 if variant == "palette" else 5) + (len(slug) - 1) // columns
pixel = 25 * factor
pad = 24 * factor
x = 96 * factor
border = factor * 2
foot_config = f"""[main]
include={theme}/foot.ini
term=xterm-256color
font=JetBrainsMono Nerd Font:pixelsize={pixel}
dpi-aware=no
line-height={33*factor}px
pad={pad}x{pad}
initial-window-size-chars={columns}x{rows}
[cursor]
blink=no
[colors-dark]
alpha=0.94
"""
(ROOT / "foot.ini").write_text(foot_config)
accent = colors["accent"]
sway_config = f"""xwayland disable
output HEADLESS-1 mode {width}x{height}
focus_follows_mouse no
mouse_warping none
default_floating_border pixel {border}
client.focused {accent} {accent} {accent} {accent} {accent}
for_window [app_id="city-palette"] floating enable, border pixel {border}
"""
if take == "browser":
    sway_config += f"""client.unfocused {accent} {accent} {accent} {accent} {accent}
client.focused {accent} {colors["background"]} {colors["foreground"]} {accent} {accent}
font pango:JetBrainsMono Nerd Font 22
title_align center
titlebar_padding 18 12
"""
(ROOT / "sway.conf").write_text(sway_config)
children = []


def start(*command, extra=None):
    p = subprocess.Popen(command, env={**os.environ, **(extra or {})})
    children.append(p)
    return p


def wait_for(test, reason):
    limit = time.monotonic() + 9
    while time.monotonic() < limit:
        if any(p.poll() is not None for p in children):
            raise RuntimeError(f"Headless client stopped before {reason}")
        value = test()
        if value:
            return value
        time.sleep(.045)
    raise TimeoutError(reason)


def ipc(*args):
    return json.loads(subprocess.check_output(["swaymsg", "-s", os.environ["SWAYSOCK"], "-r", *args],
                                              text=True, timeout=3))


def surface():
    todo = [ipc("-t", "get_tree")]
    while todo:
        node = todo.pop()
        if node.get("app_id") == "city-palette":
            return node
        todo.extend(node["nodes"] + node["floating_nodes"])


def verify(path, rect, swatches):
    # Read only the compositor's PNG. No resampling or image layers are added.
    import gi
    gi.require_version("GdkPixbuf", "2.0")
    from gi.repository import GdkPixbuf
    captured = GdkPixbuf.Pixbuf.new_from_file(str(path))
    if (captured.get_width(), captured.get_height()) != (width, height):
        raise ValueError("Unexpected desktop resolution.")
    stride = captured.get_rowstride()
    channels = captured.get_n_channels()
    data = memoryview(captured.get_pixels())
    left, top = rect["x"], rect["y"]
    right, bottom = left + rect["width"], top + rect["height"]
    if right > width * .4 or (left, top) != (x, y):
        raise ValueError("Terminal is outside the left framing guide.")
    # The wallpaper outside the terminal must match across the entire take.
    checksum = 0
    for row in range(height):
        start = row * stride
        if top <= row < bottom:
            checksum = crc32(data[start:start + left * channels], checksum)
            start += right * channels
        checksum = crc32(data[start:(row + 1) * stride], checksum)
    if swatches:
        cell = (rect["width"] - 2 * (pad + border)) / columns
        for j, prefix in enumerate(("", "bright_")):
            for i, key in enumerate(("red", "yellow", "green", "cyan", "blue", "magenta")):
                px = left + border + pad + int((i * 5 + 2.5) * cell)
                py = top + border + pad + int((rows - 1.5 + j) * 33 * factor)
                offset = py * stride + px * channels
                actual = "#" + data[offset:offset + 3].hex()
                if actual != colors[prefix + key].lower():
                    raise ValueError(f"Wrong displayed {prefix}{key} swatch, sampled {actual}.")
    return checksum, crc32(data)


try:
    sway = start("sway", "--config", str(ROOT / "sway.conf"))
    sock = wait_for(lambda: next(RUNTIME.glob("sway-ipc.*.sock"), None), "private Sway IPC")
    wl = wait_for(lambda: next((p for p in RUNTIME.glob("wayland-*") if p.is_socket()), None),
                  "private Wayland display")
    os.environ.update(SWAYSOCK=str(sock), WAYLAND_DISPLAY=wl.name)
    outputs = ipc("-t", "get_outputs")
    if len(outputs) != 1 or outputs[0]["name"] != "HEADLESS-1" or outputs[0]["rect"]["width"] != width:
        raise RuntimeError("Expected one private Sway output at the capture resolution.")
    start("/usr/bin/python3", "-I", "-B", "/studio/wallpaper.py",
          extra={"LD_PRELOAD": "/usr/lib/libgtk4-layer-shell.so.0"})
    wait_for((ROOT / "wall.ready").is_file, "installed wallpaper")
    start("foot", "--config=/frame/foot.ini", "--app-id=city-palette", "--title=Omarchy",
          "/usr/bin/python3", "-I", "-B", "/studio/terminal.py", variant, take)
    card = wait_for(surface, "foot surface")
    y = (height - card["rect"]["height"]) // 2
    ipc(f'[con_id={card["id"]}] move position {x} {y}')
    if take == "browser":
        sys.path.insert(0, "/studio")
        from browser import photograph
        wait_for((ROOT / "prompt.ready").is_file, "terminal prompt")
        path = ROOT / "frame.png"
        report = photograph(path, start, ipc, wait_for)
        rect = surface()["rect"]
        verify(path, rect, False)
        (ROOT / "report.json").write_text(json.dumps({
            "size": [width, height], "terminal": rect, "theme": slug, "accent": accent,
            "grid": [columns, rows], "verified_frames": 1, **report,
        }))
        sys.exit(0)
    frames = ["prompt", "answer", "frame"] if take == "stages" else ["frame"]
    backgrounds = set()
    content = set()
    for step in frames:
        wait_for((ROOT / (step + ".ready")).is_file, step)
        # Allow the PTY draw and a compositor repaint after the checkpoint.
        time.sleep(.22)
        rect = surface()["rect"]
        path = ROOT / (step + ".png")
        subprocess.run(["grim", "-t", "png", "-o", "HEADLESS-1", str(path)], check=True, timeout=8)
        wallpaper, image = verify(path, rect, step == "frame")
        backgrounds.add(wallpaper)
        content.add(image)
        (ROOT / (step + ".advance")).touch()
    if len(backgrounds) != 1 or len(content) != len(frames):
        raise ValueError("Desktop changed outside foot or a reveal frame did not update.")
    (ROOT / "report.json").write_text(json.dumps({
        "size": [width, height], "terminal": rect, "theme": slug, "accent": accent,
        "grid": [columns, rows], "verified_swatches": 12, "verified_frames": len(frames),
    }))
finally:
    for p in reversed(children):
        if p.poll() is None:
            p.terminate()
    for p in children:
        try:
            p.wait(timeout=2)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
