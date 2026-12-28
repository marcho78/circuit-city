"""Render the pickup and in-cabin illustration directly from the shared cab.

blender -b art/claude/cab/cab.blend -P tools/models/cab-studio.py
This never saves over the source file or requires any linked resources.
"""
import os
from pathlib import Path
import sys

import bpy

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / "art" / "claude" / "lib"))
import cc

scene = bpy.context.scene
cc.setup_cycles((896, 448), int(os.getenv("SAMPLES", "128")), -.87)
scene.render.film_transparent = True
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 97
scene.render.filepath = os.getenv("STILL",str(root / "public" / "models" / "cab.webp"))
cc.dusk_world(.34)
for key, color in [("Paint", "#f4ab28"), ("Disc", "#e9b450")]:
    mat = bpy.data.materials.get("CC_CAB_" + key)
    if mat:
        shader = next(n for n in mat.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
        shader.inputs["Base Color"].default_value = (*cc.hexlin(color), 1)
for name, color, power, pos, size, thick in [
    ("Ceiling silk", "#ffeddc", 945, (-.3, .16, 4.38), 5.6, 2.57),
    ("Shoulder", "#fcf7dc", 524, (-.25, -3.3, 2.8), 6.15, .27),
    ("Sky edge", "#acd4ff", 1220, (-2.12, 2.9, 2.6), 5.6, .28),
    ("Floor bounce", "#ffce89", 185, (.38, -2.75, -.94), 4.63, .8),
    ("Headlight", "#deecff", 210, (4.26, 1.2, 1.61), 2.7, 1.44),
]:
    lamp = cc.area(name, color, power, pos, (0, 0, .74), size)
    lamp.data.shape = "RECTANGLE"
    lamp.data.size_y = thick
scene.camera = cc.camera("Passenger greeting", (5.71,-9.4,3.1), (.115,0,.66), 79)
bpy.ops.render.render(write_still=True)
