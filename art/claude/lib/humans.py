"""Stylised but anatomically shaped humans for Circuit City (tram riders).

Each figure: lofted torso (pelvis, waist, chest, shoulders, neck) with a
separate open-front jacket layer, tapered limbs with knees and elbows, hands
(open, fist, gripping), shoes, a sculpted head with jaw, nose, ears and one of
several hair styles. Local frame: x forward, y left, z up, origin on the
floor (standing: between the feet; seated: under the hip joints).
"""
import math, random
import bmesh
from mathutils import Vector, Matrix
import cc

SKINS = ['#e9c2a0', '#c99572', '#8d5a3b', '#5c3a26', '#f1d3bb', '#b07a52']
HAIRS = ['#1d1612', '#3b2618', '#6b4528', '#a8a29a', '#2a211d', '#8a5a2b', '#141414']
JACKETS = ['#20283a', '#2b2f33', '#3d4a3a', '#6e3b2a', '#9a7a52', '#1f4547', '#4a3550', '#7a2f2f', '#c9b48e', '#36506b']
SHIRTS = ['#d9d4c7', '#a9b4bd', '#e6dccb', '#3a3f45', '#c96f4a', '#e8e6e1']
TROUSERS = ['#1b2230', '#2a2a2c', '#3b3d42', '#4b4237', '#23324a', '#151618']
SHOES = ['#121212', '#2a1c14', '#d8d6d0', '#3a2a20']


def _fill(hexcol):
    return dict(color=hexcol, rough=0.78, emit='#ffcf9e', strength=0.09)


def material(kind, hexcol):
    name = f'CC_P_{kind}_{hexcol.lstrip("#")}'
    if kind == 'Skin':
        cc.mat(name, color=hexcol, rough=0.55, emit='#ffd2a8', strength=0.10)
    elif kind == 'Hair':
        cc.mat(name, color=hexcol, rough=0.45, emit='#ffcf9e', strength=0.05, double=True)
    else:
        cc.mat(name, **_fill(hexcol))
    return name


# ----------------------------------------------------------------- geometry helpers

def _ring(hw, xf, xb, z, x0=0.0, n=16, e=2.3):
    pts = []
    for k in range(n):
        t = 2 * math.pi * k / n
        c, s = math.cos(t), math.sin(t)
        d = xf if c > 0 else xb
        x = x0 + d * math.copysign(abs(c) ** (2 / e), c)
        y = hw * math.copysign(abs(s) ** (2 / e), s)
        pts.append(Vector((x, y, z)))
    return pts


def _catmull(points, sub=4):
    P = [Vector(p) for p in points]
    if len(P) < 3:
        return P
    P = [P[0] + (P[0] - P[1])] + P + [P[-1] + (P[-1] - P[-2])]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(sub):
            t = k / sub
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2])
    return out


def _limb(part, mat, M, joints, radii, n=7, sub=4, flat=1.0):
    """Tapered tube through joints (local coords); radii given per joint."""
    path = _catmull(joints, sub)
    # radius per path point by interpolating joint radii along arc length
    seg = [0.0]
    for a, b in zip(path, path[1:]):
        seg.append(seg[-1] + (b - a).length)
    jl = [0.0]
    jp = [Vector(j) for j in joints]
    for a, b in zip(jp, jp[1:]):
        jl.append(jl[-1] + (b - a).length)
    total = seg[-1]

    def r_at(t):
        L = t * total * jl[-1] / max(total, 1e-9)
        for i in range(len(jl) - 1):
            if jl[i] <= L <= jl[i + 1]:
                u = (L - jl[i]) / max(jl[i + 1] - jl[i], 1e-9)
                u = u * u * (3 - 2 * u)
                return radii[i] + (radii[i + 1] - radii[i]) * u
        return radii[-1]
    prof = [(math.cos(2 * math.pi * k / n), flat * math.sin(2 * math.pi * k / n)) for k in range(n)]
    wpath = [M @ p for p in path]
    lengths = [s / max(total, 1e-9) for s in seg]
    idx = {id(p): i for i, p in enumerate(wpath)}
    part.sweep(mat, prof, wpath, cap=True, scale_fn=None)
    # apply taper: scale each ring about its path point (sweep made rings in order)
    bm = part.bm
    bm.verts.ensure_lookup_table()
    count = len(wpath) * n
    nv = len(bm.verts)
    verts = [bm.verts[i] for i in range(nv - count, nv)]
    for i, p in enumerate(wpath):
        r = r_at(lengths[i])
        for k in range(n):
            v = verts[i * n + k]
            v.co = p + (v.co - p) * r


def _blob(part, mat, M, center, scale, segs=10, rings=7, rot=None):
    bm = part.bm
    mi = part.mi(mat)
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    R = rot or Matrix.Identity(3)
    for v in res['verts']:
        p = R @ Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
        v.co = M @ (Vector(center) + p)
    for f in {f for v in res['verts'] for f in v.link_faces}:
        f.material_index = mi
    return res['verts']


def _loft_local(part, mat_fn, M, rings, cap0=True, cap1=True, cap_mat=None):
    loops = [[M @ p for p in r] for r in rings]
    Minv = M.inverted()

    def fn(c, i, j):
        return mat_fn(Minv @ c, i, j) if callable(mat_fn) else mat_fn
    return part.loft(fn, loops, closed=True, cap0=cap0, cap1=cap1, cap_mat=cap_mat)


def _frame(d, up_hint=Vector((0, 0, 1))):
    d = d.normalized()
    side = d.cross(up_hint)
    if side.length < 1e-6:
        side = d.cross(Vector((0, 1, 0)))
    side.normalize()
    up = side.cross(d).normalized()
    return d, side, up


def _hand(part, mat, M, wrist, direction, kind='open', side_sign=1, up_hint=Vector((0, 0, 1))):
    w = Vector(wrist)
    d, sd, up = _frame(Vector(direction), up_hint)
    if kind == 'open':
        rings = []
        for (t, hw, ht) in ((0.0, 0.030, 0.020), (0.05, 0.040, 0.019), (0.095, 0.044, 0.016),
                            (0.15, 0.040, 0.011), (0.175, 0.022, 0.008)):
            c = w + d * t
            ring = []
            for k in range(8):
                a = 2 * math.pi * k / 8
                ring.append(c + sd * (hw * math.cos(a)) + up * (ht * math.sin(a)))
            rings.append(ring)
        part.loft(mat, [[M @ p for p in r] for r in rings], closed=True)
        thumb = [w + d * 0.03 + sd * (side_sign * 0.03), w + d * 0.07 + sd * (side_sign * 0.052) - up * 0.01,
                 w + d * 0.10 + sd * (side_sign * 0.05) - up * 0.012]
        _limb(part, mat, M, thumb, [0.014, 0.012, 0.009], n=6, sub=2)
    else:
        c = w + d * 0.055
        R = Matrix((d, sd, up)).transposed()
        _blob(part, mat, M, c, (0.055, 0.043, 0.038), segs=10, rings=7, rot=R)
        _blob(part, mat, M, c + sd * (side_sign * 0.035) - up * 0.01 + d * 0.01, (0.03, 0.016, 0.016), segs=6, rings=4, rot=R)


def _shoe(part, mat, M, ankle, yaw=0.0, length=0.26):
    a = Vector(ankle)
    fwd = Vector((math.cos(yaw), math.sin(yaw), 0))
    sd = Vector((-math.sin(yaw), math.cos(yaw), 0))
    rings = []
    spec = ((-0.07, 0.036, 0.0, 0.075), (-0.04, 0.043, 0.0, 0.09), (0.03, 0.047, 0.0, 0.075),
            (0.10, 0.048, 0.0, 0.055), (0.16, 0.042, 0.0, 0.045), (0.19, 0.028, 0.0, 0.032))
    for (t, hw, z0, h) in spec:
        c = Vector((a.x, a.y, 0.0)) + fwd * (t * length / 0.26)
        ring = []
        for k in range(8):
            ang = 2 * math.pi * k / 8
            cy, cz = math.cos(ang), math.sin(ang)
            ring.append(c + sd * (hw * cy) + Vector((0, 0, z0 + h * 0.5 + h * 0.5 * cz)))
        rings.append(ring)
    part.loft(mat, [[M @ p for p in r] for r in rings], closed=True)


def _head(part, M, center, skin, hair, style, rnd, turn=0.0, tilt=0.0):
    """Head around local `center` (cranium centre). Faces +x, optionally turned (yaw)."""
    R = Matrix.Rotation(turn, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'Y')
    C = Vector(center)
    bm = part.bm
    mi = part.mi(skin)
    res = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=1.0)
    for v in res['verts']:
        x, y, z = v.co
        sx, sy, sz = 0.096, 0.077, 0.115
        if z < 0:                     # jaw narrows toward the chin
            k = -z
            y *= 1.0 - 0.26 * k * k
            x = x * (1.0 - 0.12 * k) + 0.06 * k * k * max(0.0, x)
        if x > 0.55:                  # flatter face plane
            x = 0.55 + (x - 0.55) * 0.55
        if x < 0:
            x *= 1.08
        p = Vector((x * sx, y * sy, z * sz))
        v.co = M @ (C + R @ p)
    for f in {f for v in res['verts'] for f in v.link_faces}:
        f.material_index = mi
    # nose
    nose = [Vector(p) for p in ((0.083, 0.0, 0.022), (0.106, 0.0, -0.022), (0.086, 0.016, -0.034),
                                (0.086, -0.016, -0.034), (0.074, 0.0, -0.02))]
    vs = [bm.verts.new(M @ (C + R @ p)) for p in nose]
    for tri in ((0, 2, 1), (0, 1, 3), (2, 3, 1), (0, 4, 2), (0, 3, 4), (4, 3, 2)):
        try:
            f = bm.faces.new([vs[i] for i in tri])
            f.material_index = mi
        except ValueError:
            pass
    # face: brows, eyes (sclera + iris), mouth; sized to read through tram glass
    cc.mat('CC_P_Eye_White', color='#ece6dc', rough=0.3, emit='#fff1e0', strength=0.12)
    cc.mat('CC_P_Iris', color='#22170f', rough=0.2)
    cc.mat('CC_P_Lips', color='#93524a', rough=0.5, emit='#ffcfa0', strength=0.06)
    for s in (1, -1):
        _blob(part, hair, M, C + R @ Vector((0.0715, s * 0.031, 0.031)), (0.006, 0.019, 0.0045), segs=6, rings=4, rot=R)
        _blob(part, 'CC_P_Eye_White', M, C + R @ Vector((0.0675, s * 0.0305, 0.0115)), (0.0065, 0.0125, 0.0072), segs=8, rings=5, rot=R)
        _blob(part, 'CC_P_Iris', M, C + R @ Vector((0.0728, s * 0.0300, 0.0112)), (0.0022, 0.0062, 0.0062), segs=8, rings=5, rot=R)
    _blob(part, 'CC_P_Lips', M, C + R @ Vector((0.0705, 0.0, -0.047)), (0.0055, 0.0195, 0.0048), segs=8, rings=5, rot=R)
    # ears
    for s in (1, -1):
        _blob(part, skin, M, C + R @ Vector((-0.006, s * 0.077, -0.004)), (0.022, 0.011, 0.033), segs=6, rings=4, rot=R)
    # hair
    hm = part.mi(hair)

    def keep(x, y, z):
        if style == 'bob':
            return not (x > 0.25 and z < 0.35) and z > -0.55
        if style == 'long':
            return not (x > 0.2 and z < 0.32) and z > -0.6
        front = 0.30 if style != 'buzz' else 0.42
        return z > front - 0.75 * max(0.0, -x) - 0.15 * (1 - abs(x))

    res = bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=14, radius=1.0)
    dead = []
    for v in res['verts']:
        x, y, z = v.co
        v.co = M @ (C + R @ Vector((x * 0.104 * (1.06 if x < 0 else 1.0), y * 0.085, z * 0.122 + 0.006)))
    for f in {f for v in res['verts'] for f in v.link_faces}:
        lc = sum((Vector(vv.co) for vv in f.verts), Vector()) / len(f.verts)
        loc = R.inverted() @ (M.inverted() @ lc - C)
        nx, ny, nz = loc.x / 0.104, loc.y / 0.085, loc.z / 0.122
        if keep(nx, ny, nz):
            f.material_index = hm
        else:
            dead.append(f)
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    if style == 'bun':
        _blob(part, hair, M, C + R @ Vector((-0.10, 0.0, 0.06)), (0.045, 0.045, 0.042), segs=8, rings=6)
    if style in ('short', 'buzz'):
        _blob(part, hair, M, C + R @ Vector((0.045, 0.012, 0.098)), (0.058, 0.07, 0.03), segs=10, rings=6,
              rot=R @ Matrix.Rotation(-0.35, 3, 'Y'))
    if style in ('bob', 'long'):
        _blob(part, hair, M, C + R @ Vector((0.062, 0.0, 0.078)), (0.032, 0.08, 0.03), segs=10, rings=6,
              rot=R @ Matrix.Rotation(-0.5, 3, 'Y'))
    if style == 'long':
        # hair falling down the back to the shoulders
        rings = []
        for (z, hw, d) in ((-0.02, 0.085, 0.095), (-0.10, 0.09, 0.085), (-0.18, 0.095, 0.07), (-0.24, 0.10, 0.05)):
            ring = []
            for k in range(9):
                a = math.pi * (0.5 + k / 8)          # back half only
                ring.append(M @ (C + R @ Vector((d * math.cos(a) - 0.01, hw * math.sin(a), z))))
            rings.append(ring)
        part.loft(hair, rings, closed=False, cap0=False, cap1=False)


# ----------------------------------------------------------------- figure

STAND = dict(
    hips=0.86, knee=0.475, ankle=0.08, crotch=0.80,
    torso=[(0.80, 0.150, 0.075, 0.095), (0.89, 0.168, 0.088, 0.112), (1.01, 0.140, 0.082, 0.085),
           (1.14, 0.155, 0.098, 0.088), (1.25, 0.172, 0.112, 0.094), (1.33, 0.186, 0.102, 0.094),
           (1.39, 0.196, 0.078, 0.083), (1.43, 0.13, 0.062, 0.07), (1.455, 0.068, 0.058, 0.058),
           (1.49, 0.061, 0.056, 0.054), (1.515, 0.058, 0.054, 0.05)],
    shoulder=1.375, head=1.648)


def person(part, x, y, yaw, pose='stand', rnd=None, h=1.0, female=None, grip=None, turn=0.0, phone=False, z=0.0):
    """Add one figure to `part`. grip: local point the right hand grips (for pole/rail poses)."""
    rnd = rnd or random.Random()
    female = rnd.random() < 0.5 if female is None else female
    skin = material('Skin', rnd.choice(SKINS))
    hair = material('Hair', rnd.choice(HAIRS))
    jacket = material('Cloth', rnd.choice(JACKETS))
    shirt = material('Cloth', rnd.choice(SHIRTS))
    trousers = material('Cloth', rnd.choice(TROUSERS))
    shoes = material('Cloth', rnd.choice(SHOES))
    style = rnd.choice(['bob', 'long', 'bun', 'short']) if female else rnd.choice(['short', 'short', 'buzz', 'bun'])
    wide = 0.93 if female else 1.0
    M = cc.trs((x, y, z), (0, 0, yaw), (h, h, h))
    seated = pose.startswith('sit')
    dz = -0.31 if seated else 0.0
    lean = -0.07 if seated else 0.0

    def tz(z):
        return z + dz

    def tx(z):
        return lean * max(0.0, (z + dz) - (0.50 if seated else 0.8)) / 0.9

    # ---- torso (shirt) and jacket layer
    rings = []
    for (z, hw, xf, xb) in STAND['torso']:
        hw2 = hw * (wide if z > 1.1 else (1.02 if female else 1.0))
        rings.append(_ring(hw2, xf, xb, tz(z), x0=tx(z)))
    _loft_local(part, lambda c, i, j: skin if c.z - dz > 1.448 else shirt, M, rings, cap_mat=skin)
    jrings = []
    for (z, hw, xf, xb) in STAND['torso'][:8]:
        if z < (0.84 if not seated else 0.92):
            continue
        hw2 = hw * (wide if z > 1.1 else 1.0)
        jrings.append(_ring(hw2 * 1.08 + 0.012, xf * 1.1 + 0.012, xb * 1.08 + 0.012, tz(z), x0=tx(z)))
    if not seated:
        jrings.insert(0, _ring(0.178 * 1.08 + 0.014, 0.095 * 1.1 + 0.014, 0.118 * 1.08 + 0.014, tz(0.78), x0=tx(0.78)))
    # collar flare
    jrings.append(_ring(0.105, 0.072, 0.082, tz(1.47), x0=tx(1.47)))
    zs = [r[0].z for r in jrings]

    _loft_local(part, jacket, M, jrings, cap0=False, cap1=False)
    # V placket: shirt showing between the lapels, following the jacket front
    tor = STAND['torso']

    def jfront(z, y):
        for (za, hwa, xfa, xba), (zb, hwb, xfb, xbb) in zip(tor, tor[1:]):
            if za <= z <= zb:
                u = (z - za) / (zb - za)
                hw = (hwa + (hwb - hwa) * u) * (wide if z > 1.1 else 1.0) * 1.08 + 0.012
                xf = (xfa + (xfb - xfa) * u) * 1.1 + 0.012
                q = min(0.999, abs(y) / hw) ** 2.3
                return xf * (1 - q) ** (1 / 2.3)
        return 0.08
    rows = [(1.425, 0.070), (1.37, 0.050), (1.31, 0.030), (1.25, 0.012), (1.21, 0.002)]
    strip = []
    for (z, w) in rows:
        strip.append([M @ Vector((tx(z) + jfront(z, yy) + 0.004, yy, tz(z))) for yy in (w, w * 0.33, -w * 0.33, -w)])
    part.loft(shirt, strip, closed=False, cap0=False, cap1=False)
    if not female and rnd.random() < 0.4:
        tie = material('Cloth', rnd.choice(['#2a3550', '#5a1f24', '#1d1d1f', '#2f4a3a']))
        trows = [(1.405, 0.012), (1.33, 0.016), (1.24, 0.02), (1.19, 0.004)]
        tstrip = [[M @ Vector((tx(z) + jfront(z, yy) + 0.007, yy, tz(z))) for yy in (w, 0.0, -w)] for (z, w) in trows]
        part.loft(tie, tstrip, closed=False, cap0=False, cap1=False)

    # ---- legs
    for s in (1, -1):
        hip = Vector((tx(0.86) * 0.5, s * 0.088 * wide, tz(0.86)))
        if seated:
            knee = Vector((0.44, s * 0.10, 0.55))
            ankle = Vector((0.47 + rnd.uniform(-0.03, 0.04), s * 0.11, 0.085))
            joints = [hip, hip + Vector((0.2, 0.004 * s, 0.0)), knee, (knee + ankle) / 2 + Vector((0.012, 0, 0)), ankle]
            radii = [0.085, 0.078, 0.062, 0.058, 0.042]
        else:
            stance = rnd.uniform(0.0, 0.03)
            knee = Vector((0.025, s * (0.094 + stance), 0.475))
            ankle = Vector((-0.01, s * (0.098 + stance * 1.6), 0.085))
            joints = [hip, (hip + knee) / 2 + Vector((0.012, 0, 0)), knee, (knee + ankle) / 2 + Vector((-0.012, 0, 0)), ankle]
            radii = [0.088, 0.074, 0.058, 0.060, 0.040]
        _limb(part, trousers, M, joints, radii, n=9, sub=3)
        _shoe(part, shoes, M, ankle, yaw=s * 0.08)

    # ---- arms
    sh_z = STAND['shoulder']
    for s in (1, -1):
        sh = Vector((tx(sh_z) - 0.005, s * 0.178 * wide, tz(sh_z)))
        right = s < 0
        if pose == 'stand_rail' and right and grip is not None:
            g = Vector(grip)
            elbow = sh + (g - sh) * 0.5 + Vector((0.02, s * 0.06, -0.02))
            wrist = g - Vector((0, 0, 0.06))
            hand_dir, kind = Vector((0, 0, 1)), 'fist'
        elif pose == 'stand_pole' and right and grip is not None:
            g = Vector(grip)
            elbow = sh + Vector((0.06, s * 0.05, -0.24))
            wrist = g + Vector((-0.06, 0, -0.01))
            hand_dir, kind = Vector((1, 0, 0.1)), 'fist'
        elif phone and (right or seated):
            elbow = sh + Vector((0.02, s * 0.03, -0.27))
            wrist = Vector((sh.x + 0.24, s * 0.06, sh.z - 0.20))
            hand_dir, kind = Vector((0.6, -s * 0.5, 0.4)), 'open'
        elif seated:
            elbow = sh + Vector((0.03, s * 0.035, -0.26))
            wrist = Vector((0.24, s * 0.13, 0.62))
            hand_dir, kind = Vector((1, 0, -0.35)), 'open'
        else:
            elbow = sh + Vector((-0.02, s * 0.035, -0.28))
            wrist = elbow + Vector((0.05, -s * 0.01, -0.245))
            hand_dir, kind = Vector((0.15, -s * 0.05, -1)), 'open'
        _limb(part, jacket, M, [sh, (sh + elbow) / 2, elbow, (elbow + wrist) / 2, wrist],
              [0.052, 0.048, 0.043, 0.039, 0.035], n=9, sub=2)
        _hand(part, skin, M, wrist, hand_dir, kind=kind, side_sign=s)
    if phone:
        pz = tz(sh_z) - 0.17
        part.box('CC_Steel_Dark', (0.012, 0.075, 0.15), M @ Vector((tx(sh_z) + 0.30, 0, pz)),
                 rot=(0, -0.5, yaw))
        part.box('CC_ACCENT_Jade', (0.004, 0.066, 0.135), M @ Vector((tx(sh_z) + 0.293, 0, pz)),
                 rot=(0, -0.5, yaw))

    # ---- head
    head_c = Vector((tx(1.625) + 0.012, 0.0, tz(1.625) - (0.02 if phone else 0.0)))
    _head(part, M, head_c, skin, hair, style, rnd, turn=turn, tilt=(0.28 if phone else rnd.uniform(-0.05, 0.08)))
