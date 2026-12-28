"""Execute real palette queries, then exercise foot's ANSI colors."""
from pathlib import Path
import os
import signal
import subprocess
import sys
import time
import tomllib

if os.environ.get("HOME") != "/frame/home" or not sys.stdout.isatty():
    raise SystemExit("Only run via capture.py.")
colors = tomllib.loads((Path.home() / ".local/state/omarchy/current/theme/colors.toml").read_text())
rgb = ";".join(str(n) for n in bytes.fromhex(colors["accent"][1:]))
accent = f"\033[38;2;{rgb}m"
reset = "\033[0m"
write = sys.stdout.write
write("\033[?25l")


def checkpoint(name):
    sys.stdout.flush()
    (Path("/frame") / (name + ".ready")).touch()
    if name != "frame":
        end = time.monotonic() + (42 if sys.argv[2] == "browser" else 18)
        while not (Path("/frame") / (name + ".advance")).exists():
            if time.monotonic() > end:
                raise TimeoutError("Compositor did not request the next frame.")
            time.sleep(.03)


def query(key):
    # Bash writes the real command to the PTY. Hold its stdout until the
    # compositor has an opportunity to photograph the command on its own.
    sys.stdout.flush()
    return subprocess.check_output(["/bin/bash", "--noprofile", "--norc", "-c",
                                    'PS4="$1"; set -x; ' + key, "query", accent + "❯ " + reset],
                                   text=True)


staged = sys.argv[2] in ("stages", "browser")
name = query("omarchy theme current")
if staged:
    checkpoint("prompt")
write(name)
if sys.argv[1] == "palette":
    write("\n")
    response = query("omarchy theme color accent")
    if response.strip().lower() != colors["accent"].lower():
        raise ValueError("Omarchy reported a different accent.")
    write(response)
if staged:
    checkpoint("answer")
write("\n")
for base in (40, 100):
    write("".join(f"\033[{base+i}m     {reset}" for i in (1, 3, 2, 6, 4, 5)))
    if base == 40:
        write("\n")
checkpoint("frame")
signal.pause()
