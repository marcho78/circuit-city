"""OMARCHY CENTRAL station shelter for Circuit City (Claude hero asset).

Concept: a decapped QFP microchip as transit architecture. A long, low, black
epoxy aerofoil canopy (thick rounded nose at the back, knife-edge upturned
fascia over the track) floats on a colonnade of polished titanium gull-wing
pin legs that stand in solder fillets on gold land pads. The underside is the
opened package: lead-finger ribs converge on a glowing jade die, gold bond
wires arc down, a copper heat-spreader band and warm downlights.

Run (from the project root):
  ~/.local/bin/blender -b --factory-startup --python art/claude/station.py -- \
      [--export] [--views main,hero,under,far,detail] [--samples 64] [--norender]

Blender axes: X east, Y north (toward the track), Z up. Local origin is the
front-centre edge of the footprint at platform floor level. The footprint is
X -17..17, Y 0..-9. Track centre at Y=+2.35.
"""
import sys, os, math

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'lib'))
import cc
import bpy, bmesh
from mathutils import Vector, Matrix
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    if name in argv:
        i = argv.index(name)
        if i + 1 < len(argv) and not argv[i + 1].startswith('--'):
            return argv[i + 1]
        return True
    return default


EXPORT = '--export' in argv
NORENDER = '--norender' in argv
VIEWS = str(arg('--views', 'main,hero,under,far,detail')).split(',')
SAMPLES = int(arg('--samples', 64))
OUT_GLB = os.path.join(HERE, 'out', 'station.glb')
BLEND = os.path.join(HERE, 'station.blend')
PREV = os.path.join(HERE, 'previews')

PI = math.pi
V = Vector


def log(*a):
    print('STN', *a, flush=True)


# ============================================================== materials
def materials():
    cc.mat('CC_Epoxy_Gloss', color='#0b0c0e', metal=0.0, rough=0.30, coat=0.9, coat_rough=0.06, spec=0.5)
    cc.mat('CC_Epoxy_Black')
    cc.mat('CC_Epoxy_Under', color='#121316', metal=0.0, rough=0.55, spec=0.4)
    cc.mat('CC_Solder', color='#c4c7ca', metal=1.0, rough=0.2)
    cc.mat('CC_Print_Dark')
    cc.mat('CC_Light_Down', color='#fff4e4', emit='#ffe0b5', strength=22.0)
    cc.mat('CC_Light_Line', color='#ffe7c4', emit='#ffc98a', strength=2.6)
    cc.mat('CC_Laser_Mark', color='#6c7178', metal=0.0, rough=0.7)
    for n in ('CC_Titanium', 'CC_Titanium_Polished', 'CC_Gold', 'CC_Copper', 'CC_Steel_Dark',
              'CC_Glass_Black', 'CC_Letters_Ice', 'CC_ACCENT_Jade', 'CC_AMBER_Glow', 'CC_Rubber',
              'CC_Seat', 'CC_Print_White', 'CC_Signal_Red', 'CC_Paint_Graphite'):
        cc.mat(n)


# ============================================================== roof form
L = 15.0        # roof half-length (tip)
XR = 11.2       # start of the superelliptic tip rounding
TIP_P = 2.7     # superellipse exponent of the tip rounding
YC = -3.0       # plan centre line at the tips
U_UP = 0.22     # fascia upturn
NS = 26         # points per surface in a section
ASYM = 0.2
PT0, PT1 = 0.20, 0.06   # lead-frame plate thickness at the nose / front lip
LIP = 0.27              # plate projection beyond the body front (<= 0.3 over the track)
NOSE_M = 0.36           # plate projection beyond the body nose
LP = L + 0.34            # plate half-length (skirt wraps the tips)
TE_U, TE_L = 0.10, 0.15  # upper body / belly front face heights


def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def notch(x):
    r = 2.4
    return 0.7 * (1 - (x / r) ** 2) ** 0.9 if abs(x) < r else 0.0


def plan(x):
    """Body front edge y, body back (nose) y and tip rounding factor g at x."""
    a = (x / L) ** 2
    yf0 = -0.02 - 0.30 * a
    yb0 = -6.0 + 0.5 * a + notch(x)
    ax = abs(x)
    if ax <= XR:
        g = 1.0
    else:
        u = min(1.0, (ax - XR) / (L - XR))
        g = max(0.0, 1 - u ** TIP_P) ** (1 / TIP_P)
    return YC + (yf0 - YC) * g, YC + (yb0 - YC) * g, g


def heights(x):
    a = (x / L) ** 2
    sw = 0.85 * a ** 1.3                      # upswept wing tips
    return 7.22 + sw, 7.30 + sw, 1.12 * (1 - 0.25 * a)   # front, nose (parting line), thickness


def naca(s):
    s2 = max(0.0, s) ** 0.8
    return 5 * (0.2969 * math.sqrt(s2) - 0.1260 * s2 - 0.3516 * s2 ** 2 + 0.2843 * s2 ** 3 - 0.1036 * s2 ** 4)


def sec_params(x):
    yf, yb, g = plan(x)
    zf, zn, T = heights(x)
    zm = 0.5 * (zf + zn)
    k = g ** 0.55
    return dict(yf=yf, yb=yb, g=g, zf=zm + (zf - zm) * g, zn=zm + (zn - zm) * g, zm=zm,
                T=T * k, k=k, up=U_UP * g)


def zc(P, s):
    """Parting line (lead-frame plane) height; s may extend beyond [0, 1] for the plate."""
    sc = min(1.0, max(0.0, s))
    z = P['zn'] + (P['zf'] - P['zn']) * s + P['up'] * smooth(0.55, 1.0, sc) ** 2
    if s > 1.0:   # continue the upturn slope over the lip
        z += P['up'] * 2.4 * (s - 1.0)
    return z


def ph(P, s):
    return 0.5 * (PT0 + (PT1 - PT0) * min(1.0, max(0.0, s))) * P['k']


def ys(P, s):
    return P['yb'] + (P['yf'] - P['yb']) * s


def z_upper(P, s):
    return zc(P, s) + ph(P, s) + P['T'] * naca(s) * (1 + ASYM) + TE_U * P['k'] * s


def z_lower(P, s):
    return zc(P, s) - ph(P, s) - P['T'] * naca(s) * (1 - ASYM) - TE_L * P['k'] * s


def s_of(P, y):
    return min(1.0, max(0.0, (y - P['yb']) / max(1e-6, P['yf'] - P['yb'])))


def under_z(x, y):
    P = sec_params(x)
    return z_lower(P, s_of(P, y))


# ---- decap cavity in the roof top: a terraced slot exposing die, bond wires and lead fingers
SLOT_Y = -3.05
SLOT_X = 9.4
SLOT_HW = 1.12
STEPS = [(0.0, 0.09), (0.24, 0.19), (0.52, 0.3)]     # (distance in from the slot edge, depth)
EPS = 0.006


def lens(u, p=0.18):
    """Half-width factor with rounded ends for a slot shape (u in 0..1)."""
    if u <= 0 or u >= 1:
        return 0.0
    e = min(u, 1 - u) / p
    return math.sqrt(max(0.0, 1 - (1 - min(1.0, e)) ** 2)) if e < 1 else 1.0


def slot_k(x):
    return lens((x + SLOT_X) / (2 * SLOT_X), 0.1)


def slot_hw(x):
    return max(0.06, SLOT_HW * slot_k(x))


def cavity(x, y):
    k = slot_k(x)
    if k <= 0:
        return 0.0
    d = slot_hw(x) - abs(y - SLOT_Y)
    dep = 0.0
    for thr, dp in STEPS:
        if d >= thr * k:
            dep = dp * k
    return dep


def top_z_base(x, y):
    P = sec_params(x)
    return z_upper(P, s_of(P, y))


def top_z(x, y):
    return top_z_base(x, y) - cavity(x, y)


S_SAMPLES = [0.5 - 0.5 * math.cos(PI * (k / (NS - 1)) ** 0.85) for k in range(NS)]


def top_samples(x, P):
    """s values for the upper body's top curve: base samples + cavity wall/floor samples."""
    hw = slot_hw(x)
    k = slot_k(x)
    ys_ = []
    for thr, dp in STEPS:
        for sg in (-1, 1):
            yw = SLOT_Y + sg * (hw - thr * max(k, 0.05))
            ys_ += [yw - sg * EPS * 0.5, yw + sg * EPS * 0.5]
    inner = hw - STEPS[-1][0] * max(k, 0.05)
    ys_ += [SLOT_Y - inner * 0.5, SLOT_Y, SLOT_Y + inner * 0.5]
    c = max(1e-6, P['yf'] - P['yb'])
    extra = [min(0.999, max(0.001, (y - P['yb']) / c)) for y in ys_]
    return sorted(S_SAMPLES + extra, reverse=True)


def sec_upper(x):
    P = sec_params(x)
    pts = []
    for s in top_samples(x, P):
        y = ys(P, s)
        pts.append(V((x, y, z_upper(P, s) - cavity(x, y))))                       # top, front->nose
    pts += [V((x, ys(P, s), zc(P, s) + ph(P, s))) for s in S_SAMPLES[1:-1]]       # seat on plate
    return pts


def sec_lower(x):
    P = sec_params(x)
    pts = [V((x, ys(P, s), zc(P, s) - ph(P, s))) for s in reversed(S_SAMPLES[1:-1])]  # seat, front->nose
    pts += [V((x, ys(P, s), z_lower(P, s))) for s in S_SAMPLES]                         # underside nose->front
    return pts


PLATE_S = None


def plate_params(x):
    """Body params sampled at the X-compressed station so the plate tip lands at LP."""
    return sec_params(x * L / LP)


def plate_s0(P):
    c = max(1e-4, P['yf'] - P['yb'])
    return -(NOSE_M * P['g'] + 0.06) / c


def plate_back(x):
    """(y, z) of the plate's back edge at plate coordinate x."""
    P = plate_params(x)
    s0 = plate_s0(P)
    return ys(P, s0), zc(P, s0)


def sec_plate(x):
    P = plate_params(x)
    c = max(1e-4, P['yf'] - P['yb'])
    s0 = plate_s0(P)
    s1 = 1.0 + LIP * P['g'] / c
    ss = [s0 + (s1 - s0) * (0.5 - 0.5 * math.cos(PI * k / 17)) for k in range(18)]
    top = [V((x, ys(P, s), zc(P, s) + ph(P, s))) for s in reversed(ss)]
    bot = [V((x, ys(P, s), zc(P, s) - ph(P, s))) for s in ss]
    tipf = V((x, ys(P, s1) + 0.02 * P['g'], zc(P, s1)))
    nose = V((x, ys(P, s0) - ph(P, 0) * 0.8, zc(P, s0)))
    return [tipf] + top + [nose] + bot


def upper_mat(i, j, c=None):
    if c is None:
        return 'CC_Epoxy_Gloss'
    dep = cavity(c.x, c.y)
    if dep <= 1e-4:
        return 'CC_Epoxy_Gloss'
    k = max(slot_k(c.x), 1e-3)
    if dep < STEPS[1][1] * k - 1e-4:
        return 'CC_Epoxy_Black'
    if dep < STEPS[2][1] * k - 1e-4:
        return 'CC_Titanium_Polished'
    return 'CC_Copper'


def lower_mat(i, j, c=None):
    n_seat = NS - 2
    if j < n_seat:
        return 'CC_Epoxy_Under'
    if j == n_seat + NS - 1:      # closing face at the front = belly front face
        return 'CC_AMBER_Glow'
    return 'CC_Epoxy_Under'


def grid(part, rings, matfn, closed=True, tip0=None, tip1=None):
    bm = part.bm
    VV = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    faces = []
    for i in range(len(VV) - 1):
        a, b = VV[i], VV[i + 1]
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            f = bm.faces.new((a[j], a[k], b[k], b[j]))
            ctr = (a[j].co + a[k].co + b[k].co + b[j].co) * 0.25
            try:
                f.material_index = part.mi(matfn(i, j, ctr))
            except TypeError:
                f.material_index = part.mi(matfn(i, j))
            faces.append(f)
    for tip, ring, idx in ((tip0, VV[0], 0), (tip1, VV[-1], len(VV) - 1)):
        if tip is None:
            continue
        tv = bm.verts.new(V(tip))
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            f = bm.faces.new((ring[j], ring[k], tv))
            f.material_index = part.mi(matfn(idx, j))
            faces.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    return faces, VV


def roof_xs():
    mid = list(np.linspace(-XR, XR, 61))
    tip = [XR + (L - XR) * math.sin(0.5 * PI * k / 22) ** 0.8 for k in range(1, 22)]
    return [-t for t in reversed(tip)] + mid + tip


def build_roof(part_body, part_plate):
    xs = roof_xs()
    zt = sec_params(L)['zm']
    grid(part_body, [sec_upper(x) for x in xs], upper_mat, tip0=(-L, YC, zt + 0.02), tip1=(L, YC, zt + 0.02))
    grid(part_body, [sec_lower(x) for x in xs], lower_mat, tip0=(-L, YC, zt - 0.02), tip1=(L, YC, zt - 0.02))
    xps = [x * LP / L for x in xs]
    grid(part_plate, [sec_plate(x) for x in xps], lambda i, j: 'CC_Titanium_Polished',
         tip0=(-LP, YC, zt), tip1=(LP, YC, zt))



# ============================================================== roof top (chip marking)
def conform_sheet(part, m, x0, x1, y0, y1, nx, ny, off, fn=top_z, shape=None):
    """Thin single-sided sheet following the roof top over a plan rectangle.
    shape(u, v) -> half-width scale for lens shapes (u along x in 0..1)."""
    bm = part.bm
    rows = []
    for i in range(nx + 1):
        u = i / nx
        x = x0 + (x1 - x0) * u
        k = shape(u) if shape else 1.0
        yc_, hw = 0.5 * (y0 + y1), 0.5 * (y1 - y0) * k
        row = []
        for j in range(ny + 1):
            y = yc_ - hw + 2 * hw * j / ny
            row.append(bm.verts.new(V((x, y, fn(x, y) + off))))
        rows.append(row)
    mi = part.mi(m)
    faces = []
    for i in range(nx):
        for j in range(ny):
            f = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
            f.material_index = mi
            faces.append(f)
    return faces


def conform_text(part, m, body, fontkey, size, x, y, off=0.01, spacing=1.0, align='CENTER'):
    t = cc.Part('tmp_txt')
    t.text(m, body, fontkey, size, cc.trs((x, y, 0)), spacing=spacing, align=align)
    for v in t.bm.verts:
        v.co.z = top_z(v.co.x, v.co.y) + off
    me = bpy.data.meshes.new('tmp_txt')
    t.bm.to_mesh(me)
    t.bm.free()
    mi = part.mi(m)
    for p in me.polygons:
        p.material_index = mi
    part.bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def build_roof_top(pm, pg):
    fl = STEPS[-1][1]
    floor = lambda x, y: top_z_base(x, y) - fl * slot_k(x)
    ledge = lambda x, y: top_z_base(x, y) - STEPS[1][1] * slot_k(x)
    # die (black glass) with the glowing core and gold bond pads, on the copper paddle floor
    conform_sheet(pm, 'CC_Glass_Black', -8.6, 8.6, SLOT_Y - 0.3, SLOT_Y + 0.3, 56, 2, 0.02, fn=floor,
                  shape=lambda u: lens(u, 0.03))
    conform_sheet(pg, 'CC_ACCENT_Jade', -8.1, 8.1, SLOT_Y - 0.075, SLOT_Y + 0.075, 50, 1, 0.032, fn=floor,
                  shape=lambda u: lens(u, 0.02))
    for k in range(-36, 37):
        x = k * 0.22
        if abs(x) > 8.2:
            continue
        for sg in (-1, 1):
            yd = SLOT_Y + sg * 0.22
            zd = floor(x, yd) + 0.03
            pg.box('CC_Gold', (0.07, 0.07, 0.012), (x, yd, zd))
            # bond wire up and over to the finger ledge
            hw = slot_hw(x)
            kk = slot_k(x)
            yl = SLOT_Y + sg * (hw - (STEPS[1][0] + 0.12) * kk)
            if abs(yl - SLOT_Y) < 0.3:
                continue
            zl = ledge(x * 1.02, yl) + 0.012
            p0, p3 = V((x, yd, zd)), V((x * 1.02, yl, zl))
            p1 = p0 + V((0, sg * 0.02, 0.16))
            p2 = V((x * 1.015, yd + sg * 0.6 * (yl - yd) / abs(yl - yd) * abs(yl - yd), max(zd, zl) + 0.1))
            if k % 2 == 0:
                pg.tube('CC_Gold', cc.bezier(p0, p1, p2, p3, 7), 0.011, segs=4)
            # lead finger on the ledge
            pm.box('CC_Titanium', (0.09, 0.2, 0.012), (x * 1.02, yl + sg * 0.05, zl - 0.004))
    # laser marking on the front slope, serial on the back slope
    conform_text(pm, 'CC_Laser_Mark', '\ue950', 'omarchy', 3.05, -1.72, -1.08)
    conform_text(pm, 'CC_Laser_Mark', 'CENTRAL', 'barlow700', 1.05, 1.47, -1.08, spacing=1.12)
    for sx, body in ((-1, 'OM-01  QFP-14'), (1, 'AMBER LINE 01  2026')):
        conform_text(pm, 'CC_Laser_Mark', body, 'plex500', 0.34, sx * 7.2, -4.55)
    # pin-1 dot
    conform_sheet(pm, 'CC_Laser_Mark', -12.2, -11.4, -4.35, -3.55, 8, 8, 0.012,
                  shape=lambda u: math.sqrt(max(0.0, 1 - (2 * u - 1) ** 2)))


# ============================================================== outline + legs
def outline_samples(spacing, start_x, count):
    """Points with outward normals along the plate's back outline (right half), by arc length."""
    n = 1200
    pts = []
    for k in range(n + 1):
        x = LP * k / n
        pts.append((x, plate_back(x)[0]))
    cum = [0.0]
    for a, b in zip(pts, pts[1:]):
        cum.append(cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    s0 = next(c for (p, c) in zip(pts, cum) if p[0] >= start_x)
    out = []
    for k in range(count):
        s = s0 + k * spacing
        if s > cum[-1] - 0.95:
            break
        i = max(1, next(i for i, c in enumerate(cum) if c >= s))
        t = (s - cum[i - 1]) / max(1e-9, cum[i] - cum[i - 1])
        x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t
        y = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t
        dx, dy = pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]
        ln = math.hypot(dx, dy)
        out.append((x, y, dy / ln, -dx / ln))
    return out


LEG_TH = 0.22
PAD_T = 0.035


def turtle_path(z_root, Ls=0.1, r1=0.8, alpha=math.radians(6.5), r2=0.46, Lf=0.36, inset=0.9):
    """Gull-wing lead centreline in (h, z): out, down, out. Returns list of (h, z)."""
    z_foot = PAD_T + LEG_TH / 2
    turn = PI / 2 - alpha
    drop_arcs = (r1 + r2) * (1 - math.cos(turn))
    D = (z_root - z_foot - drop_arcs) / math.cos(alpha)
    pts = [(-inset, z_root)]
    st = dict(h=-inset, z=z_root, phi=0.0)

    def straight(length, n):
        for k in range(n):
            st['h'] += length / n * math.cos(st['phi'])
            st['z'] -= length / n * math.sin(st['phi'])
            pts.append((st['h'], st['z']))

    def arc(r, dphi, n):
        for k in range(n):
            pm = st['phi'] + dphi / n * 0.5
            step = r * abs(dphi) / n
            st['h'] += step * math.cos(pm)
            st['z'] -= step * math.sin(pm)
            st['phi'] += dphi / n
            pts.append((st['h'], st['z']))

    straight(inset + Ls, 3)
    arc(r1, turn, 12)
    straight(D, 6)
    arc(r2, -turn, 9)
    straight(Lf, 2)
    return pts


def sweep_var(part, m, path, prof_fn, up=(0, 0, 1), cap=True):
    """Sweep a per-station profile [(u, v)...] (same count) along a 3D polyline."""
    bm, mi = part.bm, part.mi(m)
    path = [V(p) for p in path]
    n = len(path)
    T = []
    for i in range(n):
        d = path[min(i + 1, n - 1)] - path[max(i - 1, 0)]
        T.append(d.normalized())
    upv = V(up)
    N = [(upv - T[0] * T[0].dot(upv)).normalized()]
    for i in range(1, n):
        ax = T[i - 1].cross(T[i])
        if ax.length < 1e-9:
            N.append(N[-1].copy())
            continue
        ang = T[i - 1].angle(T[i])
        N.append((Matrix.Rotation(ang, 3, ax.normalized()) @ N[-1]).normalized())
    cum = [0.0]
    for a, b in zip(path, path[1:]):
        cum.append(cum[-1] + (b - a).length)
    rings = []
    for i, p in enumerate(path):
        B = T[i].cross(N[i]).normalized()
        prof = prof_fn(cum[i] / cum[-1], cum[i])
        rings.append([bm.verts.new(p + N[i] * u + B * v) for (u, v) in prof])
    faces = []
    k = len(rings[0])
    for i in range(n - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(k):
            faces.append(bm.faces.new((a[j], a[(j + 1) % k], b[(j + 1) % k], b[j])))
    if cap:
        faces.append(bm.faces.new(list(reversed(rings[0]))))
        faces.append(bm.faces.new(rings[-1]))
    for f in faces:
        f.material_index = mi
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    return faces, rings


def rrect_crisp(th, w, r, segs=3, sup=0.012):
    """Rounded rect (u = th, v = w) with support points near the corners on the long (w) sides,
    so smooth shading keeps the wide faces flat and the corner rolls crisp."""
    pts = cc.rrect(th, w, r, segs=segs)
    out = []
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        out.append(a)
        du, dv = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(du, dv)
        if abs(du) > 0.5 * th and ln > 4 * sup:          # a long straight side along u? (not used)
            pass
        if abs(dv) > 3 * sup and abs(du) < 1e-6:           # straight side along v (the wide face)
            for t in (sup / ln, 1 - sup / ln):
                out.append((a[0] + du * t, a[1] + dv * t))
    return out


def leg_profile(w_sh, w_mid, w_ft, th=LEG_TH):
    def fn(t, s):
        if t < 0.55:
            w = w_sh + (w_mid - w_sh) * smooth(0.1, 0.55, t)
        else:
            w = w_mid + (w_ft - w_mid) * smooth(0.62, 0.97, t)
        return rrect_crisp(th, w, min(th, w) * 0.45, segs=3, sup=0.02)
    return fn


LEGS = []   # collision data
FOOT = []   # collision footprints in THREE station-local coords


def fp_rect(x0, x1, y0, y1, what, top=1.0):
    """Record an axis-aligned rectangle given in Blender plan coords (THREE z = -Blender y)."""
    FOOT.append(dict(type='rect', what=what, x0=round(min(x0, x1), 2), x1=round(max(x0, x1), 2),
                     z0=round(-max(y0, y1), 2), z1=round(-min(y0, y1), 2), y1=round(top, 2)))


def fp_circle(x, y, r, what, top=1.0):
    FOOT.append(dict(type='circle', what=what, x=round(x, 2), z=round(-y, 2), r=round(r, 2), y1=round(top, 2)))


def fp_xspan(f):
    return (f['x0'], f['x1']) if f['type'] == 'rect' else (f['x'] - f['r'], f['x'] + f['r'])
LEG_INLAY = None
PIN_NO = None


def build_leg(part_leg, part_foot, x, y, nx, ny, z_root, power=False):
    d = V((nx, ny, 0))
    hz = turtle_path(z_root)
    path = [V((x, y, 0)) + d * h + V((0, 0, z)) for (h, z) in hz]
    k = 1.3 if power else 1.0
    nv0, nf0 = len(part_leg.bm.verts), len(part_foot.bm.verts)
    sweep_var(part_leg, 'CC_Titanium_Polished', path, leg_profile(1.24 * k, 0.92 * k, 1.0 * k))
    # inner-face signal inlay (faces the platform): offset along -d on the descending run
    run = [p - d * (LEG_TH / 2 + 0.004) for p in path[15:22]]
    if LEG_INLAY is not None:
        sweep_var(LEG_INLAY, 'CC_ACCENT_Jade', run, lambda t, s: cc.rrect(0.01, 0.05, 0.0, segs=0)[:4], up=tuple(d))
    h_end = hz[-1][0]
    foot_len = 0.36 + 0.46
    fc_h = h_end - foot_len * 0.5 + 0.06
    fc = V((x, y, 0)) + d * fc_h
    ang = math.atan2(ny, nx)
    wf = 1.0 * k
    pad_l, pad_w = foot_len + 0.3, wf + 0.3
    M = cc.trs((fc.x, fc.y, 0), (0, 0, ang))
    part_foot.prism('CC_Gold', cc.rrect(pad_l, pad_w, 0.1, segs=3), 0.0, PAD_T, matrix=M)
    rings = []
    for q in range(7):
        t = q / 6
        e = t ** 0.55
        lw = pad_l - 0.12 - (pad_l - 0.12 - (foot_len + 0.02)) * e
        ww = pad_w - 0.12 - (pad_w - 0.12 - (wf + 0.02)) * e
        z = PAD_T + (LEG_TH * 0.95) * (t ** 1.6)
        poly = cc.rrect(lw, ww, min(lw, ww) * 0.3, segs=3)
        rings.append([M @ V((px, py, z)) for (px, py) in poly])
    part_foot.loft('CC_Solder', rings, closed=True, cap0=False, cap1=True)
    if PIN_NO is not None:
        tm = M @ cc.trs((pad_l / 2 - 0.13, 0, PAD_T + 0.002), (0, 0, PI / 2))
        part_foot.text('CC_Print_Dark', PIN_NO, 'plex600', 0.11, tm, res=2)
    LEGS.append((x, y, nx, ny, fc.x, fc.y, pad_l * 0.5, pad_w * 0.5, ang))
    part_leg.bm.verts.ensure_lookup_table()
    part_foot.bm.verts.ensure_lookup_table()
    pts = [v.co for v in part_leg.bm.verts[nv0:] if v.co.z < 2.2] + [v.co for v in part_foot.bm.verts[nf0:]]
    fp_rect(min(p.x for p in pts), max(p.x for p in pts), min(p.y for p in pts), max(p.y for p in pts),
            ('power pin ' if power else 'pin ') + (PIN_NO or ''), top=z_root)


def build_legs(part_leg, part_foot):
    samples = outline_samples(1.5, 5.85, 14)
    for i, (x, y, nx, ny) in enumerate(samples):
        z_root = plate_back(x)[1]
        for sx in (1, -1):
            global PIN_NO
            PIN_NO = 'P%02d' % ((7 - i) if sx < 0 else (8 + i))   # 1..14 counter-clockwise from the west tip
            build_leg(part_leg, part_foot, sx * x, y, sx * nx, ny, z_root, power=(i == 0))
    log('legs', len(LEGS))
    ext = []
    for (x, y, nx, ny, fx, fy, hl, hw, ang) in LEGS:
        c, s = math.cos(ang), math.sin(ang)
        for (u, v) in ((hl, hw), (hl, -hw), (-hl, hw), (-hl, -hw)):
            ext.append((fx + c * u - s * v, fy + s * u + c * v))
    log('foot extents X', round(min(e[0] for e in ext), 2), round(max(e[0] for e in ext), 2),
        'Y', round(min(e[1] for e in ext), 2), round(max(e[1] for e in ext), 2))


# ============================================================== underside
DIE_Y = -2.85
DIE_X = 10.0
PADDLE_W, DIE_W = 2.3, 1.45


def strip_along_x(part, m, y, x0, x1, w, th, drop, n=48, segs=2, r=None):
    path = [V((x, y, under_z(x, y) - drop)) for x in np.linspace(x0, x1, n)]
    prof = cc.rrect(th, w, r if r is not None else min(th, w) * 0.45, segs=segs)
    sweep_var(part, m, path, lambda t, s: prof)


def finger_ends():
    """(A, B) plan endpoints of lead fingers: A at the package edge, B near the paddle."""
    out = []
    gap = PADDLE_W / 2 + 0.22
    for side in (-1, 1):             # -1 back, +1 front
        xs = np.arange(-12.15, 12.16, 0.9) if side < 0 else np.arange(-11.25, 11.26, 0.9)
        for x in xs:
            P = sec_params(x)
            sA = 0.11 if side < 0 else 0.93
            A = (x, ys(P, sA))
            bx = max(-DIE_X + 0.2, min(DIE_X - 0.2, x * 0.8))
            B = (bx, DIE_Y + side * gap)
            out.append((A, B, side))
    # tip fans
    for sx in (-1, 1):
        cx = sx * (DIE_X + PADDLE_W / 2 * 0.2)
        for k, th in enumerate(np.linspace(-62, 62, 6)):
            a = math.radians(th)
            ox, oy = math.cos(a), math.sin(a)
            # walk outward from the die end until near the plan outline
            r = 1.55
            while r < 6.5:
                x = cx + sx * ox * r
                y = DIE_Y + oy * r
                P = sec_params(x)
                if y > P['yf'] - 0.55 or y < P['yb'] + 0.6 or abs(x) > L - 0.7:
                    break
                r += 0.05
            A = (cx + sx * ox * (r - 0.1), DIE_Y + oy * (r - 0.1))
            B = (cx + sx * ox * 1.45, DIE_Y + oy * 1.45 * 0.85)
            out.append((A, B, 0))
    return out


def build_underside(part_m, part_g, part_c):
    # copper die paddle (heat spreader) and the die
    strip_along_x(part_c, 'CC_Copper', DIE_Y, -DIE_X - 0.55, DIE_X + 0.55, PADDLE_W, 0.07, 0.04, segs=3)
    strip_along_x(part_m, 'CC_Glass_Black', DIE_Y, -DIE_X, DIE_X, DIE_W, 0.1, 0.12, segs=3)
    strip_along_x(part_g, 'CC_ACCENT_Jade', DIE_Y, -DIE_X + 0.35, DIE_X - 0.35, 0.34, 0.04, 0.19, segs=1)
    for dy in (-0.42, 0.42):
        strip_along_x(part_g, 'CC_ACCENT_Jade', DIE_Y + dy, -DIE_X + 0.5, DIE_X - 0.5, 0.035, 0.02, 0.175, segs=1)
    # copper paddle edge grooves: thin titanium rails
    for dy in (-PADDLE_W / 2 + 0.06, PADDLE_W / 2 - 0.06):
        strip_along_x(part_m, 'CC_Titanium', DIE_Y + dy, -DIE_X - 0.45, DIE_X + 0.45, 0.05, 0.03, 0.09, segs=1)
    # lead fingers + bond wires
    for (A, B, side) in finger_ends():
        n = 12
        path = []
        for q in range(n + 1):
            t = q / n
            x = A[0] + (B[0] - A[0]) * t
            y = A[1] + (B[1] - A[1]) * t
            path.append(V((x, y, under_z(x, y) - 0.075)))
        sweep_var(part_m, 'CC_Titanium_Polished', path,
                  lambda t, s: cc.rrect(0.075, 0.24 - 0.12 * t, 0.03, segs=1))
        line = [p - V((0, 0, 0.04)) for p in path[1:-1]]
        sweep_var(part_g, 'CC_Light_Line', line, lambda t, s: cc.rrect(0.012, 0.035, 0.0, segs=0)[:4])
        # gold bond pad on the finger tip and on the die edge
        bx, by = B
        zf = under_z(bx, by) - 0.12
        part_g.box('CC_Gold', (0.1, 0.1, 0.025), (bx, by, zf))
        if side != 0:
            dx, dy = bx * 0.985, DIE_Y + side * (DIE_W / 2 - 0.1)
        else:
            sx = 1 if bx > 0 else -1
            dx, dy = sx * (DIE_X - 0.12), DIE_Y + (by - DIE_Y) * 0.35
        zd = under_z(dx, dy) - 0.23
        part_g.box('CC_Gold', (0.09, 0.09, 0.02), (dx, dy, zd + 0.005))
        p0, p3 = V((dx, dy, zd)), V((bx, by, zf - 0.015))
        mid = (p0 + p3) / 2
        p1 = p0 + V((0, 0, -0.34))
        p2 = V((mid.x * 0.4 + p3.x * 0.6, mid.y * 0.4 + p3.y * 0.6, min(p0.z, p3.z) - 0.3))
        part_g.tube('CC_Gold', cc.bezier(p0, p1, p2, p3, 8), 0.017, segs=4)
    # recessed downlights between the fingers
    for row_y in (-0.95, -4.75):
        for x in np.arange(-11.25, 11.3, 1.8):
            xx = x + (0.45 if row_y < -2 else 0.0)
            if abs(xx) > 12.2:
                continue
            z = under_z(xx, row_y)
            part_m.cyl('CC_Titanium_Polished', 0.17, 0.05, center=(xx, row_y, z - 0.012), segs=20)
            part_g.cyl('CC_Light_Down', 0.12, 0.02, center=(xx, row_y, z - 0.04), segs=20)


# ============================================================== signage
def text_bounds(body, fontkey, size, spacing=1.0):
    t = cc.Part('tmp')
    t.text('CC_Letters_Ice', body, fontkey, size, Matrix(), spacing=spacing)
    xs = [v.co.x for v in t.bm.verts]
    ys = [v.co.y for v in t.bm.verts]
    t.bm.free()
    return min(xs), max(xs), min(ys), max(ys)


def annulus(r0, r1, n=24):
    """Two half-ring polygons (CCW) that together form an annulus."""
    out = []
    for half in (0, 1):
        a0 = half * PI
        pts = [(r1 * math.cos(a), r1 * math.sin(a)) for a in np.linspace(a0, a0 + PI, n + 1)]
        pts += [(r0 * math.cos(a), r0 * math.sin(a)) for a in np.linspace(a0 + PI, a0, n + 1)]
        out.append(pts)
    return out


def build_nameboard(part_frame, part_glow):
    yc, zb, H, Lb, th = -1.3, 5.46, 1.2, 13.2, 0.16
    zc = zb + H / 2
    M = cc.trs((0, yc, zc), (PI / 2, 0, 0))
    part_frame.prism('CC_Glass_Black', cc.rrect(Lb, H, 0.16, segs=4), -th / 2, th / 2, matrix=M,
                     side_mat='CC_Titanium_Polished')
    for hx in (-4.6, -1.6, 1.6, 4.6):
        z0 = zb + H
        z1 = under_z(hx, yc) + 0.05
        part_frame.cyl('CC_Titanium_Polished', 0.022, z1 - z0, center=(hx, yc, (z0 + z1) / 2), segs=10)
        part_frame.cyl('CC_Titanium_Polished', 0.05, 0.08, center=(hx, yc, z0 + 0.04), segs=12)
        part_frame.cyl('CC_Titanium_Polished', 0.07, 0.03, center=(hx, yc, z1 - 0.06), segs=14)
    log("underside at board", [round(under_z(hx, yc), 2) for hx in (-6.4, -4.6, 0, 4.6, 6.4)])
    cap = 0.8
    size = cap / 0.548
    body = 'CENTRAL'
    x0, x1, y0, y1 = text_bounds(body, 'barlow700', size, 1.08)
    log('name width', round(x1 - x0, 2), 'cap', round(y1 - y0, 2))
    face_off = th / 2 + 0.004
    for sgn, rot in ((-1, (PI / 2, 0, 0)), (1, (PI / 2, 0, PI))):
        flip = 1 if sgn < 0 else -1      # local reading +X maps to world +X (south face) or -X (north)
        width, gap = 4.01, .31
        centre = .06
        logo_x = centre - (x1 - x0 + gap) / 2
        Mw = cc.trs((logo_x * flip, yc + sgn * face_off, zc), rot)
        part_glow.text('CC_Letters_Ice', '\ue950', 'omarchy', width, Mw)
        Mt = cc.trs(((centre + (width + gap) / 2) * flip, yc + sgn * face_off, zc - (y0 + y1) / 2), rot)
        part_glow.text('CC_Letters_Ice', body, 'barlow700', size, Mt, spacing=1.08)
        rx = (-Lb / 2 + 0.85) * flip
        Mr = cc.trs((rx, yc + sgn * face_off, zc), rot)
        part_glow.text('CC_AMBER_Glow', '\ue900', 'omarchy', .81, Mr)
        ex = (Lb / 2 - 0.4) * flip
        Me = cc.trs((ex, yc + sgn * face_off, zc + 0.17), rot)
        part_glow.text('CC_AMBER_Glow', 'AMBER LINE', 'barlow600', 0.26, Me, align='RIGHT')
        Me2 = cc.trs((ex, yc + sgn * face_off, zc - 0.17), rot)
        part_glow.text('CC_AMBER_Glow', '01', 'barlow800', 0.4, Me2, align='RIGHT')



# ============================================================== furniture
def mini_lead(part, m, x0, y0, z0, sx, w, th, r1=0.1, r2=0.09, Lf=0.1, Ls=0.04, inset=0.12):
    """Small gull-wing support in the XZ plane heading sx (+1 east / -1 west). Returns foot x."""
    hz = []
    h, z, phi = -inset, z0, 0.0
    hz.append((h, z))
    h += inset + Ls
    hz.append((h, z))
    turn = PI / 2 - math.radians(6)
    for k in range(14):
        pm = phi + turn / 14 * 0.5
        h += r1 * turn / 14 * math.cos(pm)
        z -= r1 * turn / 14 * math.sin(pm)
        phi += turn / 14
        hz.append((h, z))
    zf = th / 2
    dz = (z - zf) - r2 * (1 - math.cos(turn))
    L_ = dz / math.cos(math.radians(6))
    for k in range(3):
        h += L_ / 3 * math.cos(phi)
        z -= L_ / 3 * math.sin(phi)
        hz.append((h, z))
    for k in range(12):
        pm = phi - turn / 12 * 0.5
        h += r2 * turn / 12 * math.cos(pm)
        z -= r2 * turn / 12 * math.sin(pm)
        phi -= turn / 12
        hz.append((h, z))
    h += Lf
    hz.append((h, z))
    path = [V((x0 + sx * hh, y0, zz)) for (hh, zz) in hz]
    sweep_var(part, m, path, lambda t, s: rrect_crisp(th, w, min(th, w) * 0.45, segs=3, sup=0.008))
    return x0 + sx * h


def bench(pm, pt, x, y):
    """Bench facing +Y (the track): teal seat on two polished gull-wing terminals."""
    Lb, D = 2.1, 0.5
    prof = cc.rrect(D, 0.075, 0.035, segs=3)
    path = [V((x - Lb / 2 + 0.06 + (Lb - 0.12) * k / 6, y, 0.445)) for k in range(7)]
    sweep_var(pt, 'CC_Seat', path, lambda t, s: [(v, -u) for (u, v) in prof])
    for k in range(-3, 4):
        pt.box('CC_Epoxy_Black', (Lb - 0.2, 0.012, 0.004), (x, y + k * 0.065, 0.484))
    tilt = math.radians(14)
    bprof = cc.rrect(0.34, 0.06, 0.028, segs=3)
    pts = [(math.cos(tilt) * u - math.sin(tilt) * v, math.sin(tilt) * u + math.cos(tilt) * v) for (u, v) in bprof]
    bpath = [V((x - Lb / 2 + 0.06 + (Lb - 0.12) * k / 6, y - D / 2 - 0.03, 0.74)) for k in range(7)]
    sweep_var(pt, 'CC_Seat', bpath, lambda t, s: [(u, -v) for (u, v) in pts])
    for sx in (-1, 1):
        ex = x + sx * (Lb / 2 - 0.02)
        foot_x = mini_lead(pm, 'CC_Titanium_Polished', ex - sx * 0.04, y, 0.445, sx, 0.44, 0.05, inset=0.16)
        pm.box('CC_Rubber', (0.14, 0.44, 0.012), (foot_x - sx * 0.05, y, 0.006))
        pm.box('CC_Titanium_Polished', (0.04, 0.05, 0.42), (ex - sx * 0.04, y - D / 2, 0.66),
               bevel=0.015, segs=1, rot=(tilt, 0, 0))
    fp_rect(x - Lb / 2 - 0.3, x + Lb / 2 + 0.3, y - D / 2 - 0.12, y + D / 2 + 0.05, 'bench', top=0.92)


def bin_(pm, pt, x, y):
    n = 36
    poly = [((0.25 + 0.012 * math.cos(12 * 2 * PI * i / n)) * math.cos(2 * PI * i / n),
             (0.25 + 0.012 * math.cos(12 * 2 * PI * i / n)) * math.sin(2 * PI * i / n)) for i in range(n)]
    pm.prism('CC_Titanium', poly, 0.06, 0.86, matrix=cc.trs((x, y, 0)))
    pm.cyl('CC_Rubber', 0.235, 0.06, center=(x, y, 0.03), segs=28)
    pt.cyl('CC_Paint_Graphite', 0.262, 0.05, center=(x, y, 0.885), segs=32, bevel=0.015)
    pt.sphere('CC_Paint_Graphite', 0.22, center=(x, y, 0.91), segs=24, rings=8, scale=(1, 1, 0.42))
    pt.cyl('CC_Paint_Amber', 0.2535, 0.035, center=(x, y, 0.79), segs=36, cap=False)
    pt.cyl('CC_Epoxy_Black', 0.09, 0.02, center=(x, y, 0.995), segs=20)
    fp_circle(x, y, 0.28, 'bin', top=1.0)


def help_point(pm, pt, pg, x, y):
    M = cc.trs((x, y, 0))
    pt.prism('CC_Paint_Graphite', cc.rrect(0.34, 0.2, 0.08, segs=3), 0.0, 1.72, matrix=M, bevel=0.012, segs=2)
    pt.box('CC_Glass_Black', (0.26, 0.02, 0.62), (x, y + 0.1, 1.18), bevel=0.008, segs=1)
    for poly in annulus(0.05, 0.075, 16):
        pg.prism('CC_ACCENT_Jade', poly, 0.0, 0.012, matrix=cc.trs((x, y + 0.112, 1.32), (-PI / 2, 0, 0)))
    pg.cyl('CC_Signal_Red', 0.035, 0.02, center=(x, y + 0.115, 1.06), rot=(PI / 2, 0, 0), segs=16)
    for k in range(5):
        pt.box('CC_Epoxy_Black', (0.14, 0.012, 0.008), (x, y + 0.113, 1.45 + k * 0.022))
    pg.text('CC_Letters_Ice', 'HELP', 'barlow700', 0.1, cc.trs((x, y + 0.113, 1.6), (PI / 2, 0, PI)))
    pg.text('CC_Letters_Ice', 'SOS', 'barlow700', 0.05, cc.trs((x, y + 0.113, 0.99), (PI / 2, 0, PI)))
    pg.sphere('CC_AMBER_Glow', 0.07, center=(x, y, 1.74), segs=16, rings=6, scale=(1, 1, 0.6))
    fp_rect(x - 0.2, x + 0.2, y - 0.13, y + 0.13, 'help point', top=1.81)


def validator(pm, pt, pg, x, y, face=-1):
    """Ticket validator; face=-1 means the reader faces -Y (south, toward the ramp)."""
    pm.prism('CC_Titanium_Polished', cc.rrect(0.12, 0.12, 0.05, segs=3), 0.0, 0.98, matrix=cc.trs((x, y, 0)))
    pm.cyl('CC_Steel_Dark', 0.16, 0.03, center=(x, y, 0.015), segs=24, bevel=0.008)
    tilt = -0.32 * face
    head = cc.trs((x, y, 1.1), (tilt, 0, 0))
    pt.prism('CC_Paint_Graphite', cc.rrect(0.26, 0.3, 0.06, segs=3), -0.075, 0.075,
             matrix=head @ cc.trs((0, 0, 0), (PI / 2, 0, 0)), bevel=0.01, segs=2)
    rot = (PI / 2, 0, 0) if face < 0 else (PI / 2, 0, PI)
    fo = head @ cc.trs((0, face * 0.078, 0.04))
    for poly in annulus(0.055, 0.08, 16):
        pg.prism('CC_ACCENT_Jade', poly, 0.0, 0.006, matrix=fo @ cc.trs((0, 0, 0), rot))
    scr = head @ cc.trs((0, face * 0.077, -0.09))
    pt.prism('CC_Glass_Black', cc.rrect(0.17, 0.06, 0.012, segs=1), 0.0, 0.004, matrix=scr @ cc.trs((0, 0, 0), rot))
    pg.text('CC_Letters_Ice', 'TAP', 'barlow700', 0.045, scr @ cc.trs((0, face * 0.005, 0), rot))
    fp_circle(x, y, 0.2, 'validator', top=1.3)


def arrow_poly(L=0.5, H=0.36, shaft=0.12, head=0.26):
    """Technical arrow pointing +X, centred."""
    return [(-L / 2, -shaft / 2), (L / 2 - head, -shaft / 2), (L / 2 - head, -H / 2), (L / 2, 0.0),
            (L / 2 - head, H / 2), (L / 2 - head, shaft / 2), (-L / 2, shaft / 2)]


def wayfinding_blade(pf, pg, x, y, label, west):
    """Hanging double-sided blade. west=True: destination lies to -X."""
    W, H, th, zb = 3.1, 0.62, 0.1, 4.55
    zc_ = zb + H / 2
    M = cc.trs((x, y, zc_), (PI / 2, 0, 0))
    pf.prism('CC_Glass_Black', cc.rrect(W, H, 0.1, segs=3), -th / 2, th / 2, matrix=M, side_mat='CC_Titanium_Polished')
    for hx in (x - W / 2 + 0.35, x + W / 2 - 0.35):
        z1 = under_z(hx, y) + 0.04
        pf.cyl('CC_Titanium_Polished', 0.016, z1 - (zb + H), center=(hx, y, (z1 + zb + H) / 2), segs=8)
        pf.cyl('CC_Titanium_Polished', 0.05, 0.025, center=(hx, y, z1 - 0.05), segs=12)
    for sgn, rot in ((-1, (PI / 2, 0, 0)), (1, (PI / 2, 0, PI))):
        right = 1 if sgn < 0 else -1          # world X of the reader's right on this face
        dest_dir = -1 if west else 1
        arrow_right = (dest_dir == right)
        yy = y + sgn * (th / 2 + 0.004)
        Mf = cc.trs((x, yy, zc_), rot)          # local +X = reader's right
        ax = (W / 2 - 0.36) * (1 if arrow_right else -1)
        a_rot = 0 if arrow_right else PI
        pg.prism('CC_AMBER_Glow', arrow_poly(), 0.0, 0.005, matrix=Mf @ cc.trs((ax, 0, 0), (0, 0, a_rot)))
        tx = -0.22 * (1 if arrow_right else -1)
        pg.text('CC_Letters_Ice', label, 'barlow700', 0.36, Mf @ cc.trs((tx, -0.01, 0.002)), spacing=1.05)


def build_furniture(pm, pt, pg, pf):
    for bx in (-8.7, 8.9, -12.9):
        bench(pm, pt, bx, -4.35)
    for bx in (-6.35, 6.35):
        bin_(pm, pt, bx, -4.35)
    help_point(pm, pt, pg, 12.7, -4.25)
    for vx in (-6.75, 6.75):
        validator(pm, pt, pg, vx, -6.55, face=-1)
    wayfinding_blade(pf, pg, -11.0, -2.25, 'CRASH CLINIC', west=True)        # destination to the west (-X)
    wayfinding_blade(pf, pg, 11.0, -2.25, 'PLUGIN WORKSHOP', west=False)     # destination to the east (+X)


# ============================================================== preview context
def preview_context(prev):
    cc.preview_look(prev)
    cc.ground(prev, z=-4.9)
    # the canopy downlights as real lamps (preview only; the GLB carries emissive discs)
    for row_y in (-0.95, -4.75):
        for x in np.arange(-11.25, 11.3, 1.8):
            xx = x + (0.45 if row_y < -2 else 0.0)
            if abs(xx) > 12.2:
                continue
            l = bpy.data.lights.new('DL', 'SPOT')
            l.energy = 260
            l.color = cc.hexlin('#ffd9a8')
            l.spot_size = math.radians(95)
            l.spot_blend = 0.6
            l.shadow_soft_size = 0.12
            o = bpy.data.objects.new('DL', l)
            prev.objects.link(o)
            o.location = (xx, row_y, under_z(xx, row_y) - 0.08)
    cc.mat('CC_Prev_Tiles', color='#41464b', metal=0.35, rough=0.42)
    cc.mat('CC_Prev_Tower', color='#0d1419', metal=0.3, rough=0.35)
    p = cc.Part('Prev_Platform')
    p.box('CC_Prev_Tiles', (38, 10.3, 0.3), (0, -4.8, -0.15), bevel=0.02)
    p.box('CC_Paint_Graphite', (38, 10.0, 4.6), (0, -4.8, -2.6))
    p.box('CC_Print_White', (38, 0.14, 0.012), (0, 0.18, 0.006))
    p.finalize(prev)
    t = cc.Part('Prev_Track')
    t.box('CC_Steel_Dark', (400, 3.6, 0.3), (0, 2.35, -0.25))
    for dy in (-0.86, 0.86):
        t.box('CC_Titanium', (400, 0.09, 0.14), (0, 2.35 + dy, -0.07))
    for dy in (-1.64, 1.64):
        t.box('CC_Copper', (400, 0.16, 0.1), (0, 2.35 + dy, -0.09))
    t.box('CC_Paint_Graphite', (400, 4.2, 4.6), (0, 2.35, -2.7))
    t.finalize(prev)
    tw = cc.Part('Prev_Tower')
    tw.box('CC_Prev_Tower', (30, 24, 68), (0, 41.35, -4.9 + 34), bevel=3.0, segs=4)
    tw.finalize(prev)
    H, W = 270, 480
    img = np.zeros((H, W, 4), np.float32)
    img[..., 3] = 1
    img[..., :3] = (0.02, 0.06, 0.1)
    yy, xx = np.mgrid[0:H, 0:W]
    img[(xx % 40 < 2) | (yy % 30 < 2), :3] = (0.2, 0.55, 0.6)
    img[(xx < 6) | (xx > W - 7) | (yy < 6) | (yy > H - 7), :3] = (1, 1, 1)
    img[100:170, 60:420, :3] = (1.0, 0.73, 0.35)
    di = cc.image('Prev_Display_Img', img)
    cc.mat_tex('CC_Prev_Display', emit_img=di, strength=6.0, color='#000000')
    d = cc.Part('Prev_Display')
    f = d.quad('CC_Prev_Display', [(-10, 29.25, 14.1 - 5.625), (10, 29.25, 14.1 - 5.625),
                                   (10, 29.25, 14.1 + 5.625), (-10, 29.25, 14.1 + 5.625)])
    uv = d.bm.loops.layers.uv.verify()
    for l, (u, v) in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        l[uv].uv = (u, v)
    d.bm.normal_update()
    if f.normal.y > 0:
        f.normal_flip()
    d.finalize(prev)


VIEWDEFS = {
    'main': ((0, -6, 1.6), (0, 29.25, 1.6 + 35.25 * math.tan(math.radians(10))), 14.7),
    'hero': ((27.0, 19.5, 3.6), (-0.8, -3.4, 4.3), 28.0),
    'under': ((-12.6, -2.6, 1.55), (-3.2, -3.0, 7.1), 15.0),
    'far': ((-62.0, -92.0, 48.0), (0.0, -2.0, 4.0), 62.0),
    'top': ((-24.0, -38.0, 30.0), (0.0, -2.6, 6.0), 32.0),
    'roof': ((-7.0, -13.5, 15.5), (-1.0, -3.0, 7.6), 35.0),
    'signs': ((0.0, -9.4, 1.75), (0.0, -2.2, 4.2), 11.0),
    'detail': ((11.2, -2.1, 1.25), (8.4, -6.0, 0.45), 26.0),
}


# ============================================================== main
def main():
    cc.reset()
    materials()
    col = cc.collection('Model')
    prev = cc.collection('Preview')
    root = cc.empty('CC_Station', col)

    global LEG_INLAY
    roof = cc.Part('Station_Canopy')
    plate = cc.Part('Station_LeadFrame')
    topg = cc.Part('Station_Top_Glow')
    build_roof(roof, plate)
    build_roof_top(roof, topg)
    roof.finalize(col, root, smooth_angle=40)
    plate.finalize(col, root, smooth_angle=40)

    legs = cc.Part('Station_Pins')
    feet = cc.Part('Station_Footings')
    LEG_INLAY = topg
    build_legs(legs, feet)
    legs.finalize(col, root, smooth_angle=40)
    feet.finalize(col, root, smooth_angle=40)
    topg.finalize(col, root, smooth_angle=35)

    under = cc.Part('Station_Underside')
    glowp = cc.Part('Station_Die_Glow')
    copper = cc.Part('Station_Copper')
    build_underside(under, glowp, copper)
    under.finalize(col, root, smooth_angle=35)
    glowp.finalize(col, root, smooth_angle=35)
    copper.finalize(col, root, smooth_angle=35)

    frame = cc.Part('Station_Signs')
    glow = cc.Part('Station_Lettering')
    build_nameboard(frame, glow)
    frame.finalize(col, root, smooth_angle=35)
    glow.finalize(col, root, smooth_angle=35)

    fm = cc.Part('Station_Furniture_Metal')
    ft = cc.Part('Station_Furniture')
    fg = cc.Part('Station_Furniture_Glow')
    fs = cc.Part('Station_Wayfinding')
    build_furniture(fm, ft, fg, fs)
    for p in (fm, ft, fg, fs):
        p.finalize(col, root, smooth_angle=35)

    import json
    spans = [fp_xspan(f) for f in FOOT]
    bad = [f for f, (a0, a1) in zip(FOOT, spans) if a0 < 5.0 and a1 > -5.0]
    lo = min(min(abs(a0), abs(a1)) for (a0, a1) in spans)
    log('FOOTPRINTS', len(FOOT), 'nearest |x| to corridor', round(lo, 2), 'violations', bad)
    uz = min(under_z(x, y) for x in np.linspace(-12, 12, 49) for y in np.linspace(-5.5, -0.5, 11))
    coll = dict(
        asset='CC_Station', units='metres',
        frame='THREE station-local: x east, y up from platform floor (0), z south; z = -BlenderY. '
              'Root is placed at world (0, 4.9, 2.35).',
        notes=('Corridor |x| < 5 is clear at floor level for the full depth z = 0..9 (nearest floor '
               'obstruction edge at |x| = %.2f). Front edge z ~ 0 has nothing below 5.4 m within |x| < 10 '
               '(name blade bottom 5.46 m at z = 1.3). Wayfinding blades are suspended from the canopy '
               '(bottom 4.55 m at x = -11 CRASH CLINIC and x = +11 PLUGIN WORKSHOP, z = 2.25) and have no floor '
               'footprint or posts. Pin rects cover each leg below 2.2 m plus its gold land pad and solder '
               'fillet; legs rise along a gull-wing curve into the canopy at y1. Canopy underside is >= %.2f m '
               'over x = -12..12, z = 0.5..5.5. Timetable slot (x 3.7..7.6, z 1.0..1.55) left empty.') % (lo, uz),
        obstructions=FOOT)
    with open(os.path.join(HERE, 'out', 'station_collision.json'), 'w') as fh:
        json.dump(coll, fh, indent=1)
    log('wrote collision json')

    # ---- automated brief checks on the exported meshes
    bpy.context.view_layer.update()
    allv = []
    for o in root.children:
        if o.type == 'MESH':
            mw = o.matrix_world
            allv += [mw @ v.co for v in o.data.vertices]
    over = [v for v in allv if v.y > 0.0]
    log('CHECK max Y', round(max(v.y for v in allv), 3), '| min Z of parts over track (Y>0)',
        round(min(v.z for v in over), 2) if over else None, '| X span', round(min(v.x for v in allv), 2),
        round(max(v.x for v in allv), 2), '| Y min', round(min(v.y for v in allv), 2),
        '| Z max', round(max(v.z for v in allv), 2))
    front = [v for v in allv if v.y > -0.6 and abs(v.x) < 10]
    log('CHECK front edge |x|<10, Y>-0.6: min Z', round(min(v.z for v in front), 2))
    corr = [v for v in allv if abs(v.x) < 5 and v.z < 2.5]
    log('CHECK floor corridor |x|<5, Z<2.5: vertex count', len(corr))
    eye = Vector((0, -6, 1.6))
    blocked = 0
    for o in root.children:
        if o.type != 'MESH':
            continue
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            if p.y <= eye.y + 0.01 or p.y > 29.0:
                continue
            t = (29.25 - eye.y) / (p.y - eye.y)
            q = eye + (p - eye) * t            # projection onto the display plane
            if abs(q.x) < 10 and 8.475 < q.z < 19.725:
                blocked += 1
    log('CHECK display sight cone from main eye: station vertices inside', blocked)

    lines, tris = cc.report(root)
    for ln in lines:
        log(ln)
    log('TOTAL tris', tris)

    if EXPORT:
        size = cc.export_glb(root, OUT_GLB)
        log('GLB bytes', size)

    if not NORENDER:
        preview_context(prev)
        cc.setup_cycles((1280, 720), samples=SAMPLES)
        for v in VIEWS:
            loc, tgt, lns = VIEWDEFS[v]
            cam = cc.camera('Cam_' + v, loc, tgt, lns, col=prev)
            path = os.path.join(PREV, f'station_{v}.png')
            cc.render(cam, path)
            log('rendered', path)
    bpy.context.preferences.filepaths.save_version = 0     # no .blend1 backups
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    log('saved', BLEND)


main()
