"""TRACE cab for Circuit City (Claude t9).  v2: reference-proportioned body, butterfly doors, cabin.

    ~/.local/bin/blender -b --factory-startup --python art/claude/cab/cab.py -- --export --views=hero,side,hero_open,pov

Original bpy/bmesh modelling that follows the three user-supplied photos in work/refs/cab: proportions,
forward-hinged butterfly doors, cabin. No logos, badges or downloaded meshes. The only lettering is our
fleet plate 'TRACE 01'.
Blender axes: X forward (nose), Y left, Z up.  glTF / three.js: X forward, Y up, Z right (curb).
Every animated or anchor node follows art/claude/cab/cab.json (contract v2).
"""
import bpy, bmesh, math, os, sys, json, bisect, time
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'lib'))
import cc  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
EXPORT = '--export' in argv
VIEWS = next((a.split('=', 1)[1].split(',') for a in argv if a.startswith('--views=')), ['hero', 'side'])
VIEWS = [v for v in VIEWS if v]
SAMPLES = int(next((a.split('=', 1)[1] for a in argv if a.startswith('--samples=')), 64))
RES = tuple(int(v) for v in next((a.split('=', 1)[1] for a in argv if a.startswith('--res=')), '1280x720').split('x'))
OUT = os.path.join(HERE, 'cab.glb')
PREV = os.path.join(HERE, 'previews')
T0 = time.time()

CON = json.load(open(os.path.join(HERE, 'cab.json')))
WR = CON['wheels']['radius']          # 0.365
RS = WR / 0.345                       # wheel profiles are authored at r 0.345; radii scale by RS


def b3(v):
    """three.js (x, y, z) -> Blender (x, -z, y)."""
    return Vector((v[0], -v[2], v[1]))


def log(msg):
    print(f'[{time.time() - T0:5.1f}s] {msg}', flush=True)


# ================================================================ smooth curves

class Spline:
    """Natural cubic spline y(x) through points (C2, for clean highlights)."""

    def __init__(self, pts):
        pts = sorted(pts)
        x = np.array([p[0] for p in pts], float)
        y = np.array([p[1] for p in pts], float)
        n = len(x)
        h = np.diff(x)
        A = np.zeros((n, n))
        r = np.zeros(n)
        A[0, 0] = A[-1, -1] = 1.0
        for i in range(1, n - 1):
            A[i, i - 1], A[i, i], A[i, i + 1] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]
            r[i] = 3 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1])
        c = np.linalg.solve(A, r)
        self.x, self.y, self.c = x.tolist(), y, c
        self.b = np.diff(y) / h - h * (2 * c[:-1] + c[1:]) / 3
        self.d = np.diff(c) / (3 * h)

    def __call__(self, x):
        i = min(max(bisect.bisect_right(self.x, x) - 1, 0), len(self.x) - 2)
        dx = x - self.x[i]
        return float(self.y[i] + self.b[i] * dx + self.c[i] * dx * dx + self.d[i] * dx ** 3)


def lerp_tab(pts):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return lambda x: float(np.interp(x, xs, ys))


def smoothstep(e0, e1, x):
    t = min(max((x - e0) / (e1 - e0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def cr_chain(pts, segs, start_ph=None, end_ph=None, alpha=0.5):
    """Centripetal Catmull-Rom through 2D points; segs[i] samples between pts[i] and pts[i+1]."""
    P = [np.array(p, float) for p in pts]
    ph0 = np.array(start_ph, float) if start_ph is not None else 2 * P[0] - P[1]
    ph1 = np.array(end_ph, float) if end_ph is not None else 2 * P[-1] - P[-2]
    Q = [ph0] + P + [ph1]
    out = [P[0]]
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]
        t0 = 0.0
        t1 = t0 + max(np.linalg.norm(p1 - p0), 1e-6) ** alpha
        t2 = t1 + max(np.linalg.norm(p2 - p1), 1e-6) ** alpha
        t3 = t2 + max(np.linalg.norm(p3 - p2), 1e-6) ** alpha
        for s in range(1, segs[i] + 1):
            t = t1 + (t2 - t1) * s / segs[i]
            A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2
            B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
            out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    return out


def resample(pts, n):
    """Arc-length resample a polyline (any dimension) into n segments (n+1 points)."""
    P = np.array([list(p) for p in pts], float)
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    t = np.linspace(0.0, s[-1], n + 1)
    return [np.array([np.interp(ti, s, P[:, d]) for d in range(P.shape[1])]) for ti in t]


# ================================================================ body (Blender coords, left half y >= 0)
# Proportions follow the reference photos: low raked nose under a wrap-around light bar, short angular hood,
# long raked windshield, gold roof running into a long fastback, high rounded-over tail with a full-width
# light bar, belt sloping continuously down toward the nose, teardrop side glass closing over the rear
# wheel, crisp shoulder, sharp broad rear haunches, dark sills.

X_TIP_N, X_TIP_T = 2.25, -2.25        # overall length 4.50
X_NZ, X_TZ = 1.84, -1.98               # nose / tail end zones (rounded, raked ends)
X_COWL = 1.15                          # windshield base
AXLE_F, AXLE_R = 1.40, -1.38
ARCH_R = WR + 0.055

Y_B = Spline([(-2.25, 0.82), (-1.98, 0.855), (-1.70, 0.872), (-1.38, 0.878), (-1.0, 0.868), (-0.5, 0.858),
              (0.0, 0.85), (0.5, 0.838), (0.95, 0.815), (1.15, 0.80), (1.50, 0.772), (1.84, 0.735), (2.25, 0.66)])
Z_B = Spline([(-2.25, 0.975), (-1.98, 0.99), (-1.70, 0.998), (-1.38, 1.0), (-1.10, 0.992), (-0.70, 0.968),
              (-0.30, 0.94), (0.10, 0.912), (0.50, 0.886), (0.85, 0.866), (1.15, 0.85), (1.40, 0.822),
              (1.70, 0.758), (1.84, 0.725), (2.25, 0.655)])
Z_TOP = Spline([(-2.25, 0.985), (-1.98, 1.003), (-1.85, 1.022), (-1.65, 1.075), (-1.40, 1.162), (-1.10, 1.268),
                (-0.80, 1.36), (-0.50, 1.418), (-0.25, 1.44), (0.0, 1.432), (0.25, 1.388), (0.55, 1.255),
                (0.85, 1.07), (1.15, 0.85)])
P_EXP = lerp_tab([(-2.25, 2.0), (-1.85, 2.15), (-1.40, 2.5), (-0.80, 2.9), (-0.2, 3.1), (0.5, 3.0), (1.15, 2.6)])
TUMBLE = lerp_tab([(-2.25, 0.0), (-1.70, 0.06), (-0.90, 0.18), (1.15, 0.18)])
CROWN_N = Spline([(1.15, 0.0), (1.30, 0.028), (1.50, 0.045), (1.84, 0.05), (2.25, 0.035)])
HOOD_U = 0.36                          # angular hood: crease at this fraction of the half-width in from the edge
Y_1 = Spline([(-2.25, 0.92), (-1.98, 0.958), (-1.70, 0.978), (-1.38, 0.984), (-1.05, 0.966), (-0.6, 0.935),
              (0.0, 0.925), (0.6, 0.93), (1.0, 0.946), (1.40, 0.958), (1.70, 0.945), (1.84, 0.93), (2.25, 0.84)])
Z_1 = Spline([(-2.25, 0.90), (-1.98, 0.912), (-1.70, 0.908), (-1.38, 0.898), (-1.0, 0.884), (-0.5, 0.866),
              (0.0, 0.85), (0.5, 0.832), (1.0, 0.815), (1.40, 0.808), (1.70, 0.75), (1.84, 0.715), (2.25, 0.635)])
Y_2 = Spline([(-2.25, 0.87), (-1.38, 0.945), (-0.6, 0.918), (0.0, 0.91), (0.6, 0.915), (1.40, 0.942), (2.25, 0.80)])
Z_2 = Spline([(-2.25, 0.62), (-1.38, 0.60), (0.0, 0.54), (1.40, 0.49), (2.25, 0.44)])
Y_3 = Spline([(-2.25, 0.84), (-1.5, 0.925), (-1.0, 0.935), (0.0, 0.936), (1.0, 0.935), (1.5, 0.92), (2.25, 0.78)])
Z_FL = Spline([(-2.25, 0.30), (-1.98, 0.25), (-1.6, 0.18), (-1.2, 0.15), (0.0, 0.13), (1.2, 0.135),
               (1.6, 0.16), (1.84, 0.185), (2.25, 0.24)])
Z_LE = Z_B(X_TIP_N) - 0.035            # nose leading edge, rounded down from the hood
Z_KE = Z_B(X_TIP_T) - 0.028            # tail edge, rounded over from the deck
END_N = dict(n=(2.2, 2.0), t=(3.2, 2.6))   # (plan superellipse exponent, face rake power)


def Z3(x):
    """Sill line = door bottom."""
    return 0.32 - 0.015 * x


Z_DK_R = 0.54                          # top of the tall dark rear bumper
Z_DK_F = 0.34                          # top of the dark front lip


def z_dark(x):
    """Top of the dark lower body: the sill line, a tall rear bumper and a lower front lip."""
    if x > 1.84:
        return min(Z_DK_F, Z3(1.84) + 0.30 * (x - 1.84))
    if x >= -1.86:
        return Z3(x)
    if x <= -2.06:
        return Z_DK_R
    return Z3(-1.86) + (Z_DK_R - Z3(-1.86)) * (-1.86 - x) / 0.20


def bump(x):
    return 0.022 * math.exp(-((x - AXLE_F) / 0.33) ** 2) + 0.03 * math.exp(-((x - AXLE_R) / 0.36) ** 2)


def zone(x):
    if x > X_NZ:
        return 'n', min((x - X_NZ) / (X_TIP_N - X_NZ), 1.0)
    if x < X_TZ:
        return 't', min((X_TZ - x) / (X_TZ - X_TIP_T), 1.0)
    return None, 0.0


N_TOP = 18
SEG_A, SEG_B1, SEG_B2 = [4, 4], [5, 5], [3, 6]
N_LOW = sum(SEG_A + SEG_B1 + SEG_B2)            # 27
N_RING = 2 * (N_LOW + N_TOP)                     # 90
K_BELT_L, K_BELT_R = N_LOW, N_LOW + 2 * N_TOP


def key_points(x):
    yb, zb = Y_B(x), Z_B(x)
    y1, z1 = Y_1(x), Z_1(x)
    k, t = zone(x)
    e = 0.0 if k is None else 0.85 * smoothstep(0.0, 0.75, t)
    yb, z1 = yb + (y1 - yb) * e, z1 + (zb - z1) * e          # deck/hood edge and shoulder merge at the ends
    yf, zf = yb + 0.62 * (y1 - yb), z1 + 0.75 * (zb - z1) + bump(x) * (1 - e)
    y3, zfl = Y_3(x), Z_FL(x)
    return [(yb, zb), (yf, zf), (y1, z1), (Y_2(x), Z_2(x)), (y3, Z3(x)), (y3 - 0.055, zfl + 0.035), (0.0, zfl)]


def lower_half(x, K):
    end = (-K[5][0], K[5][1])
    a = cr_chain(K[0:3], SEG_A)
    b1 = cr_chain(K[2:5], SEG_B1)
    b2 = cr_chain(K[4:7], SEG_B2, end_ph=end)
    three = a + b1[1:] + b2[1:]
    k, t = zone(x)
    f = 1.0 if k is None else 1.0 - smoothstep(0.0, 0.5, t)
    if f < 1.0:
        one = cr_chain(K, SEG_A + SEG_B1 + SEG_B2, end_ph=end)
        three = [f * p + (1 - f) * q for p, q in zip(three, one)]
    return three                                   # N_LOW + 1 points, belt -> bottom centre


def canopy_pt(phi, yb, zb, H, p, tb):
    y = yb * max(math.cos(phi), 0.0) ** (2 / p)
    z = zb + H * max(math.sin(phi), 0.0) ** (2 / p)
    return y - tb * (z - zb) * (y / yb), z


def top_params(x, zb):
    return max(Z_TOP(x) - zb, 0.004), P_EXP(x), TUMBLE(x)


def top_half(x, yb, zb):
    if x <= X_COWL:
        H, p, tb = top_params(x, zb)
        dense = [canopy_pt(t, yb, zb, H, p, tb) for t in np.linspace(0.0, math.pi / 2, 260)]
        return resample(dense, N_TOP)
    cr, na = CROWN_N(x), 6                          # angular hood: a crisp crease between two planes
    out = [np.array([yb * (1 - HOOD_U * i / na), zb + 0.80 * cr * i / na]) for i in range(na + 1)]
    for i in range(1, N_TOP - na + 1):
        s = i / (N_TOP - na)
        u = HOOD_U + (1 - HOOD_U) * s
        out.append(np.array([yb * (1 - u), zb + 0.80 * cr + 0.20 * cr * (1 - (1 - s) ** 2)]))
    return out


def canopy_z(x, y):
    """Greenhouse surface height at (x, |y|), bisection through the tumblehome."""
    yb, zb = Y_B(x), Z_B(x)
    H, p, tb = top_params(x, zb)
    lo, hi = 0.0, math.pi / 2
    for _ in range(40):
        mid = 0.5 * (lo + hi)
        if canopy_pt(mid, yb, zb, H, p, tb)[0] > abs(y):
            lo = mid
        else:
            hi = mid
    return canopy_pt(0.5 * (lo + hi), yb, zb, H, p, tb)[1]


def end_transform(x, pts):
    k, t = zone(x)
    if k is None:
        return pts
    n, pw = END_N[k]
    zl1 = Z_LE if k == 'n' else Z_KE
    sw = max(1.0 - t ** n, 0.0) ** (1.0 / n)
    zl = Z_FL(x) + (zl1 - Z_FL(x)) * t ** pw
    return [(y * sw, max(z, zl)) for (y, z) in pts]


def ring(x):
    K = key_points(x)
    low, top = lower_half(x, K), top_half(x, K[0][0], K[0][1])
    pts = [(0.0, low[-1][1])]
    pts += [(p[0], p[1]) for p in reversed(low[:-1])]
    pts += [(p[0], p[1]) for p in top[1:]]
    pts += [(-p[0], p[1]) for p in reversed(top[:-1])]
    pts += [(-p[0], p[1]) for p in low[1:-1]]
    assert len(pts) == N_RING
    pts = end_transform(x, pts)
    return [Vector((x, float(y), float(z))) for (y, z) in pts]


# ---------------------------------------------------------------- glass, pillars and butterfly-door outline

DOOR_XF0, DOOR_KF0 = 0.92, 0.145        # door front edge below the belt: x = 0.92 + 0.145 (z - 0.30), raked
DOOR_XR0, DOOR_ZR0 = -0.50, 0.33        # door rear edge: one raked line from here up to the roof edge
Y_RE0 = 0.585                            # roof-edge half-width over the door (= door top edge)
X_APT, X_CPT = 0.18, -0.74               # A-pillar line / door rear line meet the roof edge here
X_DLO_R = -1.20                          # the side glass closes to a point here
APW = 0.10                               # gold A-pillar width (along x)
X_HDR = X_APT + APW                      # windshield top edge
GAP = 0.003


def _belt_hit(x0, k, z0):
    z = 0.86
    for _ in range(40):
        z = Z_B(x0 + k * (z - z0))
    return z


ZBF = _belt_hit(DOOR_XF0, DOOR_KF0, 0.30)
XBF = DOOR_XF0 + DOOR_KF0 * (ZBF - 0.30)          # A-pillar base = door front corner at the belt
KF = (XBF - X_APT) / (canopy_z(X_APT, Y_RE0) - ZBF)
ZCR = canopy_z(X_CPT, Y_RE0)
KR = (X_CPT - DOOR_XR0) / (ZCR - DOOR_ZR0)          # negative: the rear cut leans back
Y_DLO = Y_B(X_DLO_R)


def y_re(x):
    """Roof edge (top of the side glass); it widens behind the door until it meets the belt at X_DLO_R."""
    return Y_RE0 if x >= X_CPT else Y_RE0 + (Y_DLO - Y_RE0) * (X_CPT - x) / (X_CPT - X_DLO_R)


def dfr(z):
    return XBF - KF * (z - ZBF)


def door_front(z):
    return DOOR_XF0 + DOOR_KF0 * (z - 0.30) if z < ZBF else dfr(z)


DOOR_RC = 0.18                          # rear-bottom door corner radius: the raised door's top slants and tapers


def _rear_arc(n=8):
    """Arc tangent to the raked rear line and to a line 12 mm under the sill plane, as a polyline (bottom -> top).
    Classification and the bisect facets both use this polyline, so the door gap follows it exactly."""
    zb = Z3(0) - 0.015 * (DOOR_XR0 + DOOR_RC) - 0.012
    k = math.sqrt(1 + KR * KR)
    cz = zb + DOOR_RC
    cx = DOOR_XR0 + KR * (cz - DOOR_ZR0) + DOOR_RC * k
    ph0, ph1 = -math.pi / 2, math.atan2(KR / k, -1 / k)
    if ph1 > 0:
        ph1 -= 2 * math.pi
    return [(cx + DOOR_RC * math.cos(ph0 + (ph1 - ph0) * i / n), cz + DOOR_RC * math.sin(ph0 + (ph1 - ph0) * i / n))
            for i in range(n + 1)], (cx, cz)


REAR_ARC, REAR_ARC_C = _rear_arc()


def door_rear(z):
    if z >= REAR_ARC[-1][1]:
        return DOOR_XR0 + KR * (z - DOOR_ZR0)
    for (x0, z0), (x1, z1) in zip(REAR_ARC, REAR_ARC[1:]):
        if z0 <= z <= z1:
            return x0 + (x1 - x0) * (z - z0) / max(z1 - z0, 1e-9)
    return REAR_ARC[0][0]


def in_door(c, side):
    return side * c.y > y_re(c.x) and c.z > Z3(c.x) and door_rear(c.z) < c.x < door_front(c.z)


def cut_planes():
    zr = Z3(-1.86)
    zf = Z3(1.84)
    P = [((0, 0, Z3(0)), (0.015, 0, 1)),
         ((DOOR_XF0, 0, 0.30), (1, 0, -DOOR_KF0)), ((XBF, 0, ZBF), (1, 0, KF)), ((XBF + APW, 0, ZBF), (1, 0, KF)),
         ((DOOR_XR0, 0, DOOR_ZR0), (1, 0, -KR)),
         ((0, Y_RE0, 0), (0, 1, 0)), ((0, -Y_RE0, 0), (0, 1, 0)), ((X_HDR, 0, 0), (1, 0, 0)),
         ((-1.86, 0, zr), (Z_DK_R - zr, 0, 0.20)), ((0, 0, Z_DK_R), (0, 0, 1)),
         ((1.84, 0, zf), (-0.30, 0, 1.0)), ((0, 0, Z_DK_F), (0, 0, 1))]
    for s in (1, -1):
        P.append(((X_CPT, s * Y_RE0, 0), (s * (Y_DLO - Y_RE0), X_CPT - X_DLO_R, 0)))
    return P


def rear_arc_cuts():
    """Facet planes of the rounded rear-bottom door corner, each limited to faces in its own angular sector."""
    cx, cz = REAR_ARC_C
    out = []
    for (x0, z0), (x1, z1) in zip(REAR_ARC, REAR_ARC[1:]):
        a0, a1 = math.atan2(z0 - cz, x0 - cx), math.atan2(z1 - cz, x1 - cx)
        lo, hi = min(a0, a1), max(a0, a1)
        pad = 0.45 * (hi - lo)

        def region(c, lo=lo - pad, hi=hi + pad):
            r = math.hypot(c.x - cx, c.z - cz)
            return abs(c.y) > 0.40 and 0.3 * DOOR_RC < r < 2.2 * DOOR_RC and lo <= math.atan2(c.z - cz, c.x - cx) <= hi
        out.append(((x0, 0, z0), (z1 - z0, 0, -(x1 - x0)), region))
    return out


def stations():
    brk = [X_TZ, X_DLO_R, DOOR_XR0, 0.0, DOOR_XF0, X_COWL, X_NZ]
    xs = []
    for a, b in zip(brk[:-1], brk[1:]):
        n = max(2, int(math.ceil((b - a) / 0.030)))
        xs += [a + (b - a) * i / n for i in range(n)]
    xs.append(X_NZ)
    nn, nt = END_N['n'][0], END_N['t'][0]
    nose = [X_NZ + (X_TIP_N - X_NZ) * math.sin(f) ** (2 / nn) for f in np.linspace(0, 0.985 * math.pi / 2, 21)[1:]]
    tail = [X_TZ - (X_TZ - X_TIP_T) * math.sin(f) ** (2 / nt) for f in np.linspace(0, 0.985 * math.pi / 2, 21)[1:]]
    return list(reversed(tail)) + xs + nose


# ================================================================ materials

def materials():
    m = cc.mat
    m('CC_CAB_Paint', color='#dcb55c', metal=0.70, rough=0.30, coat=0.6, coat_rough=0.08)
    m('CC_CAB_Disc', color='#d6b468', metal=0.75, rough=0.36, coat=0.3, coat_rough=0.12)
    m('CC_CAB_Graphite', color='#17191b', metal=0.15, rough=0.42, coat=0.5, coat_rough=0.12)
    m('CC_CAB_Gloss_Black', color='#0a0b0d', metal=0.0, rough=0.10, coat=1.0, coat_rough=0.02)
    m('CC_CAB_Jamb', color='#121315', metal=0.0, rough=0.7, double=True)
    m('CC_CAB_Glass_Black', color='#06080b', metal=0.0, rough=0.03, alpha=0.80, coat=1.0, coat_rough=0.02, double=True)
    m('CC_CAB_Glass_Clear', color='#1d252c', metal=0.0, rough=0.02, alpha=0.30, double=True)
    m('CC_CAB_Tire', color='#141517', metal=0.0, rough=0.86)
    m('CC_CAB_Metal', color='#cdb98e', metal=1.0, rough=0.24)
    m('CC_CAB_Light_Head', color='#f6f9ff', emit='#eef4ff', strength=6.0)
    m('CC_CAB_Light_Tail', color='#ff3a12', emit='#ff3010', strength=3.0)
    m('CC_CAB_Light_Brake', color='#ff2214', emit='#ff1a10', strength=1.2)
    m('CC_CAB_Turn_L', color='#6a3d08', emit='#ffa21a', strength=0.25)
    m('CC_CAB_Turn_R', color='#6a3d08', emit='#ffa21a', strength=0.25)
    m('CC_CAB_Status', color='#ffe7b0', emit='#ffdc96', strength=2.0)
    m('CC_CAB_Screen', color='#040506', metal=0.0, rough=0.08, coat=1.0, coat_rough=0.02)
    m('CC_CAB_Headliner', color='#34312d', metal=0.0, rough=0.9)
    m('CC_CAB_Seat', color='#ece4d4', metal=0.0, rough=0.5)
    m('CC_CAB_Trim', color='#1b1c1f', metal=0.0, rough=0.6)
    m('CC_CAB_Carpet', color='#2a2724', metal=0.0, rough=0.95)
    m('CC_CAB_Pearl', color='#fff7ec', emit='#fff3e4', strength=3.0)
    m('CC_AMBER_Footwell', color='#ffb469', emit='#ffad5c', strength=2.5)
    m('CC_CAB_Buckle_Red', color='#c8141c', metal=0.0, rough=0.35)
    m('CC_ACCENT_Jade')


# ================================================================ mesh helpers

def part_from_mesh(name, me):
    p = cc.Part(name)
    p.bm.from_mesh(me)
    p.mats = [mm.name for mm in me.materials]
    return p


def split(part, groups):
    """groups: [(name, predicate(door_tag, material_name) -> bool)] -> list of Parts (copies)."""
    out = []
    for name, pred in groups:
        p = cc.Part(name)
        p.bm.free()
        p.bm = part.bm.copy()
        p.mats = list(part.mats)
        lay = p.bm.faces.layers.int.get('door')
        kill = [f for f in p.bm.faces if not pred(f[lay], p.mats[f.material_index])]
        bmesh.ops.delete(p.bm, geom=kill, context='FACES')
        out.append(p)
    return out


def cut_plane(bm, co, no, region=None):
    if region is None:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    else:
        fs = [f for f in bm.faces if region(f.calc_center_median())]
        geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=Vector(co), plane_no=Vector(no))


def translate(part, d):
    bmesh.ops.translate(part.bm, verts=part.bm.verts, vec=Vector(d))


def empty(name, col, parent, loc=(0, 0, 0), quat=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.1
    col.objects.link(e)
    e.parent = parent
    e.location = Vector(loc)
    e.rotation_mode = 'QUATERNION'
    if quat is not None:
        e.rotation_quaternion = quat
    return e


def added(bm, before):
    """Vertices created since `before` (BMesh reuses freed slots, so index slicing is unsafe)."""
    return [v for v in bm.verts if v not in before]


def prune(part):
    """Drop material slots no face uses (split parts inherit the full list)."""
    used = sorted({f.material_index for f in part.bm.faces})
    remap = {old: new for new, old in enumerate(used)}
    for f in part.bm.faces:
        f.material_index = remap[f.material_index]
    part.mats = [part.mats[i] for i in used]
    return part


def boundary(part, pred=None):
    lay = part.bm.edges.layers.int.get('ap')
    return [e for e in part.bm.edges if e.is_boundary and (pred is None or pred(e, lay))]


def extrude_edges(part, edges, depth, mat_fn, nrm=None):
    """Extrude boundary edges against the surface normal; mat_fn(original edge midpoint) -> material name."""
    bm = part.bm
    edges = [e for e in edges if e.is_valid]
    if not edges:
        return [], []
    bm.normal_update()
    nrm = dict(nrm or {})
    for e in edges:
        for v in e.verts:
            if v not in nrm:
                nrm[v] = v.normal.copy()
    v0, f0 = set(bm.verts), set(bm.faces)
    bmesh.ops.extrude_edge_only(bm, edges=edges)
    newv = [v for v in bm.verts if v not in v0]
    newf = [f for f in bm.faces if f not in f0]
    nv = set(newv)
    for v in newv:
        for e in v.link_edges:
            o = e.other_vert(v)
            if o not in nv:
                v.co = o.co - nrm.get(o, Vector((0, 0, 0))) * depth
                break
    for f in newf:
        orig = [v.co for v in f.verts if v not in nv]
        c = sum(orig, Vector()) / max(len(orig), 1)
        f.material_index = part.mi(mat_fn(c))
    return newv, newf


def orient_like_neighbors(faces):
    """Flip each new face so it winds consistently with the old face it shares an edge with."""
    fs = set(faces)
    for f in faces:
        for l in f.loops:
            others = [g for g in l.edge.link_faces if g is not f and g not in fs]
            if others:
                lg = next(x for x in others[0].loops if x.edge is l.edge)
                if lg.vert is l.vert:
                    f.normal_flip()
                break


def offset_copy(part, faces, depth, mat, nrm=None):
    """Inward offset copy of faces with reversed winding (inner skins, door cards)."""
    bm = part.bm
    if nrm is None:
        bm.normal_update()
        nrm = {v: v.normal.copy() for f in faces for v in f.verts}
    cache = {}
    mi = part.mi(mat)
    for f in faces:
        vs = []
        for v in reversed(list(f.verts)):
            if v not in cache:
                cache[v] = bm.verts.new(v.co - nrm[v] * depth)
            vs.append(cache[v])
        try:
            bm.faces.new(vs).material_index = mi
        except ValueError:
            pass
    return cache, nrm


def boolean_diff(ob, cutter):
    mod = ob.modifiers.new('cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'EXACT'
    mod.object = cutter
    try:
        mod.material_mode = 'TRANSFER'
    except Exception:
        pass
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.remove(mod)
    return me


# ================================================================ body shell

def build_shell():
    xs = stations()
    rings = [ring(x) for x in xs]
    p = cc.Part('BodyRaw')
    bm = p.bm
    V = [[bm.verts.new(v) for v in r] for r in rings]
    mi_paint, mi_top = p.mi('CC_CAB_Paint'), p.mi('CC_CAB_Glass_Black')   # Glass_Black marks the greenhouse for now
    for i in range(len(V) - 1):
        green = max(xs[i], xs[i + 1]) <= X_COWL + 1e-6
        for k in range(N_RING):
            k2 = (k + 1) % N_RING
            f = bm.faces.new((V[i][k], V[i][k2], V[i + 1][k2], V[i + 1][k]))
            top = K_BELT_L <= k and k2 <= K_BELT_R and k2 != 0
            f.material_index = mi_top if (green and top) else mi_paint
    for R, xt in ((V[0], X_TIP_T), (V[-1], X_TIP_N)):
        zc = sum(v.co.z for v in R) / len(R)
        tv = bm.verts.new((xt, 0.0, zc))
        for k in range(N_RING):
            bm.faces.new((tv, R[k], R[(k + 1) % N_RING])).material_index = mi_paint
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return p


def arch_cutter(col):
    c = cc.Part('ArchCutter')
    for xw in (AXLE_F, AXLE_R):
        for side in (1, -1):
            c.cyl('CC_CAB_Graphite', ARCH_R, 0.80, center=(xw, side * 1.0, WR), rot=(math.pi / 2, 0, 0), segs=72)
    return c.finalize(col)


def classify(body):
    """Windshield, gold A-pillars and roof, teardrop side glass, sail panels, dark lower body, door tags, gaps."""
    bm = body.bm
    door = bm.faces.layers.int.new('door')
    zl = bm.faces.layers.int.new('zone')          # inner skin: 1 trim (pillar/sail), 2 headliner (roof)
    gb, gc, pt, gi = (body.mi(n) for n in ('CC_CAB_Glass_Black', 'CC_CAB_Glass_Clear', 'CC_CAB_Paint',
                                             'CC_CAB_Graphite'))
    for f in bm.faces:
        c = f.calc_center_median()
        side = 1 if c.y > 0 else -1
        if f.material_index == gb:
            if abs(c.y) <= y_re(c.x):
                if c.x > X_HDR:
                    f.material_index = gc
                else:
                    f.material_index, f[zl] = pt, 2
            else:
                d = c.x - dfr(c.z)
                if d > APW:
                    f.material_index = gc
                elif d >= 0.0 or c.x <= X_DLO_R:
                    f.material_index, f[zl] = pt, 1
        elif f.material_index == pt and c.z < z_dark(c.x):
            f.material_index = gi
        if in_door(c, side):
            f[door] = side
    for f in bm.faces:
        if f[zl] and (f[door] or f.calc_center_median().x < -1.80):
            f[zl] = 0
    ap = bm.edges.layers.int.new('ap')
    for e in bm.edges:
        lf = e.link_faces
        if len(lf) == 2 and (lf[0][door] != 0) != (lf[1][door] != 0):
            e[ap] = 1
    for side in (1, -1):
        faces = [f for f in bm.faces if f[door] == side]
        res = bmesh.ops.inset_region(bm, faces=faces, thickness=GAP, depth=0.0, use_even_offset=True,
                                     use_boundary=True)
        bmesh.ops.delete(bm, geom=res['faces'], context='FACES')


# ================================================================ lights, plate, sensor pips

def project(bvh, origin, direction):
    hit = bvh.ray_cast(Vector(origin), Vector(direction).normalized(), 10.0)
    return (hit[0], hit[1]) if hit[0] is not None else (None, None)


def ribbon_hits(p, m, hits, h=0.0055, lift=0.003, depth=0.006, up=(0, 0, 1)):
    """Closed light strip along surface hits [(point, normal)]."""
    if len(hits) < 2:
        return
    upv = Vector(up)
    bm, mi = p.bm, p.mi(m)
    rings = []
    for i, (pt, n) in enumerate(hits):
        a = hits[max(i - 1, 0)][0]
        b = hits[min(i + 1, len(hits) - 1)][0]
        d = n.cross((b - a).normalized()).normalized()
        if d.dot(upv) < 0:
            d = -d
        rings.append([bm.verts.new(pt + n * lift + d * h), bm.verts.new(pt + n * lift - d * h),
                      bm.verts.new(pt - n * depth - d * h), bm.verts.new(pt - n * depth + d * h)])
    faces = []
    for r0, r1 in zip(rings[:-1], rings[1:]):
        for k in range(4):
            k2 = (k + 1) % 4
            faces.append(bm.faces.new((r0[k], r0[k2], r1[k2], r1[k])))
    faces.append(bm.faces.new(rings[0]))
    faces.append(bm.faces.new(list(reversed(rings[-1]))))
    for f in faces:
        f.material_index = mi
    bmesh.ops.recalc_face_normals(bm, faces=faces)


def bar_hits(bvh, ox, zc, sgn, th_max, droop, n=241):
    """Rays fanned out from inside the nose/tail -> a wrap-around light line."""
    out = []
    for th in np.linspace(-th_max, th_max, n):
        z = zc - droop * smoothstep(0.78 * th_max, th_max, abs(th))
        pt, nr = project(bvh, (ox, 0.0, z), (sgn * math.cos(th), math.sin(th), 0.0))
        if pt is not None:
            out.append((th, pt, nr))
    return out


def lamp_path(bvh, ox, zc, sgn, th_max, ext_to, under=None, n=241, n_ext=30):
    """Wrap-around light line: rays fanned from inside the nose/tail round both corners, then continued along each
    flank to x = ext_to (easing to `under` below the belt, or keeping the corner's offset). Returns
    [(s, point, normal)] with s the signed path length from the centre line."""
    fan = []
    for th in np.linspace(-th_max, th_max, n):
        pt, nr = project(bvh, (ox, 0.0, zc), (sgn * math.cos(th), math.sin(th), 0.0))
        if pt is not None:
            fan.append((th, pt, nr))

    def ext(end):
        x_e, z_e, sd = end[1].x, end[1].z, (1 if end[1].y > 0 else -1)
        off = Z_B(x_e) - z_e
        out = []
        for k in range(1, n_ext + 1):
            f = k / n_ext
            x = x_e + (ext_to - x_e) * f
            z = Z_B(x) - (off if under is None else off + (under - off) * smoothstep(0.0, 1.0, f))
            pt, nr = project(bvh, (x, sd * 3.0, z), (0, -sd, 0))
            if pt is not None:
                out.append((None, pt, nr))
        return out
    pts = list(reversed(ext(fan[0]))) + fan + ext(fan[-1])
    i0 = min((i for i in range(len(pts)) if pts[i][0] is not None), key=lambda i: abs(pts[i][0]))
    sv = [0.0] * len(pts)
    for i in range(i0 + 1, len(pts)):
        sv[i] = sv[i - 1] + (pts[i][1] - pts[i - 1][1]).length
    for i in range(i0 - 1, -1, -1):
        sv[i] = sv[i + 1] - (pts[i + 1][1] - pts[i][1]).length
    return [(sv[i], pts[i][1], pts[i][2]) for i in range(len(pts))]


def build_lights(bvh):
    """Front and rear light bars in dark housings, wrapping round the corners onto the flanks (lamps stop short
    of the housing ends: layered corners), roof status line."""
    p = cc.Part('Cab_Lights')

    def seg(path, lo, hi):
        return [(pt, nr) for (s_, pt, nr) in path if lo <= s_ <= hi]

    def both(path, m, lo, hi, **kw):
        ribbon_hits(p, m, seg(path, lo, hi), **kw)
        ribbon_hits(p, m, seg(path, -hi, -lo), **kw)
    lamp = dict(h=0.0032, lift=0.0042)
    fp = lamp_path(bvh, 1.80, Z_LE - 0.024, 1, math.radians(86), 1.69, under=0.040)
    L = min(fp[-1][0], -fp[0][0])
    ribbon_hits(p, 'CC_CAB_Gloss_Black', seg(fp, -L, L), h=0.0135, lift=0.0012, depth=0.010)
    ribbon_hits(p, 'CC_CAB_Light_Head', seg(fp, -(L - 0.20), L - 0.20), **lamp)
    ribbon_hits(p, 'CC_CAB_Turn_L', seg(fp, L - 0.185, L - 0.022), **lamp)
    ribbon_hits(p, 'CC_CAB_Turn_R', seg(fp, -(L - 0.022), -(L - 0.185)), **lamp)
    rp = lamp_path(bvh, -1.85, Z_KE - 0.030, -1, math.radians(86), -1.56)
    L = min(rp[-1][0], -rp[0][0])
    lamp = dict(h=0.0045, lift=0.0042)
    ribbon_hits(p, 'CC_CAB_Gloss_Black', seg(rp, -L, L), h=0.019, lift=0.0012, depth=0.010)
    ribbon_hits(p, 'CC_CAB_Light_Tail', seg(rp, -0.42 * L, 0.42 * L), **lamp)
    both(rp, 'CC_CAB_Light_Brake', 0.435 * L, 0.78 * L, **lamp)
    ribbon_hits(p, 'CC_CAB_Turn_L', seg(rp, 0.795 * L, L - 0.022), **lamp)
    ribbon_hits(p, 'CC_CAB_Turn_R', seg(rp, -(L - 0.022), -0.795 * L), **lamp)
    log(f'lamp half-lengths: front {fp[-1][0]:.2f} m (to x {fp[-1][1].x:.2f}), rear {rp[-1][0]:.2f} m (to x {rp[-1][1].x:.2f})')
    hs = [project(bvh, (X_HDR - 0.035, y, 3.0), (0, 0, -1)) for y in np.linspace(-0.40, 0.40, 33)]
    ribbon_hits(p, 'CC_CAB_Status', [hh for hh in hs if hh[0] is not None], h=0.004, up=(1, 0, 0))
    return p


def surf_frame(pt, n, up=(0, 0, 1)):
    z = n.normalized()
    y = (Vector(up) - z * z.dot(Vector(up))).normalized()
    x = y.cross(z)
    M = Matrix((x, y, z)).transposed().to_4x4()
    M.translation = pt
    return M


def disc_on(p, m, bvh, origin, direction, r, lift=0.004, ring_m='CC_CAB_Metal', ring_w=0.004, segs=20):
    pt, n = project(bvh, origin, direction)
    if pt is None:
        return
    M = Matrix.Translation(pt) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    v0 = set(p.bm.verts)
    if ring_m:
        p.cyl(ring_m, r + ring_w, 0.006, center=(0, 0, lift - 0.002), segs=segs)
    p.cyl(m, r, 0.008, center=(0, 0, lift), segs=segs)
    bmesh.ops.transform(p.bm, matrix=M, verts=added(p.bm, v0))


def decal(p, m, bvh, poly, side, lift=0.0015, thick=0.0035, n_edge=5):
    """Thin closed prism that follows the body side, from a polygon given in the side (x, z) plane."""
    outline = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        outline += [(a[0] + (b[0] - a[0]) * i / n_edge, a[1] + (b[1] - a[1]) * i / n_edge) for i in range(n_edge)]
    cx = sum(q[0] for q in poly) / len(poly)
    cz = sum(q[1] for q in poly) / len(poly)
    hits = [project(bvh, (x, side * 3.0, z), (0, -side, 0)) for (x, z) in [(cx, cz)] + outline]
    if any(h[0] is None for h in hits):
        return
    bm, mi = p.bm, p.mi(m)
    T = [bm.verts.new(pt + n * (lift + thick)) for pt, n in hits]
    B = [bm.verts.new(pt + n * lift) for pt, n in hits]
    faces = []
    N = len(outline)
    for i in range(1, N + 1):
        j = i % N + 1
        faces += [bm.faces.new((T[0], T[i], T[j])), bm.faces.new((B[0], B[j], B[i])),
                  bm.faces.new((T[i], B[i], B[j], T[j]))]
    for f in faces:
        f.material_index = mi
    bmesh.ops.recalc_face_normals(bm, faces=faces)


def build_details(p, bvh):
    """Rear fleet plate 'TRACE 01', camera and sensor pips."""
    pt, n = project(bvh, (-4.0, 0.0, 0.40), (1, 0, 0))
    if pt is not None:
        M = surf_frame(pt + n * 0.002, n)
        v0 = set(p.bm.verts)
        p.box('CC_CAB_Gloss_Black', (0.32, 0.10, 0.010), (0, 0, 0.002), bevel=0.006, segs=2)
        bmesh.ops.transform(p.bm, matrix=M, verts=added(p.bm, v0))
        p.text('CC_CAB_Metal', 'TRACE 01', 'grotesk700', 0.050, M @ Matrix.Translation((0, 0, 0.0075)), spacing=1.15)
    for s in (1, -1):
        decal(p, 'CC_CAB_Gloss_Black', bvh, [(1.03, 0.828), (1.125, 0.828), (1.046, 0.752)], s)
    disc_on(p, 'CC_CAB_Gloss_Black', bvh, (-4.0, 0.0, 0.56), (1, 0, 0), 0.011)
    disc_on(p, 'CC_CAB_Gloss_Black', bvh, (4.0, 0.0, 0.42), (-1, 0, 0), 0.016)


# ================================================================ wheels: flat gold aero discs, almost tyre-size

def revolve(p, m, prof, segs=72):
    bm, mi = p.bm, p.mi(m)
    rings = []
    for (w, r) in prof:
        r *= RS
        if r < 1e-6:
            rings.append([bm.verts.new((0.0, w, 0.0))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / segs), w, r * math.sin(2 * math.pi * i / segs)))
                          for i in range(segs)])
    for a, b in zip(rings[:-1], rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            if len(a) == 1:
                q = (a[0], b[j], b[i])
            elif len(b) == 1:
                q = (a[i], a[j], b[0])
            else:
                q = (a[i], a[j], b[j], b[i])
            bm.faces.new(q).material_index = mi


def tire_profile():
    """Tyre: inner edge tucked behind the lip, bead, sidewall bulge with a fine ring, shoulder, grooved tread."""
    half = [(0.098, 0.288), (0.1065, 0.2955), (0.1110, 0.2985), (0.1150, 0.3030), (0.1172, 0.3085), (0.1178, 0.3130),
            (0.1170, 0.3185), (0.1158, 0.3215), (0.1162, 0.3245), (0.1148, 0.3285), (0.1118, 0.334), (0.1060, 0.339),
            (0.0960, 0.3425), (0.086, 0.3445), (0.070, 0.345), (0.058, 0.345), (0.056, 0.339), (0.046, 0.339),
            (0.044, 0.345), (0.022, 0.345), (0.009, 0.345), (0.007, 0.339)]
    return half + [(-w, r) for (w, r) in reversed(half)]


def disc_profile():
    """Aero cover recessed ~12 mm inside the tyre bulge: shallow concave dish, tiny centre dimple."""
    return [(0.0935, 0.0), (0.0938, 0.004), (0.0950, 0.007), (0.0968, 0.0095), (0.0972, 0.016), (0.0978, 0.05),
            (0.0992, 0.10), (0.1010, 0.15), (0.1028, 0.20), (0.1045, 0.24), (0.1056, 0.268), (0.1060, 0.280),
            (0.1058, 0.2845)]


def lip_profile():
    """Slim polished outer lip rolling into the tyre bead."""
    return [(0.1058, 0.2845), (0.1080, 0.2862), (0.1102, 0.2885), (0.1114, 0.2915), (0.1112, 0.2945), (0.1098, 0.2968),
            (0.1075, 0.2980)]


def build_wheel(name, mirror):
    p = cc.Part(name)
    revolve(p, 'CC_CAB_Tire', tire_profile())
    revolve(p, 'CC_CAB_Disc', disc_profile())
    revolve(p, 'CC_CAB_Metal', lip_profile())
    p.cyl('CC_CAB_Tire', 0.246 * RS, 0.012, center=(0, -0.098, 0), rot=(math.pi / 2, 0, 0), segs=36)
    bmesh.ops.recalc_face_normals(p.bm, faces=p.bm.faces[:])
    if mirror:
        bmesh.ops.rotate(p.bm, verts=p.bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi, 3, 'Z'))
    return p


# ================================================================ cabin (ivory segmented seats, black dash, pearl strip)

def build_interior():
    """Cabin: carpet floor and deep footwell tub, sills, kick panels, bulkhead, black dash slab with pearl strip
    and footwell glow, console, floating display shell, two sculpted lounge seats."""
    p = cc.Part('Cab_Interior')
    F = CON['seats']['floorY']            # 0.24
    p.box('CC_CAB_Carpet', (1.68, 1.52, 0.03), (0.12, 0, F - 0.015), bevel=0.008)
    for s in (1, -1):
        p.box('CC_CAB_Trim', (1.52, 0.12, 0.14), (0.14, s * 0.82, 0.235), bevel=0.02, segs=3)       # door sill
        p.box('CC_CAB_Metal', (1.40, 0.09, 0.004), (0.14, s * 0.815, 0.307), bevel=0.0015)
        p.box('CC_ACCENT_Jade', (1.30, 0.005, 0.004), (0.14, s * 0.765, 0.309))
        p.box('CC_CAB_Trim', (0.11, 0.22, 0.62), (0.915, s * 0.66, 0.55), bevel=0.015)              # kick panel
        zc = 0.60
        p.box('CC_CAB_Trim', (0.14, 0.10, 0.64), (door_rear(zc) - 0.085, s * 0.83, zc), bevel=0.015,
              rot=(0, math.atan(KR), 0))                                                              # B-post trim
        # Continuous inside return from the quarter light to the upper
        # door frame. The closed glazing is thin enough to see the end of
        # the rubber channel from across the cabin without this return.
        upstand = [(-0.688, 0.814, 0.855, 0.083), (-0.687, 0.819, 0.913, 0.078),
                    (-0.688, 0.827, 0.958, 0.064), (-0.698, 0.813, 1.021, 0.055),
                    (-0.714, 0.796, 1.081, 0.057), (-0.724, 0.772, 1.127, 0.054),
                    (-0.739, 0.743, 1.17, 0.058), (-0.746, 0.700, 1.207, 0.055),
                    (-0.755, 0.659, 1.234, 0.064), (-0.762, 0.622, 1.258, 0.067),
                    (-0.775, 0.583, 1.280, 0.083), (-0.783, 0.551, 1.29, 0.070)]
        p.loft('CC_CAB_Trim', [[(x + dx, s * y + dy, z) for dx, dy in cc.rrect(w, .054, .004, 2)]
                               for x, y, z, w in upstand])
        p.box('CC_CAB_Trim', (.368, .101, .089), (-.836, s * .810, .921), bevel=.009, segs=3)
        p.box('CC_CAB_Metal', (.257, .004, .007), (-.800, s * .759, .928), bevel=.0015, segs=2)
        p.box('CC_CAB_Carpet', (0.22, 0.03, 0.49), (1.04, s * 0.565, 0.485), bevel=0.008)           # footwell walls
        p.box('CC_CAB_Trim', (0.60, 0.012, 0.03), (0.42, s * 0.70, 0.258), bevel=0.004)             # floor ledge
    p.box('CC_CAB_Trim', (0.06, 1.56, 0.66), (-0.80, 0, F + 0.32), bevel=0.02, segs=3)              # rear bulkhead
    # luggage shelf behind the two seats: carpeted deck on a riser, rounded front lip, tie-down rails, warm edge light
    p.box('CC_CAB_Carpet', (0.46, 1.40, 0.03), (-0.545, 0, 0.385), bevel=0.008)
    p.box('CC_CAB_Trim', (0.03, 1.40, 0.16), (-0.335, 0, 0.32), bevel=0.008)
    p.box('CC_CAB_Trim', (0.03, 1.42, 0.045), (-0.322, 0, 0.412), bevel=0.012, segs=3)
    p.box('CC_AMBER_Footwell', (0.004, 1.30, 0.004), (-0.305, 0, 0.388))
    p.box('CC_CAB_Metal', (0.012, 1.36, 0.006), (-0.79, 0, 0.903), bevel=0.002)                     # bulkhead cap
    for s_ in (1, -1):
        p.box('CC_CAB_Metal', (0.40, 0.012, 0.008), (-0.55, s_ * 0.40, 0.404), bevel=0.003)          # tie-down rails
        p.box('CC_CAB_Trim', (0.47, 0.03, 0.22), (-0.555, s_ * 0.715, 0.40), bevel=0.01, segs=2)     # side cheeks
    p.box('CC_CAB_Trim', (0.92, 1.68, 0.03), (-1.26, 0, 0.905), bevel=0.01)                         # parcel deck
    p.box('CC_CAB_Trim', (0.22, 1.56, 0.012), (1.06, 0, 0.868))                                     # cowl under glass
    tub = [(0.93, 0.226), (1.06, 0.286), (1.14, 0.39), (1.14, 0.736), (1.165, 0.736), (1.165, 0.37),
           (1.07, 0.262), (0.93, 0.206)]
    p.loft('CC_CAB_Carpet', [[(x, y, z) for (x, z) in tub] for y in np.linspace(-0.55, 0.55, 12)])   # toe board
    sec = [(1.13, 0.855), (0.90, 0.862), (0.80, 0.862), (0.735, 0.852), (0.712, 0.828), (0.712, 0.79),
           (0.735, 0.765), (0.82, 0.745), (1.13, 0.736)]
    p.loft('CC_CAB_Trim', [[(x, y, z) for (x, z) in sec] for y in np.linspace(-0.74, 0.74, 30)])     # dash slab
    p.box('CC_CAB_Pearl', (0.010, 1.46, 0.007), (0.709, 0, 0.812))                                   # pearl strip
    p.box('CC_CAB_Metal', (0.012, 1.46, 0.004), (0.722, 0, 0.770))                                   # lower ledge
    p.box('CC_AMBER_Footwell', (0.16, 1.00, 0.004), (0.98, 0, 0.733))                                # footwell glow
    p.box('CC_CAB_Trim', (0.86, 0.17, 0.25), (0.08, 0, F + 0.125), bevel=0.03, segs=3)               # console
    p.box('CC_CAB_Metal', (0.82, 0.15, 0.006), (0.08, 0, F + 0.252), bevel=0.003)
    for s in (1, -1):
        p.box('CC_CAB_Pearl', (0.60, 0.004, 0.004), (0.10, s * 0.078, F + 0.24))
    d = CON['display']
    s_, c_ = math.sin(math.radians(d['tiltDeg'])), math.cos(math.radians(d['tiltDeg']))
    A = Matrix.Translation(b3(d['center'])) @ Matrix(((0, c_, s_), (-1, 0, 0), (0, -s_, c_))).to_4x4()
    v0 = set(p.bm.verts)
    # static support (display frame): from under the dash lip to the bezel back; the bezel itself is the separate
    # Cab_Display_Bezel under Cab_Display_Anchor, which turns toward the rider at runtime
    p.box('CC_CAB_Metal', (0.05, 0.178, 0.028), (0, 0.101, -0.02), bevel=0.008, segs=2)
    p.cyl('CC_CAB_Metal', 0.026, 0.006, (0, 0.016, -0.02), rot=(math.pi / 2, 0, 0), segs=24)        # dock puck
    bmesh.ops.transform(p.bm, matrix=A, verts=added(p.bm, v0))
    bmesh.ops.recalc_face_normals(p.bm, faces=p.bm.faces[:])
    for key in ('L', 'R'):
        seat(p, b3(CON['seats'][key]['hip']))
    return p


def section(a, dF, dB, n, M, dens):
    """Closed superellipse section (v lateral, w forward) with M points placed by density-weighted arc length,
    starting on the +v side and running through the front (+w). Returns [(v, w, sin_theta)]."""
    K = 960
    raw = []
    for k in range(K):
        th = 2 * math.pi * k / K
        c, sn = math.cos(th), math.sin(th)
        raw.append((a * math.copysign(abs(c) ** (2 / n), c),
                    (dF if sn >= 0 else dB) * math.copysign(abs(sn) ** (2 / n), sn), sn))
    acc = [0.0]
    for k in range(K):
        (v0, w0, s0), (v1, w1, s1) = raw[k], raw[(k + 1) % K]
        acc.append(acc[-1] + math.hypot(v1 - v0, w1 - w0) * dens(abs(v0 + v1) / 2, (s0 + s1) / 2))
    out, j = [], 0
    for i in range(M):
        tgt = acc[-1] * i / M
        while acc[j + 1] < tgt:
            j += 1
        f = (tgt - acc[j]) / max(acc[j + 1] - acc[j], 1e-12)
        (v0, w0, s0), (v1, w1, s1) = raw[j], raw[(j + 1) % K]
        out.append((v0 + (v1 - v0) * f, w0 + (w1 - w0) * f, s0 + (s1 - s0) * f))
    return out


def seat_density(iv):
    """More points on the sitting face, and many around the pad's edge seam at |v| = iv."""
    return lambda av, sn: 1.0 + 1.6 * smoothstep(-0.1, 0.4, sn) + (2.6 * math.exp(-((av - iv) / 0.02) ** 2)
                                                                     if sn > 0 else 0.0)


def stations_with(lo, hi, n, marks, offs=(-0.010, -0.0055, -0.0025, 0.0, 0.0025, 0.0055, 0.010), gap=0.0016):
    """Even stations plus a cluster around every seam mark, so the grooves are actually sampled."""
    xs = sorted(set([float(x) for x in np.linspace(lo, hi, n)] +
                    [c + o for c in marks for o in offs if lo < c + o < hi]))
    out = [xs[0]]
    for x in xs[1:]:
        if x - out[-1] > gap:
            out.append(x)
    out[-1] = xs[-1]
    return out


def grooves(t, centres, width=0.0042):
    return sum(math.exp(-((t - c) / width) ** 2) for c in centres)


def pillows(t, bounds):
    """Rounded crown on each upholstery segment between seams (0 at the seams, 1 mid-segment)."""
    for a, b in zip(bounds, bounds[1:]):
        if a <= t <= b:
            return math.sin(math.pi * (t - a) / (b - a)) ** 0.5
    return 0.0


def bolster(eb):
    return math.sin(math.pi / 2 * min(eb / 0.6, 1.0)) ** 1.5


def sculpt_loft(p, rows):
    """rows: list of rings [(world point, ivory flag)], all the same length; end rings closed with fans."""
    bm = p.bm
    V = [[bm.verts.new(pt) for (pt, _) in r] for r in rows]
    m = len(rows[0])
    faces = []
    for i in range(len(V) - 1):
        for j in range(m):
            k = (j + 1) % m
            f = bm.faces.new((V[i][j], V[i][k], V[i + 1][k], V[i + 1][j]))
            n_iv = rows[i][j][1] + rows[i][k][1] + rows[i + 1][k][1] + rows[i + 1][j][1]
            f.material_index = p.mi('CC_CAB_Seat' if n_iv >= 3 else 'CC_CAB_Trim')
            faces.append(f)
    for R in (V[0], V[-1]):
        cv = bm.verts.new(sum((v.co for v in R), Vector()) / m)
        for j in range(m):
            f = bm.faces.new((cv, R[j], R[(j + 1) % m]))
            f.material_index = p.mi('CC_CAB_Trim')
            faces.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=faces)


SEAT_DATA = {}                           # occupant reference points per seat, filled by seat()


def seat(p, hip):
    """Lounge seat: dark continuous shell with slim dark bolsters, ivory pads with embossed horizontal seams and
    an edge seam, cupped centre on cushion and back, lumbar roll, S-curved back flowing through a neck dip into
    the integrated headrest pad; retracted belt, buckle with a red release."""
    x0, y0 = hip.x, hip.y
    F = CON['seats']['floorY']
    out = 1 if y0 > 0 else -1
    M = 56
    p.box('CC_CAB_Trim', (0.40, 0.36, 0.08), (x0 + 0.06, y0, F + 0.04), bevel=0.015)                # pedestal
    p.box('CC_CAB_Trim', (0.56, 0.50, 0.05), (x0 + 0.07, y0, F + 0.095), bevel=0.02, segs=2)        # base tray
    # ---- cushion: lofted rear-to-front along x, section in (v, z)
    gx = (-0.064, 0.044, 0.152)
    padx = (-0.183, -0.064, 0.044, 0.152, 0.292)
    rows = []
    for x in stations_with(-0.21, 0.33, 40, gx):
        s = (x + 0.21) / 0.54
        e = 1.0
        if s > 0.84:
            e = max(1 - ((s - 0.84) / 0.16) ** 2, 0.0) ** 0.5
        elif s < 0.08:
            e = max(1 - ((0.08 - s) / 0.08) ** 2, 0.0) ** 0.5
        e = max(e, 0.12)
        a = (0.25 - 0.012 * s) * (0.55 + 0.45 * e)
        top, bot = 0.422 + 0.030 * s, 0.33
        hb = (top - bot) / 2 * (0.35 + 0.65 * e)
        zc = (top + bot) / 2 - (1 - e) * 0.03
        iv = min(0.150, a * 0.62)
        body = smoothstep(0.04, 0.15, s) * (1 - smoothstep(0.80, 0.95, s))
        ring = []
        for (v, w, sn) in section(a, hb, hb, 3.0, M, seat_density(iv)):
            av = abs(v)
            z = zc + w
            if sn > 0:
                ti = av / iv
                eb = min(max((av - iv) / max(a - iv, 1e-6), 0.0), 1.0)
                pad = 1 - smoothstep(0.82, 1.0, ti)
                d = (0.034 * body * bolster(eb) * (av > iv)
                     - 0.011 * body * max(1 - ti * ti, 0.0)
                     - 0.009 * math.exp(-((s - 0.32) / 0.17) ** 2) * max(1 - ti * ti, 0.0)
                     - 0.0065 * body * math.exp(-((av - iv) / 0.0055) ** 2)
                     + (0.0055 * pillows(x, padx) - 0.0085 * grooves(x, gx)) * pad)
                z += smoothstep(0.0, 0.45, sn) * d
            ring.append((Vector((x0 + x, y0 + v, z)), sn > 0.25 and av < iv and 0.04 < s < 0.95))
        rows.append(ring)
    sculpt_loft(p, rows)
    # ---- backrest + integrated headrest: S-curved spine, section in (v, w) normal to it
    TH = lerp_tab([(0.0, 9), (0.25, 12), (0.45, 18), (0.60, 22), (0.68, 18), (0.80, 11), (0.92, 8)])
    A = Spline([(0.0, 0.245), (0.20, 0.255), (0.42, 0.262), (0.54, 0.256), (0.60, 0.226), (0.645, 0.170),
                (0.69, 0.150), (0.78, 0.158), (0.86, 0.155), (0.92, 0.140)])
    DF = Spline([(0.0, 0.046), (0.50, 0.044), (0.60, 0.038), (0.645, 0.030), (0.70, 0.040), (0.80, 0.046),
                 (0.92, 0.044)])
    DB = Spline([(0.0, 0.056), (0.50, 0.052), (0.60, 0.046), (0.645, 0.038), (0.70, 0.046), (0.80, 0.050),
                 (0.92, 0.046)])
    IV = lerp_tab([(0.0, 0.150), (0.55, 0.150), (0.62, 0.118), (0.66, 0.098), (0.70, 0.104), (0.92, 0.100)])
    gb = (0.125, 0.240, 0.355, 0.470, 0.785)
    padb = (0.025, 0.125, 0.240, 0.355, 0.470, 0.585)
    pos, uprev, frames = Vector((x0 - 0.17, y0, 0.375)), 0.0, []
    for u in stations_with(0.0, 0.92, 60, gb):
        n_ = max(1, int((u - uprev) / 0.002))
        h = (u - uprev) / n_
        for k in range(n_):
            th = math.radians(TH(uprev + (k + 0.5) * h))
            pos = pos + Vector((-math.sin(th), 0, math.cos(th))) * h
        uprev = u
        th = math.radians(TH(u))
        frames.append((u, pos.copy(), Vector((math.cos(th), 0, math.sin(th)))))
    def front_at(u):
        fr = min(frames, key=lambda f_: abs(f_[0] - u))
        return fr[1] + fr[2] * (DF(fr[0]) + 0.004), fr[2]
    hr, hf = front_at(0.79)
    SEAT_DATA['L' if y0 > 0 else 'R'] = dict(cushionTop=Vector((x0, y0, 0.425)), backAngleDeg=TH(0.30),
                                             headrestFront=hr, headFwd=hf, shoulder=front_at(0.52)[0])
    rows = []
    for (u, P, fwd) in frames:
        e = 1.0
        if u > 0.83:
            e = max(1 - ((u - 0.83) / 0.09) ** 2, 0.0) ** 0.5
        if u < 0.03:
            e = min(e, max(1 - ((0.03 - u) / 0.03) ** 2, 0.0) ** 0.5)
        e = max(e, 0.12)
        a = A(u) * (0.5 + 0.5 * e)
        iv = min(IV(u), a * 0.70)
        torso = smoothstep(0.03, 0.10, u) * (1 - smoothstep(0.50, 0.60, u))
        head = smoothstep(0.70, 0.76, u) * (1 - smoothstep(0.86, 0.90, u))
        live = u > 0.03 and e > 0.5
        ring = []
        for (v, w, sn) in section(a, DF(u) * e, DB(u) * e, 3.0, M, seat_density(iv)):
            av = abs(v)
            if sn > 0:
                ti = av / iv
                eb = min(max((av - iv) / max(a - iv, 1e-6), 0.0), 1.0)
                pad = 1 - smoothstep(0.82, 1.0, ti)
                d = (0.040 * torso * bolster(eb) * (av > iv)
                     - 0.012 * (torso + 0.4 * head) * max(1 - ti * ti, 0.0)
                     + 0.022 * math.exp(-((u - 0.20) / 0.075) ** 2) * pad
                     - 0.016 * math.exp(-((u - 0.645) / 0.032) ** 2)
                     + 0.009 * math.exp(-((u - 0.79) / 0.05) ** 2) * pad
                     - (0.0065 * math.exp(-((av - iv) / 0.0055) ** 2) if live else 0.0)
                     + (0.0055 * pillows(u, padb) - 0.0085 * grooves(u, gb)) * pad)
                w += smoothstep(0.0, 0.45, sn) * d
            ring.append((P + Vector((0, v, 0)) + fwd * w, sn > 0.25 and av < iv and live))
        rows.append(ring)
    sculpt_loft(p, rows)
    # ---- buckle with a red release, inboard
    yb = y0 - out * 0.262
    p.box('CC_CAB_Trim', (0.030, 0.022, 0.12), (x0 - 0.06, yb, 0.345), bevel=0.008, segs=2)
    p.box('CC_CAB_Metal', (0.036, 0.024, 0.062), (x0 - 0.05, yb, 0.43), bevel=0.006, segs=2)
    p.box('CC_CAB_Buckle_Red', (0.018, 0.026, 0.016), (x0 - 0.05, yb, 0.462), bevel=0.003, segs=1)


def door_card(sh, side):
    """Molded inner door lining (world coords, door closed, before the door moves into pivot space): belt-rail roll,
    sculpted armrest with a polished pull, seamed ivory panel, pearl line, pocket bin and edge beads."""
    bvh = BVHTree.FromBMesh(sh.bm)

    def path_strip(m, pts, prof, cap=True, taper=None):
        P = []
        for (x, z) in pts:
            pt, _ = project(bvh, (x, side * 0.30, z), (0, side, 0))
            if pt is not None:
                P.append((x, z, pt))
        if len(P) < 2:
            return
        loops = []
        for i, (x, z, h) in enumerate(P):
            k = taper(i / (len(P) - 1)) if taper else 1.0
            xa, za = P[max(i - 1, 0)][:2]
            xb, zb = P[min(i + 1, len(P) - 1)][:2]
            L = math.hypot(xb - xa, zb - za) or 1.0
            qx, qz = -(zb - za) / L, (xb - xa) / L
            loops.append([(h.x + qx * dz * k, h.y - side * dy * k, h.z + qz * dz * k) for (dy, dz) in prof])
        sh.loft(m, loops, closed=True, cap0=cap, cap1=cap)

    def line(f, x0, x1, n):
        return [(x, f(x)) for x in np.linspace(x0, x1, n)]
    xf = lambda z, m: door_front(z) - m
    xr = lambda z, m: door_rear(z) + m
    zr = lambda x: Z_B(x) - 0.048
    path_strip('CC_CAB_Trim', line(zr, xr(0.86, 0.035), min(xf(0.86, 0.12), 0.835), 44),
               [(0, -0.030), (0.018, -0.028), (0.032, -0.016), (0.038, 0.0), (0.034, 0.014), (0.022, 0.024),
                (0.006, 0.028), (0, 0.028)],
               taper=lambda f: 1 - 0.8 * smoothstep(0.80, 1.0, f))      # belt-rail roll, clear of the kick panel
    path_strip('CC_CAB_Pearl', line(lambda x: Z_B(x) - 0.088, xr(0.82, 0.05), xf(0.82, 0.07), 40),
               [(0.0, -0.004), (0.008, -0.004), (0.008, 0.004), (0.0, 0.004)])                 # pearl line
    zi = 0.715
    path_strip('CC_CAB_Seat', line(lambda x: zi, xr(zi, 0.06), xf(zi, 0.13), 32),
               [(0, -0.052), (0.009, -0.049), (0.0145, -0.036), (0.0155, -0.010), (0.010, -0.003), (0.010, 0.003),
                (0.0155, 0.010), (0.0145, 0.036), (0.009, 0.049), (0, 0.052)])                 # seamed ivory panel
    za = lambda x: 0.585 + 0.05 * (x + 0.32) / 0.88
    path_strip('CC_CAB_Trim', line(za, -0.32, 0.56, 32),
               [(0, -0.040), (0.030, -0.036), (0.055, -0.022), (0.062, -0.004), (0.060, 0.012), (0.050, 0.022),
                (0.025, 0.026), (0, 0.026)])                                                   # sculpted armrest
    path_strip('CC_CAB_Metal', line(za, 0.16, 0.46, 16),
               [(0.028, 0.026), (0.052, 0.0235), (0.052, 0.033), (0.028, 0.0355)])            # polished pull
    path_strip('CC_CAB_Trim', line(lambda x: 0.43, xr(0.43, 0.07), min(0.70, xf(0.43, 0.13)), 28),
               [(0, -0.075), (0.020, -0.072), (0.038, -0.050), (0.046, -0.012), (0.047, 0.004), (0.040, 0.006),
                (0.036, -0.010), (0.028, -0.045), (0.012, -0.062), (0, -0.064)])              # pocket bin
    bead = [(0, -0.010), (0.010, -0.008), (0.014, 0.0), (0.010, 0.008), (0, 0.010)]
    zs = np.linspace(0.40, 0.84, 20)
    path_strip('CC_CAB_Trim', [(xr(z, 0.03), z) for z in zs], bead)                           # rear edge bead
    path_strip('CC_CAB_Trim', [(xf(z, 0.10), z) for z in zs], bead)                           # front edge bead


# ================================================================ assembly

def build():
    cc.reset()
    materials()
    col = cc.collection('TRACE_Cab')
    root = cc.empty('CC_Cab', col)

    raw = build_shell().finalize(col, smooth_angle=24.0)
    cutter = arch_cutter(col)
    me = boolean_diff(raw, cutter)
    bpy.data.objects.remove(raw)
    bpy.data.objects.remove(cutter)
    body = part_from_mesh('Cab_Body', me)
    log(f'shell + arches: {len(body.bm.faces)} faces; KF={KF:.3f} KR={KR:.3f} Y_DLO={Y_DLO:.3f}')
    for co, no in cut_planes():
        cut_plane(body.bm, co, no)
    for co, no, region in rear_arc_cuts():
        cut_plane(body.bm, co, no, region)
    classify(body)
    bvh = BVHTree.FromBMesh(body.bm)
    lights = build_lights(bvh)

    glassy = ('CC_CAB_Glass_Black', 'CC_CAB_Glass_Clear')
    parts = split(body, [
        ('Cab_Body', lambda d, m: d == 0 and m not in glassy),
        ('Cab_Glass', lambda d, m: d == 0 and m in glassy),
        ('Cab_Door_L_Shell', lambda d, m: d == 1 and m not in glassy),
        ('Cab_Door_L_Glass', lambda d, m: d == 1 and m in glassy),
        ('Cab_Door_R_Shell', lambda d, m: d == -1 and m not in glassy),
        ('Cab_Door_R_Glass', lambda d, m: d == -1 and m in glassy),
    ])
    P = {p.name: p for p in parts}
    body.bm.free()

    B = P['Cab_Body']
    B.bm.normal_update()
    nrm0 = {v: v.normal.copy() for v in B.bm.verts}
    zl = B.bm.faces.layers.int.get('zone')
    roof = [f for f in B.bm.faces if f[zl] == 2]
    pill = [f for f in B.bm.faces if f[zl] == 1]
    ap = boundary(B, lambda e, lay: e[lay] == 1)
    rimv = {v for e in ap for v in e.verts}
    nbr = {}
    for e in ap:
        a_, b_ = e.verts
        nbr.setdefault(a_, []).append(b_)
        nbr.setdefault(b_, []).append(a_)
    jv, jf = extrude_edges(B, ap, 0.06, lambda c: 'CC_CAB_Trim', nrm=nrm0)
    orient_like_neighbors(jf)
    partner = {}
    for v in jv:
        for e in v.link_edges:
            o = e.other_vert(v)
            if o in rimv:
                partner[o] = v
    seal = (nbr, partner)              # the weatherstrip is built once the closed doors exist (it is fitted to them)
    jv = set(jv)
    rim = [e for e in B.bm.edges if e.is_boundary and all(v in jv and v.co.z < Z_B(v.co.x) + 0.01 for v in e.verts)]
    _, jf2 = extrude_edges(B, rim, 0.09, lambda c: 'CC_CAB_Trim',
                           nrm={v: Vector((0, 1 if v.co.y > 0 else -1, 0)) for e in rim for v in e.verts})
    orient_like_neighbors(jf2)
    offset_copy(B, roof, 0.025, 'CC_CAB_Headliner', nrm=nrm0)
    offset_copy(B, pill, 0.025, 'CC_CAB_Trim', nrm=nrm0)
    build_details(B, bvh)
    G = P['Cab_Glass']
    _, gf = extrude_edges(G, boundary(G), 0.025, lambda c: 'CC_CAB_Jamb')
    orient_like_neighbors(gf)
    for key in ('L', 'R'):
        sh, gl = P[f'Cab_Door_{key}_Shell'], P[f'Cab_Door_{key}_Glass']
        bnd = boundary(sh)
        # Codex t10 collision-solver offset: per-vertex vectors, deliberately not renormalised. With depth 0.10 the
        # inner card is the outer skin squashed toward |y| = 0.75 (x0.45), z = 0.45 (x0.84) and x = 0.16 (x0.97):
        # a positive affine map, so it cannot fold through the belt crease the way a 10 cm normal offset does.
        nrm = {v: Vector((.03 * (v.co.x - .16), .55 * (v.co.y - (.75 if v.co.y > 0 else -.75)), .16 * (v.co.z - .45)))
               / .10 for v in sh.bm.verts}
        cache, nrm = offset_copy(sh, list(sh.bm.faces), 0.10, 'CC_CAB_Trim', nrm=nrm)
        newv, _ = extrude_edges(sh, bnd, 0.10, lambda c: 'CC_CAB_Trim' if c.z > Z_B(c.x) - 0.02 else 'CC_CAB_Jamb',
                                nrm=nrm)
        bmesh.ops.remove_doubles(sh.bm, verts=list(newv) + list(cache.values()), dist=1e-5)
        bmesh.ops.recalc_face_normals(sh.bm, faces=sh.bm.faces[:])
        gnrm = {v: Vector((.015 * (v.co.x - .12), .006 if v.co.y > 0 else -.006, .02 * (v.co.z - .825))) / .012
                for v in gl.bm.verts}
        _, gf = extrude_edges(gl, boundary(gl), 0.012, lambda c: 'CC_CAB_Jamb', nrm=gnrm)
        orient_like_neighbors(gf)
        door_card(sh, 1 if key == 'L' else -1)
    weatherstrip(B, *seal, doors=[P[f'Cab_Door_{k}_{kind}'] for k in ('L', 'R') for kind in ('Shell', 'Glass')])

    tidy_creases(sharpen_hood(prune(B).finalize(col, parent=root, smooth_angle=24.0)))
    prune(G).finalize(col, parent=root, smooth_angle=40.0)
    lights.finalize(col, parent=root, smooth_angle=40.0)
    build_interior().finalize(col, parent=root, smooth_angle=35.0)

    for key in ('L', 'R'):
        dc = CON['doors'][key]
        pv = b3(dc['pivot'])
        piv = empty(dc['node'], col, root, loc=pv)
        for kind in ('Shell', 'Glass'):
            prt = P[f'Cab_Door_{key}_{kind}']
            translate(prt, -pv)
            ob_ = prune(prt).finalize(col, parent=piv, smooth_angle=24.0 if kind == 'Shell' else 40.0)
            if kind == 'Shell':
                tidy_creases(ob_)

    for key in ('FL', 'FR', 'RL', 'RR'):
        w = CON['wheels'][key]
        c = b3(w['center'])
        parent, loc = root, c
        if 'steer' in w:
            parent, loc = empty(w['steer'], col, root, loc=c), Vector((0, 0, 0))
        ob = build_wheel(w['spin'], mirror=(c.y < 0)).finalize(col, parent=parent, smooth_angle=35.0)
        ob.location = loc

    d = CON['display']
    s, c_ = math.sin(math.radians(d['tiltDeg'])), math.cos(math.radians(d['tiltDeg']))
    anchor = empty('Cab_Display_Anchor', col, root, loc=b3(d['center']),
                   quat=Matrix(((0, c_, s), (-1, 0, 0), (0, -s, c_))).to_quaternion())
    sw, sh_ = d['width'] / 2, d['height'] / 2
    scr = cc.Part('Cab_Display_Screen')
    f = scr.bm.faces.new([scr.bm.verts.new(v) for v in ((-sw, 0, -sh_), (sw, 0, -sh_), (sw, 0, sh_), (-sw, 0, sh_))])
    f.material_index = scr.mi('CC_CAB_Screen')
    uv = scr.bm.loops.layers.uv.verify()
    for l in f.loops:
        l[uv].uv = (l.vert.co.x / (2 * sw) + 0.5, l.vert.co.z / (2 * sh_) + 0.5)
    scr.finalize(col, parent=anchor)
    bz = cc.Part('Cab_Display_Bezel')                       # anchor-local, identity transform, moves with the screen
    bz.box('CC_CAB_Trim', (d['width'] + 0.022, 0.016, d['height'] + 0.022), (0, 0.0095, 0), bevel=0.006, segs=2)
    bz.finalize(col, parent=anchor)

    for key, nm in (('eyeLeft', 'Cab_Eye_L'), ('eyeRight', 'Cab_Eye_R')):
        e = CON['cameras'][key]
        pos, tgt = b3(e['position']), b3(e['lookAt'])
        empty(nm, col, root, loc=pos, quat=(tgt - pos).to_track_quat('Y', 'Z'))
    return root, col


def weatherstrip(B, nbr, partner, doors=(), t0=0.022, t1=0.050, bulge=0.0075, margin=0.002):
    """D-section seal on the aperture jamb wall, t0..t1 deep, bulging into the opening; from the bottom of the
    front edge over the roof rail and down the rear edge. Each profile point's bulge is limited to the measured gap
    to the closed door minus `margin`, so the seal never touches the door."""
    trees = [BVHTree.FromBMesh(d.bm) for d in doors]

    def room(P0, m):
        best = 0.05
        for tr in trees:
            hit = tr.ray_cast(P0, m, 0.05)
            if hit[0] is not None:
                best = min(best, hit[3])
        return best
    seen = set()
    for start in list(nbr):
        if start in seen or len(nbr[start]) != 2:
            continue
        loop, prev, cur = [start], None, start
        while True:
            seen.add(cur)
            nxt = [w for w in nbr[cur] if w is not prev]
            if not nxt or nxt[0] is start or nxt[0] in seen:
                break
            prev, cur = cur, nxt[0]
            loop.append(cur)
        if len(loop) < 20:
            continue
        i0 = min(range(len(loop)), key=lambda i: loop[i].co.z)
        loop = loop[i0:] + loop[:i0]
        keep = [v for v in loop if v.co.z > Z3(v.co.x) + 0.07 and v in partner]
        if len(keep) < 10:
            continue
        C = sum((v.co for v in loop), Vector()) / len(loop)
        prof = [(t0 + (t1 - t0) * k / 8, bulge * math.sin(math.pi * k / 8) ** 0.6) for k in range(9)]
        prof += [(t1, -0.0015), (t0, -0.0015)]
        rings = []
        for i, v in enumerate(keep):
            u = (partner[v].co - v.co).normalized()
            T = (keep[min(i + 1, len(keep) - 1)].co - keep[max(i - 1, 0)].co).normalized()
            m = T.cross(u).normalized()
            if m.dot(C - v.co) < 0:
                m = -m
            rings.append([tuple(v.co + u * t + m * (min(b, max(room(v.co + u * t, m) - margin, 0.0006)) if b > 0 else b))
                          for (t, b) in prof])
        B.loft('CC_CAB_Trim', rings, closed=True, cap0=True, cap1=True)


CREASE_RULES = [            # designed crease line, x-range, angle (deg) -> sharp?
    ('shoulder', 'Y_1', 'Z_1', (-3.0, 3.0), lambda a: a >= 45.0),
    ('belt-front', 'Y_B', 'Z_B', (0.9, 3.0), lambda a: True),
    ('belt-rear', 'Y_B', 'Z_B', (-3.0, -0.6), lambda a: a > 12.0),
    ('sill', 'Y_3', 'Z3', (-3.0, 3.0), lambda a: a >= 30.0),
]


def tidy_creases(ob):
    """Shade each designed crease line consistently along its length. Auto-smooth by angle flips a crease where
    its dihedral angle wanders around the threshold, which shows as notches and kinks in the highlights."""
    bpy.context.view_layer.update()
    me, M = ob.data, ob.matrix_world
    attr = me.attributes.get('sharp_edge') or me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
    ef = {}
    for p_ in me.polygons:
        for k in p_.edge_keys:
            ef.setdefault(k, []).append(p_.index)
    lut = {e.key: e.index for e in me.edges}
    W = [M @ v.co for v in me.vertices]
    rules = [(nm, globals()[ys], globals()[zs], xr, f) for (nm, ys, zs, xr, f) in CREASE_RULES]
    n = 0
    for k, fs in ef.items():
        if len(fs) != 2:
            continue
        a, b = W[k[0]], W[k[1]]
        if abs(a.x - b.x) < 0.003:
            continue
        xm = (a.x + b.x) / 2
        for nm, Y, Z, (x0, x1), want in rules:
            if x0 <= xm <= x1 and all(abs(abs(v.y) - Y(v.x)) < 0.008 and abs(v.z - Z(v.x)) < 0.008 for v in (a, b)):
                attr.data[lut[k]].value = want(math.degrees(me.polygons[fs[0]].normal.angle(me.polygons[fs[1]].normal)))
                n += 1
                break
    log(f'{ob.name}: {n} crease edges shaded consistently')
    return ob


def sharpen_hood(ob):
    """Mark the angular hood creases sharp (they are below the auto-smooth angle) for crisp highlights."""
    me = ob.data
    paint = [i for i, m in enumerate(me.materials) if m.name == 'CC_CAB_Paint']
    if not paint:
        return ob
    attr = me.attributes.get('sharp_edge') or me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
    ef = {}
    for p in me.polygons:
        if p.material_index == paint[0]:
            for k in p.edge_keys:
                ef.setdefault(k, []).append(p.index)
    lut = {e.key: e.index for e in me.edges}
    n = 0
    for k, fs in ef.items():
        if len(fs) != 2:
            continue
        a, b = (me.vertices[i].co for i in k)
        mid = (a + b) / 2
        if mid.x < X_COWL + 0.08 or mid.x > X_NZ - 0.02 or mid.z < 0.60:
            continue
        if abs(abs(mid.y) - (1 - HOOD_U) * Y_B(mid.x)) > 0.03:
            continue
        ang = me.polygons[fs[0]].normal.angle(me.polygons[fs[1]].normal)
        if math.radians(2.5) < ang < math.radians(24):
            attr.data[lut[k]].value = True
            n += 1
    log(f'hood creases marked sharp: {n} edges')
    return ob


def display_sweep(col, slide=0.098):
    """Codex runtime screen turn: yaw +phi about cab up (three +Y = Blender +Z) at the anchor, then slide along -X.
    Minimum distance from bezel + screen to every static mesh and the closed doors, per final yaw."""
    bpy.context.view_layer.update()
    anchor = bpy.data.objects['Cab_Display_Anchor']
    movers = list(anchor.children)
    verts, polys = [], []
    for o in col.objects:
        if o.type != 'MESH' or o in movers or o.name.startswith('Cab_Wheel'):
            continue
        M, base = o.matrix_world, len(verts)
        verts += [M @ v.co for v in o.data.vertices]
        polys += [[base + i for i in p_.vertices] for p_ in o.data.polygons]
    tree = BVHTree.FromPolygons(verts, polys)
    pts = [o.matrix_world @ v.co for o in movers for v in o.data.vertices]
    piv = anchor.matrix_world.translation.copy()
    out = {}
    for deg in range(0, 61, 10):
        R = Matrix.Rotation(math.radians(deg), 3, 'Z')
        out[deg] = round(min(tree.find_nearest(piv + R @ (q - piv) + Vector((-slide, 0, 0)))[3] for q in pts), 4)
    return out


def occupant_report(col):
    """Seated-occupant clearances for avatar placement (three.js coords, metres; doors closed). Head centre 0.10 m
    ahead of the headrest pad, head top 0.12 m above that; distances are rays to the first cabin surface."""
    bpy.context.view_layer.update()
    verts, polys = [], []
    for o in col.objects:
        if o.type != 'MESH' or o.name.startswith('Cab_Wheel'):
            continue
        M, base = o.matrix_world, len(verts)
        verts += [M @ v.co for v in o.data.vertices]
        polys += [[base + i for i in p_.vertices] for p_ in o.data.polygons]
    tree = BVHTree.FromPolygons(verts, polys)

    def ray(o, d):
        hit = tree.ray_cast(o, Vector(d).normalized(), 3.0)
        return round(hit[3], 3) if hit[0] is not None else None
    t3 = lambda v: [round(v.x, 3), round(v.z, 3), round(-v.y, 3)]
    out = {}
    for key, sd in sorted(SEAT_DATA.items()):
        sg = 1 if key == 'L' else -1
        y0 = sd['cushionTop'].y
        head = sd['headrestFront'] + sd['headFwd'] * 0.10
        top = head + Vector((0, 0, 0.12))
        out[key] = dict(backAngleDeg=round(sd['backAngleDeg'], 1), headCentre=t3(head), headTop=t3(top),
                        headroomAboveHeadTop=ray(top, (0, 0, 1)),
                        kneeForwardClear=ray(Vector((0.50, y0, 0.62)), (1, 0, 0)),
                        dashAboveKnee=ray(Vector((0.72, y0, 0.62)), (0, 0, 1)),
                        shoulderToDoorCard=ray(Vector((sd['shoulder'].x + 0.06, y0 + sg * 0.23, 0.95)), (0, sg, 0)),
                        hipToHipCentres=round(2 * abs(y0), 3))
    return out


def door_envelope(col):
    """Sweep the door vertices through the contract motion (three.js coords)."""
    out = {}
    for key in ('L', 'R'):
        dc = CON['doors'][key]
        pv, ax = b3(dc['pivot']), b3(dc['axis']).normalized()
        vs = []
        for o in col.objects:
            if o.type == 'MESH' and o.name.startswith(f'Cab_Door_{key}_'):
                vs += [Vector(v.co) for v in o.data.vertices]
        mx = [-9.0, -9.0, -9.0]
        low = 9.0
        for th in np.linspace(0, dc['thetaOpen'], 15):
            q = Quaternion(ax, th)
            for v in vs[::2]:
                w = pv + q @ v
                mx = [max(mx[0], w.x), max(mx[1], w.z), max(mx[2], abs(w.y))]
                if th == dc['thetaOpen'] and -0.4 < w.x < 0.4:
                    low = min(low, w.z)
        out[key] = dict(maxX=round(mx[0], 3), maxY=round(mx[1], 3), maxAbsZ=round(mx[2], 3),
                        openLowEdgeNearSeatY=round(low, 3))
    return out


# ================================================================ previews

def look_studio(col):
    cc.dusk_world(0.45)

    def rect(name, color, power, loc, target, sx, sy):
        l = bpy.data.lights.new(name, 'AREA')
        l.shape = 'RECTANGLE'
        l.size, l.size_y = sx, sy
        l.color = cc.hexlin(color)
        l.energy = power
        o = bpy.data.objects.new(name, l)
        col.objects.link(o)
        o.location = Vector(loc)
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    rect('Soft_Top', '#ffffff', 900, (0.0, 0.0, 4.2), (0, 0, 0), 5.5, 2.2)
    rect('Strip_R', '#e8f0ff', 420, (0.4, -3.6, 1.6), (0, 0, 0.7), 6.0, 0.35)
    rect('Strip_L', '#e8f0ff', 300, (-0.4, 3.6, 1.8), (0, 0, 0.7), 6.0, 0.35)
    rect('Kick_Front', '#fff1de', 200, (5.0, -2.5, 0.9), (0, 0, 0.5), 2.0, 1.0)
    rect('Cabin_Fill', '#ffe2bf', 25, (0.1, 0.0, 1.25), (0.1, 0, 0.3), 0.7, 0.5)
    g = cc.Part('Floor')
    cc.mat('CAB_Floor_Preview', color='#0c0d10', metal=0.0, rough=0.32)
    g.box('CAB_Floor_Preview', (60, 60, 0.1), (0, 0, -0.05))
    g.finalize(col)


def cull_backfaces():
    """Make single-sided materials transparent on backfaces, like three.js FrontSide."""
    for m in bpy.data.materials:
        if not m.use_nodes or not m.use_backface_culling:
            continue
        nt = m.node_tree
        out = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial'), None)
        if out is None or not out.inputs['Surface'].links:
            continue
        src = out.inputs['Surface'].links[0].from_socket
        geo = nt.nodes.new('ShaderNodeNewGeometry')
        tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        mix = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(geo.outputs['Backfacing'], mix.inputs['Fac'])
        nt.links.new(src, mix.inputs[1])
        nt.links.new(tr.outputs['BSDF'], mix.inputs[2])
        nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])


VIEWS_DEF = {
    'hero':      ((5.6, -4.4, 1.35), (0.2, 0.0, 0.62), 50, False),
    'side':      ((0.0, -9.0, 0.78), (0.0, 0.0, 0.66), 45, False),
    'front':     ((7.5, -1.0, 0.95), (0.0, 0.0, 0.58), 50, False),
    'rear':      ((-5.6, -4.2, 1.6), (-0.3, 0.0, 0.62), 50, False),
    'top':       ((0.01, 0.0, 9.5), (0.0, 0.0, 0.0), 40, False),
    'hero_open': ((6.8, -5.6, 1.6), (0.2, -0.3, 1.05), 36, True),
    'side_open': ((0.4, -10.0, 1.05), (0.1, 0.0, 1.05), 36, True),
    'rear_open': ((-6.4, -5.2, 2.0), (0.1, -0.3, 1.05), 36, True),
    'shelf': ((-0.20, -2.35, 1.30), (-0.55, 0.05, 0.42), 26, True),
    'doorcard': ((-1.25, -1.76, 1.10), (0.69, -0.99, 1.80), 30, True),
    'seat': ((1.15, -2.25, 1.25), (0.0, -0.36, 0.72), 40, True),
    'cabin':     ((0.9, -2.4, 1.75), (0.15, 0.0, 0.62), 28, True),
    'pov':       (None, None, 17, False),
}


def previews(root, col):
    os.makedirs(PREV, exist_ok=True)
    cc.setup_cycles(res=RES, samples=SAMPLES)
    look_studio(col)
    piv = {k: next(o for o in col.objects if o.name == CON['doors'][k]['node']) for k in ('L', 'R')}
    culled = False
    for v in VIEWS:
        if v not in VIEWS_DEF:
            continue
        loc, tgt, lens, opened = VIEWS_DEF[v]
        for k, o in piv.items():
            dc = CON['doors'][k]
            o.rotation_quaternion = Quaternion(b3(dc['axis']).normalized(), dc['thetaOpen'] if opened else 0.0)
        if v == 'pov':
            e = CON['cameras']['eyeRight']
            loc, tgt = tuple(b3(e['position'])), tuple(b3(e['lookAt']))
            if not culled:
                cull_backfaces()
                culled = True
        cam = cc.camera(f'Cam_{v}', loc, tgt, lens=lens, col=col)
        path = os.path.join(PREV, f'cab_{v}.png')
        cc.render(cam, path, bloom=True, threshold=0.85, strength=0.35)
        log(f'wrote {path}')
    for o in piv.values():
        o.rotation_quaternion = (1, 0, 0, 0)


if __name__ == '__main__':
    root, col = build()
    lines, total = cc.report(root)
    print('\n'.join(lines))
    draws = sum(len(o.data.materials) for o in col.objects if o.type == 'MESH' and o.name != 'Floor')
    print(f'TOTAL {total} tris, ~{draws} draws')
    print('door envelope (three.js):', json.dumps(door_envelope(col)))
    print('display turn min clearance m by yaw deg (after -0.098 X):', json.dumps(display_sweep(col)))
    print('occupants (three.js):', json.dumps(occupant_report(col)))
    if EXPORT:
        size = cc.export_glb(root, OUT)
        print(f'exported {OUT} ({size} bytes)')
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'cab.blend'))
    if VIEWS:
        previews(root, col)
    log('done')
