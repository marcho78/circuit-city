"""OMARCHY landmark tower for Circuit City (Claude hero asset).

A stacked-die (HBM-style) tower: terraced squircle tiers of slim rounded die
plates in dark tiled glass, separated by recessed glowing office slivers, on a
colonnade of polished gull-wing leads, crowned by a radial heatsink with
copper heat-pipe ribs, a jade beacon halo and a red aviation light.

Run:
  ~/.local/bin/blender -b --factory-startup --python art/claude/tower.py -- \
      [--export] [--views=main,hero,skyline,base,crown] [--samples=96] [--norender]

Blender axes: X east, Y north, Z up. The tower front faces Blender -Y
(three.js +Z, toward the station). Root CC_Tower sits at the origin.
"""
import sys, os, math, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'lib'))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
import cc

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(key, default=None):
    for a in ARGV:
        if a == key:
            return True
        if a.startswith(key + '='):
            return a.split('=', 1)[1]
    return default


EXPORT = bool(arg('--export', False))
VIEWS = [v for v in str(arg('--views', 'main,hero,skyline,base,crown')).split(',') if v]
SAMPLES = int(arg('--samples', 96))
NORENDER = bool(arg('--norender', False))
OUT = os.path.join(HERE, 'out', 'tower.glb')
BLEND = os.path.join(HERE, 'tower.blend')
PREVDIR = os.path.join(HERE, 'previews')
EYE = (0.0, -47.35, 6.5)
DISP = dict(x0=-10.0, x1=10.0, z0=13.375, z1=24.625, y=-12.1)
T0 = time.time()


def log(*a):
    print('TOWER:', *a, flush=True)


RNG = np.random.default_rng(20261227)

# ------------------------------------------------------------------ textures
U_DIE, NT_DIE, NR_DIE = 30.0, 20, 8        # die glass: 30 m repeat, 1.5 m tiles, 8 die bands
U_SLV, NB_SLV, NR_SLV = 19.2, 12, 4        # office sliver: 1.6 m bays, 4 patterns
U_LOB = 24.0                               # lobby interior repeat (m)


def _grid(W, H, nu, nv):
    u = (np.arange(W) + 0.5) * nu / W
    v = (np.arange(H) + 0.5) * nv / H
    iu = np.floor(u).astype(int)
    iv = np.floor(v).astype(int)
    return iu, u - iu, iv, v - iv


def _blob(E, cx, cy, rx, ry, gain, color=None):
    H, W = E.shape[:2]
    x0, x1 = max(0, int(cx - 2.2 * rx)), min(W, int(cx + 2.2 * rx) + 1)
    y0, y1 = max(0, int(cy - 2.2 * ry)), min(H, int(cy + 2.2 * ry) + 1)
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    g = np.exp(-(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2) ** 1.6).astype(np.float32)
    if color is None:
        E[y0:y1, x0:x1] *= (1.0 - gain * g)[..., None]
    else:
        E[y0:y1, x0:x1] += (gain * g)[..., None] * np.asarray(color, np.float32)


def tex_window():
    """Fallback interiors for CC_WINDOW_Office: NT_DIE bays x NR_DIE floors, 1 cell = 1 bay x 1 floor."""
    W, H = 2048, 1024
    iu, fu, iv, fv = _grid(W, H, NT_DIE, NR_DIE)
    fr_floor = [0.46, 0.58, 0.07, 0.5, 0.38, 0.62, 0.1, 0.45]
    lit = np.zeros((NR_DIE, NT_DIE), np.float32)
    col = np.zeros((NR_DIE, NT_DIE, 3), np.float32)
    blind = np.full((NR_DIE, NT_DIE), 2.0, np.float32)
    for f in range(NR_DIE):
        t = 0
        while t < NT_DIE:
            run = int(RNG.integers(1, 5))
            on = RNG.random() < fr_floor[f]
            cool = RNG.random() < 0.24
            c = (np.array([0.82, 0.9, 1.0]) if cool else np.array([1.0, 0.77, 0.5]) * RNG.uniform(0.92, 1.05))
            inten = RNG.uniform(0.45, 1.0)
            for q in range(t, min(NT_DIE, t + run)):
                if on and RNG.random() > 0.12:
                    lit[f, q] = inten * RNG.uniform(0.85, 1.0)
                    col[f, q] = c
                    if RNG.random() < 0.32:
                        blind[f, q] = RNG.uniform(0.38, 0.78)
            t += run
    L = lit[iv[:, None], iu[None, :]]
    C = col[iv[:, None], iu[None, :]]
    BL = blind[iv[:, None], iu[None, :]]
    FV = np.broadcast_to(fv[:, None], (H, W))
    FU = np.broadcast_to(fu[None, :], (H, W))
    prof = np.where(FV > 0.88, 1.12, np.where(FV > 0.32, 0.6 + 0.45 * (FV - 0.32) / 0.56, 0.4))
    prof = np.where((FV > 0.21) & (FV < 0.3), prof * 0.7, prof)
    fixture = (FV > 0.905) & (FV < 0.93) & (np.abs(FU - 0.5) < 0.3)
    prof = np.where(fixture, 2.7, prof)
    slat = 0.62 + 0.3 * (np.floor(FV * (H / NR_DIE) / 4) % 2)
    prof = np.where((FV > BL) & (FV < 0.885), prof * slat * 0.62, prof)
    E = (C * (L * prof)[..., None]).astype(np.float32)
    cw, ch = W / NT_DIE, H / NR_DIE
    for f in range(NR_DIE):
        for q in range(NT_DIE):
            if lit[f, q] > 0:
                for _ in range(int(RNG.integers(0, 3))):
                    cx = (q + RNG.uniform(0.15, 0.85)) * cw
                    hgt = RNG.uniform(0.2, 0.27)
                    _blob(E, cx, (f + hgt) * ch, 0.06 * cw, hgt * ch * 0.85, 0.5)
                if RNG.random() < 0.25:
                    _blob(E, (q + RNG.uniform(0.1, 0.9)) * cw, (f + 0.18) * ch, 0.1 * cw, 0.16 * ch, 0.45)
            elif RNG.random() < 0.2:
                _blob(E, (q + RNG.uniform(0.2, 0.8)) * cw, (f + 0.3) * ch, 0.09 * cw, 0.05 * ch, 0.22,
                      (0.55, 0.75, 1.0))
    dark = L <= 0
    E[dark] += np.array([0.03, 0.04, 0.055], np.float32)
    E[dark & (FV > 0.88)] += np.array([0.04, 0.045, 0.05], np.float32)
    for f in range(NR_DIE):
        for q in range(NT_DIE):
            if lit[f, q] <= 0 and RNG.random() < 0.3:
                _blob(E, (q + RNG.uniform(0.3, 0.7)) * cw, (f + 0.55) * ch, 0.35 * cw, 0.3 * ch, 0.07,
                      (1.0, 0.8, 0.55))
    edge = (FU < 0.012) | (FU > 0.988)
    E[edge] *= 0.25
    base_t = (np.array([0.018, 0.04, 0.048], np.float32)
              * RNG.uniform(0.7, 1.35, (NR_DIE, NT_DIE, 1)).astype(np.float32))
    B = base_t[iv[:, None], iu[None, :]].copy()
    B[L > 0] = B[L > 0] * 1.6 + 0.02
    return cc.image('T_WindowOffice_Base', B), cc.image('T_WindowOffice_Emit', E)


def mat_tex_mapped(name, base_img, emit_img, strength, scale, metal=0.0, rough=0.5, coat=0.0,
                   coat_rough=0.03):
    """Textured material whose image lookups are scaled by a Mapping node (exports as
    KHR_texture_transform), so the mesh UVs can stay in structural units."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = cc.mat(name, color='#808080', metal=metal, rough=rough, coat=coat, coat_rough=coat_rough)
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
    uvn = nt.nodes.new('ShaderNodeUVMap')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.vector_type = 'POINT'
    mp.inputs['Scale'].default_value = (scale[0], scale[1], 1.0)
    nt.links.new(uvn.outputs['UV'], mp.inputs['Vector'])
    for img, sock in ((base_img, 'Base Color'), (emit_img, 'Emission Color')):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.links.new(mp.outputs['Vector'], t.inputs['Vector'])
        nt.links.new(t.outputs['Color'], p.inputs[sock])
    p.inputs['Emission Strength'].default_value = strength
    return m


def tex_core():
    """Lobby core feature wall: warm timber fins with lit reveals (u: 1 = 12 m, v: 1 = 9.8 m)."""
    W, H = 1024, 256
    x = (np.arange(W) + 0.5) / W * 12.0
    z = (np.arange(H) + 0.5) / H * 9.8
    pan = np.floor(x / 0.6).astype(int)
    tone = RNG.uniform(0.75, 1.15, pan.max() + 1)[pan]
    wood = np.array([0.42, 0.24, 0.12], np.float32)
    B = np.ones((H, W, 3), np.float32) * wood * tone[None, :, None].astype(np.float32)
    grain = (0.92 + 0.08 * np.sin(z[:, None] * 37.0 + pan[None, :] * 1.7)).astype(np.float32)
    B *= grain[..., None]
    rev = ((x % 0.6) < 0.035)
    E = np.zeros_like(B)
    E[:, rev] = (1.0, 0.78, 0.5)
    B[:, rev] = (0.9, 0.7, 0.45)
    E += B * 0.25
    plinth = z < 0.25
    B[plinth] = 0.03
    E[plinth] = 0.0
    return cc.image('T_Core_Base', B), cc.image('T_Core_Emit', E)


def tex_sliver():
    """Recessed amenity band: dark horizontal louvres with warm light leaking through, cove line on top."""
    W, H = 1024, 128
    iu, fu, iv, fv = _grid(W, H, NB_SLV, NR_SLV)
    inten = RNG.uniform(0.35, 1.0, (NR_SLV, NB_SLV)).astype(np.float32)
    dim = RNG.random((NR_SLV, NB_SLV)) < 0.28
    inten[dim] = RNG.uniform(0.05, 0.18, dim.sum())
    warmth = RNG.uniform(0.0, 1.0, (NR_SLV, NB_SLV)).astype(np.float32)
    c_warm = np.array([1.0, 0.70, 0.42], np.float32)
    c_soft = np.array([1.0, 0.86, 0.66], np.float32)
    col = c_warm * (1 - warmth[..., None] * 0.7) + c_soft * (warmth[..., None] * 0.7)
    I = inten[iv[:, None], iu[None, :]]
    C = col[iv[:, None], iu[None, :]]
    FV = np.broadcast_to(fv[:, None], (H, W))
    slat = ((FV * 6.0) % 1.0) < 0.5
    prof = np.where(slat, 0.1, 0.85)
    prof = np.where(FV < 0.1, 0.04, prof)
    prof = np.where(FV > 0.8, 0.05, prof)
    E = C * (I * prof)[..., None]
    cove = (FV > 0.83) & (FV < 0.9)
    E[cove] = np.array([1.0, 0.88, 0.7], np.float32) * 1.15
    mul = (fu < 0.02) | (fu > 0.98)
    E[:, mul] *= 0.3
    B = E * 0.5 + 0.03
    return cc.image('T_Sliver_Base', B.astype(np.float32)), cc.image('T_Sliver_Emit', E.astype(np.float32))


def tex_lobby():
    W, H = 1024, 512             # u covers U_LOB metres, v covers 8.4 m (z 0.6..9.0)
    hm = 8.4
    z = (np.arange(H) + 0.5) / H * hm
    x = (np.arange(W) + 0.5) / W * U_LOB
    warm = np.array([1.0, 0.72, 0.44], np.float32)
    E = np.ones((H, W, 3), np.float32) * warm * 0.42
    lvl = np.where(z < 4.2, z / 4.2, (z - 4.7) / 3.7)
    g = (0.55 + 0.6 * np.clip(lvl, 0, 1) ** 2).astype(np.float32)
    E *= g[:, None, None]
    slab = (z > 4.2) & (z < 4.7)
    E[slab] = 0.03
    under = (z > 4.05) & (z <= 4.2)
    E[under] = np.array([1.0, 0.9, 0.75], np.float32) * 1.4
    top = z > 8.15
    E[top] = np.array([1.0, 0.92, 0.8], np.float32) * 1.25
    colm = (np.abs(((x + 3.0) % 6.0) - 3.0) < 0.28)
    E[:, colm] *= 0.18
    for _ in range(70):
        x0 = int(RNG.integers(0, W))
        w = int(RNG.integers(4, 10))
        base = 0 if RNG.random() < 0.6 else int(4.7 / hm * H)
        hh = int(RNG.uniform(1.5, 1.85) / hm * H)
        E[base:base + hh, x0:x0 + w] *= 0.3
    desk = (z > 0.0) & (z < 1.05)
    E[desk] *= 0.7
    B = E * 0.5 + 0.03
    return cc.image('T_Lobby_Base', B), cc.image('T_Lobby_Emit', E)


def make_materials():
    td = tex_window()
    ts = tex_sliver()
    tl = tex_lobby()
    tc = tex_core()
    cc.mat_tex('CC_Lobby_Wall', base_img=tc[0], emit_img=tc[1], strength=1.6, rough=0.45, coat=0.4,
               coat_rough=0.2)
    cc.mat('CC_Lobby_Floor', color='#3b332b', metal=0.0, rough=0.22, coat=0.6, coat_rough=0.05)
    cc.mat('CC_Lobby_Ceiling', color='#f2e5cf', emit='#ffd7a0', strength=1.1, rough=0.6)
    cc.mat('CC_Bronze', color='#8a5a32', metal=1.0, rough=0.28)
    cc.mat('CC_Glass_Rail', color='#0b1216', metal=0.0, rough=0.05, coat=1.0, coat_rough=0.02)
    mat_tex_mapped('CC_WINDOW_Office', td[0], td[1], 2.0, (1.0 / NT_DIE, 1.0 / NR_DIE),
                   rough=0.06, coat=1.0, coat_rough=0.03)
    cc.mat('CC_Tower_Ti', color='#8b877e', metal=1.0, rough=0.42)
    cc.mat('CC_Tower_Ti_Polished', color='#a39d90', metal=1.0, rough=0.24)
    cc.mat('CC_Tower_Fin', color='#4d4237', metal=1.0, rough=0.4)
    cc.mat_tex('CC_Sliver_Glow', base_img=ts[0], emit_img=ts[1], strength=1.7, rough=0.35)
    cc.mat_tex('CC_Lobby_Glass', base_img=tl[0], emit_img=tl[1], strength=2.6,
               rough=0.08, coat=1.0, coat_rough=0.03)
    cc.mat('CC_Gunmetal', color='#2e3236', metal=1.0, rough=0.24)
    cc.mat('CC_Soffit', color='#17191c', metal=0.2, rough=0.62)
    cc.mat('CC_Roof', color='#1c2023', metal=0.0, rough=0.6)
    cc.mat('CC_Bezel', color='#7f7a70', metal=1.0, rough=0.38)
    cc.mat('CC_Downlight', color='#fff1dc', emit='#ffd9a3', strength=8.0)


# ------------------------------------------------------------------ outlines
NSEG = 128


def resample(P, N):
    Q = np.vstack([P, P[:1]])
    seg = np.linalg.norm(np.diff(Q, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    t = np.linspace(0.0, cum[-1], N, endpoint=False)
    return np.stack([np.interp(t, cum, Q[:, 0]), np.interp(t, cum, Q[:, 1])], 1)


def sell(a, bf, bb, nf, nb, N=NSEG, chamfer=0.0, M=8000):
    """Asymmetric superellipse (front half -Y uses bf/nf), CCW from the back centre."""
    t = np.linspace(0.0, 2 * np.pi, M, endpoint=False) + np.pi / 2
    c, s = np.cos(t), np.sin(t)
    fr = s < 0
    n = np.where(fr, nf, nb)
    b = np.where(fr, bf, bb)
    x = a * np.sign(c) * np.abs(c) ** (2.0 / n)
    y = b * np.sign(s) * np.abs(s) ** (2.0 / n)
    P = np.stack([x, y], 1)
    if chamfer > 0:                      # pin-1 chamfer on the front-left corner
        k = np.array([-1.0, -1.0]) / math.sqrt(2)
        d = P @ k
        over = np.maximum(d - (d.max() - chamfer), 0.0)
        P = P - over[:, None] * k[None, :]
    return resample(P, N)


def onormals(P):
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    return np.stack([T[:, 1], -T[:, 0]], 1)


def arclen(P):
    Q = np.vstack([P, P[:1]])
    return np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])


class Outline:
    def __init__(self, a, bf, bb, nf, nb, chamfer=0.0, N=NSEG):
        self.a, self.bf, self.bb = a, bf, bb
        self.P = sell(a, bf, bb, nf, nb, N=N, chamfer=chamfer)
        self.Nr = onormals(self.P)
        self.cum = arclen(self.P)
        self.L = self.cum[-1]

    def ring(self, d, z):
        Q = self.P + self.Nr * d
        return [(float(q[0]), float(q[1]), float(z)) for q in Q]

    def at(self, s, d=0.0):
        """Point and normal at arc length s (on the base outline), offset d."""
        s = s % self.L
        x = np.interp(s, self.cum, np.append(self.P[:, 0], self.P[0, 0]))
        y = np.interp(s, self.cum, np.append(self.P[:, 1], self.P[0, 1]))
        nx = np.interp(s, self.cum, np.append(self.Nr[:, 0], self.Nr[0, 0]))
        ny = np.interp(s, self.cum, np.append(self.Nr[:, 1], self.Nr[0, 1]))
        nn = math.hypot(nx, ny)
        nx, ny = nx / nn, ny / nn
        return (x + nx * d, y + ny * d), (nx, ny)

    def nearest(self, x, y):
        i = int(np.argmin((self.P[:, 0] - x) ** 2 + (self.P[:, 1] - y) ** 2))
        return self.cum[i]


def loft(part, rings, mats, uvfn=None, cap_top=None, cap_bot=None):
    """Bridge equal-length rings (CCW in plan, listed bottom/back first). Normals face out."""
    bm = part.bm
    uvl = bm.loops.layers.uv.verify() if uvfn is not None else None
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    N = len(rings[0])
    out = []
    for i in range(len(vs) - 1):
        mi = part.mi(mats[i])
        A, B = vs[i], vs[i + 1]
        for j in range(N):
            k = (j + 1) % N
            try:
                f = bm.faces.new((A[j], A[k], B[k], B[j]))
            except ValueError:
                continue
            f.material_index = mi
            if uvfn is not None:
                uv = uvfn(i, j, k)
                if uv is not None:
                    m = {A[j]: uv[0], A[k]: uv[1], B[k]: uv[2], B[j]: uv[3]}
                    for l in f.loops:
                        l[uvl].uv = m[l.vert]
            out.append(f)
    if cap_top:
        f = bm.faces.new(vs[-1])
        f.material_index = part.mi(cap_top)
    if cap_bot:
        f = bm.faces.new(list(reversed(vs[0])))
        f.material_index = part.mi(cap_bot)
    return out, vs


# ------------------------------------------------------------------ die stacks
LOBBY = {}
TAGMAT = {'core': 'CC_Sliver_Glow', 'under': 'CC_Soffit', 'edge': 'CC_Tower_Ti',
          'face': 'CC_WINDOW_Office', 'top': 'CC_Roof', 'band': 'CC_Tower_Ti',
          'soffit': 'CC_Soffit', 'bedge': 'CC_Tower_Ti', 'spandrel': 'CC_Gunmetal',
          'sill': 'CC_Gunmetal', 'head': 'CC_Soffit', 'sgap': 'CC_Epoxy_Black'}
BAY_LOG = []
AS = 2            # arc segments per bullnose
DIE_COUNTER = [0]
GAP_COUNTER = [0]


def poly_at(O, d, cumd, s):
    """Point + normal at arc length s measured along O's ring offset by d (cumd = its arclen)."""
    N = len(O.P)
    fi = float(np.interp(s % cumd[-1], cumd, np.arange(N + 1)))
    i0 = int(math.floor(fi)) % N
    i1 = (i0 + 1) % N
    t = fi - math.floor(fi)
    p = O.P[i0] * (1 - t) + O.P[i1] * t
    n = O.Nr[i0] * (1 - t) + O.Nr[i1] * t
    n = n / np.linalg.norm(n)
    q = p + n * d
    return (float(q[0]), float(q[1])), (float(n[0]), float(n[1]))


def build_stack(part, mpart, O, z0, seq, rb=0.3, taper=0.0, core=0.6, start_d=-3.8,
                top_in=1.2, rbb=0.5, shoulder=0.0, rv=0.45, sp0=0.3, sp1=0.12,
                win=1.5, skip=None, fin_phase=0.0):
    """Stack of rounded die plates with recessed mullioned glazing and glowing gaps.
    seq: list of (kind, height), kind in base|die|gap."""
    offs, k = [], 0
    for kind, h in seq:
        if kind == 'die':
            offs.append(-taper * k)
            k += 1
        elif kind == 'base':
            offs.append(0.0)
        else:
            offs.append(None)
    dies = [i for i, (kd, _) in enumerate(seq) if kd == 'die']
    if dies:
        offs[dies[-1]] -= shoulder
    cores = []
    for i, (kind, h) in enumerate(seq):
        if kind != 'gap':
            cores.append(None)
            continue
        nb = [offs[j] for j in (i - 1, i + 1) if 0 <= j < len(seq) and offs[j] is not None]
        cores.append(min(nb) - rb - core)
    prof, tags, meta = [], [], []
    z = z0
    prof.append(((cores[0] if seq[0][0] == 'gap' else start_d), z))

    def add(d, zz, tag, m=None):
        prof.append((d, zz))
        tags.append(tag)
        meta.append(m)

    gaps, faces = [], []
    top = None
    for i, (kind, h) in enumerate(seq):
        if kind == 'gap':
            c = cores[i]
            add(c, z + h, 'core', ('g', GAP_COUNTER[0] % NR_SLV))
            gaps.append((c, z, z + h))
            GAP_COUNTER[0] += 1
            z += h
            continue
        dk = offs[i]
        r = rbb if kind == 'base' else rb
        zb, zt = z, z + h
        nxt = cores[i + 1] if i + 1 < len(seq) else None
        end_d = nxt if nxt is not None else dk - r - top_in
        add(dk - r, zb, 'soffit' if kind == 'base' else 'under')
        etag = 'bedge' if kind == 'base' else 'edge'
        for s in range(1, AS + 1):
            th = math.radians(-90 + 90 * s / AS)
            add(dk - r + r * math.cos(th), zb + r + r * math.sin(th), etag)
        if kind == 'base':
            add(dk, zt - r, 'band')
        else:
            zf0, zf1 = zb + r + sp0, zt - r - sp1
            Pd = O.P + O.Nr * (dk - rv)
            cumd = arclen(Pd)
            nw = max(8, int(round(cumd[-1] / win)))
            row = DIE_COUNTER[0] % NR_DIE
            uo = float((DIE_COUNTER[0] * 7) % NT_DIE)
            DIE_COUNTER[0] += 1
            zg = zb + r + 0.12
            add(dk, zg, 'spandrel')
            add(dk - 0.05, zg, 'sgap')
            add(dk - 0.05, zg + 0.05, 'sgap')
            add(dk, zg + 0.05, 'sgap')
            add(dk, zf0, 'spandrel')
            add(dk - rv, zf0, 'sill')
            add(dk - rv, zf1, 'face', ('d', row, uo, cumd, nw))
            add(dk, zf1, 'head')
            add(dk, zt - r, 'spandrel')
            faces.append((dk, zf0, zf1, cumd, nw, zb, zt))
            BAY_LOG.append((round(cumd[-1] / nw, 3), round(zf1 - zf0, 3)))
        for s in range(1, AS + 1):
            th = math.radians(90 * s / AS)
            add(dk - r + r * math.cos(th), zt - r + r * math.sin(th), etag)
        add(end_d, zt, 'top')
        top = (dk, zt, r)
        z = zt
    rings = [O.ring(d, zz) for d, zz in prof]
    mats = [TAGMAT[t] for t in tags]
    L, cum = O.L, O.cum

    def uvfn(i, j, kk):
        m = meta[i]
        if m is None:
            return None
        if m[0] == 'd':
            _, row, uo, cumd, nw = m
            Ld = cumd[-1]
            uj = cumd[j] / Ld * nw
            uk = (cumd[kk] if kk != 0 else Ld) / Ld * nw
            u0, u1 = uj + uo, uk + uo          # 1.0 U per structural bay
            v0, v1 = float(row), row + 1.0     # 1.0 V per floor (glazing height)
        else:
            row = m[1]
            uj, uk = cum[j], (cum[kk] if kk != 0 else L)
            u0, u1 = uj / U_SLV, uk / U_SLV
            v0, v1 = row / NR_SLV, (row + 1) / NR_SLV
        return ((u0, v0), (u1, v0), (u1, v1), (u0, v1))

    loft(part, rings, mats, uvfn=uvfn, cap_top='CC_Roof')
    # mullions + deep bronze fins (varied depth, spacing and sunshade rotation)
    nm = 0
    for dk, zf0, zf1, cumd, nw, zb_, zt_ in faces:
        Ld = cumd[-1]
        for w in range(nw):
            s = w * Ld / nw
            (x, y), (nx, ny) = poly_at(O, dk - rv, cumd, s)
            if skip and skip(x, y, zf0, zf1):
                continue
            ang = math.atan2(ny, nx)
            th = math.atan2(y, x)
            every = 2 if nx > 0.6 else 3
            if w % every == 0:
                proj = 0.14 + 0.36 * (0.5 + 0.5 * math.sin(2 * th + 0.9 + fin_phase)) * (0.75 + 0.25 * math.sin(5 * th))
                rot = math.radians(24) * math.sin(2 * th + 0.4 + fin_phase)
                Lf = rv + proj
                fa = ang + rot
                obox(mpart, 'CC_Tower_Fin', (Lf, 0.1, zt_ - zb_ - 0.1),
                     (x + math.cos(fa) * Lf / 2, y + math.sin(fa) * Lf / 2, (zb_ + zt_) / 2), fa,
                     faces=('+x', '+y', '-y', '+z', '-z'))
            else:
                (mx, my), _ = poly_at(O, dk - rv / 2 - 0.02, cumd, s)
                obox(mpart, 'CC_Tower_Ti', (rv - 0.04, 0.06, zf1 - zf0), (mx, my, (zf0 + zf1) / 2), ang)
            nm += 1
    return dict(gaps=gaps, top=top, offs=offs, mullions=nm)


_OB = {'+x': (4, 6, 7, 5), '-x': (2, 0, 1, 3), '+y': (6, 2, 3, 7), '-y': (0, 4, 5, 1),
       '+z': (1, 5, 7, 3), '-z': (0, 2, 6, 4)}


def obox(part, m, size, center, ang=0.0, faces=('+x', '+y', '-y')):
    """Box with only the listed faces (local x = outward after rotation about Z by ang)."""
    bm, mi = part.bm, part.mi(m)
    sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
    ca, sa = math.cos(ang), math.sin(ang)
    vs = []
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1):
                x, y, z = (sx if i else -sx), (sy if j else -sy), (sz if k else -sz)
                vs.append(bm.verts.new((center[0] + x * ca - y * sa, center[1] + x * sa + y * ca, center[2] + z)))
    for f in faces:
        face = bm.faces.new([vs[q] for q in _OB[f]])
        face.material_index = mi


def disc(part, m, r, center, n=8, up=False):
    bm, mi = part.bm, part.mi(m)
    sgn = 1 if up else -1
    vs = [bm.verts.new((center[0] + r * math.cos(sgn * 2 * math.pi * i / n),
                        center[1] + r * math.sin(sgn * 2 * math.pi * i / n), center[2])) for i in range(n)]
    bm.faces.new(vs).material_index = mi


def gap_posts(part, O, gaps, mat='CC_Tower_Ti_Polished', pitch=1.5, skip=None):
    n = 0
    for c, z0, z1 in gaps:
        dpost = c + 0.3
        Ls = O.L
        cnt = max(8, int(round(Ls / pitch)))
        for i in range(cnt):
            s = (i + 0.5) * Ls / cnt
            (x, y), (nx, ny) = O.at(s, dpost)
            if skip and skip(x, y, z0, z1):
                continue
            obox(part, mat, (0.26, 0.09, z1 - z0), (x, y, (z0 + z1) / 2), math.atan2(ny, nx))
            n += 1
    return n


def jade_seam(part, O, d, z, w=0.12, h=0.07):
    rings = [O.ring(d, z), O.ring(d, z + h), O.ring(d - w, z + h), O.ring(d - w, z)]
    loft(part, rings, ['CC_ACCENT_Jade', 'CC_ACCENT_Jade', 'CC_Gunmetal'])


def balustrade(part, O, d, z, h=1.05):
    """Thin dark glass parapet with a titanium cap rail on a terrace."""
    rings = [O.ring(d, z), O.ring(d, z + h), O.ring(d - 0.06, z + h), O.ring(d - 0.06, z)]
    loft(part, rings, ['CC_Glass_Rail', 'CC_Glass_Rail', 'CC_Glass_Rail'])
    rings = [O.ring(d + 0.03, z + h), O.ring(d + 0.03, z + h + 0.07), O.ring(d - 0.09, z + h + 0.07),
             O.ring(d - 0.09, z + h)]
    loft(part, rings, ['CC_Tower_Ti_Polished'] * 3)


# ------------------------------------------------------------------ helpers
def rrect3(w, h, r, segs, cx, cz, y):
    return [(cx + x, y, cz + z) for x, z in cc.rrect(w, h, r, segs)]


def text(part, mat, body, key, size, loc, rot=(math.pi / 2, 0, 0), align='CENTER',
         extrude=0.02, spacing=1.0, res=2):
    part.text(mat, body, key, size, cc.trs(loc, rot), align=align, extrude=extrude,
              spacing=spacing, res=res)


def fin_cup(part, mat, th0, r_in, rout, zb, ztop, k, t=0.12, NU=4, NW=6):
    """Curved radial heatsink fin: inner edge r_in, outer edge rout(z), top edge ztop(u)."""
    bm = part.bm
    mi = part.mi(mat)
    A, B = [], []
    for w in range(NW + 1):
        ra, rbv = [], []
        for u in range(NU + 1):
            uu, ww = u / NU, w / NW
            z = zb + ww * (ztop(uu) - zb)
            r = r_in + uu * (rout(z) - r_in)
            th = th0 + k * (r - r_in)
            p = np.array([r * math.cos(th), r * math.sin(th)])
            dp = np.array([math.cos(th) - r * math.sin(th) * k, math.sin(th) + r * math.cos(th) * k])
            dp /= np.linalg.norm(dp)
            nr = np.array([-dp[1], dp[0]])
            qa, qb = p + nr * t / 2, p - nr * t / 2
            ra.append(bm.verts.new((qa[0], qa[1], z)))
            rbv.append(bm.verts.new((qb[0], qb[1], z)))
        A.append(ra)
        B.append(rbv)
    fs = []
    for w in range(NW):
        for u in range(NU):
            fs.append(bm.faces.new((A[w][u], A[w][u + 1], A[w + 1][u + 1], A[w + 1][u])))
            fs.append(bm.faces.new((B[w][u + 1], B[w][u], B[w + 1][u], B[w + 1][u + 1])))
    for u in range(NU):
        fs.append(bm.faces.new((A[NW][u], A[NW][u + 1], B[NW][u + 1], B[NW][u])))
        fs.append(bm.faces.new((B[0][u], B[0][u + 1], A[0][u + 1], A[0][u])))
    for w in range(NW):
        fs.append(bm.faces.new((A[w][NU], B[w][NU], B[w + 1][NU], A[w + 1][NU])))
        fs.append(bm.faces.new((B[w][0], A[w][0], A[w + 1][0], B[w + 1][0])))
    for f in fs:
        f.material_index = mi
    bmesh.ops.recalc_face_normals(bm, faces=fs)


def catmull(pts, n=6):
    P = [np.array(p, float) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2])
    return [tuple(map(float, p)) for p in out]


def balcony(base, metal, O, d, z, th_c, span=7.0, depth=1.35, M=12):
    """Crescent balcony slab with glass balustrade, cantilevered from the outline at angle th_c."""
    i0 = int(np.argmax(O.P @ np.array([math.cos(th_c), math.sin(th_c)])))
    sc = O.cum[i0]
    inner, outer = [], []
    for i in range(M + 1):
        t = i / M
        (x, y), (nx, ny) = O.at(sc - span / 2 + span * t, d - 0.2)
        p = depth * math.sin(math.pi * t) ** 0.7 + 0.2
        inner.append((x, y))
        outer.append((x + nx * p, y + ny * p))
    poly = outer + list(reversed(inner))
    base.prism('CC_Roof', poly, z - 0.16, z, side_mat='CC_Tower_Ti')
    metal.sweep('CC_AMBER_Glow', [(-0.03, -0.04), (0.0, -0.04), (0.0, 0.04), (-0.03, 0.04)],
                [(x, y, z - 0.16) for x, y in outer[1:-1]], up=(0, 0, 1))
    path = [(x, y, z) for x, y in outer[1:-1]]
    metal.sweep('CC_Glass_Rail', [(0.0, -0.025), (1.0, -0.025), (1.0, 0.025), (0.0, 0.025)], path, up=(0, 0, 1))
    metal.tube('CC_Tower_Ti_Polished', [(x, y, z + 1.04) for x, y, _ in path], 0.04, segs=6)


# ------------------------------------------------------------------ build
def build():
    cc.reset()
    col = cc.collection('Model')
    prev = cc.collection('Preview')
    root = cc.empty('CC_Tower', col)
    make_materials()

    body = cc.Part('Tower_Body')        # die glass, slivers, edges, soffits, roofs
    metal = cc.Part('Tower_Metal')      # leads, posts, mullions, frames
    base = cc.Part('Tower_Base')        # podium, lobby interior, pads
    crown = cc.Part('Tower_Crown')      # heatsink crown, ribs, spire
    disp = cc.Part('Tower_Display')     # display back panel + bezel
    glow = cc.Part('Tower_Glow')        # jade seams, beacon, red light, letters, downlights

    T1 = Outline(14.4, 12.0, 11.6, 10.0, 3.2, chamfer=1.6)
    T2 = Outline(11.0, 9.0, 8.8, 4.5, 3.0, N=112)
    T3 = Outline(8.2, 6.8, 6.6, 3.2, 2.6, N=96)
    LOB = Outline(11.2, 8.6, 8.4, 6.0, 3.0)
    POD = Outline(15.0, 11.6, 12.0, 6.0, 4.0)

    def skip_bay(x, y, z0, z1):
        return abs(x) < 11.9 and y < -9.0 and z1 > 11.0 and z0 < 26.5

    G, H = 1.0, 3.6
    s1 = build_stack(body, metal, T1, 10.4, [('base', 1.2)] + [('gap', G), ('die', H)] * 4,
                     shoulder=0.25, skip=skip_bay)
    s2 = build_stack(body, metal, T2, 30.0, [('gap', G), ('die', H)] * 4, taper=0.22)
    s3 = build_stack(body, metal, T3, 48.4, [('gap', G), ('die', H)] * 2, taper=0.25)
    log('tiers built', round(time.time() - T0, 1), 'mullions', s1['mullions'] + s2['mullions'] + s3['mullions'])
    n = gap_posts(metal, T1, s1['gaps'], skip=skip_bay)
    n += gap_posts(metal, T2, s2['gaps'])
    n += gap_posts(metal, T3, s3['gaps'])
    log('posts', n)
    for O, s in ((T1, s1), (T2, s2), (T3, s3)):
        dk, zt, r = s['top']
        jade_seam(glow, O, dk - r - 0.08, zt)
        balustrade(metal, O, dk - r - 0.55, zt)

    # ---------------- podium, steps
    base.prism('CC_Epoxy_Black', [tuple(p) for p in POD.P], 0.0, 0.6, bevel=0.06, segs=2)
    base.box('CC_Epoxy_Black', (10.8, 0.75, 0.2), (0, -11.85, 0.1), bevel=0.02, segs=1)
    base.box('CC_Epoxy_Black', (10.8, 0.45, 0.2), (0, -11.7, 0.3), bevel=0.02, segs=1)
    loft(metal, [POD.ring(0.004, 0.18), POD.ring(0.004, 0.3)], ['CC_Tower_Ti'])   # kick band

    # ---------------- lobby: open glazing grid onto a real interior
    LL = LOB.L
    base.prism('CC_Lobby_Floor', [tuple(p) for p in (LOB.P + LOB.Nr * 0.3)], 0.6, 0.62)
    base.prism('CC_Lobby_Ceiling', [tuple(p) for p in (LOB.P + LOB.Nr * 0.1)], 8.95, 9.0)
    CORE = Outline(6.6, 4.4, 4.2, 4.0, 3.0)
    LOBBY.update(LOB=LOB, CORE=CORE, POD=POD, cols=[], feet=[])
    cumC, LC = CORE.cum, CORE.L

    def uv_core(i, j, k):
        uj, uk = cumC[j], (cumC[k] if k != 0 else LC)
        return ((uj / 12.0, 0.0), (uk / 12.0, 0.0), (uk / 12.0, 1.0), (uj / 12.0, 1.0))

    loft(base, [CORE.ring(0.0, 0.6), CORE.ring(0.0, 9.0)], ['CC_Lobby_Wall'], uvfn=uv_core)
    # elevator doors (bronze) on the core front and a backlit name
    for x in (-2.2, 0.0, 2.2):
        (px, py), (nx, ny) = CORE.at(CORE.nearest(x, -CORE.bf), 0.04)
        metal.box('CC_Bronze', (0.06, 1.3, 2.6), (px, py, 0.62 + 1.3), rot=(0, 0, math.atan2(ny, nx)))
        metal.box('CC_Tower_Ti_Polished', (0.08, 1.5, 0.08), (px, py, 0.62 + 2.7), rot=(0, 0, math.atan2(ny, nx)))
    text(glow, 'CC_Letters_Ice', '\ue900', 'omarchy', .86, (0, -CORE.bf - 0.06, 4.2), extrude=0.0)
    # mezzanine gallery ring
    loft(base, [LOB.ring(-2.6, 4.4), LOB.ring(-0.35, 4.4), LOB.ring(-0.35, 4.7), LOB.ring(-2.6, 4.7)],
         ['CC_Lobby_Ceiling', 'CC_Tower_Ti', 'CC_Lobby_Floor'])
    balustrade(metal, LOB, -2.65, 4.7, h=1.0)
    # columns
    for i in range(10):
        (x, y), _ = LOB.at((i + 0.5) * LL / 10, -1.6)
        metal.cyl('CC_Tower_Ti_Polished', 0.3, 8.35, (x, y, 0.62 + 4.18), segs=16)
        LOBBY['cols'].append((x, y, 0.3))
    # downlights in the ceiling and under the gallery
    for i in range(36):
        (x, y), _ = LOB.at((i + 0.5) * LL / 36, -1.2)
        disc(glow, 'CC_Downlight', 0.1, (x, y, 8.94))
        (x, y), _ = LOB.at((i + 0.5) * LL / 36, -1.5)
        disc(glow, 'CC_Downlight', 0.08, (x, y, 4.39))
    # glazing grid: mullions, transoms, package band
    cnt = int(LL / 1.5)
    for i in range(cnt):
        (x, y), (nx, ny) = LOB.at((i + 0.5) * LL / cnt, 0.0)
        if y < -7.5 and abs(x) < 2.2:
            continue
        obox(metal, 'CC_Tower_Ti', (0.22, 0.07 if i % 2 else 0.12, 8.4), (x, y, 4.8), math.atan2(ny, nx),
             faces=('+x', '-x', '+y', '-y'))
    for zt_ in (3.2, 6.6):
        fs, _ = loft(metal, [LOB.ring(-0.08, zt_), LOB.ring(0.08, zt_), LOB.ring(0.08, zt_ + 0.08),
                             LOB.ring(-0.08, zt_ + 0.08)], ['CC_Tower_Ti'] * 3)
        if zt_ < 4.0:
            cut = [f for f in fs if abs(f.calc_center_median().x) < 2.3 and f.calc_center_median().y < -7.5]
            bmesh.ops.delete(metal.bm, geom=cut, context='FACES')
    loft(base, [LOB.ring(-0.1, 9.0), LOB.ring(0.05, 9.0), LOB.ring(0.17, 9.12),
                LOB.ring(0.2, 9.3), LOB.ring(0.2, 10.4)],
         ['CC_Soffit', 'CC_Tower_Ti', 'CC_Tower_Ti', 'CC_Epoxy_Black'])
    # entrance portal and canopy
    yf = -LOB.bf
    for sx in (-2.1, 2.1):
        metal.box('CC_Tower_Ti_Polished', (0.18, 0.3, 3.4), (sx, yf - 0.05, 0.62 + 1.7), bevel=0.03, segs=1)
    metal.box('CC_Tower_Ti_Polished', (4.4, 0.3, 0.22), (0, yf - 0.05, 0.62 + 3.4), bevel=0.03, segs=1)
    can = cc.rrect(9.6, 2.8, 0.7, 4)
    metal.prism('CC_Tower_Ti_Polished', can, 4.25, 4.5, matrix=cc.trs((0, yf - 1.3, 0)), bevel=0.04)
    for i in range(7):
        disc(glow, 'CC_Downlight', 0.09, (-3.6 + i * 1.2, yf - 1.5, 4.245))
    text(glow, 'CC_Letters_Ice', '\ue950', 'omarchy', 1.34, (0, yf - 2.705, 4.375), extrude=0.0)

    # ---------------- gull-wing leads on gold pads
    leads = [LOB.nearest(x, -LOB.bf) for x in (-8.4, -4.9, 4.9, 8.4)]
    leads += [LOB.nearest(x, LOB.bb) for x in np.linspace(-7.5, 7.5, 6)]
    for y in np.linspace(-6.0, 6.0, 5):
        leads += [LOB.nearest(-LOB.a, y), LOB.nearest(LOB.a, y)]
    cl = [(-0.3, 9.7), (0.9, 9.7)]
    cl += [(p[0], p[1]) for p in cc.bezier((0.9, 9.7, 0), (1.7, 9.7, 0), (2.0, 9.25, 0), (2.08, 8.3, 0), 8)][1:]
    cl += [(2.08 + 0.62 * t, 8.3 - 6.1 * t) for t in np.linspace(0.2, 1.0, 5)]
    cl += [(p[0], p[1]) for p in cc.bezier((2.7, 2.2, 0), (2.8, 1.1, 0), (2.95, 0.84, 0), (3.2, 0.84, 0), 7)][1:]
    cl += [(3.32, 0.84)]
    prof = cc.rrect(0.26, 0.72, 0.09, 2)
    for i, s in enumerate(leads):
        (x, y), (nx, ny) = LOB.at(s)
        tx, ty = -ny, nx
        side = math.copysign(1.0, x * tx + y * ty) if abs(x * tx + y * ty) > 1.0 else 0.0
        path = []
        for u, z in cl:
            drift = side * 0.9 * max(0.0, min(1.0, (9.4 - z) / 8.4)) ** 1.5
            path.append((x + nx * u + tx * drift, y + ny * u + ty * drift, z))
        metal.sweep('CC_Tower_Ti', prof, path, up=(0, 0, 1), scale_fn=lambda t: 1.3 - 0.5 * t)
        LOBBY['feet'].append(path[-1][:2])
        ang = math.atan2(ny, nx)
        base.box('CC_Gold', (1.0, 1.35, 0.06), (x + nx * 2.95, y + ny * 2.95, 0.63), rot=(0, 0, ang),
                 bevel=0.02, segs=1)
    log('leads', len(leads))
    nd = int(T1.L / 2.2)
    for i in range(nd):
        (x, y), _ = T1.at((i + 0.5) * T1.L / nd, -1.6)
        disc(glow, 'CC_Downlight', 0.13, (x, y, 10.39))

    # ---------------- display bay: back panel, reveal, pilasters, chin, brow
    W_i, H_i, R_i = 20.7, 11.9, 0.12
    Zc_i = 19.0
    sg = 3
    rings = [rrect3(W_i + 0.5, H_i + 0.5, R_i + 0.2, sg, 0, Zc_i, -11.6),
             rrect3(W_i + 0.5, H_i + 0.5, R_i + 0.2, sg, 0, Zc_i, -12.22),
             rrect3(W_i + 0.12, H_i + 0.12, R_i + 0.06, sg, 0, Zc_i, -12.3),
             rrect3(W_i, H_i, R_i, sg, 0, Zc_i, -12.24),
             rrect3(W_i, H_i, R_i, sg, 0, Zc_i, -11.9)]
    loft(disp, rings, ['CC_Gunmetal', 'CC_Tower_Ti_Polished', 'CC_ACCENT_Jade', 'CC_Tower_Ti_Polished'])
    disp.box('CC_Display_Back', (21.2, 0.4, 12.4), (0, -12.03 + 0.2, 19.0))
    for sx in (-1, 1):
        cx = sx * 11.1
        pil = cc.rrect(1.5, 1.5, 0.42, 4)
        disp.prism('CC_Tower_Ti_Polished', pil, 10.3, 30.4, matrix=cc.trs((cx, -11.62, 0)), bevel=0.08,
                   side_mat='CC_Bezel')
        disp.box('CC_ACCENT_Jade', (0.1, 0.06, 19.2), (cx, -12.375, 20.4))
        disp.box('CC_Gunmetal', (0.26, 0.04, 19.8), (cx, -12.35, 20.6))
    ctrl = [(11.1, -11.62, 29.2), (11.08, -11.62, 30.2), (10.4, -11.0, 31.0), (8.9, -9.3, 31.7),
            (8.1, -8.62, 32.6), (7.8, -8.6, 35.0), (7.45, -8.45, 40.0), (7.1, -8.25, 45.0),
            (6.85, -8.1, 47.9), (6.3, -7.4, 48.9), (5.35, -6.5, 49.8), (5.15, -6.38, 51.5),
            (5.0, -6.2, 55.0), (4.9, -6.1, 57.3), (4.05, -5.12, 58.5), (3.42, -4.36, 59.4),
            (3.45, -4.5, 61.0), (3.85, -5.05, 63.0), (4.08, -5.33, 64.15)]
    rib = [(u + 0.31, v) for u, v in cc.rrect(0.62, 0.42, 0.12, 2)]
    jade = [(u + 0.645, v) for u, v in cc.rrect(0.05, 0.1, 0.02, 1)]
    for sx in (-1, 1):
        path = catmull([(sx * x, y, z) for x, y, z in ctrl], n=5)
        disp.sweep('CC_Tower_Ti_Polished', rib, path, up=(0, -1, 0))
        glow.sweep('CC_ACCENT_Jade', jade, path[3:-1], up=(0, -1, 0))
    chin = [(-10.4, 11.55), (10.4, 11.55), (10.4, 12.75), (10.2, 13.0), (-10.2, 13.0), (-10.4, 12.75)]
    disp.prism('CC_Bezel', chin, 11.6, 12.28, matrix=cc.trs((0, 0, 0), (math.pi / 2, 0, 0)), bevel=0.03)
    text(glow, 'CC_Letters_Ice', '\ue950', 'omarchy', 2.52, (0, -12.295, 12.27), extrude=0.0)
    brow = [(-10.4, 25.0), (10.4, 25.0), (10.4, 26.25), (-10.4, 26.25)]
    disp.prism('CC_Bezel', brow, 11.6, 12.3, matrix=cc.trs((0, 0, 0), (math.pi / 2, 0, 0)), bevel=0.03)
    hood = [(-10.4, -12.3), (10.4, -12.3), (10.4, -11.6), (-10.4, -11.6)]
    disp.prism('CC_Tower_Ti_Polished', [(x, y) for x, y in cc.rrect(20.8, 0.9, 0.3, 3, 0, -12.05)],
               26.25, 26.5, bevel=0.06)
    disp.box('CC_ACCENT_Jade', (20.6, 0.05, 0.05), (0, -12.4, 26.22))

    # pin-1: gold dot on the chamfer facet + podium medallion
    k = np.array([-1.0, -1.0]) / math.sqrt(2)
    i1 = int(np.argmax(T1.P @ k))
    px, py = T1.P[i1]
    nx, ny = T1.Nr[i1]
    ang = math.atan2(ny, nx)
    base.cyl('CC_Gold', 0.55, 0.1, (px + nx * 0.36, py + ny * 0.36, 28.25), rot=(0, math.pi / 2, ang), segs=32)
    glow.box('CC_ACCENT_Jade', (0.08, 0.12, 15.6), (px + nx * 0.34, py + ny * 0.34, 19.4), rot=(0, 0, ang))
    metal.box('CC_Tower_Ti_Polished', (0.3, 0.42, 15.8), (px + nx * 0.16, py + ny * 0.16, 19.4), rot=(0, 0, ang))
    # crescent balcony stack on the north-east corner (asymmetric counterpoint to pin 1)
    for zb_ in (12.6, 17.2, 21.8, 26.4):
        balcony(base, metal, T1, 0.0, zb_ + 0.6, math.radians(38))
    for k, zb_ in enumerate((31.0, 35.6, 40.2, 44.8)):
        balcony(base, metal, T2, -0.22 * k, zb_ + 0.6, math.radians(34), span=5.6, depth=1.1)
    base.cyl('CC_Gold', 0.85, 0.03, (-13.2, -9.9, 0.615), segs=32)

    # ---------------- crown: IHS, flared radial heatsink, jade core, copper arches, spire
    IHS = Outline(7.4, 6.0, 5.8, 3.2, 2.6)
    zc = 57.6
    rb2 = 0.2
    pr = [(-1.0, zc), (-rb2, zc)]
    for s in range(1, AS + 1):
        th = math.radians(-90 + 90 * s / AS)
        pr.append((-rb2 + rb2 * math.cos(th), zc + rb2 + rb2 * math.sin(th)))
    pr.append((0.0, zc + 0.45))
    for s in range(1, AS + 1):
        th = math.radians(90 * s / AS)
        pr.append((-rb2 + rb2 * math.cos(th), zc + 0.45 + rb2 * math.sin(th)))
    loft(crown, [IHS.ring(d, z) for d, z in pr], ['CC_Copper'] * (len(pr) - 1), cap_top='CC_Copper')
    zb, zt = zc + 0.65, 64.3
    r_in = 2.9

    def rout(z):
        return 5.0 + 1.85 * ((z - zb) / (zt - zb)) ** 1.6

    def ztop(u):
        return zt - 0.8 * (1 - u)

    NF = 40
    for i in range(NF):
        fin_cup(crown, 'CC_Tower_Ti', 2 * math.pi * i / NF, r_in, rout, zb, ztop, 0.11)
    glow.cyl('CC_ACCENT_Jade', 2.6, zt - zb - 0.9, (0, 0, zb + (zt - zb - 0.9) / 2), segs=32)
    crown.cyl('CC_Tower_Ti_Polished', 2.75, 0.16, (0, 0, zt - 0.82), segs=32)
    ring_path = [(rout(zt) + 0.04) * np.array([math.cos(a), math.sin(a), 0]) + np.array([0, 0, zt + 0.02])
                 for a in np.linspace(0, 2 * math.pi, 64, endpoint=False)]
    glow.sweep('CC_ACCENT_Jade', cc.circle(0.11, 8), [tuple(p) for p in ring_path], closed_path=True)
    za = 67.0
    R = 4.5
    for i in range(4):
        ph = math.radians(45 * i + 22.5)
        ux, uy = math.cos(ph), math.sin(ph)
        zl0, zl1 = zb + 0.15, zt - 0.4
        path = [(R * ux, R * uy, z) for z in np.linspace(zl0, zl1, 4)[:-1]]
        for t in np.linspace(0, math.pi, 21):
            xx = R * math.cos(t)
            path.append((xx * ux, xx * uy, zl1 + (za - zl1) * math.sin(t)))
        path += [(-R * ux, -R * uy, z) for z in np.linspace(zl1, zl0, 4)[1:]]
        crown.tube('CC_Copper', path, 0.28, segs=12)
    crown.sphere('CC_Tower_Ti_Polished', 0.42, (0, 0, za), segs=16, rings=10)
    crown.cyl('CC_Tower_Ti_Polished', 0.2, 67.72 - za, (0, 0, (za + 67.72) / 2), r2=0.035, segs=12)
    glow.cyl('CC_ACCENT_Jade', 0.16, 0.08, (0, 0, za + 0.55), segs=12)
    glow.sphere('CC_Signal_Red', 0.13, (0, 0, 67.85), segs=12, rings=8)

    for p, ang_ in ((body, 50), (metal, 40), (base, 40), (crown, 40), (disp, 50), (glow, 40)):
        p.finalize(col, root, smooth_angle=ang_)
    return root, col, prev


# ------------------------------------------------------------------ checks
def model_meshes(root):
    out = []

    def walk(o):
        if o.type == 'MESH':
            out.append(o)
        for c in o.children:
            walk(c)
    walk(root)
    return out


def checks(root):
    bpy.context.view_layer.update()
    lo = np.array([1e9] * 3)
    hi = np.array([-1e9] * 3)
    viol = 0
    for o in model_meshes(root):
        n = len(o.data.vertices)
        co = np.zeros(n * 3, np.float32)
        o.data.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        lo = np.minimum(lo, co.min(0))
        hi = np.maximum(hi, co.max(0))
        m = ((co[:, 1] < DISP['y'] - 1e-4) & (co[:, 0] > DISP['x0']) & (co[:, 0] < DISP['x1'])
             & (co[:, 2] > DISP['z0']) & (co[:, 2] < DISP['z1']))
        viol += int(m.sum())
    log('bbox min', tuple(round(float(c), 3) for c in lo), 'max', tuple(round(float(c), 3) for c in hi))
    log('verts in front of display rect:', viol)
    dg = bpy.context.evaluated_depsgraph_get()
    sc = bpy.context.scene
    eye = Vector(EYE)
    bad = []
    for ix in range(41):
        for iz in range(23):
            x = DISP['x0'] + (DISP['x1'] - DISP['x0']) * ix / 40
            z = DISP['z0'] + (DISP['z1'] - DISP['z0']) * iz / 22
            p = Vector((x, DISP['y'], z))
            d = p - eye
            hit, loc, nor, idx, ob, mtx = sc.ray_cast(dg, eye, d.normalized(), distance=d.length - 0.004)
            if hit:
                bad.append((round(x, 2), round(z, 2), ob.name, tuple(round(c, 2) for c in loc)))
    log('display rays blocked:', len(bad), bad[:6])
    return lo, hi


def t3(x, y):
    """Blender (x, y) -> three.js tower-local (x, z)."""
    return [round(float(x), 3), round(float(-y), 3)]


def poly_area(P):
    x, y = P[:, 0], P[:, 1]
    return 0.5 * abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))))


def lobby_json(root, path):
    import json
    dg = bpy.context.evaluated_depsgraph_get()
    sc = bpy.context.scene

    def ray(o, d, dist=60.0):
        hit, loc, nor, idx, ob, m = sc.ray_cast(dg, Vector(o), Vector(d).normalized(), distance=dist)
        return (loc, ob.name) if hit else (None, None)

    LOB, CORE, POD = LOBBY['LOB'], LOBBY['CORE'], LOBBY['POD']
    floor = ray((0.0, -7.0, 3.0), (0, 0, -1))[0].z
    yd = -LOB.bf - 0.05
    half = []
    for h in (0.1, 1.0, 2.0, 2.7):
        r = ray((0.0, yd, floor + h), (1, 0, 0), 12)[0]
        l = ray((0.0, yd, floor + h), (-1, 0, 0), 12)[0]
        half.append((l.x if l else -12.0, r.x if r else 12.0))
    x0 = max(h_[0] for h_ in half)
    x1 = min(h_[1] for h_ in half)
    head = ray((0.0, yd, floor + 0.05), (0, 0, 1), 20)[0]
    clear_h = (head.z - floor) if head else None
    through = []
    for xx in (x0 + 0.15, 0.0, x1 - 0.15):
        for h in (0.15, 1.5, 2.65):
            loc, name = ray((xx, -13.5, floor + h), (0, 1, 0), 20)
            through.append((round(xx, 2), h, round(loc.y, 2) if loc else None, name))
    log('door through-rays (x, h, first hit y, object):', through)
    # pins measured from the lead meshes at walking height
    metal = next(o for o in model_meshes(root) if o.name == 'Tower_Metal')
    co = np.zeros(len(metal.data.vertices) * 3, np.float32)
    metal.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    low = co[(co[:, 2] > floor + 0.02) & (co[:, 2] < floor + 2.0)]
    pins = []
    for fx, fy in LOBBY['feet']:
        d = np.hypot(low[:, 0] - fx, low[:, 1] - fy)
        pts = low[d < 1.5]
        cx, cy = (pts[:, 0].min() + pts[:, 0].max()) / 2, (pts[:, 1].min() + pts[:, 1].max()) / 2
        r = float(np.hypot(pts[:, 0] - cx, pts[:, 1] - cy).max())
        pins.append({'x': t3(cx, cy)[0], 'z': t3(cx, cy)[1], 'r': round(r, 3), 'y0': round(float(floor - 0.02), 3),
                     'y1': round(float(floor + 2.0), 3)})
    def poly(O, n=64):
        P = resample(O.P, n)
        return [t3(x, y) for x, y in P]
    core_area = poly_area(CORE.P)
    walk = poly_area(LOB.P) - core_area - len(LOBBY['cols']) * math.pi * 0.09
    data = {
        'frame': 'three.js tower-local metres: x east, y up from ground 0, z south (= -Blender Y). '
                 'Codex places the root at world (0, 0, -39).',
        'lobbyFloorY': round(float(floor), 3),
        'wall': {'polyline': poly(LOB), 'thickness': 0.22, 'yTop': 9.0,
                 'shape': 'superellipse: rx 11.2, rz south 8.6 (n 6), rz north 8.4 (n 3)',
                 'note': 'Glazing is modelled as titanium mullions only (1.5 m pitch, 0.22 deep, no glass '
                         'surface). Treat the polyline as solid except at doors.'},
        'doors': [{'name': 'main entrance', 'x0': round(float(x0), 3), 'x1': round(float(x1), 3),
                   'z': round(float(-yd), 3), 'width': round(float(x1 - x0), 3),
                   'height': round(float(clear_h), 3) if clear_h else None,
                   'thresholdStep': round(float(floor - 0.6), 3)}],
        'columns': [{'x': t3(x, y)[0], 'z': t3(x, y)[1], 'r': r} for x, y, r in LOBBY['cols']]
                   + [{'name': 'core', 'polyline': poly(CORE, 48),
                       'shape': 'superellipse: rx 6.6, rz south 4.4 (n 4), rz north 4.2 (n 3)'}],
        'pins': pins,
        'steps': [{'name': 'plinth', 'polyline': poly(POD, 64), 'y': 0.6},
                  {'name': 'front step 1', 'x0': -5.4, 'x1': 5.4, 'z0': 11.475, 'z1': 12.225, 'y': 0.2},
                  {'name': 'front step 2', 'x0': -5.4, 'x1': 5.4, 'z0': 11.475, 'z1': 11.925, 'y': 0.4}],
        'interiorObstacles': [
            {'name': 'structural core (timber feature wall, elevator doors on its south face)',
             'rect': {'x0': -6.6, 'x1': 6.6, 'z0': -4.2, 'z1': 4.46}, 'y0': 0.62, 'y1': 10.4},
            {'name': 'mezzanine gallery ring (overhead only)', 'innerOffset': -2.6, 'outerOffset': -0.35,
             'y0': 4.4, 'y1': 5.75, 'note': 'ring along the wall polyline, offsets inward from it'},
            {'name': 'entrance canopy (outside, overhead only)', 'rect': {'x0': -4.8, 'x1': 4.8, 'z0': 8.5, 'z1': 11.3},
             'y0': 4.25, 'y1': 4.5}],
        'notes': {
            'walkableInteriorArea_m2': round(walk, 1),
            'ceilingHeight': round(8.95 - float(floor), 2),
            'clearHeightUnderMezzanine': round(4.4 - float(floor), 2),
            'deskZone': 'The structural core occupies z <= 4.46 at x = 0, so a desk at z 2..4.4 would sit inside '
                        'it. Free floor in front of the core runs z 4.5 .. 8.6 (about 4.1 m deep) between the '
                        'core and the entrance. My own reception desk has been removed. Nothing else is in '
                        'x -4..4, z 4.5..8.6 except the open entrance. The nearest columns are listed above.',
            'colonnade': 'Between the glazing line and the leg feet is a covered walkway about 2.5 m wide '
                         '(leg collision radius given at walking height y 0.62..2.62; legs lean back toward '
                         'the facade above that and join the package band at y 9.7).',
        },
    }
    with open(path, 'w') as f:
        json.dump(data, f, indent=1)
    log('lobby json', path, 'floor', round(floor, 3), 'door', round(x0, 3), round(x1, 3),
        'clear h', round(clear_h, 3) if clear_h else None, 'pins', len(pins), 'walk m2', round(walk, 1))


# ------------------------------------------------------------------ preview scene
def preview(prev):
    cc.setup_cycles((1280, 720), samples=SAMPLES)
    cc.preview_look(prev)
    cc.ground(prev, size=3000.0)
    W, H = 512, 288
    a = np.zeros((H, W, 3), np.float32)
    a[:] = (0.10, 0.28, 0.62)
    yy, xx = np.mgrid[0:H, 0:W]
    a[(xx % 32) < 2] = (0.45, 0.7, 1.0)
    a[(yy % 32) < 2] = (0.45, 0.7, 1.0)
    a[(xx < 5) | (xx >= W - 5) | (yy < 5) | (yy >= H - 5)] = (1.0, 1.0, 1.0)
    img = cc.image('T_Preview_Display', a)
    cc.mat_tex('CC_Preview_Display', base_img=img, emit_img=img, strength=1.6, rough=0.4)
    pd = cc.Part('Preview_Display')
    f = pd.quad('CC_Preview_Display', [(DISP['x0'], -12.12, DISP['z0']), (DISP['x1'], -12.12, DISP['z0']),
                                       (DISP['x1'], -12.12, DISP['z1']), (DISP['x0'], -12.12, DISP['z1'])])
    uvl = pd.bm.loops.layers.uv.verify()
    for l, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[uvl].uv = uv
    pd.finalize(prev)
    tr = cc.Part('Preview_Track')
    tr.box('CC_Steel_Dark', (900, 5.6, 0.7), (0, -39.0, 4.2))
    for yy_ in (-39 - 1.64, -39 + 1.64, -39 - 0.86, -39 + 0.86):
        tr.box('CC_Copper' if abs(yy_ + 39) > 1 else 'CC_Steel_Dark', (900, 0.14, 0.18), (0, yy_, 4.64))
    for x in range(-200, 201, 24):
        tr.box('CC_Epoxy_Black', (1.4, 2.2, 3.9), (x, -39.0, 1.95))
    tr.finalize(prev)


CAMS = {
    'main': (EYE, (0, 0, 22), 26),
    'hero': ((-68, -84, 9), (0, 0, 31), 30),
    'skyline': ((-120, -275, 2.5), (0, 0, 30), 55),
    'base': ((-13, -33, 1.7), (-2, -10, 4.5), 28),
    'crown': ((-24, -32, 66), (0, 0, 61), 58),
    'facade': ((-26, -30, 40), (-3, -3, 39), 38),
    'east': ((34, -12, 21), (12, 1, 22), 32),
}


def main():
    root, col, prev = build()
    lines, tris = cc.report(root)
    for l in lines:
        log(l)
    log('TOTAL TRIS', tris)
    log('BAYS (width m, glazing height m) per floor ring:', BAY_LOG)
    checks(root)
    if EXPORT:
        lobby_json(root, os.path.join(HERE, 'out', 'tower_lobby.json'))
        size = cc.export_glb(root, OUT)
        log('GLB', OUT, round(size / 1024 / 1024, 3), 'MB')
    preview(prev)
    if EXPORT:
        bpy.ops.wm.save_as_mainfile(filepath=BLEND)
        log('saved', BLEND)
    if not NORENDER:
        for v in VIEWS:
            loc, tgt, lens = CAMS[v]
            cam = cc.camera('Cam_' + v, loc, tgt, lens, col=prev)
            path = os.path.join(PREVDIR, 'tower_%s.png' % v)
            t = time.time()
            cc.render(cam, path)
            log('rendered', v, round(time.time() - t, 1), 's')
    log('done', round(time.time() - T0, 1), 's')


main()
