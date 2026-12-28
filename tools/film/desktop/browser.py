"""Optional private Chrome frame. Run only inside capture.py's isolated seat."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import socket
import subprocess
import threading
import time

import gi
gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf

ADDRESS = ("127.0.0.1", 5180)
URL = f"http://circuit-city.localhost:{ADDRESS[1]}/"
TITLE = "Circuit City — Follow the Light"
KEY = "#071322"
LEFT, WIDTH, HEIGHT = 1344, 2304, 1296
PAGE = f"""<!doctype html><meta charset="utf-8"><title>{TITLE}</title>
<link rel="icon" type="image/svg+xml" href="/mark.svg">
<style>html,body{{background:{KEY};margin:0;overflow:hidden}}</style>""".encode()


class PrivatePage(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == "/":
            data, mime = PAGE, "text/html; charset=utf-8"
        elif self.path == "/mark.svg":
            data, mime = Path("/frame/mark.svg").read_bytes(), "image/svg+xml"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
        if self.path == "/mark.svg":
            self.server.icon.set()


def browser(ipc):
    todo = [ipc("-t", "get_tree")]
    while todo:
        node = todo.pop()
        if node.get("app_id") and TITLE in (node.get("name") or ""):
            return node
        todo.extend(node["nodes"] + node["floating_nodes"])


def measure(path):
    """Find the live viewport's four edges and reject any overlaid pixels."""
    pix = GdkPixbuf.Pixbuf.new_from_file(str(path))
    if (pix.get_width(), pix.get_height()) != (3840, 2160):
        raise ValueError("Chrome needs a 3840 × 2160 output.")
    data = pix.get_pixels()
    stride, channels = pix.get_rowstride(), pix.get_n_channels()
    key = bytes.fromhex(KEY[1:]) + b"\xff" * (channels - 3)

    def inside(x, y):
        i = y * stride + x * channels
        return data[i:i + channels] == key

    cx, cy = LEFT + WIDTH // 2, 1080
    if not inside(cx, cy):
        offset = cy * stride + cx * channels
        raise ValueError(f"Chrome content color was {data[offset:offset+3].hex()}.")
    x = r = cx
    y = b = cy
    while x and inside(x - 1, cy):
        x -= 1
    while r < 3840 and inside(r, cy):
        r += 1
    while y and inside(cx, y - 1):
        y -= 1
    while b < 2160 and inside(cx, b):
        b += 1
    expected = key * (r - x)
    for row in range(y, b):
        i = row * stride + x * channels
        if data[i:i + len(expected)] != expected:
            raise ValueError(f"Uneven viewport at row {row} inside {(x, y, r, b)}.")
    return x, y, r - x, b - y


def frame(path, start, ipc, wait_for, server):
    # The compositor draws a Cobalt Night title bar around the Chrome app.
    config = Path("/frame/home/chrome-ui")
    settings = config / "glib-2.0/settings/keyfile"
    settings.parent.mkdir(parents=True)
    settings.write_text("[org/gnome/desktop/interface]\nfont-name='Liberation Sans 9'\n")
    start("/opt/google/chrome/chrome", "--user-data-dir=/frame/home/chrome",
          "--ozone-platform=wayland", "--force-dark-mode", "--force-device-scale-factor=2",
          "--disable-gpu", "--disable-dev-shm-usage", "--password-store=basic",
          "--disable-background-networking", "--disable-component-update", "--disable-sync",
          "--disable-extensions", "--disable-default-apps", "--no-first-run",
          "--no-default-browser-check", "--disable-search-engine-choice-screen", "--app=" + URL,
          extra={"XDG_CONFIG_HOME": str(config), "GSETTINGS_BACKEND": "keyfile"})
    node = wait_for(lambda: browser(ipc), "Chrome tab")
    wait_for(server.icon.is_set, "Circuit City favicon")
    selector = f'[con_id={node["id"]}]'
    ipc(f"{selector} floating enable, border normal 4, title_format \"{TITLE}\"")
    time.sleep(.32)
    # Measure the decoration around the live insert, even when a font or a
    # newer Chrome affects the size of the window.
    left, width, height = LEFT - 4, WIDTH + 8, HEIGHT + 68
    for attempt in range(5):
        top = (2160 - height) // 2
        ipc(f"{selector} resize set {width} px {height} px, move position {left} {top}")
        time.sleep(.62 if not attempt else .32)
        state = browser(ipc)
        rect = dict(state["rect"])
        rect["y"] -= state["deco_rect"]["height"]
        rect["height"] += state["deco_rect"]["height"]
        if rect != {"x": left, "y": top, "width": width, "height": height}:
            continue  # Wayland may still be applying the first floating size.
        subprocess.run(["grim", "-t", "png", "-o", "HEADLESS-1", str(path)], check=True, timeout=8)
        x, y, w, h = measure(path)
        if (x, w, h) == (LEFT, WIDTH, HEIGHT):
            return {"browser": {"rect": rect, "app_id": node["app_id"], "title": TITLE, "url": URL},
                    "slot": {"x": x, "y": y, "width": w, "height": h}, "color": KEY}
        left += LEFT - x
        width += WIDTH - w
        height += HEIGHT - h
    raise ValueError(f"Cannot align Chrome content. Last window was {rect}.")


def photograph(path, start, ipc, wait_for):
    if (Path.home() != Path("/frame/home") or Path("/home").exists()
            or os.readlink("/proc/self/ns/net") == os.environ["OUTSIDE_NET_NS"]
            or {name for _, name in socket.if_nameindex()} != {"lo"}):
        raise RuntimeError("Refusing to launch the browser outside the private network.")
    with ThreadingHTTPServer(ADDRESS, PrivatePage) as server:
        server.icon = threading.Event()
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            return frame(path, start, ipc, wait_for, server)
        finally:
            server.shutdown()
            thread.join()
