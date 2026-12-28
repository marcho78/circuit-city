"""Present the installed Omarchy background on the compositor's background layer."""
import os
from pathlib import Path
if os.environ.get("HOME") != "/frame/home" or os.environ.get("XDG_RUNTIME_DIR") != "/frame/run":
    raise SystemExit("Only run via capture.py.")
import gi
gi.require_version("Gtk", "4.0")
gi.require_version("Gtk4LayerShell", "1.0")
from gi.repository import Gtk, Gtk4LayerShell as Layer, GLib, GdkPixbuf

Gtk.init()
window = Gtk.Window()
Layer.init_for_window(window)
Layer.set_namespace(window, "circuit-wallpaper")
Layer.set_layer(window, Layer.Layer.BACKGROUND)
Layer.set_keyboard_mode(window, Layer.KeyboardMode.NONE)
for edge in (Layer.Edge.LEFT, Layer.Edge.TOP, Layer.Edge.RIGHT, Layer.Edge.BOTTOM):
    Layer.set_anchor(window, edge, True)
Layer.set_exclusive_zone(window, -1)
path = Path.home() / ".local/state/omarchy/current/background"
pixbuf = GdkPixbuf.Pixbuf.new_from_file(str(path.resolve(strict=True)))
image = Gtk.Picture.new_for_pixbuf(pixbuf)
image.set_content_fit(Gtk.ContentFit.COVER)
image.set_can_shrink(True)
window.set_child(image)
window.present()
GLib.timeout_add(180, lambda: Path("/frame/wall.ready").touch())
GLib.MainLoop().run()
