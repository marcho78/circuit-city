#!/usr/bin/python3 -I
"""Render an exported Circuit City theme inside a fresh, headless Wayland session."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import tomllib

HERE = Path(__file__).resolve().parent
WORK = HERE.parents[2] / "work" / "desktop"
SYSTEM = "/usr/bin"


def stage(source, temporary):
    """Copy only the palette and one supported still. Never stage theme scripts."""
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,75}", source.name):
        raise ValueError("Use the exported Omarchy slug as the directory name.")
    if (Path("/usr/share/omarchy/themes") / source.name).exists():
        raise ValueError("Choose a distinct theme slug to avoid a stock theme overlay.")
    toml = source / "colors.toml"
    backgrounds = source / "backgrounds"
    if toml.is_symlink() or backgrounds.is_symlink() or not toml.is_file():
        raise ValueError("Expected regular exported colors.toml and backgrounds/ files.")
    palette = tomllib.loads(toml.read_text())
    if palette.get("mode") not in {"light", "dark"}:
        raise ValueError("Expected an exported theme with a light or dark mode.")
    required = {"accent", "foreground", "background", "muted", "bright_foreground"}
    required |= {p + k for k in ("red", "green", "yellow", "blue", "magenta", "cyan")
                 for p in ("", "bright_")}
    if not required.issubset(palette):
        raise ValueError("The exported terminal palette is incomplete.")
    for k, v in palette.items():
        if k != "mode" and (not re.fullmatch("[a-z_]+", k) or not isinstance(v, str)
                            or not re.fullmatch("#[a-fA-F0-9]{6}", v)):
            raise ValueError("Only flat hexadecimal Omarchy colors are supported.")
    images = sorted(p for p in backgrounds.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"}
                    and p.is_file() and not p.is_symlink() and not p.name.startswith("."))
    if not images:
        raise ValueError("Expected a JPEG or PNG under backgrounds/.")
    target = temporary / "home/.config/omarchy/themes" / source.name
    (target / "backgrounds").mkdir(parents=True)
    shutil.copyfile(toml, target / "colors.toml")
    shutil.copyfile(images[0], target / "backgrounds" / ("1-city" + images[0].suffix.lower()))
    return images[0].name


def render(source, output, size, variant, stages, browser=False):
    os.umask(0o077)
    WORK.mkdir(parents=True, exist_ok=True)
    if not output.is_relative_to(WORK) or output.suffix.lower() != ".png":
        raise ValueError("Write a .png under work/desktop/.")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".seat-", dir=WORK) as tmp:
        seat = Path(tmp)
        image = stage(source, seat)
        for d in ("run", "tmp", "home/.cache", "home/.local/share", "home/.local/state"):
            (seat / d).mkdir(mode=0o700, parents=True)
        # Sway and fontconfig need a local user entry. The live machine's
        # user database, session bus, device nodes and home are not exposed.
        uid, gid = os.getuid(), os.getgid()
        (seat / "passwd").write_text(f"city:x:{uid}:{gid}:Camera:/frame/home:/bin/bash\n")
        (seat / "group").write_text(f"city:x:{gid}:\n")
        command = [
            "/usr/bin/bwrap", "--unshare-all", "--die-with-parent", "--new-session",
            "--ro-bind", "/usr", "/usr", "--symlink", "usr/bin", "/bin",
            "--symlink", "usr/bin", "/sbin", "--symlink", "usr/lib", "/lib",
            "--symlink", "usr/lib", "/lib64", "--ro-bind", "/etc/fonts", "/etc/fonts",
            "--ro-bind", "/etc/ld.so.cache", "/etc/ld.so.cache",
            "--ro-bind", str(seat / "passwd"), "/etc/passwd",
            "--ro-bind", str(seat / "group"), "/etc/group",
            "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/run", "--tmpfs", "/tmp",
            "--tmpfs", "/var", "--ro-bind", str(HERE), "/studio",
            "--bind", str(seat), "/frame", "--chdir", "/frame/home",
            "--clearenv",
        ]
        environment = {
            "PATH": SYSTEM, "HOME": "/frame/home", "TMPDIR": "/frame/tmp",
            "USER": "city", "LOGNAME": "city", "SHELL": "/bin/bash", "LANG": "C.UTF-8",
            "XDG_CONFIG_HOME": "/frame/home/.config", "XDG_CACHE_HOME": "/frame/home/.cache",
            "XDG_DATA_HOME": "/frame/home/.local/share", "XDG_STATE_HOME": "/frame/home/.local/state",
            "XDG_RUNTIME_DIR": "/frame/run", "XDG_DATA_DIRS": "/usr/share", "XDG_SESSION_TYPE": "wayland",
            "DBUS_SESSION_BUS_ADDRESS": "unix:path=/frame/run/no-session-bus",
            "DBUS_SYSTEM_BUS_ADDRESS": "unix:path=/frame/run/no-system-bus",
            "GSETTINGS_BACKEND": "memory", "GDK_BACKEND": "wayland", "GSK_RENDERER": "cairo",
            "GTK_A11Y": "none", "NO_AT_BRIDGE": "1", "WLR_BACKENDS": "headless",
            "WLR_HEADLESS_OUTPUTS": "1", "WLR_RENDERER": "pixman", "WLR_LIBINPUT_NO_DEVICES": "1",
            "OMARCHY_PATH": "/usr/share/omarchy", "OMARCHY_THEME_HEADLESS": "1",
        }
        if browser:
            chrome = Path("/opt/google/chrome")
            if not (chrome / "chrome").is_file():
                raise FileNotFoundError("The browser pass needs /opt/google/chrome/chrome.")
            command += ["--ro-bind", str(chrome), str(chrome)]
            environment["OUTSIDE_NET_NS"] = os.readlink("/proc/self/ns/net")
            shutil.copyfile(HERE.parents[2] / "public/mark.svg", seat / "mark.svg")
        for key, value in environment.items():
            command += ["--setenv", key, value]
        take = "browser" if browser else ("stages" if stages else "single")
        command += ["--", "/usr/bin/python3", "-I", "-B", "/studio/seat.py",
                    source.name, str(size), variant, take]
        proc = subprocess.run(command, env={"PATH": SYSTEM, "LANG": "C.UTF-8"},
                              stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=55)
        if proc.returncode:
            raise RuntimeError(proc.stderr[-3000:] or proc.stdout[-1600:] or "Headless seat failed.")
        report = json.loads((seat / "report.json").read_text())
        files = {}
        for step in (["prompt", "answer", "frame"] if stages else ["frame"]):
            destination = output if step == "frame" else output.with_stem(output.stem + "-" + step)
            os.replace(seat / (step + ".png"), destination)
            files[step] = str(destination.relative_to(WORK.parent.parent))
        metadata = json.dumps({**report, "wallpaper": image, "files": files}, indent=2)
        if browser:
            (seat / "report.json").write_text(metadata + "\n")
            os.replace(seat / "report.json", output.with_suffix(".json"))
        print(metadata)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("theme", type=Path, help="Extracted Omarchy theme directory.")
    parser.add_argument("-o", "--output", type=Path)
    parser.add_argument("--width", type=int, choices=(1920, 3840), default=3840)
    parser.add_argument("--variant", choices=("palette", "compact"), default="palette")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--stages", action="store_true", help="Also capture the command and its answers before the swatches.")
    modes.add_argument("--browser", action="store_true", help="Capture a 4K prompt with a blank Chrome viewport and JSON coordinates.")
    args = parser.parse_args()
    if args.browser and (args.width != 3840 or args.variant != "palette"):
        parser.error("--browser needs the default 4K palette layout.")
    output = args.output or WORK / ("browser.png" if args.browser else "desktop.png")
    render(args.theme.resolve(strict=True), output.resolve(), args.width, args.variant, args.stages, args.browser)
