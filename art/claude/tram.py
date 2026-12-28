"""Amber Line 01 articulated tram, Circuit City hero rolling stock (v7).

Blender: X along the tram (nose +X), Y across, Z up, origin = bottom centre at
wheel contact. Exported GLB is Three.js Y-up: nose points +X, roof +Y.
No passengers: Codex rigs its own characters into the seats listed in
art/claude/out/seats.json.

    ~/.local/bin/blender -b --factory-startup --python art/claude/tram.py -- [--export] [--views=a,b] [--samples=N]
"""
import sys, os, math, json
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import bpy, bmesh
import cc
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
EXPORT = '--export' in ARGS
VIEWS, SAMPLES = None, 64
for a in ARGS:
    if a.startswith('--views='):
        VIEWS = a.split('=', 1)[1].split(',')
    if a.startswith('--samples='):
        SAMPLES = int(a.split('=', 1)[1])

PI = math.pi

# ------------------------------------------------------------------ dimensions
ZB = 0.30            # underside of body shell
FLOOR = 0.365        # passenger floor top (platform is at rail height in the layout)
HALF = 1.60          # half body width at the sill -> 3.2 m
ROOF = 3.44
GLASS0, GLASS1 = 1.18, 2.88
JADE0, JADE1 = 1.11, 1.18
AMBER0 = 0.50
MASK0, MASK1 = 0.70, 0.98     # black-glass face mask band on the nose
NOSE_X = 8.45        # where the front module's nose begins
TIP_X = 9.90         # tip of the nose at bumper height
MODULES = [(-9.90, -3.10, 'rear'), (-2.60, 2.60, 'mid'), (3.10, 9.90, 'front')]
DOORS = [-4.9, 0.0, 4.9]       # double doors, centre x, both sides
DOOR_W = 1.36
BOGIES = [-7.15, 7.15]         # end-module bogies; the middle module hangs between them
BOG_HALF = 1.25
OPEN_TOP = MASK0               # top of the exposed-bogie windows in the skirt
ZC = 1.85                      # centre for inner-shell scaling
SEAT_TOP = 0.85
RAIL_Z = 2.30                  # overhead grab rails
CEIL_Z = 2.83                  # underside of the flat ceiling

SIDE = [(0.95, ZB), (1.38, ZB), (1.50, ZB + 0.03), (1.575, ZB + 0.10), (1.597, 0.44), (HALF, AMBER0),
        (HALF, MASK0), (HALF, MASK1), (HALF, JADE0), (HALF, JADE1), (1.597, 1.42), (1.588, 1.80), (1.574, 2.20),
        (1.558, 2.56), (1.54, GLASS1), (1.52, 3.00), (1.475, 3.115), (1.395, 3.215), (1.27, 3.305),
        (1.08, 3.37), (0.78, 3.415), (0.42, 3.437)]
PROF = [(0.0, ZB)] + SIDE + [(0.0, ROOF)] + [(-y, z) for (y, z) in reversed(SIDE)]
IDX_GLASS = [i for i, (y, z) in enumerate(PROF) if GLASS0 - 1e-6 <= z <= GLASS1 + 1e-6]
TILT = math.atan((1.597 - 1.54) / (GLASS1 - GLASS0))


def y_body(z):
    pts = sorted(SIDE[4:], key=lambda p: p[1])
    for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
        if z0 <= z <= z1:
            return y0 + (y1 - y0) * (z - z0) / max(1e-9, z1 - z0)
    return HALF


def nose_len(z):
    """How far the nose reaches beyond NOSE_X at height z: long at the bumper, raked above."""
    t = max(0.0, min(1.0, (z - 0.95) / (ROOF - 0.95)))
    s = t * t * (3 - 2 * t)
    return (TIP_X - NOSE_X) * (1.0 - 0.58 * s) - 0.10 * max(0.0, (0.55 - z)) / 0.25


PEXP = 0.62


def nose_loops(sign=1, steps=20):
    loops = []
    for k in range(steps + 1):
        u = k / steps
        a = (PI / 2) * (1 - (1 - u) ** 1.7)
        loop = []
        for (y, z) in PROF:
            L = nose_len(z)
            x = NOSE_X + L * math.sin(a)
            yy = y * (max(0.0, math.cos(a)) ** PEXP)
            zz = z - 0.10 * (math.sin(a) ** 3) * max(0.0, (z - 3.0) / 0.44)
            loop.append((sign * x, yy, zz))
        loops.append(loop)
    return loops


def nose_point(yt, z, sign=1, out=0.0):
    """Point on the nose surface at lateral offset yt and height z, plus outward yaw."""
    Yb = y_body(z)
    L = nose_len(z)
    c = min(1.0, abs(yt) / Yb) ** (1 / PEXP)
    a = math.acos(c)
    x = NOSE_X + L * math.sin(a)
    nx = Yb * PEXP * (max(c, 1e-6) ** (PEXP - 1)) * math.sin(a)
    ny = L * math.cos(a)
    yaw = math.atan2(ny, nx)
    p = Vector((x, abs(yt), z)) + Vector((math.cos(yaw), math.sin(yaw), 0)) * out
    if yt < 0:
        p.y, yaw = -p.y, -yaw
    if sign < 0:
        p.x, yaw = -p.x, PI - yaw
    return p, yaw


def section(x, scale=1.0):
    return [(x, y * scale, ZC + (z - ZC) * scale if scale != 1.0 else z) for (y, z) in PROF]


def in_door(x, pad=0.0):
    return any(abs(x - d) < DOOR_W / 2 + pad for d in DOORS)


def in_bogie(x, pad=0.0):
    return any(abs(x - b) < BOG_HALF + pad for b in BOGIES)


def glass_plane(x, s, z, out=0.005):
    """Point on the (tilted) glass band surface of side s at height z."""
    return Vector((x, s * (y_body(z) + out), z))


# ------------------------------------------------------------------ materials (tram-tuned)
cc.reset()
cc.mat('CC_Glass_Tint', color='#081216', metal=0.0, rough=0.012, alpha=0.40, double=True)
cc.mat('CC_Interior_Ceiling', color='#f3e4cb', rough=0.5, emit='#ffd39a', strength=2.6)
cc.mat('CC_Interior_Panel', color='#55625f', rough=0.55, emit='#ffc98c', strength=0.12)
cc.mat('CC_Interior_End', color='#3c4544', rough=0.6, emit='#ffc98c', strength=0.08)
cc.mat('CC_Light_Interior', color='#fff3e0', emit='#ffdcaa', strength=24.0)
cc.mat('CC_Interior_Floor', color='#2f2a25', rough=0.62)
cc.mat('CC_Seat', color='#1f5a5b', rough=0.72)
cc.mat('CC_Seat_Stripe', color='#e0a54a', rough=0.7)
cc.mat('CC_Seat_Shell', color='#2a2e31', metal=0.35, rough=0.38, coat=0.6, coat_rough=0.1)
cc.mat('CC_Stanchion_Amber', color='#f0a632', metal=0.25, rough=0.22, coat=1.0, coat_rough=0.04)
cc.mat('CC_LED_Amber', color='#ffb347', emit='#ffad3d', strength=7.0)
cc.mat('CC_Light_Head', color='#ffffff', emit='#fff6e8', strength=28.0)
cc.mat('CC_Light_Tail', color='#ff2a1a', emit='#ff1a0c', strength=14.0)
cc.mat('CC_Bellows', color='#121314', rough=0.82)
cc.mat('CC_Gangway', color='#4d5458', rough=0.72, emit='#ffc98c', strength=0.05)
cc.mat('CC_Underbody', color='#0f1113', rough=0.7, double=True)
cc.mat('CC_Print_Amber', color='#e8a23e', rough=0.6)
cc.mat('CC_Roof', color='#5d6267', metal=0.8, rough=0.48)
cc.mat('CC_Paint_Amber', color='#e9a53c', metal=0.22, rough=0.30, coat=1.0, coat_rough=0.05)   # honey amber (v6)

COL = cc.collection('Model')
PREV = cc.collection('Preview')
ROOT = cc.empty('CC_Tram', COL)

body = cc.Part('Tram_Body')
glass_n = cc.Part('Tram_Glass_North')    # +Y side (three.js -Z)
glass_s = cc.Part('Tram_Glass_South')    # -Y side (three.js +Z)
glass_f = cc.Part('Tram_Glass_Front')
glass_r = cc.Part('Tram_Glass_Rear')
inner = cc.Part('Tram_Interior')
furn = cc.Part('Tram_Furnishings')
gear = cc.Part('Tram_Running_Gear')
trim = cc.Part('Tram_Trim')               # doors, lamps, roof kit
decal = cc.Part('Tram_Decals')            # signage, markings, micro decals (text heavy)


def body_mat(c, i, j):
    z = c.z
    if z < OPEN_TOP and abs(c.y) > 1.2 and in_bogie(c.x):
        return None
    if z < AMBER0:
        return 'CC_Paint_Graphite'
    if z < JADE0:
        if MASK0 < z < MASK1 and abs(c.x) > NOSE_X + 0.62:
            return 'CC_Glass_Black'
        return 'CC_Paint_Amber'
    if z < JADE1:
        if c.x > NOSE_X + 0.55:
            return 'CC_Light_Head'
        if c.x < -(NOSE_X + 0.55):
            return 'CC_Light_Tail'
        return 'CC_ACCENT_Jade'
    if z < GLASS1:
        return None
    if z < 3.0:
        return 'CC_Paint_Amber'
    return 'CC_Roof'


def cut_sections(lo, hi):
    cuts = [d + e for d in DOORS for e in (-DOOR_W / 2, DOOR_W / 2)]
    cuts += [b + e for b in BOGIES for e in (-BOG_HALF, BOG_HALF)]
    return [section(x) for x in sorted(x for x in cuts if lo < x < hi)]


def strip_of(loops, side):
    ii = sorted([i for i in IDX_GLASS if (PROF[i][0] > 0) == (side > 0)], key=lambda i: PROF[i][1])
    return [[L[i] for i in ii] for L in loops]


NL_F, NL_R = nose_loops(1), nose_loops(-1)
NN = len(NL_F)
WS = 8          # nose loop index where side glass hands over to the windscreen

# ------------------------------------------------------------------ body shell + glass
for (x0, x1, kind) in MODULES:
    start_bevel = [section(x0, 0.965), section(x0 + 0.05, 0.993), section(x0 + 0.12)]
    end_bevel = [section(x1 - 0.12), section(x1 - 0.05, 0.993), section(x1, 0.965)]
    if kind == 'mid':
        loops = start_bevel + cut_sections(x0 + 0.13, x1 - 0.13) + end_bevel
        side_rng = (0, len(loops))
    elif kind == 'front':
        loops = start_bevel + cut_sections(x0 + 0.13, NOSE_X - 0.01) + NL_F
        side_rng = (0, len(loops) - NN + WS + 1)
    else:
        loops = list(reversed(NL_R)) + cut_sections(-NOSE_X + 0.01, x1 - 0.13) + end_bevel
        side_rng = (NN - 1 - WS, len(loops))
    faces, caps, rings = body.loft(body_mat, loops, closed=True, cap0=False, cap1=False)
    if kind != 'mid':
        seam = rings[-1] if kind == 'front' else rings[0]
        bmesh.ops.remove_doubles(body.bm, verts=seam, dist=1e-4)
    for side, part in ((1, glass_n), (-1, glass_s)):
        part.loft('CC_Glass_Tint', strip_of(loops[side_rng[0]:side_rng[1]], side),
                  closed=False, cap0=False, cap1=False)
    if kind in ('front', 'rear'):
        nl = NL_F if kind == 'front' else NL_R
        part = glass_f if kind == 'front' else glass_r
        for side in (1, -1):
            part.loft('CC_Glass_Tint', strip_of(nl[WS:], side), closed=False, cap0=False, cap1=False)

# ------------------------------------------------------------------ bellows
for xa, xb in ((2.6, 3.1), (-3.1, -2.6)):
    rings = []
    n = 10
    for k in range(n + 1):
        x = xa + (xb - xa) * k / n
        s = 0.925 if k % 2 == 0 else 0.905
        top = ZC + (ROOF - ZC) * s * 0.985
        kz = (top - 0.33) / (ROOF - ZB)          # bottom held at 0.33, below the gangway floor
        rings.append([(x, y * s, 0.33 + (z - ZB) * kz) for (y, z) in PROF])
    trim.loft('CC_Bellows', rings, closed=True, cap0=False, cap1=False)

# ------------------------------------------------------------------ interior shell, ceiling, light


def inner_xform(loop, nose_sign=0):
    out = []
    for (x, y, z) in loop:
        if nose_sign:
            nx = nose_sign * NOSE_X
            x = nx + (x - nx) * 0.90
        out.append((x, y * 0.955, ZC + (z - ZC) * 0.958))
    return out


def inner_mat(c, i, j):
    if c.z < OPEN_TOP + 0.04 and abs(c.y) > 0.40 and in_bogie(c.x, 0.03):
        return None
    if c.z < FLOOR + 0.05:
        return 'CC_Interior_Floor'
    if c.z < GLASS0 + 0.03:
        return 'CC_Interior_Panel'
    if c.z < GLASS1 - 0.05:
        return None
    return 'CC_Interior_Ceiling'


STRAIGHT = {}    # module -> (a, b) interior straight extent
def inner_cuts(lo, hi):
    xs = sorted(b + e * (BOG_HALF + 0.02) for b in BOGIES for e in (-1, 1))
    return [inner_xform(section(x)) for x in xs if lo < x < hi]


for (x0, x1, kind) in MODULES:
    if kind == 'mid':
        loops = [inner_xform(section(x0 + 0.14)), inner_xform(section(x1 - 0.14))]
    elif kind == 'front':
        loops = [inner_xform(section(x0 + 0.14))] + inner_cuts(x0 + 0.15, NOSE_X - 0.01) + [inner_xform(L, 1) for L in NL_F]
    else:
        loops = [inner_xform(L, -1) for L in list(reversed(NL_R))] + inner_cuts(-NOSE_X + 0.01, x1 - 0.15) + [inner_xform(section(x1 - 0.14))]
    faces, caps, rings = inner.loft(inner_mat, loops, closed=True, cap0=False, cap1=False)
    bmesh.ops.reverse_faces(inner.bm, faces=faces + caps)
    if kind != 'mid':
        seam = rings[-1] if kind == 'front' else rings[0]
        bmesh.ops.remove_doubles(inner.bm, verts=seam, dist=1e-4)
    a = x0 + 0.2 if kind != 'rear' else -NOSE_X + 0.1
    b = x1 - 0.2 if kind != 'front' else NOSE_X - 0.1
    STRAIGHT[kind] = (a, b)
    L, cx = b - a, (a + b) / 2
    # flat ceiling with a recessed light spine and two coves
    inner.box('CC_Interior_Ceiling', (L, 2.70, 0.05), (cx, 0, CEIL_Z + 0.03))
    for s in (1, -1):
        inner.box('CC_Light_Interior', (L - 0.2, 0.12, 0.025), (cx, s * 1.02, CEIL_Z), bevel=0.01, segs=1)
        inner.box('CC_Seat_Shell', (L - 0.1, 0.05, 0.05), (cx, s * 1.13, CEIL_Z - 0.01))
        # window-head cove: warm wash on the top of the glazing
        inner.box('CC_Light_Interior', (L - 0.3, 0.025, 0.03), (cx, s * 1.43, GLASS1 - 0.10))
        # ledge / armrest along the windows
        inner.box('CC_Titanium', (L - 0.1, 0.07, 0.025), (cx, s * 1.475, GLASS0 + 0.015), bevel=0.008, segs=1)
    inner.box('CC_Light_Interior', (L - 0.2, 0.05, 0.02), (cx, 0, CEIL_Z + 0.005))
    # downlights
    nd = max(2, int(L / 0.9))
    for k in range(nd):
        xk = a + (k + 0.5) * L / nd
        for s in (1, -1):
            inner.cyl('CC_Light_Interior', 0.045, 0.012, (xk, s * 0.62, CEIL_Z + 0.004), segs=12)
    # floor: aisle wayfinding light lines (theme accent) and door-zone markings
    for s in (1, -1):
        inner.box('CC_ACCENT_Jade', (L - 0.3, 0.025, 0.006), (cx, s * 0.62, FLOOR + 0.004))

for d in DOORS:
    for s in (1, -1):
        for e in (-1, 1):
            inner.box('CC_Print_Amber', (0.05, 0.8, 0.004), (d + e * 0.62, s * 1.08, FLOOR + 0.003))
        inner.box('CC_Print_Amber', (1.29, 0.05, 0.004), (d, s * 0.70, FLOOR + 0.003))

# window pillars (mullions just inside the glass); remember positions for the frit
MULLIONS = {}
for (x0, x1, kind) in MODULES:
    lo = x0 + 0.25 if kind != 'rear' else -NOSE_X
    hi = x1 - 0.25 if kind != 'front' else NOSE_X
    xs = []
    x = lo
    while x <= hi + 1e-6:
        if not in_door(x, 0.05):
            xs.append(x)
            for s in (1, -1):
                inner.box('CC_Paint_Graphite', (0.07, 0.05, GLASS1 - GLASS0 + 0.04),
                          (x, s * 1.50, (GLASS0 + GLASS1) / 2), rot=(s * -0.025, 0, 0))
        x += 1.45
    MULLIONS[kind] = xs

# ------------------------------------------------------------------ open walk-through gangways
PW, PT, PR = 0.66, FLOOR + 2.15, 0.14      # portal half width, top, corner radius
ZP = (FLOOR + PT) / 2                       # centre used to pair end-wall outlines


def portal_poly(d=0.0):
    """Portal outline (y, z), CCW from bottom centre; d pushes walls/ceiling out (bellows pleats)."""
    pts = [(0.0, FLOOR), (PW + d, FLOOR)]
    for t in (0.33, 0.66):
        pts.append((PW + d, FLOOR + (PT - PR - FLOOR) * t))
    pts.append((PW + d, PT - PR))
    for k in range(1, 5):
        a = PI / 2 * k / 4
        pts.append((PW - PR + (PR + d) * math.cos(a), PT - PR + (PR + d) * math.sin(a)))
    pts.append((0.0, PT + d))
    right = pts[1:-1]
    return pts + [(-y, z) for (y, z) in reversed(right)]


def ray_hit(poly, theta, c=(0.0, ZP)):
    dy, dz = math.cos(theta), math.sin(theta)
    best = None
    n = len(poly)
    for i in range(n):
        (y0, z0), (y1, z1) = poly[i], poly[(i + 1) % n]
        ey, ez = y1 - y0, z1 - z0
        den = dy * ez - dz * ey
        if abs(den) < 1e-12:
            continue
        wy, wz = y0 - c[0], z0 - c[1]
        t = (wy * ez - wz * ey) / den
        u = (wy * dz - wz * dy) / den
        if t > 1e-9 and -1e-9 <= u <= 1 + 1e-9 and (best is None or t < best[0]):
            best = (t, (c[0] + t * dy, c[1] + t * dz))
    return best[1]


def end_wall(part, m, loop, face_dir):
    """Planar end wall between a cross-section and the portal outline, paired on shared ray angles."""
    x = loop[0][0]
    sec = [(y, z) for (_, y, z) in loop]
    por = portal_poly()
    angs = sorted({round(math.atan2(z - ZP, y), 9) for (y, z) in sec + por})
    S = [ray_hit(sec, a) for a in angs]
    P = [ray_hit(por, a) for a in angs]
    faces = []
    for k in range(len(angs)):
        k2 = (k + 1) % len(angs)
        pts = []
        for q in (S[k], S[k2], P[k2], P[k]):
            if all((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 > 1e-10 for p in pts):
                pts.append(q)
        if len(pts) < 3:
            continue
        area = 0.5 * abs(sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1]
                             for i in range(len(pts))))
        if area < 1e-6:
            continue
        faces.append(part.quad(m, [(x, y, z) for (y, z) in pts]))
    for f in faces:
        f.normal_update()
        if f.normal.x * face_dir < 0:
            f.normal_flip()
    bmesh.ops.remove_doubles(part.bm, verts=list({v for f in faces for v in f.verts}), dist=1e-5)


for (x0, x1, kind) in MODULES:
    if kind != 'rear':
        end_wall(body, 'CC_Paint_Graphite', section(x0, 0.965), -1)
        end_wall(inner, 'CC_Interior_End', inner_xform(section(x0 + 0.14)), 1)
    if kind != 'front':
        end_wall(body, 'CC_Paint_Graphite', section(x1, 0.965), 1)
        end_wall(inner, 'CC_Interior_End', inner_xform(section(x1 - 0.14)), -1)

# pleated gangway tunnel between the inner end walls; turntable floor plate
for (xa, xb, ba, bb) in ((2.46, 3.24, 2.6, 3.1), (-3.24, -2.46, -3.1, -2.6)):
    xs = [xa, ba] + [ba + (bb - ba) * k / 10 for k in range(1, 10)] + [bb, xb]
    loops = [[(x, y, z) for (y, z) in portal_poly(0.035 if (2 <= i <= 10 and (i - 1) % 2 == 1) else 0.0)]
             for i, x in enumerate(xs)]

    def tmat(c, i, j, lo=ba, hi=bb):
        in_bel = lo + 1e-4 < c.x < hi - 1e-4
        if c.z < FLOOR + 0.005:
            return 'CC_Steel_Dark' if in_bel else 'CC_Interior_Floor'
        return 'CC_Gangway' if in_bel else 'CC_Paint_Graphite'
    tfaces, _, _ = inner.loft(tmat, loops, closed=True, cap0=False, cap1=False)
    for f in tfaces:
        f.normal_update()
        c = f.calc_center_median()
        if f.normal.dot(Vector((0, -c.y, ZP - c.z))) < 0:
            f.normal_flip()
    xj = (ba + bb) / 2
    ring = [Vector((xj + 0.34 * math.cos(t), 0.34 * math.sin(t), FLOOR + 0.004))
            for t in [2 * PI * q / 28 for q in range(28)]]
    furn.tube('CC_Titanium', ring, 0.006, 5, closed_path=True, cap=False)
    inner.box('CC_Light_Interior', (0.34, 0.08, 0.012), (xj, 0, PT - 0.008))
    for s in (1, -1):
        inner.box('CC_ACCENT_Jade', (0.40, 0.02, 0.006), (xj, s * 0.52, FLOOR + 0.004))

# portal frames on both faces of every end wall
for xg, f in ((2.46, 1), (-2.46, -1), (3.24, -1), (-3.24, 1)):
    for s in (1, -1):
        furn.box('CC_Paint_Graphite', (0.06, 0.10, 2.15), (xg, s * 0.66, FLOOR + 1.075), bevel=0.02, segs=1)
    furn.box('CC_Paint_Graphite', (0.06, 1.42, 0.12), (xg, 0, FLOOR + 2.15), bevel=0.02, segs=1)
    furn.box('CC_ACCENT_Jade', (0.012, 1.0, 0.012), (xg - f * 0.035, 0, FLOOR + 2.08))

# ------------------------------------------------------------------ seats


def seat(x, y, f, aisle):
    """Seat at (x, y) whose occupant faces f (+1 = +X)."""
    P = furn
    P.box('CC_Seat_Shell', (0.48, 0.46, 0.05), (x, y, SEAT_TOP - 0.085), bevel=0.015, segs=1)
    P.box('CC_Seat', (0.46, 0.44, 0.08), (x + f * 0.01, y, SEAT_TOP - 0.04), bevel=0.035, segs=2)
    bx = x - f * 0.215
    P.box('CC_Seat_Shell', (0.05, 0.46, 0.70), (bx - f * 0.025, y, SEAT_TOP + 0.31), rot=(0, -f * 0.12, 0), bevel=0.015, segs=1)
    P.box('CC_Seat', (0.06, 0.42, 0.52), (bx + f * 0.015, y, SEAT_TOP + 0.27), rot=(0, -f * 0.12, 0), bevel=0.03, segs=1)
    P.box('CC_Seat_Stripe', (0.062, 0.05, 0.46), (bx + f * 0.018, y, SEAT_TOP + 0.27), rot=(0, -f * 0.12, 0))
    P.box('CC_Seat', (0.07, 0.32, 0.13), (bx - f * 0.045, y, SEAT_TOP + 0.62), rot=(0, -f * 0.12, 0), bevel=0.03, segs=3)
    P.box('CC_Steel_Dark', (0.08, 0.30, 0.36), (x - f * 0.05, y, 0.56))
    if aisle:
        # grab handle on the aisle corner of the seat back
        hx = bx - f * 0.09
        P.tube('CC_Stanchion_Amber', cc.bezier((hx, y - math.copysign(0.16, y), SEAT_TOP + 0.66),
                                                (hx, y - math.copysign(0.17, y), SEAT_TOP + 0.76),
                                                (hx, y - math.copysign(0.22, y), SEAT_TOP + 0.76),
                                                (hx, y - math.copysign(0.23, y), SEAT_TOP + 0.66), 5), 0.011, 6)


SEATS = []
for (x0, x1, kind) in MODULES:
    lo = x0 + 0.55 if kind != 'rear' else -NOSE_X + 0.2
    hi = x1 - 0.45 if kind != 'front' else NOSE_X - 0.2
    x, k = lo, 0
    while x < hi:
        if not in_door(x, 0.32):
            facing = 1 if k % 2 == 0 else -1
            for s in (1, -1):
                for yy in (0.82, 1.24):
                    SEATS.append((round(x, 3), s * yy, facing, yy < 1.0))
            k += 1
        x += 0.78
# front lounge: forward-facing seats looking through the windscreen (mirrored at the tail)
for sign in (1, -1):
    for xr in (NOSE_X + 0.05, NOSE_X + 0.75):
        for yy in (-0.72, -0.30, 0.30, 0.72):
            if xr > NOSE_X + 0.5 and abs(yy) > 0.6:
                continue
            SEATS.append((round(sign * xr, 3), yy, sign, abs(yy) < 0.5))
for (x, y, f, aisle) in SEATS:
    seat(x, y, f, aisle)

# lounge consoles under the windscreens, with a glow line and a status screen
for sign in (1, -1):
    xcon = sign * 9.50
    furn.box('CC_Seat_Shell', (0.30, 1.70, 0.10), (xcon, 0, 1.10), bevel=0.04, segs=2)
    furn.box('CC_ACCENT_Jade', (0.015, 1.5, 0.012), (xcon - sign * 0.15, 0, 1.155))
    furn.box('CC_Glass_Black', (0.02, 0.42, 0.20), (xcon - sign * 0.08, 0, 1.28), rot=(0, sign * -0.35, 0), bevel=0.01, segs=1)

# ------------------------------------------------------------------ stanchions, rails, straps, screens
POLES = []
for d in DOORS:
    for s in (1, -1):
        for dx in (-0.45, 0.45):
            POLES.append((d + dx, s * 0.55))
for kind, (a, b) in STRAIGHT.items():
    x = a + 1.2
    k = 0
    while x < b - 0.6:
        if not in_door(x, 0.4):
            POLES.append((round(x, 3), 0.55 if k % 2 == 0 else -0.55))
            k += 1
        x += 1.56
for (px, py) in POLES:
    furn.cyl('CC_Stanchion_Amber', 0.02, CEIL_Z - FLOOR, (px, py, (FLOOR + CEIL_Z) / 2), segs=12)
    furn.cyl('CC_Titanium_Polished', 0.04, 0.02, (px, py, FLOOR + 0.01), segs=14)
    furn.cyl('CC_Titanium_Polished', 0.04, 0.02, (px, py, CEIL_Z - 0.01), segs=14)

RAILS, STRAPS = [], []
for kind, (a, b) in STRAIGHT.items():
    for s in (1, -1):
        y = s * 0.58
        furn.cyl('CC_Stanchion_Amber', 0.017, b - a - 0.2, ((a + b) / 2, y, RAIL_Z), rot=(0, PI / 2, 0), segs=10)
        RAILS.append(((a + 0.1, b - 0.1), y))
        x = a + 0.4
        while x < b - 0.3:
            furn.cyl('CC_Titanium', 0.01, CEIL_Z - RAIL_Z, (x, y, (RAIL_Z + CEIL_Z) / 2), segs=6)
            x += 1.5
        # hanging straps along the rails
        x = a + 0.3
        while x < b - 0.2:
            furn.box('CC_Rubber', (0.03, 0.008, 0.20), (x, y, RAIL_Z - 0.11))
            ring = [Vector((x, y + 0.055 * math.cos(t), RAIL_Z - 0.27 + 0.055 * math.sin(t)))
                    for t in [2 * PI * q / 14 for q in range(14)]]
            furn.tube('CC_Stanchion_Amber', ring, 0.011, 5, closed_path=True, cap=False)
            STRAPS.append((round(x, 3), y, round(RAIL_Z - 0.32, 3)))
            x += 0.56

# ceiling information screens (double-sided), one per module
for kind, (a, b) in STRAIGHT.items():
    cx = (a + b) / 2 + (0.6 if kind == 'mid' else 0.0)
    furn.box('CC_Glass_Black', (0.05, 1.02, 0.24), (cx, 0, CEIL_Z - 0.22), bevel=0.012, segs=1)
    furn.cyl('CC_Titanium', 0.012, 0.10, (cx, -0.4, CEIL_Z - 0.05), segs=6)
    furn.cyl('CC_Titanium', 0.012, 0.10, (cx, 0.4, CEIL_Z - 0.05), segs=6)
    for f in (1, -1):
        rot = (PI / 2, 0, PI / 2) if f > 0 else (PI / 2, 0, -PI / 2)
        decal.text('CC_LED_Amber', '01  NEXT  OMARCHY CENTRAL', 'barlow700', 0.085,
                   cc.trs((cx + f * 0.028, 0, CEIL_Z - 0.235), rot), align='CENTER', valign='CENTER', res=1)

# ------------------------------------------------------------------ doors
for i, d in enumerate(DOORS):
    for s in (1, -1):
        yo = s * (HALF + 0.008)
        for e in (-1, 1):
            trim.box('CC_Glass_Black', (DOOR_W / 2 - 0.03, 0.016, GLASS0 - 0.40), (d + e * DOOR_W / 4, yo, (0.40 + GLASS0) / 2), bevel=0.006, segs=1)
        for e in (-1, 1):
            xe = d + e * (DOOR_W / 2 + 0.02)
            trim.box('CC_Paint_Graphite', (0.05, 0.03, GLASS0 - 0.36), (xe, s * (HALF + 0.012), (0.36 + GLASS0) / 2), bevel=0.01, segs=1)
            hh = 2.55 - GLASS0
            yc = s * (HALF + 0.012 - math.tan(TILT) * hh / 2)
            trim.box('CC_Paint_Graphite', (0.05, 0.03, hh), (xe, yc, GLASS0 + hh / 2), rot=(s * -TILT, 0, 0), bevel=0.01, segs=1)
            trim.box('CC_AMBER_Glow', (0.022, 0.02, GLASS0 - 0.42), (d + e * (DOOR_W / 2 + 0.065), s * (HALF + 0.012), (0.42 + GLASS0) / 2))
            # perimeter seals between leaf and frame
            trim.box('CC_Rubber', (0.018, 0.024, GLASS0 - 0.40), (d + e * (DOOR_W / 2 - 0.008), s * (HALF + 0.011), (0.40 + GLASS0) / 2))
            hs = 2.52 - GLASS0
            trim.box('CC_Rubber', (0.018, 0.024, hs), (d + e * (DOOR_W / 2 - 0.008), s * (HALF + 0.011 - math.tan(TILT) * hs / 2), GLASS0 + hs / 2), rot=(s * -TILT, 0, 0))
            # leaf edge seals either side of the centre seam
            trim.box('CC_Rubber', (0.012, 0.022, GLASS0 - 0.40), (d + e * 0.022, s * (HALF + 0.013), (0.40 + GLASS0) / 2))
            # chevrons pointing at the call buttons
            bxp = d + e * 0.20
            p0 = Vector((bxp + e * 0.035, s * (HALF + 0.018), 1.02))
            tri = [p0 + Vector((0, 0, 0.022)), p0 + Vector((0, 0, -0.022)), p0 + Vector((-e * 0.03, 0, 0))]
            trim.quad('CC_Print_White', tri if (e * s) > 0 else list(reversed(tri)))
        trim.box('CC_Rubber', (0.03, 0.02, 2.55 - 0.40), (d, s * (HALF + 0.004 - math.tan(TILT) * 0.6), 0.40 + (2.55 - 0.40) / 2), rot=(s * -TILT * 0.55, 0, 0))
        trim.box('CC_Paint_Graphite', (DOOR_W - 0.02, 0.026, 0.05), (d, s * (HALF + 0.011), GLASS0 + 0.01), bevel=0.008, segs=1)
        yh = s * (HALF + 0.012 - math.tan(TILT) * (2.58 - GLASS0))
        trim.box('CC_Paint_Graphite', (DOOR_W + 0.1, 0.04, 0.07), (d, yh, 2.58), bevel=0.012, segs=1)
        trim.box('CC_AMBER_Glow', (DOOR_W - 0.1, 0.02, 0.018), (d, yh - s * 0.012, 2.545))
        trim.box('CC_Titanium_Polished', (DOOR_W + 0.06, 0.10, 0.03), (d, s * (HALF + 0.02), 0.335), bevel=0.01, segs=1)
        trim.box('CC_AMBER_Glow', (DOOR_W - 0.2, 0.03, 0.01), (d, s * (HALF + 0.045), 0.315))   # step light
        for e in (-1, 1):
            trim.cyl('CC_ACCENT_Jade', 0.035, 0.02, (d + e * 0.12, s * (HALF + 0.018), 1.02), rot=(PI / 2, 0, 0), segs=16)

# ------------------------------------------------------------------ frit-framed windows


def frit_frame(part, xa, xb, s, border=0.055, r=0.11):
    w, h = xb - xa, GLASS1 - GLASS0 - 0.03
    cx, cz = (xa + xb) / 2, (GLASS0 + GLASS1) / 2
    o = glass_plane(cx, s, cz, out=0.006)
    U = Vector((1, 0, 0))
    V = Vector((0, -s * math.sin(TILT), math.cos(TILT)))
    outer = cc.rrect(w, h, r, 3)
    inner_ = cc.rrect(w - 2 * border, h - 2 * border, max(0.02, r - border * 0.6), 3)
    vo = [part.bm.verts.new(o + U * u + V * v) for (u, v) in outer]
    vi = [part.bm.verts.new(o + U * u + V * v) for (u, v) in inner_]
    mi = part.mi('CC_Glass_Black')
    n = len(vo)
    for k in range(n):
        q = (vo[k], vo[(k + 1) % n], vi[(k + 1) % n], vi[k])
        f = part.bm.faces.new(q if s < 0 else tuple(reversed(q)))
        f.material_index = mi
    return o, U, V, w, h


PANES = []
for (x0, x1, kind) in MODULES:
    xs = MULLIONS[kind]
    lo = x0 + 0.13 if kind != 'rear' else -NOSE_X
    hi = x1 - 0.13 if kind != 'front' else NOSE_X
    edges = sorted(set([lo, hi] + xs + [d + e * (DOOR_W / 2 + 0.05) for d in DOORS for e in (-1, 1) if lo < d < hi]))
    for xa, xb in zip(edges, edges[1:]):
        if xb - xa < 0.3 or in_door((xa + xb) / 2):
            continue
        PANES.append((xa, xb))
for k, (xa, xb) in enumerate(PANES):
    for s in (1, -1):
        o, U, V, w, h = frit_frame(trim, xa + 0.01, xb - 0.01, s)
        if k % 2 == 0:
            rot = (PI / 2 - TILT, 0, PI) if s > 0 else (PI / 2 - TILT, 0, 0)
            corner = o + U * (-s * (w / 2 - 0.09)) + V * (-h / 2 + 0.03) + Vector((0, s * 0.002, 0))
            decal.text('CC_Print_White', 'OM-LAM 6.4  E1 43R-00107', 'plex500', 0.016, cc.trs(corner, rot),
                       align='LEFT', valign='CENTER', res=1)

# ------------------------------------------------------------------ lamps
for sign in (1, -1):
    lamp = 'CC_Light_Head' if sign > 0 else 'CC_Light_Tail'
    for yt in (-1.12, -0.80, 0.80, 1.12):
        p, yaw = nose_point(yt, 0.84, sign, out=0.004)
        trim.box('CC_Steel_Dark', (0.07, 0.30, 0.13), p, rot=(0, 0, yaw), bevel=0.05, segs=3)
        p2 = p + Vector((math.cos(yaw), math.sin(yaw), 0)) * 0.025
        trim.box(lamp, (0.04, 0.26, 0.085), p2, rot=(0, 0, yaw), bevel=0.035, segs=3)
    for yt in (-1.05, 1.05):
        p, yaw = nose_point(yt, 2.98, sign, out=0.0)
        trim.box(lamp, (0.04, 0.16, 0.05), p, rot=(0, 0, yaw), bevel=0.02, segs=2)

# ------------------------------------------------------------------ signage
ROT_FRONT = (PI / 2, 0, PI / 2)     # faces +X, reads toward +Y
ROT_REAR = (PI / 2, 0, -PI / 2)     # faces -X, reads toward -Y
ROT_SOUTH = (PI / 2, 0, 0)          # faces -Y, reads toward +X
ROT_NORTH = (PI / 2, 0, PI)         # faces +Y, reads toward -X
for sign in (1, -1):
    x = sign * 9.00
    trim.box('CC_Glass_Black', (0.03, 1.62, 0.30), (x, 0, 2.70), bevel=0.01, segs=1)
    rot = ROT_FRONT if sign > 0 else ROT_REAR
    off = Vector((sign * 0.02, 0, 0))
    decal.text('CC_LED_Amber', '01', 'barlow800', 0.24, cc.trs(Vector((x, -0.62 * sign, 2.61)) + off, rot), align='CENTER', valign='BOTTOM')
    decal.text('CC_LED_Amber', 'AMBER LINE', 'barlow700', 0.17, cc.trs(Vector((x, 0.18 * sign, 2.63)) + off, rot), align='CENTER', valign='BOTTOM', spacing=1.05)
for xd in (7.25, -1.9, -7.25):
    for s in (1, -1):
        y = s * 1.49
        trim.box('CC_Glass_Black', (0.92, 0.02, 0.24), (xd, y, 2.68), rot=(s * -TILT, 0, 0))
        rot = ROT_NORTH if s > 0 else ROT_SOUTH
        decal.text('CC_LED_Amber', '01  AMBER LINE', 'barlow700', 0.13, cc.trs((xd, y + s * 0.013, 2.62), rot), align='CENTER', valign='BOTTOM', res=2)

# ------------------------------------------------------------------ roof equipment
for (cx, L, W, kind) in ((5.25, 2.9, 1.75, 'hvac'), (0.0, 3.6, 1.45, 'power'), (-5.25, 2.9, 1.75, 'hvac')):
    z0 = 3.40
    trim.box('CC_Titanium', (L, W, 0.30), (cx, 0, z0 + 0.13), bevel=0.13, segs=4)
    trim.box('CC_Paint_Graphite', (L + 0.06, W + 0.06, 0.05), (cx, 0, z0), bevel=0.02, segs=1)
    if kind == 'hvac':
        for k in range(9):
            trim.box('CC_Steel_Dark', (0.06, W - 0.5, 0.03), (cx - L / 2 + 0.55 + k * (L - 1.1) / 8, 0, z0 + 0.285), bevel=0.012, segs=1)
        for s in (1, -1):
            trim.cyl('CC_Steel_Dark', 0.22, 0.04, (cx + s * 0.9, 0, z0 + 0.29), segs=24)
            trim.cyl('CC_Titanium_Polished', 0.06, 0.05, (cx + s * 0.9, 0, z0 + 0.30), segs=16)
    else:
        for k in range(15):
            xk = cx - L / 2 + 0.35 + k * (L - 0.7) / 14
            trim.box('CC_Titanium_Polished', (0.025, W - 0.3, 0.16), (xk, 0, z0 + 0.36), bevel=0.008, segs=1)
    # copper heat pipes along the pod flanks, diving into the roof at both ends
    for s in (1, -1):
        for lane in (0, 1):
            y = s * (W / 2 + 0.05 + lane * 0.07)
            zl = z0 + 0.06 + lane * 0.0
            xa, xb = cx - L / 2 + 0.2, cx + L / 2 - 0.2
            path = (cc.bezier((xa - 0.25, y, z0 - 0.05), (xa - 0.25, y, zl), (xa - 0.15, y, zl), (xa, y, zl), 6)
                    + [Vector((xb, y, zl))]
                    + cc.bezier((xb, y, zl), (xb + 0.15, y, zl), (xb + 0.25, y, zl), (xb + 0.25, y, z0 - 0.05), 6)[1:])
            trim.tube('CC_Copper', path, 0.028, 8)

# ------------------------------------------------------------------ roof seams and aerial route numerals
ROOF_PATH = [(y, z) for (y, z) in SIDE if z >= 3.0]
for (x0, x1, kind) in MODULES:
    a = x0 + 0.35 if kind != 'rear' else -NOSE_X + 0.1
    b = x1 - 0.35 if kind != 'front' else NOSE_X - 0.1
    n = max(1, int((b - a) / 1.3))
    for k in range(n + 1):
        x = a + (b - a) * k / n
        path = [Vector((x, y + 0.004, z + 0.004)) for (y, z) in ROOF_PATH] + [Vector((x, 0, ROOF + 0.004))] + \
               [Vector((x, -y - 0.004, z + 0.004)) for (y, z) in reversed(ROOF_PATH)]
        trim.sweep('CC_Paint_Graphite', cc.rrect(0.008, 0.022, 0.003, 1), path)
for sign in (1, -1):
    # both numerals read upright from the south (three.js +Z), where the hero cameras sit
    decal.text('CC_Print_Amber', '01', 'barlow800', 1.05, cc.trs((sign * 7.55, 0, ROOF + 0.006), (0, 0, 0)),
               align='CENTER', valign='CENTER', res=2)

# ------------------------------------------------------------------ exterior markings
ZM = (AMBER0 + JADE0) / 2 + 0.04
for s in (1, -1):
    y = s * (HALF + 0.003)
    rot = ROT_NORTH if s > 0 else ROT_SOUTH
    x01 = 1.05 if s < 0 else 2.25
    decal.text('CC_Print_Dark', '01', 'barlow800', 0.46, cc.trs((x01, y, ZM - 0.01), rot), align='CENTER', valign='CENTER')
    xc = x01 + (0.22 if s < 0 else -0.22)
    decal.text('CC_Print_Dark', 'AMBER LINE', 'plex600', 0.085, cc.trs((xc, y, ZM + 0.06), rot), align='LEFT', valign='CENTER', res=2)
    decal.text('CC_Print_Dark', 'OMARCHY CENTRAL', 'plex500', 0.06, cc.trs((xc, y, ZM - 0.07), rot), align='LEFT', valign='CENTER', res=2)
for (x, car) in ((3.75, 'A'), (-1.55, 'B'), (-3.75, 'C')):
    for s in (1, -1):
        y = s * (HALF + 0.003)
        rot = ROT_NORTH if s > 0 else ROT_SOUTH
        decal.text('CC_Print_Dark', 'OM 0107 ' + car, 'plex600', 0.07, cc.trs((x, y, AMBER0 + 0.09), rot), align='CENTER', valign='BOTTOM', res=2)
for i, d in enumerate(DOORS):
    for s in (1, -1):
        y = s * (HALF + 0.02)
        rot = ROT_NORTH if s > 0 else ROT_SOUTH
        n = i + 1 if s < 0 else 6 - i
        decal.text('CC_Print_White', f'D{n}', 'plex600', 0.055, cc.trs((d + 0.24, y, 1.07), rot), align='CENTER', valign='CENTER', res=2)
        # door micro decals on the amber beside the frame
        xm = d - s * (DOOR_W / 2 + 0.16)
        ym = s * (HALF + 0.003)
        decal.text('CC_Print_Dark', 'STAND CLEAR', 'plex600', 0.032, cc.trs((xm, ym, 0.98), rot), align='CENTER', valign='CENTER', res=1)
        decal.text('CC_Print_Dark', 'DOOR 1360 MM', 'plex500', 0.026, cc.trs((xm, ym, 0.94), rot), align='CENTER', valign='CENTER', res=1)
        decal.text('CC_Print_Dark', 'EMERG. RELEASE INSIDE', 'plex500', 0.022, cc.trs((xm, ym, 0.905), rot), align='CENTER', valign='CENTER', res=1)
# skirt warnings on the middle module
for s in (1, -1):
    rot = (PI / 2 + 0.2, 0, PI) if s > 0 else (PI / 2 + 0.2, 0, 0)
    for xw in (-1.55, 1.55):
        decal.text('CC_Print_White', '750 V DC  KEEP CLEAR OF RAIL', 'plex600', 0.03, cc.trs((xw, s * 1.598, 0.43), rot), align='CENTER', valign='CENTER', res=1)

# PCB-trace livery on the amber flanks behind the face (silkscreen traces with gold vias)
TRACES = [
    [(5.72, 0.78), (6.95, 0.78), (7.07, 0.90), (8.05, 0.90)],
    [(5.72, 0.85), (6.55, 0.85), (6.72, 1.02), (8.30, 1.02)],
    [(5.72, 0.92), (6.20, 0.92), (6.28, 1.00), (6.40, 1.00)],
    [(5.72, 0.735), (7.50, 0.735), (7.585, 0.82), (8.38, 0.82)],
]
for sign in (1, -1):
    for s in (1, -1):
        y = s * (HALF + 0.0025)
        for tr in TRACES:
            pts = [(sign * x, z) for (x, z) in tr]
            for (xa, za), (xb, zb) in zip(pts, pts[1:]):
                L = math.hypot(xb - xa, zb - za)
                ang = math.atan2(zb - za, xb - xa)
                decal.box('CC_Print_Dark', (L + 0.016, 0.002, 0.016), ((xa + xb) / 2, y, (za + zb) / 2), rot=(0, -ang, 0))
            xv, zv = pts[-1]
            decal.cyl('CC_Print_Dark', 0.032, 0.003, (xv, y, zv), rot=(PI / 2, 0, 0), segs=16)
            decal.cyl('CC_Gold', 0.021, 0.006, (xv, y + s * 0.001, zv), rot=(PI / 2, 0, 0), segs=16)
            xs0, zs0 = pts[0]
            decal.box('CC_Gold', (0.05, 0.004, 0.03), (xs0, y, zs0), bevel=0.004, segs=1)

# ------------------------------------------------------------------ running gear (exposed bogies)


def helix(cx, cy, r, z0, z1, turns, n=44):
    return [Vector((cx + r * math.cos(2 * PI * turns * k / n), cy + r * math.sin(2 * PI * turns * k / n),
                    z0 + (z1 - z0) * k / n)) for k in range(n + 1)]


for b in BOGIES:
    for s in (1, -1):
        # wheel-well liner (dark both sides)
        gear.box('CC_Underbody', (2 * BOG_HALF - 0.02, 0.03, OPEN_TOP - 0.26), (b, s * 0.46, (OPEN_TOP + 0.26) / 2))
        gear.box('CC_Underbody', (2 * BOG_HALF - 0.02, 1.14, 0.03), (b, s * 1.025, OPEN_TOP + 0.012))
        for e in (-1, 1):
            gear.box('CC_Underbody', (0.03, 1.14, OPEN_TOP - 0.26), (b + e * (BOG_HALF - 0.015), s * 1.025, (OPEN_TOP + 0.26) / 2))
        # Return the arch in front of the low-floor seating pocket. Keep
        # coils, axleboxes, copper brake lines and rim faces outboard.
        gear.box('CC_Underbody', (2 * BOG_HALF - 0.05, 0.026, 0.39), (b, s * 0.992, 0.51), bevel=0.007)
        for e in (-1, 1):
            gear.box('CC_Steel_Dark', (0.044, 0.034, 0.29), (b + e * 0.48, s * 1.018, 0.555), bevel=0.009)
        gear.tube('CC_Copper', cc.bezier((b - 0.67, s * 1.044, 0.618), (b - 0.2, s * 1.044, 0.53),
                                         (b + 0.12, s * 1.044, 0.64), (b + 0.68, s * 1.044, 0.57), 10), 0.016, 6)
        gear.tube('CC_Titanium', cc.bezier((b - 0.65, s * 1.045, 0.57), (b - 0.2, s * 1.045, 0.49),
                                           (b + 0.12, s * 1.045, 0.60), (b + 0.68, s * 1.045, 0.53), 10), 0.008, 6)
        # side frame dipping between the axles
        path = cc.bezier((b - 1.10, s * 1.13, 0.47), (b - 0.62, s * 1.13, 0.60), (b - 0.40, s * 1.13, 0.30), (b, s * 1.13, 0.31), 8)
        path += cc.bezier((b, s * 1.13, 0.31), (b + 0.40, s * 1.13, 0.30), (b + 0.62, s * 1.13, 0.60), (b + 1.10, s * 1.13, 0.47), 8)[1:]
        gear.sweep('CC_Paint_Graphite', cc.rrect(0.15, 0.10, 0.03, 2), path)
        gear.box('CC_ACCENT_Jade', (0.46, 0.012, 0.016), (b, s * 1.183, 0.33))
        for ax in (-0.9, 0.9):
            x = b + ax
            e = 1 if ax > 0 else -1
            gear.cyl('CC_Steel_Dark', 0.33, 0.12, (x, s * 0.80, 0.33), rot=(PI / 2, 0, 0), segs=32, bevel=0.012)
            gear.cyl('CC_Titanium', 0.25, 0.135, (x, s * 0.80, 0.33), rot=(PI / 2, 0, 0), segs=28)
            gear.cyl('CC_Titanium_Polished', 0.09, 0.16, (x, s * 0.80, 0.33), rot=(PI / 2, 0, 0), segs=20)
            for k in range(6):
                t = 2 * PI * k / 6
                gear.cyl('CC_Steel_Dark', 0.022, 0.15, (x + 0.17 * math.cos(t), s * 0.80, 0.33 + 0.17 * math.sin(t)), rot=(PI / 2, 0, 0), segs=8)
            gear.cyl('CC_Copper', 0.22, 0.03, (x, s * 0.64, 0.33), rot=(PI / 2, 0, 0), segs=28)
            gear.cyl('CC_Paint_Graphite', 0.11, 0.16, (x, s * 1.05, 0.33), rot=(PI / 2, 0, 0), segs=20, bevel=0.015)
            gear.cyl('CC_Gold', 0.085, 0.03, (x, s * 1.14, 0.33), rot=(PI / 2, 0, 0), segs=20)
            gear.cyl('CC_ACCENT_Jade', 0.012, 0.012, (x + 0.05, s * 1.157, 0.37), rot=(PI / 2, 0, 0), segs=8)
            gear.tube('CC_Titanium_Polished', helix(x, s * 1.05, 0.065, 0.45, 0.68, 4.5), 0.014, 6, cap=False)
            gear.cyl('CC_Paint_Graphite', 0.09, 0.03, (x, s * 1.05, 0.44), segs=16)
            gear.cyl('CC_Steel_Dark', 0.03, 0.26, (x + e * 0.17, s * 1.10, 0.52), rot=(0, e * 0.35, 0), segs=10)
            gear.cyl('CC_Titanium_Polished', 0.016, 0.16, (x + e * 0.21, s * 1.10, 0.63), rot=(0, e * 0.35, 0), segs=8)
            gear.box('CC_Copper', (0.14, 0.09, 0.12), (x - e * 0.24, s * 0.64, 0.42), bevel=0.02, segs=1)
        gear.box('CC_Steel_Dark', (0.95, 0.10, 0.08), (b, s * 0.80, 0.11), bevel=0.02, segs=1)
        gear.box('CC_Copper', (0.80, 0.04, 0.03), (b, s * 0.80, 0.165))
        gear.tube('CC_Copper', cc.bezier((b - 1.1, s * 0.50, 0.62), (b - 0.4, s * 0.52, 0.50), (b + 0.4, s * 0.52, 0.66), (b + 1.1, s * 0.50, 0.56), 12), 0.022, 6)
        gear.tube('CC_Gold', cc.bezier((b - 1.1, s * 0.53, 0.55), (b - 0.3, s * 0.55, 0.62), (b + 0.3, s * 0.55, 0.48), (b + 1.1, s * 0.53, 0.60), 12), 0.012, 6)
    for ax in (-0.9, 0.9):
        gear.cyl('CC_Steel_Dark', 0.065, 1.48, (b + ax, 0, 0.33), rot=(PI / 2, 0, 0), segs=14)
    gear.box('CC_Paint_Graphite', (0.7, 1.9, 0.18), (b, 0, 0.56), bevel=0.04, segs=2)
    gear.cyl('CC_Titanium', 0.16, 0.5, (b + 0.42, 0.45, 0.42), rot=(PI / 2, 0, 0), segs=20, bevel=0.02)
    gear.cyl('CC_Titanium', 0.16, 0.5, (b - 0.42, -0.45, 0.42), rot=(PI / 2, 0, 0), segs=20, bevel=0.02)
    # polished lip around each bogie window
    for s in (1, -1):
        y = s * (HALF + 0.006)
        ch = 0.08
        path = [Vector(p) for p in ((b - BOG_HALF, y, 0.45), (b - BOG_HALF, y, OPEN_TOP - ch), (b - BOG_HALF + ch, y, OPEN_TOP),
                                   (b + BOG_HALF - ch, y, OPEN_TOP), (b + BOG_HALF, y, OPEN_TOP - ch), (b + BOG_HALF, y, 0.45))]
        trim.sweep('CC_Titanium_Polished', cc.rrect(0.014, 0.026, 0.005, 1), path, up=(0, s, 0))

# ------------------------------------------------------------------ finalize, preview, export
for g in (glass_f, glass_r):
    g.merge(1e-4)
objs = [p.finalize(COL, ROOT) for p in (body, glass_n, glass_s, glass_f, glass_r, inner, furn, gear, trim, decal)]

cc.preview_look(PREV)
cc.ground(PREV, z=-0.02)
ctx = cc.Part('Ctx_Track')
ctx.box('CC_Epoxy_Black', (90, 4.1, 0.2), (0, 0, -0.12))
for s in (1, -1):
    ctx.box('CC_Titanium', (90, 0.15, 0.08), (0, s * 0.86, -0.01))
    ctx.box('CC_Copper', (90, 0.42, 0.06), (0, s * 1.64, -0.03))
cc.mat('Ctx_Platform', color='#1d3a3e', rough=0.55)
ctx.box('Ctx_Platform', (38, 10, 0.3), (0, -7.35, -0.15), bevel=0.05)
ctx.box('CC_AMBER_Glow', (38, 0.12, 0.03), (0, -2.42, 0.0))
ctx.finalize(PREV)

lines, total = cc.report(ROOT)
print('TRAM REPORT')
print('\n'.join(lines))
print('TOTAL TRIS', total)

cc.setup_cycles((1280, 720), samples=SAMPLES)
os.makedirs(cc.PREVIEWS, exist_ok=True)
views = {
    'hero': ((17.5, -9.5, 2.3), (4.5, 0, 1.7), 35),
    'side': ((0, -30, 2.0), (0, 0, 1.75), 35),
    'nose': ((14.2, -4.2, 1.5), (9.2, 0, 1.55), 40),
    'rear': ((-16.5, 8.0, 2.6), (-6, 0, 1.6), 35),
    'interior': ((6.9, 0.35, 1.62), (-2, -0.2, 1.45), 22),
    'lounge': ((9.22, 0.30, 1.62), (14, 0.0, 1.30), 26),
    'platform': ((3.5, -6.5, 1.65), (3.5, 0, 1.8), 24),
    'bogie': ((8.4, -4.6, 1.25), (7.15, -1.2, 0.5), 32),
    'aerial': ((14, -12, 16), (0, 0, 1.5), 32),
    'roof': ((0, -4, 34), (0, 0, 3.4), 50),
    'gangway': ((0.6, -0.25, 1.58), (8, 0.15, 1.40), 24),
}
for name, (loc, tgt, lens) in views.items():
    if VIEWS and name not in VIEWS:
        continue
    cam = cc.camera('Cam_' + name, loc, tgt, lens, col=PREV)
    cc.render(cam, os.path.join(cc.PREVIEWS, f'tram_{name}.png'))
    print('RENDERED', name)

if EXPORT:
    out = os.path.join(cc.ART, 'out')
    size = cc.export_glb(ROOT, os.path.join(out, 'tram.glb'), texcoords=False)
    print('GLB BYTES', size)
    # seat / stanchion map in THREE.JS tram-local coordinates (x, y up, z = -blenderY)
    seats = [{'x': x, 'z': round(-y, 3), 'facing': [f, 0, 0], 'seatTopY': SEAT_TOP,
              'hip': [round(x - f * 0.03, 3), SEAT_TOP + 0.07, round(-y, 3)],
              'aisle': aisle, 'lounge': abs(x) > NOSE_X - 0.1} for (x, y, f, aisle) in SEATS]
    data = {
        'units': 'metres, three.js tram-local (origin bottom centre at wheel contact, nose +X, y up, z = across)',
        'floorY': FLOOR, 'seatTopY': SEAT_TOP, 'platformStepY': FLOOR,
        'seats': seats,
        'poles': [{'x': round(px, 3), 'z': round(-py, 3), 'y0': FLOOR, 'y1': CEIL_Z, 'radius': 0.02} for (px, py) in POLES],
        'rails': [{'x0': round(a, 3), 'x1': round(b, 3), 'z': round(-y, 3), 'y': RAIL_Z, 'radius': 0.017} for ((a, b), y) in RAILS],
        'straps': [{'x': x, 'z': round(-y, 3), 'handleY': hy} for (x, y, hy) in STRAPS],
        'doors': [{'x': d, 'width': DOOR_W, 'sides': ['+z', '-z']} for d in DOORS],
        'cameras': {'lounge': {'pos': [9.22, 1.62, -0.30], 'look': [14.0, 1.30, 0.0]},
                    'aisle': {'pos': [6.9, 1.62, -0.35], 'look': [-2.0, 1.45, 0.2]}},
    }
    with open(os.path.join(out, 'seats.json'), 'w') as fh:
        json.dump(data, fh, indent=1)
    print('SEATS', len(seats), 'POLES', len(POLES), 'STRAPS', len(STRAPS))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(cc.ART, 'tram.blend'))
