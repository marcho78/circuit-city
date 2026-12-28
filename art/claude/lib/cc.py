"""Shared Blender helpers for Claude's Circuit City hero assets.

Run inside Blender 5.3 in background mode, e.g.
    ~/.local/bin/blender -b --factory-startup --python art/claude/tram.py

Axes: Blender X east, Y north, Z up. The glTF exporter (+Y up) maps this to
Three.js X east, Y up, Z south. Units are metres.
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix, Euler
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)                    # art/claude
ROOT = os.path.dirname(os.path.dirname(ART))   # project root
MODELS = os.path.join(ROOT, 'public', 'models')
PREVIEWS = os.path.join(ART, 'previews')
FONTDIR = os.path.join(ROOT, 'node_modules', '@fontsource')

FONT_FILES = {
    'omarchy': os.path.join(HERE, 'omarchy-signs.ttf'),
    'barlow500': 'barlow-condensed/files/barlow-condensed-latin-500-normal.woff',
    'barlow600': 'barlow-condensed/files/barlow-condensed-latin-600-normal.woff',
    'barlow700': 'barlow-condensed/files/barlow-condensed-latin-700-normal.woff',
    'barlow800': 'barlow-condensed/files/barlow-condensed-latin-800-normal.woff',
    'plex500': 'ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff',
    'plex600': 'ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff',
    'grotesk600': 'space-grotesk/files/space-grotesk-latin-600-normal.woff',
    'grotesk700': 'space-grotesk/files/space-grotesk-latin-700-normal.woff',
}

AMBER = '#ffba58'
JADE = '#63ffdc'
ICE = '#eaf6ff'


# ----------------------------------------------------------------- colour

def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexlin(h):
    h = h.lstrip('#')
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))


# ----------------------------------------------------------------- materials
# Material names are part of the hand-off contract. At runtime Codex swaps any
# material whose name starts with CC_ACCENT for the theme-tinted accent (cool
# jade by default). Warm amber glows are named CC_AMBER_* (the warm secondary).

STD = {
    'CC_Paint_Amber':       dict(color='#eaae4a', metal=0.30, rough=0.30, coat=1.0, coat_rough=0.05),
    'CC_Bellows':           dict(color='#101112', metal=0.0, rough=0.8, double=True),
    'CC_Interior_Floor':    dict(color='#2b2724', metal=0.0, rough=0.72),
    'CC_Paint_Graphite':    dict(color='#24282c', metal=0.45, rough=0.36, coat=0.7, coat_rough=0.08),
    'CC_Titanium':          dict(color='#c9c4b9', metal=1.0, rough=0.30),
    'CC_Titanium_Polished': dict(color='#e2ded6', metal=1.0, rough=0.11),
    'CC_Gold':              dict(color='#e8b660', metal=1.0, rough=0.19),
    'CC_Copper':            dict(color='#d27b4c', metal=1.0, rough=0.24),
    'CC_Steel_Dark':        dict(color='#3b3e42', metal=1.0, rough=0.42),
    'CC_Epoxy_Black':       dict(color='#0e0f11', metal=0.0, rough=0.46, spec=0.45),
    'CC_Glass_Black':       dict(color='#05070a', metal=0.0, rough=0.03, coat=1.0, coat_rough=0.02),
    'CC_Glass_Tint':        dict(color='#0a1015', metal=0.0, rough=0.02, alpha=0.56, double=True),
    'CC_Rubber':            dict(color='#0b0b0c', metal=0.0, rough=0.84),
    'CC_Mask_Teal':         dict(color='#165358', metal=0.0, rough=0.33, coat=0.7, coat_rough=0.12),
    'CC_Interior_Panel':    dict(color='#cdbfa6', metal=0.0, rough=0.62, emit='#ffd9a8', strength=0.32),
    'CC_Interior_Ceiling':  dict(color='#f2e5cf', metal=0.0, rough=0.5, emit='#ffd9a2', strength=1.5),
    'CC_Light_Interior':    dict(color='#fff1dc', emit='#ffd9a3', strength=9.0),
    'CC_Seat':              dict(color='#1d4245', metal=0.0, rough=0.78),
    'CC_Figure':            dict(color='#15171a', metal=0.0, rough=0.86),
    'CC_Light_Head':        dict(color='#ffffff', emit='#fff3df', strength=14.0),
    'CC_Light_Tail':        dict(color='#ff2a1a', emit='#ff1d10', strength=7.0),
    'CC_Light_Amber':       dict(color='#ffba58', emit='#ffba58', strength=6.0),
    'CC_LED_Amber':         dict(color='#ffb347', emit='#ffad3d', strength=5.0),
    'CC_Lens_Off':          dict(color='#2b2d31', metal=0.0, rough=0.07, coat=1.0, coat_rough=0.02),
    'CC_Lens_Red_Off':      dict(color='#3a0d0b', metal=0.0, rough=0.07, coat=1.0, coat_rough=0.02),
    'CC_Letters_Ice':       dict(color='#eaf6ff', emit='#eaf6ff', strength=4.0),
    'CC_Print_White':       dict(color='#d9dee2', metal=0.0, rough=0.55),
    'CC_Print_Dark':        dict(color='#17191b', metal=0.0, rough=0.6),
    'CC_ACCENT_Jade':       dict(color='#63ffdc', emit='#63ffdc', strength=5.0),
    'CC_AMBER_Glow':        dict(color='#ffba58', emit='#ffba58', strength=4.0),
    'CC_Display_Back':      dict(color='#030405', metal=0.0, rough=0.92, spec=0.2),
    'CC_Window_Warm':       dict(color='#ffd29a', emit='#ffc27a', strength=3.0),
    'CC_Signal_Red':        dict(color='#ff2a1a', emit='#ff2010', strength=8.0),
}


def mat(name, color=None, metal=0.0, rough=0.5, emit=None, strength=0.0,
        alpha=1.0, coat=0.0, coat_rough=0.03, spec=0.5, double=False):
    """Create (or return) a glTF-friendly Principled material."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    if color is None and name in STD:
        return mat(name, **STD[name])
    color = color or '#808080'
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
    p.inputs['Base Color'].default_value = (*hexlin(color), 1.0)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['IOR'].default_value = 1.5
    p.inputs['Specular IOR Level'].default_value = spec
    if emit:
        p.inputs['Emission Color'].default_value = (*hexlin(emit), 1.0)
        p.inputs['Emission Strength'].default_value = strength
    if coat > 0:
        p.inputs['Coat Weight'].default_value = coat
        p.inputs['Coat Roughness'].default_value = coat_rough
    if alpha < 1.0:
        p.inputs['Alpha'].default_value = alpha
        for attr, val in (('surface_render_method', 'BLENDED'), ('blend_method', 'BLEND')):
            try:
                setattr(m, attr, val)
            except Exception:
                pass
    m.use_backface_culling = not double
    m.diffuse_color = (*hexlin(color), 1.0)
    return m


# ----------------------------------------------------------------- math

def rotm(rot):
    return Euler(rot, 'XYZ').to_matrix().to_4x4()


def trs(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    return Matrix.Translation(Vector(loc)) @ rotm(rot) @ Matrix.Diagonal((*scale, 1.0))


def rrect(w, h, r, segs=4, cx=0.0, cy=0.0):
    """Rounded rectangle polygon (CCW) in 2D."""
    r = max(0.0, min(r, w / 2 - 1e-4, h / 2 - 1e-4))
    pts = []
    corners = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
               (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]
    for x, y, a0 in corners:
        if r <= 1e-6:
            pts.append((cx + x, cy + y))
            continue
        for k in range(segs + 1):
            a = math.radians(a0 + 90 * k / segs)
            pts.append((cx + x + r * math.cos(a), cy + y + r * math.sin(a)))
    return pts


def circle(r, n=24, cx=0.0, cy=0.0, a0=0.0):
    return [(cx + r * math.cos(a0 + 2 * math.pi * i / n), cy + r * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def arc_points(center, radius, a0, a1, n, axis_u=Vector((1, 0, 0)), axis_v=Vector((0, 0, 1))):
    c = Vector(center)
    return [c + axis_u * (radius * math.cos(a0 + (a1 - a0) * i / n)) + axis_v * (radius * math.sin(a0 + (a1 - a0) * i / n))
            for i in range(n + 1)]


def catenary(p0, p1, sag, n=16):
    """Points on a hanging arc from p0 to p1 sagging down (-Z) by `sag` at the middle."""
    p0, p1 = Vector(p0), Vector(p1)
    pts = []
    for i in range(n + 1):
        t = i / n
        p = p0.lerp(p1, t)
        p.z -= sag * 4 * t * (1 - t)
        pts.append(p)
    return pts


def bezier(p0, p1, p2, p3, n=16):
    p0, p1, p2, p3 = map(Vector, (p0, p1, p2, p3))
    out = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        out.append(p0 * u ** 3 + p1 * 3 * u * u * t + p2 * 3 * u * t * t + p3 * t ** 3)
    return out


# ----------------------------------------------------------------- fonts

_fonts = {}


def font(key):
    path = os.path.join(FONTDIR, FONT_FILES[key])
    if path not in _fonts:
        _fonts[path] = bpy.data.fonts.load(path)
    return _fonts[path]


# ----------------------------------------------------------------- geometry builder

class Part:
    """Accumulates geometry for one exported mesh object (several materials)."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []

    def mi(self, name):
        if not isinstance(name, str):
            name = name.name
        if name not in self.mats:
            mat(name)
            self.mats.append(name)
        return self.mats.index(name)

    def _assign(self, verts, mi):
        faces = list({f for v in verts for f in v.link_faces})
        for f in faces:
            f.material_index = mi
        return faces

    def box(self, m, size, center=(0, 0, 0), bevel=0.0, segs=2, rot=(0, 0, 0), profile=0.5):
        bm, mi = self.bm, self.mi(m)
        verts = bmesh.ops.create_cube(bm, size=1.0)['verts']
        bmesh.ops.transform(bm, matrix=trs(center, rot, size), verts=verts)
        faces = self._assign(verts, mi)
        if bevel > 0:
            edges = list({e for v in verts for e in v.link_edges})
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, offset_type='OFFSET', segments=segs,
                            profile=profile, affect='EDGES', clamp_overlap=True, material=mi)
        return faces

    def cyl(self, m, r, h, center=(0, 0, 0), rot=(0, 0, 0), segs=24, r2=None, cap=True,
            bevel=0.0, bsegs=2):
        bm, mi = self.bm, self.mi(m)
        res = bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=segs,
                                    radius1=r, radius2=r if r2 is None else r2, depth=h)
        verts = res['verts']
        bmesh.ops.transform(bm, matrix=trs(center, rot), verts=verts)
        faces = self._assign(verts, mi)
        if bevel > 0 and cap:
            edges = [e for e in {e for v in verts for e in v.link_edges}
                     if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > 0.7]
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, offset_type='OFFSET', segments=bsegs,
                            profile=0.5, affect='EDGES', clamp_overlap=True, material=mi)
        return faces

    def sphere(self, m, r, center=(0, 0, 0), segs=16, rings=10, scale=(1, 1, 1), rot=(0, 0, 0)):
        bm, mi = self.bm, self.mi(m)
        verts = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)['verts']
        bmesh.ops.transform(bm, matrix=trs(center, rot, scale), verts=verts)
        return self._assign(verts, mi)

    def prism(self, m, poly, z0, z1, matrix=None, bevel=0.0, segs=2, side_mat=None):
        """Extrude a CCW 2D polygon between z0 and z1, then transform by matrix."""
        bm, mi = self.bm, self.mi(m)
        M = matrix or Matrix()
        bot = [bm.verts.new(M @ Vector((x, y, z0))) for x, y in poly]
        top = [bm.verts.new(M @ Vector((x, y, z1))) for x, y in poly]
        faces = [bm.faces.new(list(reversed(bot))), bm.faces.new(top)]
        smi = self.mi(side_mat) if side_mat else mi
        n = len(poly)
        sides = []
        for i in range(n):
            j = (i + 1) % n
            sides.append(bm.faces.new((bot[i], bot[j], top[j], top[i])))
        for f in faces:
            f.material_index = mi
        for f in sides:
            f.material_index = smi
        bmesh.ops.recalc_face_normals(bm, faces=faces + sides)
        if bevel > 0:
            edges = list({e for f in faces for e in f.edges})
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, offset_type='OFFSET', segments=segs,
                            profile=0.5, affect='EDGES', clamp_overlap=True, material=mi)
        return faces + sides

    def quad(self, m, corners):
        bm, mi = self.bm, self.mi(m)
        f = bm.faces.new([bm.verts.new(Vector(c)) for c in corners])
        f.material_index = mi
        return f

    def loft(self, m, loops, closed=True, cap0=True, cap1=True, cap_mat=None):
        """Bridge equal-length loops of points. `m` is a material name or f(center, i, j)."""
        bm = self.bm
        rings = [[bm.verts.new(Vector(p)) for p in loop] for loop in loops]
        n = len(loops[0])
        faces = []
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                c = (a[j].co + a[k].co + b[k].co + b[j].co) / 4
                name = m if isinstance(m, str) else m(c, i, j)
                if name is None:        # skip this face (cut-outs)
                    continue
                try:
                    f = bm.faces.new((a[j], a[k], b[k], b[j]))
                except ValueError:
                    continue
                f.material_index = self.mi(name)
                faces.append(f)
        caps = []
        cm = cap_mat or (m if isinstance(m, str) else None)
        if cap0 and closed:
            caps.append(bm.faces.new(list(reversed(rings[0]))))
        if cap1 and closed:
            caps.append(bm.faces.new(rings[-1]))
        for f in caps:
            f.material_index = self.mi(cm or 'CC_Paint_Graphite')
        bmesh.ops.recalc_face_normals(bm, faces=faces + caps)
        return faces, caps, rings

    def sweep(self, m, profile, path, closed_path=False, cap=True, up=(0, 0, 1), scale_fn=None):
        """Sweep a 2D profile [(u,v)...] along a 3D polyline using parallel-transport frames."""
        bm, mi = self.bm, self.mi(m)
        path = [Vector(p) for p in path]
        n = len(path)
        T = []
        for i in range(n):
            if closed_path:
                d = path[(i + 1) % n] - path[i - 1]
            else:
                d = path[min(i + 1, n - 1)] - path[max(i - 1, 0)]
            T.append(d.normalized())
        upv = Vector(up)
        if abs(T[0].dot(upv)) > 0.98:
            upv = Vector((0, 1, 0)) if abs(T[0].y) < 0.9 else Vector((1, 0, 0))
        N = [(upv - T[0] * T[0].dot(upv)).normalized()]
        for i in range(1, n):
            ax = T[i - 1].cross(T[i])
            if ax.length < 1e-9:
                N.append(N[-1].copy())
                continue
            ang = T[i - 1].angle(T[i])
            N.append((Matrix.Rotation(ang, 3, ax.normalized()) @ N[-1]).normalized())
        rings = []
        for i, p in enumerate(path):
            B = T[i].cross(N[i]).normalized()
            s = scale_fn(i / (n - 1)) if scale_fn else 1.0
            rings.append([bm.verts.new(p + N[i] * (u * s) + B * (v * s)) for (u, v) in profile])
        faces = []
        k = len(profile)
        segs = n if closed_path else n - 1
        for i in range(segs):
            a, b = rings[i], rings[(i + 1) % n]
            for j in range(k):
                faces.append(bm.faces.new((a[j], a[(j + 1) % k], b[(j + 1) % k], b[j])))
        if cap and not closed_path:
            faces.append(bm.faces.new(list(reversed(rings[0]))))
            faces.append(bm.faces.new(rings[-1]))
        for f in faces:
            f.material_index = mi
        bmesh.ops.recalc_face_normals(bm, faces=faces)
        return faces

    def tube(self, m, path, r, segs=8, closed_path=False, cap=True):
        return self.sweep(m, circle(r, segs), path, closed_path=closed_path, cap=cap)

    def text(self, m, body, fontkey, size, matrix, align='CENTER', valign='CENTER',
             extrude=0.0, res=3, spacing=1.0, bevel=0.0):
        """Add text converted to mesh. Text lies in local XY facing +Z, reading +X."""
        cu = bpy.data.curves.new('txt', 'FONT')
        cu.body = body
        cu.font = font(fontkey)
        cu.size = size
        cu.extrude = extrude
        cu.bevel_depth = bevel
        cu.resolution_u = res
        cu.align_x = align
        cu.align_y = valign
        cu.space_character = spacing
        ob = bpy.data.objects.new('txt', cu)
        bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        if fontkey == 'omarchy':
            # One complete sign. Specify its exact width in metres, since a
            # font's nominal line height includes space above and below it.
            xs = [v.co.x for v in me.vertices]
            ys = [v.co.y for v in me.vertices]
            factor = size / (max(xs) - min(xs))
            origin = Vector(((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, 0))
            for v in me.vertices:
                v.co = (v.co - origin) * factor
        me.transform(matrix)
        mi = self.mi(m)
        for p in me.polygons:
            p.material_index = mi
        self.bm.from_mesh(me)
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        bpy.data.meshes.remove(me)

    def merge(self, dist=1e-5):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=dist)

    def finalize(self, collection, parent=None, smooth_angle=33.0):
        me = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for n in self.mats:
            me.materials.append(bpy.data.materials[n])
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(smooth_angle))
        ob = bpy.data.objects.new(self.name, me)
        collection.objects.link(ob)
        if parent is not None:
            ob.parent = parent
        return ob


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


# ----------------------------------------------------------------- scene, export

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _fonts.clear()


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def empty(name, col):
    e = bpy.data.objects.new(name, None)
    col.objects.link(e)
    return e


def export_glb(root, path, texcoords=True):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    vl = bpy.context.view_layer
    vl.update()
    for o in list(vl.objects):
        if o is not None:
            o.select_set(False)

    def sel(o):
        o.select_set(True)
        for c in o.children:
            sel(c)
    sel(root)
    bpy.context.view_layer.objects.active = root
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True,
        export_apply=True, export_lights=False, export_cameras=False,
        export_texcoords=texcoords, export_normals=True, export_tangents=False,
        export_materials='EXPORT', export_extras=False, export_animations=False,
        export_draco_mesh_compression_enable=False, export_meshopt_compression_enable=False)
    return os.path.getsize(path)


def report(root):
    lines, total = [], 0
    def walk(o):
        nonlocal total
        if o.type == 'MESH':
            t = tri_count(o)
            total += t
            lines.append(f'  {o.name}: {t} tris, {len(o.data.materials)} materials')
        for c in o.children:
            walk(c)
    walk(root)
    return lines, total


# ----------------------------------------------------------------- preview rendering

def setup_cycles(res=(1280, 720), samples=96, exposure=0.0):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPTIX'
    except Exception:
        pass
    sc.cycles.max_bounces = 8
    sc.cycles.transparent_max_bounces = 16
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'AgX'
    for look in ('AgX - Medium High Contrast', 'Medium High Contrast'):
        try:
            sc.view_settings.look = look
            break
        except Exception:
            pass
    sc.view_settings.exposure = exposure
    sc.render.image_settings.file_format = 'PNG'


def dusk_world(strength=1.0):
    w = bpy.data.worlds.new('Dusk')
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    N, L = nt.nodes, nt.links
    N.clear()
    out = N.new('ShaderNodeOutputWorld')
    bg = N.new('ShaderNodeBackground')
    tc = N.new('ShaderNodeTexCoord')
    sep = N.new('ShaderNodeSeparateXYZ')
    mr = N.new('ShaderNodeMapRange')
    ramp = N.new('ShaderNodeValToRGB')
    L.new(tc.outputs['Generated'], sep.inputs[0])
    L.new(sep.outputs['Z'], mr.inputs['Value'])
    mr.inputs['From Min'].default_value = -1.0
    mr.inputs['From Max'].default_value = 1.0
    L.new(mr.outputs['Result'], ramp.inputs['Fac'])
    stops = [(0.0, '#04060b'), (0.47, '#101523'), (0.5, '#3f3a48'), (0.515, '#33405e'),
             (0.6, '#1a2a52'), (0.78, '#0d1838'), (1.0, '#060b1d')]
    cr = ramp.color_ramp
    while len(cr.elements) < len(stops):
        cr.elements.new(0.5)
    for el, (pos, col) in zip(cr.elements, stops):
        el.position = pos
        el.color = (*hexlin(col), 1.0)
    L.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    L.new(bg.outputs['Background'], out.inputs['Surface'])
    return w


def sun(name, color, strength, elev, azim, angle=1.5, col=None):
    l = bpy.data.lights.new(name, 'SUN')
    l.color = hexlin(color)
    l.energy = strength
    l.angle = math.radians(angle)
    o = bpy.data.objects.new(name, l)
    (col or bpy.context.scene.collection).objects.link(o)
    el, az = math.radians(elev), math.radians(azim)
    d = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
    o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    return o


def area(name, color, power, loc, target, size=2.0, col=None):
    l = bpy.data.lights.new(name, 'AREA')
    l.color = hexlin(color)
    l.energy = power
    l.size = size
    o = bpy.data.objects.new(name, l)
    (col or bpy.context.scene.collection).objects.link(o)
    o.location = Vector(loc)
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def camera(name, loc, target, lens=35.0, col=None, focus=None, fstop=None):
    c = bpy.data.cameras.new(name)
    c.lens = lens
    c.sensor_width = 36.0
    c.clip_start = 0.05
    c.clip_end = 3000.0
    o = bpy.data.objects.new(name, c)
    (col or bpy.context.scene.collection).objects.link(o)
    o.location = Vector(loc)
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if focus:
        c.dof.use_dof = True
        c.dof.focus_distance = focus
        c.dof.aperture_fstop = fstop or 2.8
    return o


def render(cam, path, bloom=True, **kw):
    sc = bpy.context.scene
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if bloom:
        bloom_png(path, **kw)
    return path


def _box1d(a, r, axis):
    n = a.shape[axis]
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis)
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return (hi - lo) / (2 * r + 1)


def _blur(a, r):
    for _ in range(3):
        a = _box1d(_box1d(a, r, 0), r, 1)
    return a


def bloom_png(path, threshold=0.78, strength=0.5, radii=(3, 9, 26)):
    """Restrained screen-space glow for reference previews (display-referred)."""
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[..., :3]
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    mask = np.clip((lum - threshold) / (1.0 - threshold), 0.0, 1.0)[..., None]
    bright = rgb * mask
    small = bright[::2, ::2]
    acc = np.zeros_like(small)
    for r in radii:
        acc += _blur(small, r)
    acc = np.repeat(np.repeat(acc, 2, axis=0), 2, axis=1)[:h, :w]
    glow = np.clip(acc * (strength / len(radii)) * 2.2, 0.0, 1.0)
    px[..., :3] = 1.0 - (1.0 - rgb) * (1.0 - glow)
    img.pixels[:] = px.ravel()
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


# ----------------------------------------------------------------- textures and UVs

def image(name, arr, colorspace='sRGB'):
    """Packed Blender image from a float array (h, w, 3|4); row 0 is the bottom row."""
    arr = np.asarray(arr, dtype=np.float32)
    h, w = arr.shape[:2]
    if arr.shape[2] == 3:
        arr = np.concatenate([arr, np.ones((h, w, 1), np.float32)], axis=2)
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.clip(arr, 0, 1).ravel())
    img.pack()
    return img


def mat_tex(name, base_img=None, emit_img=None, strength=1.0, color='#808080', metal=0.0,
            rough=0.5, coat=0.0, coat_rough=0.03, double=False):
    """Principled material driven by image textures (UVs come from Part.uv_box)."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = mat(name, color=color, metal=metal, rough=rough, coat=coat, coat_rough=coat_rough, double=double)
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
    if base_img is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = base_img
        nt.links.new(t.outputs['Color'], p.inputs['Base Color'])
    if emit_img is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = emit_img
        nt.links.new(t.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = strength
    return m


def _uv_box(self, faces=None, scale=1.0, offset=(0.0, 0.0)):
    """Box-project UVs (metres / scale) onto faces; default all faces of this Part."""
    bm = self.bm
    bm.normal_update()
    uv = bm.loops.layers.uv.verify()
    for f in (faces if faces is not None else bm.faces):
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            if ax == 0:
                u, v = (c.y if n.x > 0 else -c.y), c.z
            elif ax == 1:
                u, v = (-c.x if n.y > 0 else c.x), c.z
            else:
                u, v = c.x, (c.y if n.z > 0 else -c.y)
            l[uv].uv = (u / scale + offset[0], v / scale + offset[1])


def _uv_cyl(self, faces, center=(0, 0), scale=1.0, circumference=None):
    """Cylindrical UVs around a vertical axis: u = angle (0..1 or metres), v = z / scale."""
    bm = self.bm
    uv = bm.loops.layers.uv.verify()
    cx, cy = center
    for f in faces:
        for l in f.loops:
            c = l.vert.co
            a = (math.atan2(c.y - cy, c.x - cx) / (2 * math.pi)) % 1.0
            u = a * (circumference / scale if circumference else 1.0)
            l[uv].uv = (u, c.z / scale)


Part.uv_box = _uv_box
Part.uv_cyl = _uv_cyl


# ----------------------------------------------------------------- standard preview look

def preview_look(col, world_strength=1.0, key=3.2, key_elev=13.0, key_azim=-125.0, rim=1.1):
    """House preview lighting: navy dusk sky, low warm work-lamp key, cool rim."""
    dusk_world(world_strength)
    sun('Key_WorkLamp', '#ffc98a', key, key_elev, key_azim, angle=2.0, col=col)
    sun('Rim_Blue', '#8fb4ff', rim, 22.0, key_azim + 165.0, angle=4.0, col=col)


def ground(col, size=400.0, z=0.0, name='Ground'):
    g = Part(name)
    g.box('CC_Mask_Teal', (size, size, 0.2), (0, 0, z - 0.1))
    return g.finalize(col)
