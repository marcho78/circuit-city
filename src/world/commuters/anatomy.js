/**
 * High-detail procedural anatomical human character generator & 24-bone skeletal
 * skinning system for Circuit City near-LOD commuters (1–32 m).
 *
 * Public exports preserved 100% for commuters.js and tram passengers:
 *   BONES, createHumanSkeleton, applyPoseToSkeleton, createNearBodyMaterial, buildNearCommuterRig
 *
 * v3 Review Polish:
 *   - Hole-free anatomical shoulders: torso coat weighted cleanly to CHEST/CLAV
 *     while sculpted deltoid sleeveheads roll smoothly out of the tailored armscye
 *   - Shorter, plumper, organically curved 5-finger hands with transverse knuckle
 *     arch and smooth continuous wrist-to-palm transition
 *   - Sleek low-profile draped cashmere/knit scarves nestled gently into the collar
 *     (never stiff bulky neck rings)
 *   - Catmull-Rom smooth coat-conforming backpack & crossbody straps (hugging
 *     inside the ribcage cleanly — zero armpit jut-out or shoulder kinks)
 *   - Slim rounded dark-graphite smartphone with subtle dark-mode OLED glow
 */

import * as T from 'three/webgpu';
import {
  attribute,
  clamp as tslClamp,
  color as tslColor,
  dot,
  float,
  max,
  mix,
  normalView,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  uv,
  vec3,
  vertexColor,
} from 'three/tsl';
import { GAIT_DIMS } from './gait.js';

const TAU = Math.PI * 2;
const PI = Math.PI;

export const BONES = {
  PELVIS: 0,
  SPINE: 1,
  CHEST: 2,
  NECK: 3,
  THIGH_L: 4,
  SHIN_L: 5,
  FOOT_L: 6,
  TOE_L: 7,
  THIGH_R: 8,
  SHIN_R: 9,
  FOOT_R: 10,
  TOE_R: 11,
  CLAV_L: 12,
  UP_ARM_L: 13,
  FORE_L: 14,
  HAND_L: 15,
  FINGERS_L: 16,
  THUMB_L: 17,
  CLAV_R: 18,
  UP_ARM_R: 19,
  FORE_R: 20,
  HAND_R: 21,
  FINGERS_R: 22,
  THUMB_R: 23,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function shadeHex(hex, mul = 1, add = 0) {
  const c = new T.Color(hex);
  c.r = clamp(c.r * mul + add, 0, 1);
  c.g = clamp(c.g * mul + add, 0, 1);
  c.b = clamp(c.b * mul + add, 0, 1);
  return [c.r, c.g, c.b];
}

function mixRgb(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/**
 * Smoothly subdivides strap/drape control stations using Catmull-Rom splines
 * so straps hug organic coat & shoulder curvature with zero angular kinks.
 */
function smoothStations(ctrl, subdivs = 3, closed = false) {
  const n = ctrl.length;
  if (n < 3) return ctrl;
  const out = [];
  const get = (idx) => {
    if (closed) return ctrl[((idx % n) + n) % n];
    return ctrl[clamp(idx, 0, n - 1)];
  };
  const segCount = closed ? n : n - 1;
  const cr = (p0, p1, p2, p3, t) => {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };

  for (let i = 0; i < segCount; i += 1) {
    const s0 = get(i - 1);
    const s1 = get(i);
    const s2 = get(i + 1);
    const s3 = get(i + 2);
    const steps = i === segCount - 1 && !closed ? subdivs + 1 : subdivs;
    for (let k = 0; k < steps; k += 1) {
      const t = k / subdivs;
      const p = [
        cr(s0.p[0], s1.p[0], s2.p[0], s3.p[0], t),
        cr(s0.p[1], s1.p[1], s2.p[1], s3.p[1], t),
        cr(s0.p[2], s1.p[2], s2.p[2], s3.p[2], t),
      ];
      let outNorm;
      if (s1.outNorm && s2.outNorm) {
        const nx = s1.outNorm[0] + (s2.outNorm[0] - s1.outNorm[0]) * t;
        const ny = s1.outNorm[1] + (s2.outNorm[1] - s1.outNorm[1]) * t;
        const nz = s1.outNorm[2] + (s2.outNorm[2] - s1.outNorm[2]) * t;
        const nl = Math.max(1e-5, Math.hypot(nx, ny, nz));
        outNorm = [nx / nl, ny / nl, nz / nl];
      }
      out.push({
        p,
        rx: s1.rx + (s2.rx - s1.rx) * t,
        ry: s1.ry + (s2.ry - s1.ry) * t,
        outNorm,
        rgb: mixRgb(s1.rgb, s2.rgb, t),
        mat: s1.mat,
        w: t < 0.5 ? s1.w : s2.w,
      });
    }
  }
  if (closed && out.length > 0) out.push({ ...out[0] });
  return out;
}

function getBindCoords(buildRatio = 1.0) {
  const shScale = clamp(buildRatio, 0.88, 1.12);
  const hipHalfX = GAIT_DIMS.HIP_HALF_X * (0.96 + (shScale - 1) * 0.24);
  const shoulderHalfX = 0.164 * shScale;
  const shoulderY = 1.338;
  const elbowY = shoulderY - GAIT_DIMS.UPPER_ARM_LEN; // 1.053
  const wristY = elbowY - GAIT_DIMS.FOREARM_LEN;      // 0.808
  const kneeY = GAIT_DIMS.HIP_Y - GAIT_DIMS.THIGH_LEN; // 0.490
  const ankleY = GAIT_DIMS.SOLE_OFFSET;                // 0.090
  return {
    shScale,
    hipHalfX,
    shoulderHalfX,
    shoulderY,
    elbowY,
    wristY,
    kneeY,
    ankleY,
    armZ: 0.004,
  };
}

/**
 * Procedural skinned geometry builder with automatic seam-normal welding.
 */
class SkinnedBuilder {
  constructor() {
    this.pos = [];
    this.uv = [];
    this.col = [];
    this.mat = [];
    this.skinIdx = [];
    this.skinWgt = [];
    this.idx = [];
    this.seamPairs = [];
  }

  addVert(x, y, z, u, v, rgb, matParams, weights) {
    const id = this.pos.length / 3;
    this.pos.push(x, y, z);
    this.uv.push(u, v);
    this.col.push(rgb[0], rgb[1], rgb[2]);
    this.mat.push(matParams[0], matParams[1], matParams[2], matParams[3]);

    let wSum = 0;
    const i4 = [0, 0, 0, 0];
    const w4 = [0, 0, 0, 0];
    const n = Math.min(4, weights.length);
    for (let k = 0; k < n; k += 1) {
      i4[k] = weights[k][0];
      w4[k] = Math.max(0, weights[k][1]);
      wSum += w4[k];
    }
    if (wSum > 1e-6) {
      for (let k = 0; k < 4; k += 1) w4[k] /= wSum;
    } else {
      i4[0] = 0;
      w4[0] = 1;
    }
    this.skinIdx.push(i4[0], i4[1], i4[2], i4[3]);
    this.skinWgt.push(w4[0], w4[1], w4[2], w4[3]);
    return id;
  }

  tri(a, b, c) {
    this.idx.push(a, b, c);
  }

  quad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d);
  }

  addVerticalLoft(rings, radialSegs, { capBottom = true, capTop = true } = {}) {
    const ringCount = rings.length;
    const cols = radialSegs + 1;
    const startIdx = this.pos.length / 3;
    const yMin = rings[0].y;
    const yMax = rings[ringCount - 1].y;
    const ySpan = Math.max(1e-4, yMax - yMin);

    for (let r = 0; r < ringCount; r += 1) {
      const ring = rings[r];
      const v = (ring.y - yMin) / ySpan;
      const rowStart = startIdx + r * cols;
      const openA = ring.openAngle || 0;
      const thetaSpan = TAU - openA * 2;
      for (let s = 0; s <= radialSegs; s += 1) {
        const u = s / radialSegs;
        const theta = openA + u * thetaSpan;
        const p = ring.eval(theta, u, v);
        this.addVert(p.x, p.y, p.z, u, v, p.rgb, p.mat, p.w);
      }
      // Weld u=0 and u=1 normals only when ring is closed (openAngle === 0)
      if (openA < 1e-5) {
        this.seamPairs.push([rowStart, rowStart + radialSegs]);
      }
    }

    for (let r = 0; r < ringCount - 1; r += 1) {
      for (let s = 0; s < radialSegs; s += 1) {
        const a = startIdx + r * cols + s;
        const b = a + 1;
        const c = startIdx + (r + 1) * cols + s;
        const d = c + 1;
        this.tri(a, b, d);
        this.tri(a, d, c);
      }
    }

    if (capBottom) {
      const r0 = rings[0];
      const cVert = r0.capCenter ? r0.capCenter() : r0.eval(0, 0.5, 0);
      const cx = r0.capCenter ? cVert.x : 0;
      const cz = r0.capCenter ? cVert.z : 0;
      const centerId = this.addVert(cx, r0.y, cz, 0.5, 0, cVert.rgb, cVert.mat, cVert.w);
      for (let s = 0; s < radialSegs; s += 1) {
        this.tri(centerId, startIdx + s + 1, startIdx + s);
      }
    }

    if (capTop) {
      const rN = rings[ringCount - 1];
      const baseRow = startIdx + (ringCount - 1) * cols;
      const cVert = rN.capCenter ? rN.capCenter() : rN.eval(0, 0.5, 1);
      const cx = rN.capCenter ? cVert.x : 0;
      const cz = rN.capCenter ? cVert.z : 0;
      const centerId = this.addVert(cx, rN.y, cz, 0.5, 1, cVert.rgb, cVert.mat, cVert.w);
      for (let s = 0; s < radialSegs; s += 1) {
        this.tri(centerId, baseRow + s, baseRow + s + 1);
      }
    }
  }

  addTube(stations, radialSegs = 8, { capStart = true, capEnd = true, refNormal = null } = {}) {
    const n = stations.length;
    if (n < 2) return;
    const cols = radialSegs + 1;
    const startIdx = this.pos.length / 3;

    const Ts = [];
    for (let i = 0; i < n; i += 1) {
      const p0 = stations[Math.max(0, i - 1)].p;
      const p1 = stations[Math.min(n - 1, i + 1)].p;
      const t = new T.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      if (t.lengthSq() < 1e-10) t.set(0, 1, 0);
      else t.normalize();
      Ts.push(t);
    }

    const Ns = [];
    const Bs = [];
    for (let i = 0; i < n; i += 1) {
      const t = Ts[i];
      if (stations[i].outNorm) {
        const out = new T.Vector3(...stations[i].outNorm);
        const bVec = out.addScaledVector(t, -out.dot(t));
        if (bVec.lengthSq() < 1e-8) bVec.set(0, 0, 1).addScaledVector(t, -t.z);
        bVec.normalize();
        const nVec = new T.Vector3().crossVectors(bVec, t).normalize();
        Ns.push(nVec);
        Bs.push(bVec);
      } else if (i === 0) {
        const initRef = refNormal ? new T.Vector3(...refNormal).normalize() : new T.Vector3(1, 0, 0);
        if (Math.abs(initRef.dot(t)) > 0.92) initRef.set(0, 0, 1);
        const n0 = initRef.clone().addScaledVector(t, -initRef.dot(t)).normalize();
        const b0 = new T.Vector3().crossVectors(t, n0).normalize();
        Ns.push(n0);
        Bs.push(b0);
      } else {
        const prevN = Ns[i - 1];
        const nextN = prevN.clone().addScaledVector(t, -prevN.dot(t));
        if (nextN.lengthSq() < 1e-8) nextN.set(1, 0, 0).addScaledVector(t, -t.x);
        nextN.normalize();
        const nextB = new T.Vector3().crossVectors(t, nextN).normalize();
        Ns.push(nextN);
        Bs.push(nextB);
      }
    }

    for (let i = 0; i < n; i += 1) {
      const st = stations[i];
      const v = i / (n - 1);
      const N = Ns[i];
      const B = Bs[i];
      const rowStart = startIdx + i * cols;
      for (let s = 0; s <= radialSegs; s += 1) {
        const u = s / radialSegs;
        const a = u * TAU;
        const cn = Math.cos(a) * st.rx;
        const cb = Math.sin(a) * st.ry;
        const x = st.p[0] + N.x * cn + B.x * cb;
        const y = st.p[1] + N.y * cn + B.y * cb;
        const z = st.p[2] + N.z * cn + B.z * cb;
        const aoMod = st.aoFn ? st.aoFn(a, u, v) : st.mat[3];
        this.addVert(x, y, z, u, v, st.rgb, [st.mat[0], st.mat[1], st.mat[2], aoMod], st.w);
      }
      this.seamPairs.push([rowStart, rowStart + radialSegs]);
    }

    for (let i = 0; i < n - 1; i += 1) {
      for (let s = 0; s < radialSegs; s += 1) {
        const a = startIdx + i * cols + s;
        const b = a + 1;
        const c = startIdx + (i + 1) * cols + s;
        const d = c + 1;
        this.tri(a, b, d);
        this.tri(a, d, c);
      }
    }

    if (capStart) {
      const s0 = stations[0];
      const cid = this.addVert(s0.p[0], s0.p[1], s0.p[2], 0.5, 0, s0.rgb, s0.mat, s0.w);
      for (let s = 0; s < radialSegs; s += 1) this.tri(cid, startIdx + s + 1, startIdx + s);
    }

    if (capEnd) {
      const sN = stations[n - 1];
      const row = startIdx + (n - 1) * cols;
      const cid = this.addVert(sN.p[0], sN.p[1], sN.p[2], 0.5, 1, sN.rgb, sN.mat, sN.w);
      for (let s = 0; s < radialSegs; s += 1) this.tri(cid, row + s, row + s + 1);
    }
  }

  addRoundedPack(cx, cy, cz, w, h, d, rx, ry, rz, rgb, mat, weights) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    const v = new T.Vector3();
    const layers = [
      [-0.50, 0.86, 0.80, 0.82],
      [-0.40, 0.98, 0.96, 0.92],
      [ 0.00, 1.00, 1.00, 1.00],
      [ 0.40, 0.98, 0.96, 0.98],
      [ 0.50, 0.86, 0.80, 0.92],
    ];
    const radial = 12;
    const cols = radial + 1;
    const startIdx = this.pos.length / 3;

    for (let r = 0; r < layers.length; r += 1) {
      const [yf, xs, zs, ao] = layers[r];
      const ly = yf * h;
      const rowStart = startIdx + r * cols;
      for (let s = 0; s <= radial; s += 1) {
        const u = s / radial;
        const a = u * TAU;
        const sa = Math.sin(a);
        const ca = Math.cos(a);
        const lx = Math.sign(sa) * Math.pow(Math.abs(sa), 0.42) * (w * 0.5) * xs;
        const lz = Math.sign(ca) * Math.pow(Math.abs(ca), 0.42) * (d * 0.5) * zs;
        v.set(lx, ly, lz).applyQuaternion(q);
        this.addVert(cx + v.x, cy + v.y, cz + v.z, u, r / (layers.length - 1), rgb, [mat[0], mat[1], mat[2], mat[3] * ao], weights);
      }
      this.seamPairs.push([rowStart, rowStart + radial]);
    }

    for (let r = 0; r < layers.length - 1; r += 1) {
      for (let s = 0; s < radial; s += 1) {
        const a = startIdx + r * cols + s;
        const b = a + 1;
        const c = startIdx + (r + 1) * cols + s;
        const dIdx = c + 1;
        this.tri(a, b, dIdx);
        this.tri(a, dIdx, c);
      }
    }

    v.set(0, -h * 0.5, 0).applyQuaternion(q);
    const botId = this.addVert(cx + v.x, cy + v.y, cz + v.z, 0.5, 0, rgb, [mat[0], mat[1], mat[2], mat[3] * 0.78], weights);
    for (let s = 0; s < radial; s += 1) this.tri(botId, startIdx + s + 1, startIdx + s);

    v.set(0, h * 0.5, 0).applyQuaternion(q);
    const topRow = startIdx + (layers.length - 1) * cols;
    const topId = this.addVert(cx + v.x, cy + v.y, cz + v.z, 0.5, 1, rgb, [mat[0], mat[1], mat[2], mat[3] * 0.94], weights);
    for (let s = 0; s < radial; s += 1) this.tri(topId, topRow + s, topRow + s + 1);
  }

  addBox(cx, cy, cz, w, h, d, rx, ry, rz, rgb, mat, weights) {
    const hx = w * 0.5;
    const hy = h * 0.5;
    const hz = d * 0.5;
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    const v = new T.Vector3();

    const corners = [
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
      [hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz],
    ];
    const faces = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [1, 4, 7, 2],
      [5, 0, 3, 6],
      [3, 2, 7, 6],
      [5, 4, 1, 0],
    ];

    for (const f of faces) {
      const ids = [];
      const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let k = 0; k < 4; k += 1) {
        const c = corners[f[k]];
        v.set(c[0], c[1], c[2]).applyQuaternion(q);
        ids.push(this.addVert(cx + v.x, cy + v.y, cz + v.z, uvs[k][0], uvs[k][1], rgb, mat, weights));
      }
      this.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }

  addRibbon(strips) {
    const n = strips.length;
    if (n < 2) return;
    const ringVerts = [];
    for (let i = 0; i < n; i += 1) {
      const st = strips[i];
      const L = new T.Vector3(...st.left);
      const R = new T.Vector3(...st.right);
      const across = new T.Vector3().subVectors(R, L);
      const nextL = strips[Math.min(n - 1, i + 1)].left;
      const prevL = strips[Math.max(0, i - 1)].left;
      const along = new T.Vector3(nextL[0] - prevL[0], nextL[1] - prevL[1], nextL[2] - prevL[2]);
      const norm = new T.Vector3().crossVectors(across, along);
      if (norm.lengthSq() < 1e-10) norm.set(0, 0, 1);
      else norm.normalize();
      if (st.flipNormal) norm.negate();

      const ht = (st.thick || 0.008) * 0.5;
      const v = i / (n - 1);
      const backMat = [st.mat[0], st.mat[1], st.mat[2], st.mat[3] * 0.72];
      const backRgb = st.backRgb || st.rgb;

      const fl = this.addVert(L.x + norm.x * ht, L.y + norm.y * ht, L.z + norm.z * ht, 0, v, st.rgb, st.mat, st.w);
      const fr = this.addVert(R.x + norm.x * ht, R.y + norm.y * ht, R.z + norm.z * ht, 1, v, st.rgb, st.mat, st.w);
      const br = this.addVert(R.x - norm.x * ht, R.y - norm.y * ht, R.z - norm.z * ht, 1, v, backRgb, backMat, st.w);
      const bl = this.addVert(L.x - norm.x * ht, L.y - norm.y * ht, L.z - norm.z * ht, 0, v, backRgb, backMat, st.w);
      ringVerts.push([fl, fr, br, bl]);
    }

    for (let i = 0; i < n - 1; i += 1) {
      const a = ringVerts[i];
      const b = ringVerts[i + 1];
      this.quad(a[0], a[1], b[1], b[0]);
      this.quad(a[1], a[2], b[2], b[1]);
      this.quad(a[2], a[3], b[3], b[2]);
      this.quad(a[3], a[0], b[0], b[3]);
    }

    const r0 = ringVerts[0];
    this.quad(r0[3], r0[2], r0[1], r0[0]);
    const rN = ringVerts[n - 1];
    this.quad(rN[0], rN[1], rN[2], rN[3]);
  }

  toGeometry() {
    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    geom.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geom.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    geom.setAttribute('aMat', new T.Float32BufferAttribute(this.mat, 4));
    geom.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.skinIdx, 4));
    geom.setAttribute('skinWeight', new T.Float32BufferAttribute(this.skinWgt, 4));
    geom.setIndex(this.idx);
    geom.computeVertexNormals();

    const nrm = geom.attributes.normal;
    for (let k = 0; k < this.seamPairs.length; k += 1) {
      const [a, b] = this.seamPairs[k];
      let nx = nrm.getX(a) + nrm.getX(b);
      let ny = nrm.getY(a) + nrm.getY(b);
      let nz = nrm.getZ(a) + nrm.getZ(b);
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-6) {
        nx /= len;
        ny /= len;
        nz /= len;
        nrm.setXYZ(a, nx, ny, nz);
        nrm.setXYZ(b, nx, ny, nz);
      }
    }
    nrm.needsUpdate = true;
    geom.computeBoundingSphere();
    return geom;
  }
}

function torsoContour(theta, rx, rz, zOff, { sternum = 0.0, spineGroove = 0.0, chestSquare = 0.0 } = {}) {
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const sq = 1 + chestSquare * (Math.pow(Math.abs(s * c), 1.4) * 0.45);
  const x = s * rx * sq;
  let z = zOff + c * rz * sq;

  if (c > 0 && sternum > 0) {
    const centerValley = Math.exp(-Math.pow(s / 0.24, 2)) * sternum * 0.010;
    const pecBulge = Math.exp(-Math.pow((Math.abs(s) - 0.48) / 0.30, 2)) * sternum * 0.012;
    z += (pecBulge - centerValley) * c;
  }

  if (c < 0 && spineGroove > 0) {
    const groove = Math.exp(-Math.pow(s / 0.18, 2)) * spineGroove * 0.012;
    z += groove * (-c);
  }

  return { x, z };
}

function torsoSpineWeights(y, x = 0, allowThighSkirt = false, isFront = false) {
  if (allowThighSkirt && y < 0.94) {
    const skirtT = smooth(0.94, 0.60, y);
    const sideMix = clamp(x / 0.042, -1, 1);
    const wL = 0.5 + 0.5 * sideMix;
    const wR = 1 - wL;
    const follow = isFront ? 0.95 : 0.86;
    const legW = skirtT * follow;
    const pW = 1 - legW;
    return [
      [BONES.PELVIS, pW],
      [BONES.THIGH_L, legW * wL],
      [BONES.THIGH_R, legW * wR],
    ];
  }

  if (y <= 0.96) return [[BONES.PELVIS, 1]];
  if (y <= 1.13) {
    const t = smooth(0.96, 1.13, y);
    return [[BONES.PELVIS, 1 - t], [BONES.SPINE, t]];
  }
  if (y <= 1.32) {
    const t = smooth(1.13, 1.32, y);
    return [[BONES.SPINE, 1 - t], [BONES.CHEST, t]];
  }
  if (y <= 1.41) {
    const t = smooth(1.36, 1.44, y);
    return [[BONES.CHEST, 1 - t * 0.55], [BONES.NECK, t * 0.55]];
  }
  return [[BONES.CHEST, 0.35], [BONES.NECK, 0.65]];
}

function buildTrousers(b, dims, pal, archetype) {
  const { hipHalfX, kneeY, ankleY } = dims;
  const trMat = [0.82, 0.03, 1.0, 1.0];
  const trDark = shadeHex(pal.trouserHex, 0.76);
  const sockCol = shadeHex(pal.trouserHex, 0.56);
  const sockMat = [0.88, 0.02, 2.0, 0.84];
  const beltCol = shadeHex(pal.shoeHex, 0.82);
  const beltMat = [0.40, 0.14, 0.0, 0.94];
  const metalCol = [0.74, 0.64, 0.46];
  const metalMat = [0.24, 0.88, 0.0, 1.0];

  const pelvisRings = [
    { y: 0.835, rx: hipHalfX + 0.062, rz: 0.098, zOff: -0.006, ao: 0.74 },
    { y: 0.885, rx: hipHalfX + 0.068, rz: 0.105, zOff: -0.006, ao: 0.90 },
    { y: 0.945, rx: hipHalfX + 0.063, rz: 0.101, zOff: -0.004, ao: 0.96 },
    { y: 1.005, rx: hipHalfX + 0.056, rz: 0.095, zOff:  0.000, ao: 0.96 },
    { y: 1.050, rx: hipHalfX + 0.051, rz: 0.091, zOff:  0.002, ao: 0.84 },
  ];

  b.addVerticalLoft(
    pelvisRings.map((rg) => ({
      y: rg.y,
      capCenter: () => ({ x: 0, z: rg.zOff, rgb: trDark, mat: [0.84, 0.03, 1.0, 0.70], w: [[BONES.PELVIS, 1]] }),
      eval: (theta) => {
        const s = Math.sin(theta);
        const c = Math.cos(theta);
        const pt = torsoContour(theta, rg.rx, rg.rz, rg.zOff, { spineGroove: 0.5, chestSquare: 0.14 });
        const seamShade = Math.abs(Math.abs(s) - 1) < 0.07 ? 0.92 : 1.0;
        const flyShade = c > 0.95 && rg.y < 1.00 ? 0.90 : 1.0;
        const w = rg.y > 0.98
          ? [[BONES.PELVIS, 0.72], [BONES.SPINE, 0.28]]
          : rg.y < 0.865
            ? [[BONES.PELVIS, 0.84], [s >= 0 ? BONES.THIGH_L : BONES.THIGH_R, 0.16]]
            : [[BONES.PELVIS, 1]];
        return { x: pt.x, y: rg.y, z: pt.z, rgb: pal.trouser, mat: [trMat[0], trMat[1], trMat[2], rg.ao * seamShade * flyShade], w };
      },
    })),
    16,
    { capBottom: true, capTop: true },
  );

  if (archetype === 1) {
    const beltY = 1.005;
    b.addVerticalLoft(
      [
        { y: beltY - 0.015, rx: hipHalfX + 0.063, rz: 0.104, ao: 0.84 },
        { y: beltY,         rx: hipHalfX + 0.066, rz: 0.107, ao: 1.00 },
        { y: beltY + 0.015, rx: hipHalfX + 0.063, rz: 0.104, ao: 0.88 },
      ].map((rg) => ({
        y: rg.y,
        eval: (theta) => {
          const pt = torsoContour(theta, rg.rx, rg.rz, 0.001, { chestSquare: 0.12 });
          return {
            x: pt.x,
            y: rg.y,
            z: pt.z,
            rgb: beltCol,
            mat: [beltMat[0], beltMat[1], beltMat[2], rg.ao],
            w: [[BONES.PELVIS, 0.65], [BONES.SPINE, 0.35]],
          };
        },
      })),
      16,
      { capBottom: false, capTop: false },
    );
    b.addBox(0, beltY, 0.110, 0.038, 0.032, 0.010, 0, 0, 0, metalCol, metalMat, [[BONES.PELVIS, 0.65], [BONES.SPINE, 0.35]]);
  }

  const slim = archetype === 3 ? 0.95 : archetype === 2 ? 0.98 : 0.96;
  for (const side of [+1, -1]) {
    const hx = side * hipHalfX;
    const bThigh = side === +1 ? BONES.THIGH_L : BONES.THIGH_R;
    const bShin = side === +1 ? BONES.SHIN_L : BONES.SHIN_R;
    const bFoot = side === +1 ? BONES.FOOT_L : BONES.FOOT_R;

    const legProfile = [
      [ankleY + 0.014, 0.047 * slim, 0.052 * slim,  0.002, 0, 0.78],
      [ankleY + 0.024, 0.050 * slim, 0.055 * slim,  0.002, 0, 0.96],
      [ankleY + 0.060, 0.050 * slim, 0.055 * slim,  0.000, 0, 0.97],
      [ankleY + 0.135, 0.052 * slim, 0.058 * slim, -0.005, 0, 0.98],
      [ankleY + 0.245, 0.063 * slim, 0.070 * slim, -0.012, 0, 1.00],
      [kneeY - 0.052,  0.057 * slim, 0.062 * slim, -0.002, 0, 0.96],
      [kneeY,          0.059 * slim, 0.063 * slim,  0.006, 0, 0.98],
      [kneeY + 0.068,  0.066 * slim, 0.072 * slim,  0.005, 0, 0.99],
      [kneeY + 0.180,  0.076 * slim, 0.083 * slim,  0.004, 0, 1.00],
      [kneeY + 0.300,  0.083 * slim, 0.090 * slim,  0.000, -side * 0.005, 0.92],
      [GAIT_DIMS.HIP_Y - 0.030, 0.080 * slim, 0.088 * slim, -0.003, -side * 0.010, 0.80],
      [GAIT_DIMS.HIP_Y + 0.022, 0.066 * slim, 0.074 * slim, -0.004, -side * 0.012, 0.72],
    ];

    b.addVerticalLoft(
      legProfile.map(([y, rx, rz, zOff, xOff, ao]) => ({
        y,
        capCenter: () => ({ x: hx + xOff, z: zOff, rgb: trDark, mat: [0.84, 0.03, 1.0, 0.65], w: [[y > 0.7 ? bThigh : bShin, 1]] }),
        eval: (theta) => {
          const s = Math.sin(theta);
          const c = Math.cos(theta);
          const x = hx + xOff + s * rx;
          const z = zOff + c * rz;

          let w;
          if (y > GAIT_DIMS.HIP_Y - 0.085) {
            const ht = smooth(GAIT_DIMS.HIP_Y - 0.085, GAIT_DIMS.HIP_Y + 0.022, y);
            w = [[bThigh, 1 - ht * 0.70], [BONES.PELVIS, ht * 0.70]];
          } else if (Math.abs(y - kneeY) < 0.065) {
            const kt = smooth(kneeY - 0.065, kneeY + 0.065, y);
            w = [[bShin, 1 - kt], [bThigh, kt]];
          } else if (y > kneeY) {
            w = [[bThigh, 1]];
          } else {
            w = [[bShin, 1]];
          }

          const sideSeam = Math.abs(Math.abs(s) - 1) < 0.07 ? 0.93 : 1.0;
          const hemAO = y < ankleY + 0.032 ? 0.78 : 1.0;
          return { x, y, z, rgb: pal.trouser, mat: [trMat[0], trMat[1], trMat[2], ao * sideSeam * hemAO], w };
        },
      })),
      16,
      { capBottom: true, capTop: true },
    );

    b.addVerticalLoft(
      [
        [ankleY - 0.024, 0.036, 0.042, -0.004, 0.72],
        [ankleY + 0.012, 0.037, 0.043, -0.002, 0.86],
        [ankleY + 0.065, 0.039, 0.045, -0.001, 0.80],
      ].map(([y, rx, rz, zOff, ao]) => ({
        y,
        eval: (theta) => {
          const ft = smooth(ankleY + 0.025, ankleY - 0.015, y);
          return {
            x: hx + Math.sin(theta) * rx,
            y,
            z: zOff + Math.cos(theta) * rz,
            rgb: sockCol,
            mat: [sockMat[0], sockMat[1], sockMat[2], ao],
            w: [[bShin, 1 - ft], [bFoot, ft]],
          };
        },
      })),
      12,
      { capBottom: false, capTop: false },
    );
  }
}

function buildShoes(b, dims, pal, shoeStyle) {
  const { hipHalfX, ankleY } = dims;
  const isSneaker = shoeStyle === 'sneaker';
  const isBoot = shoeStyle === 'boot';

  const upperRgb = pal.shoe;
  const upperDark = shadeHex(pal.shoeHex, 0.74);
  const soleRgb = pal.sole;
  const soleDark = shadeHex(pal.soleHex, 0.72);
  const laceRgb = isSneaker ? [0.90, 0.88, 0.84] : shadeHex(pal.shoeHex, 0.60);
  const metalRgb = [0.74, 0.68, 0.56];

  const upperMat = isSneaker ? [0.64, 0.04, 1.0, 0.98] : [0.36, 0.14, 0.0, 0.98];
  const soleMat = [0.74, 0.05, 0.0, 0.92];
  const goreMat = [0.88, 0.02, 2.0, 0.74];

  for (const side of [+1, -1]) {
    const hx = side * hipHalfX;
    const bFoot = side === +1 ? BONES.FOOT_L : BONES.FOOT_R;
    const bToe = side === +1 ? BONES.TOE_L : BONES.TOE_R;

    const footWeights = (z) => {
      if (z <= 0.095) return [[bFoot, 1]];
      if (z >= 0.138) return [[bToe, 1]];
      const t = smooth(0.095, 0.138, z);
      return [[bFoot, 1 - t], [bToe, t]];
    };

    const soleSlices = [
      [-0.080, 0.031, 0.002, 0.021, 0],
      [-0.058, 0.040, 0.000, 0.022, 0],
      [-0.015, 0.041, 0.000, 0.022, 0],
      [ 0.018, 0.036, isSneaker ? 0.000 : 0.008, 0.021, -side * 0.002],
      [ 0.065, 0.045, 0.000, 0.020, -side * 0.003],
      [ 0.120, 0.049, 0.000, 0.020, -side * 0.004],
      [ 0.165, 0.038, 0.001, 0.019, -side * 0.006],
      [ 0.188, 0.021, 0.006, 0.017, -side * 0.007],
    ];

    buildZLoft(b, soleSlices, hx, 12, (z, a) => {
      const isWelt = Math.cos(a) > 0.55;
      return {
        rgb: isWelt ? soleDark : soleRgb,
        mat: [soleMat[0], soleMat[1], soleMat[2], isWelt ? 0.74 : 0.92],
        w: footWeights(z),
      };
    });

    const collarTop = isBoot ? ankleY + 0.052 : isSneaker ? ankleY - 0.005 : ankleY - 0.012;
    const upperSlices = [
      [-0.075, 0.028, 0.020, 0.068, 0],
      [-0.048, 0.039, 0.018, collarTop, 0],
      [-0.004, 0.041, 0.018, collarTop - (isBoot ? 0.004 : 0.016), -side * 0.001],
      [ 0.048, 0.043, 0.018, 0.072, -side * 0.002],
      [ 0.106, 0.046, 0.018, 0.054, -side * 0.004],
      [ 0.154, 0.036, 0.017, 0.041, -side * 0.006],
      [ 0.182, 0.019, 0.015, 0.027, -side * 0.007],
    ];

    buildZLoft(b, upperSlices, hx, 12, (z, a) => {
      const nearSole = Math.cos(a) < -0.55 ? 0.80 : 1.0;
      const capSeam = Math.abs(z - 0.106) < 0.008 ? 0.86 : 1.0;
      return {
        rgb: z > 0.106 && !isSneaker ? shadeHex(pal.shoeHex, 0.93) : upperRgb,
        mat: [upperMat[0], upperMat[1], upperMat[2], upperMat[3] * nearSole * capSeam],
        w: footWeights(z),
      };
    });

    if (isBoot) {
      for (const gs of [+1, -1]) {
        b.addBox(hx + gs * 0.039, ankleY + 0.012, -0.024, 0.008, 0.058, 0.040, 0, 0, 0, upperDark, goreMat, [[bFoot, 1]]);
      }
      b.addBox(hx, collarTop + 0.008, -0.055, 0.012, 0.024, 0.008, 0.18, 0, 0, upperDark, upperMat, [[bFoot, 1]]);
    } else {
      b.addBox(hx, 0.072, 0.032, 0.032, 0.026, 0.036, -0.52, 0, 0, upperDark, upperMat, [[bFoot, 1]]);
      for (let k = 0; k < 4; k += 1) {
        const lz = 0.026 + k * 0.018;
        const ly = 0.074 - k * 0.0065;
        const lw = 0.036 + k * 0.002;
        b.addBox(hx, ly, lz, lw, 0.0045, 0.0055, 0, 0, 0, laceRgb, [0.85, 0.02, 2.0, 0.98], footWeights(lz));
        if (!isSneaker) {
          for (const es of [-1, +1]) {
            b.addBox(hx + es * (lw * 0.52), ly, lz, 0.004, 0.004, 0.004, 0, 0, 0, metalRgb, [0.25, 0.85, 0, 1], footWeights(lz));
          }
        }
      }
    }
  }
}

function buildZLoft(b, slices, centerX, radialSegs, styleFn) {
  const n = slices.length;
  const cols = radialSegs + 1;
  const startIdx = b.pos.length / 3;

  for (let i = 0; i < n; i += 1) {
    const [z, hw, by, ty, xBias] = slices[i];
    const cy = (by + ty) * 0.5;
    const hy = Math.max(0.003, (ty - by) * 0.5);
    const v = i / (n - 1);
    const rowStart = startIdx + i * cols;
    for (let s = 0; s <= radialSegs; s += 1) {
      const u = s / radialSegs;
      const a = u * TAU;
      const x = centerX + xBias + Math.sin(a) * hw;
      const ca = Math.cos(a);
      const y = ca < 0 ? by + (1 + ca) * hy * 0.18 : cy + ca * hy;
      const st = styleFn(z, a, s, v);
      b.addVert(x, y, z, u, v, st.rgb, st.mat, st.w);
    }
    b.seamPairs.push([rowStart, rowStart + radialSegs]);
  }

  for (let i = 0; i < n - 1; i += 1) {
    for (let s = 0; s < radialSegs; s += 1) {
      const a = startIdx + i * cols + s;
      const bIdx = a + 1;
      const c = startIdx + (i + 1) * cols + s;
      const d = c + 1;
      b.tri(a, c, d);
      b.tri(a, d, bIdx);
    }
  }

  const s0 = slices[0];
  const st0 = styleFn(s0[0], 0, 0, 0);
  const heelId = b.addVert(centerX + s0[4], (s0[2] + s0[3]) * 0.5, s0[0] - 0.004, 0.5, 0, st0.rgb, st0.mat, st0.w);
  for (let s = 0; s < radialSegs; s += 1) b.tri(heelId, startIdx + s, startIdx + s + 1);

  const sN = slices[n - 1];
  const stN = styleFn(sN[0], 0, 0, 1);
  const toeRow = startIdx + (n - 1) * cols;
  const toeId = b.addVert(centerX + sN[4], (sN[2] + sN[3]) * 0.5, sN[0] + 0.004, 0.5, 1, stN.rgb, stN.mat, stN.w);
  for (let s = 0; s < radialSegs; s += 1) b.tri(toeId, toeRow + s + 1, toeRow + s);
}

/**
 * Hole-free anatomical torso & tailored outerwear + sleek low-profile scarf.
 * Torso coat shoulders stay weighted purely to CHEST/CLAV (never torn open by UP_ARM!),
 * while sculpted deltoid sleeveheads seat deeply and roll smoothly out of the armscye.
 */
function buildTorsoAndCoat(b, dims, pal, archetype, style) {
  const { shScale, shoulderHalfX } = dims;
  const coatMat = [0.84, 0.03, 1.0, 1.0];
  const coatDark = shadeHex(pal.coatHex, 0.68);
  const coatLight = shadeHex(pal.coatHex, 1.15);
  const shirtMat = [0.78, 0.02, archetype === 3 ? 2.0 : 1.0, 0.96];
  const skinMat = [0.58, 0.02, 0.0, 0.98];
  const ribMat = [0.88, 0.02, 2.0, 0.94];
  const buttonRgb = mixRgb(shadeHex(pal.coatHex, 0.35), [0.30, 0.24, 0.18], 0.45);
  const metalRgb = [0.76, 0.66, 0.48];
  const metalMat = [0.24, 0.88, 0.0, 1.0];

  const isLong = archetype === 0 || archetype === 3;
  const isBomber = archetype === 2;
  const isTurtleneck = archetype === 3;
  const hemY = archetype === 0 ? 0.585 : archetype === 3 ? 0.630 : archetype === 1 ? 0.780 : 0.885;
  const vBotY = archetype === 0 ? 1.175 : archetype === 3 ? 1.140 : 1.165;
  // Natural sloped shoulder yoke width so soft rounded deltoid sleevehead shapes the outer contour
  const shoulderW = shoulderHalfX + 0.012;

  // 1. Clean upper-chest inner shirt / collarbone core
  const innerBotY = isBomber ? 0.892 : 0.960;
  const innerRings = [
    [innerBotY, (isBomber ? 0.146 : 0.148) * shScale, isBomber ? 0.100 : 0.104, isBomber ? 0.003 : 0.002, 0.88, 0.0, 0.1],
    ...(isBomber ? [[0.925, 0.148 * shScale, 0.103, 0.003, 0.86, 0.0, 0.1]] : []),
    [1.060,     0.152 * shScale, 0.106, 0.004, 0.92, 0.2, 0.2],
    [1.220,     0.166 * shScale, 0.116, 0.010, 0.98, 0.6, 0.3],
    [1.345,     0.150 * shScale, 0.100, 0.006, 0.96, 0.4, 0.2],
    [1.392,     0.094 * shScale, 0.076, 0.002, 0.92, 0.1, 0.1],
    [1.426,     0.059,           0.059, 0.000, 0.88, 0.0, 0.0],
    ...(isTurtleneck ? [[1.448, 0.057, 0.057, 0.000, 0.90, 0.0, 0.0]] : []),
  ];

  b.addVerticalLoft(
    innerRings.map(([y, rx, rz, zOff, ao, stern, spine]) => ({
      y,
      capCenter: () => ({ x: 0, z: zOff, rgb: pal.shirt, mat: shirtMat, w: torsoSpineWeights(y) }),
      eval: (theta) => {
        const s = Math.sin(theta);
        const c = Math.cos(theta);
        const pt = torsoContour(theta, rx, rz, zOff, { sternum: stern, spineGroove: spine, chestSquare: 0.16 });
        const inCollarboneV = !isTurtleneck && y > 1.348 && c > 0.66 && Math.abs(s) < (y - 1.325) * 3.8;
        const rgb = inCollarboneV ? pal.skin : pal.shirt;
        const m = inCollarboneV ? [skinMat[0], skinMat[1], skinMat[2], ao * 0.96] : [shirtMat[0], shirtMat[1], shirtMat[2], ao];
        return { x: pt.x, y, z: pt.z, rgb, mat: m, w: torsoSpineWeights(y) };
      },
    })),
    16,
    { capBottom: true, capTop: true },
  );

  // Crisp slim folded shirt collar wrapping continuously around BACK nape (a = PI) and opening at front V (+Z)
  if (!isTurtleneck && !isBomber && !style.hasScarf) {
    const collarStrips = [];
    for (let k = 0; k <= 12; k += 1) {
      const a = PI * 0.24 + (k / 12) * PI * 1.52;
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      collarStrips.push({
        left:  [sx * 0.058, 1.428 - Math.max(0, cz) * 0.022, cz * 0.058],
        right: [sx * 0.067, 1.402 - Math.max(0, cz) * 0.024, cz * 0.067],
        thick: 0.0045,
        rgb: shadeHex(pal.shirtHex, 1.05),
        backRgb: shadeHex(pal.shirtHex, 0.78),
        mat: [0.76, 0.02, 1.0, 0.96],
        w: torsoSpineWeights(1.42),
      });
    }
    b.addRibbon(collarStrips);
  }

  // 2. Closed Continuous Sculpted Outer Coat / Blazer / Bomber Shell (sleek tailored drape, stride-safe thigh clearance!)
  const outerRings = isLong
    ? [
        [hemY,  0.208 * shScale, 0.172,  0.008, 0.88, 0.0, 0.20, 0.08],
        [0.745, 0.196 * shScale, 0.158,  0.006, 0.93, 0.0, 0.28, 0.10],
        [0.895, 0.184 * shScale, 0.144,  0.004, 0.95, 0.0, 0.38, 0.14],
        [1.045, 0.168 * shScale, 0.122,  0.005, 0.96, 0.2, 0.55, 0.16],
        [1.185, 0.180 * shScale, 0.126,  0.009, 0.98, 0.5, 0.55, 0.16],
        [1.302, 0.188 * shScale, 0.125,  0.008, 1.00, 0.6, 0.48, 0.14],
        [1.356, shoulderW,       0.106,  0.004, 1.00, 0.2, 0.24, 0.06], // soft rounded acromion slope
        [1.396, 0.106 * shScale, 0.082,  0.001, 0.95, 0.1, 0.14, 0.04], // natural trapezius incline
        [1.430, 0.064,           0.064, -0.002, 0.88, 0.0, 0.00, 0.00],
      ]
    : [
        [hemY,  (isBomber ? 0.176 : 0.186) * shScale, isBomber ? 0.127 : 0.136, 0.004, 0.89, 0.0, 0.22, 0.14],
        ...(isBomber ? [[0.935, 0.180 * shScale, 0.130, 0.005, 0.94, 0.0, 0.30, 0.15]] : []),
        [0.985, (isBomber ? 0.179 : 0.172) * shScale, isBomber ? 0.129 : 0.124, 0.006, 0.96, 0.1, 0.42, 0.16],
        [1.140, 0.178 * shScale, 0.125, 0.008, 0.98, 0.5, 0.55, 0.16],
        [1.294, 0.186 * shScale, 0.124, 0.008, 1.00, 0.6, 0.48, 0.14],
        [1.352, shoulderW,       0.104, 0.004, 1.00, 0.2, 0.24, 0.06], // soft natural bomber/blazer shoulder!
        [1.394, 0.104 * shScale, 0.080, 0.001, 0.95, 0.1, 0.14, 0.04], // smooth neck-to-shoulder slope
        [1.428, 0.064,           0.064, -0.002, 0.88, 0.0, 0.00, 0.00],
      ];

  b.addVerticalLoft(
    outerRings.map(([y, rx, rz, zOff, ao, stern, spine, sq]) => {
      // Exact continuous V-neckline edge on open-front coats/blazers -> razor-sharp tailored V with zero sawtooth!
      const openAngle = !isBomber && y > vBotY ? smooth(vBotY, 1.425, y) * 0.56 : 0;
      return {
        y,
        openAngle,
        capCenter: () => ({ x: 0, z: zOff, rgb: coatDark, mat: [0.85, 0.02, 1.0, 0.65], w: torsoSpineWeights(y) }),
        eval: (theta) => {
          const s = Math.sin(theta);
          const c = Math.cos(theta);
          const pt = torsoContour(theta, rx, rz, zOff, { sternum: stern, spineGroove: spine, chestSquare: sq });

          // Subtle tailored vertical fabric drape folds below waist on long coats (breaks up rigid cone silhouette)
          let drapeAO = 1.0;
          if (isLong && y < 0.98) {
            const skirtAmt = smooth(0.98, hemY, y);
            const fold = Math.cos(theta * 4 + 0.35) * 0.55 + Math.cos(theta * 6 - 0.5) * 0.45;
            const radialPush = 1 + skirtAmt * fold * 0.026;
            pt.x *= radialPush;
            pt.z = zOff + (pt.z - zOff) * radialPush;
            drapeAO = 1 - skirtAmt * Math.max(0, -fold) * 0.07;
            if (c < -0.94 && y < 0.86) drapeAO *= 0.86; // tailored back center vent shadow
          }

          const isBomberRib = isBomber && (y < hemY + 0.052 || y > 1.404);
          const baseRgb = isBomberRib ? coatDark : pal.coat;
          const baseMat = isBomberRib ? ribMat : coatMat;

          const sideSeam = Math.abs(Math.abs(s) - 0.86) < 0.06 ? 0.92 : 1.0;
          const centerClosure = !isBomber && c > 0.97 && y <= vBotY ? 0.85 : 1.0;
          const hemShadow = y < hemY + 0.025 ? 0.82 : 1.0;

          // Keep torso coat weighted cleanly to spine/chest/clavicle (NO UP_ARM tearing holes on raised arms!)
          let w = torsoSpineWeights(y, pt.x, isLong, c > -0.15);
          if (y > 1.29 && y < 1.41 && Math.abs(pt.x) > shoulderHalfX * 0.72) {
            const clavBone = pt.x >= 0 ? BONES.CLAV_L : BONES.CLAV_R;
            const cm = smooth(shoulderHalfX * 0.72, shoulderW, Math.abs(pt.x)) * 0.35;
            w = [[BONES.CHEST, 1 - cm], [clavBone, cm]];
          }

          return {
            x: pt.x,
            y,
            z: pt.z,
            rgb: baseRgb,
            mat: [baseMat[0], baseMat[1], baseMat[2], ao * sideSeam * centerClosure * hemShadow * drapeAO],
            w,
          };
        },
      };
    }),
    24,
    { capBottom: !isLong, capTop: false },
  );

  // Exact front-coat surface depth interpolator so lapels hug curved chest geometry flush (zero floating slivers!)
  const coatFrontZ = (x, y) => {
    let i = 0;
    while (i < outerRings.length - 2 && outerRings[i + 1][0] < y) i += 1;
    const r0 = outerRings[i];
    const r1 = outerRings[i + 1];
    const f = clamp((y - r0[0]) / Math.max(1e-4, r1[0] - r0[0]), 0, 1);
    const rx = r0[1] + (r1[1] - r0[1]) * f;
    const rz = r0[2] + (r1[2] - r0[2]) * f;
    const zOff = r0[3] + (r1[3] - r0[3]) * f;
    const stern = r0[5] + (r1[5] - r0[5]) * f;
    const sq = r0[7] + (r1[7] - r0[7]) * f;
    const s = clamp(x / Math.max(0.04, rx), -0.94, 0.94);
    const theta = Math.asin(s);
    return torsoContour(theta, rx, rz, zOff, { sternum: stern, spineGroove: 0, chestSquare: sq }).z;
  };

  // 3. Slim Tailored Folded Collar (continuous around BACK nape a = PI, tucked cleanly behind scarf when present!), Lapels & Closures
  if (!isBomber) {
    const outerCollar = [];
    const collarEnd = style.hasScarf ? 0.54 : 0.26;
    const collarZBias = style.hasScarf ? -0.008 : -0.004;
    const collarInnerR = style.hasScarf ? 0.062 : 0.064;
    const collarOuterR = style.hasScarf ? 0.075 : 0.080;
    for (let k = 0; k <= 14; k += 1) {
      const a = PI * collarEnd + (k / 14) * PI * (2 - collarEnd * 2);
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      outerCollar.push({
        left:  [sx * collarInnerR, 1.422 - Math.max(0, cz) * 0.022, cz * collarInnerR + collarZBias],
        right: [sx * collarOuterR, 1.386 - Math.max(0, cz) * 0.020, cz * collarOuterR + collarZBias],
        thick: 0.006,
        rgb: coatLight,
        backRgb: coatDark,
        mat: [0.80, 0.04, 1.0, 0.98],
        w: torsoSpineWeights(1.41),
      });
    }
    b.addRibbon(outerCollar);

    const lapelWidth = archetype === 0 ? 0.044 : archetype === 3 ? 0.048 : 0.044;
    const lapelTopY = style.hasScarf ? 1.338 : 1.404;
    for (const side of [+1, -1]) {
      const strips = [];
      for (let k = 0; k <= 8; k += 1) {
        const t = k / 8;
        const y = vBotY + t * (lapelTopY - vBotY);
        const openT = smooth(vBotY, 1.425, y);
        const innerX = side * (0.008 + openT * (style.hasScarf ? 0.070 : 0.056));
        const notchShape = style.hasScarf
          ? Math.sin(t * PI) * 0.82 + 0.16 * (1 - t) // smooth tapered lapel ending cleanly beneath scarf loop
          : archetype === 3
            ? Math.sin(t * PI) * 0.84 + 0.18
            : t < 0.74 ? (0.26 + t * 0.90) : (1.0 - (t - 0.74) * 2.0);
        const outerX = innerX + side * lapelWidth * Math.max(0.12, notchShape);
        const zIn = coatFrontZ(innerX, y) + 0.0038;
        const zOut = coatFrontZ(outerX, y) + 0.0018;
        const leftPt = side > 0 ? [innerX, y, zIn] : [outerX, y, zOut];
        const rightPt = side > 0 ? [outerX, y, zOut] : [innerX, y, zIn];
        strips.push({
          left: leftPt,
          right: rightPt,
          thick: 0.0045,
          rgb: coatLight,
          backRgb: coatDark,
          mat: [0.78, 0.05, 1.0, 0.98],
          w: torsoSpineWeights(y),
        });
      }
      b.addRibbon(strips);
    }

    if (archetype === 0) {
      for (const by of [1.14, 1.04, 0.94]) {
        for (const bx of [-0.042, 0.042]) {
          b.addBox(bx, by, 0.130, 0.014, 0.014, 0.006, 0, 0, 0, buttonRgb, [0.34, 0.25, 0, 1], torsoSpineWeights(by));
        }
      }
    } else if (archetype === 1) {
      for (const by of [1.13, 1.03]) {
        b.addBox(0.010, by, 0.132, 0.013, 0.013, 0.006, 0, 0, 0, buttonRgb, [0.34, 0.25, 0, 1], torsoSpineWeights(by));
      }
    }
  } else {
    // Bomber Jacket: sleek brushed metallic center zip + pull tab + slim ribbed stand-collar
    b.addBox(0, 1.15, 0.132, 0.008, 0.49, 0.006, 0.015, 0, 0, metalRgb, metalMat, [[BONES.SPINE, 0.5], [BONES.CHEST, 0.5]]);
    b.addBox(0, 1.374, 0.136, 0.010, 0.022, 0.005, 0.12, 0, 0, metalRgb, metalMat, [[BONES.CHEST, 1]]);
  }

  // 4. Tailored Welt Pockets + Breast Pocket (suppress breast welt when draped scarf sits over upper chest)
  const pocketY = isBomber ? 0.98 : 0.94;
  for (const side of [+1, -1]) {
    b.addBox(
      side * 0.116 * shScale,
      pocketY,
      0.115,
      0.080,
      0.018,
      0.010,
      0.05,
      side * 0.40,
      side * -0.14,
      coatDark,
      [0.84, 0.04, 1.0, 0.86],
      torsoSpineWeights(pocketY),
    );
  }
  if (!style.hasScarf && (archetype === 0 || archetype === 1)) {
    b.addBox(0.092 * shScale, 1.246, 0.124, 0.058, 0.011, 0.006, -0.04, 0.26, 0.06, coatLight, [0.78, 0.04, 1.0, 0.98], [[BONES.CHEST, 1]]);
  }

  // 5. Belted Coat Waist & Sash
  if (isLong) {
    const beltY = 1.045;
    b.addVerticalLoft(
      [
        { y: beltY - 0.017, rx: 0.175 * shScale, rz: 0.126, ao: 0.84 },
        { y: beltY,         rx: 0.179 * shScale, rz: 0.130, ao: 1.00 },
        { y: beltY + 0.017, rx: 0.175 * shScale, rz: 0.126, ao: 0.88 },
      ].map((rg) => ({
        y: rg.y,
        eval: (theta) => {
          const pt = torsoContour(theta, rg.rx, rg.rz, 0.005, { chestSquare: 0.16 });
          return {
            x: pt.x,
            y: rg.y,
            z: pt.z,
            rgb: archetype === 0 ? coatDark : coatLight,
            mat: [0.80, 0.04, 1.0, rg.ao],
            w: [[BONES.PELVIS, 0.35], [BONES.SPINE, 0.65]],
          };
        },
      })),
      18,
      { capBottom: false, capTop: false },
    );
    if (archetype === 0) {
      b.addBox(0.012, beltY, 0.135, 0.038, 0.034, 0.010, 0, 0, 0, metalRgb, metalMat, [[BONES.PELVIS, 0.35], [BONES.SPINE, 0.65]]);
    } else {
      b.addTube(
        smoothStations([
          { p: [0.042, beltY, 0.134], rx: 0.018, ry: 0.005, outNorm: [0.2, 0, 1], rgb: coatLight, mat: coatMat, w: [[BONES.SPINE, 0.6], [BONES.PELVIS, 0.4]] },
          { p: [0.062, 0.915, 0.141], rx: 0.020, ry: 0.005, outNorm: [0.25, 0, 1], rgb: coatLight, mat: coatMat, w: [[BONES.PELVIS, 0.55], [BONES.THIGH_L, 0.45]] },
          { p: [0.072, 0.800, 0.149], rx: 0.018, ry: 0.004, outNorm: [0.25, 0, 1], rgb: coatLight, mat: coatMat, w: [[BONES.PELVIS, 0.25], [BONES.THIGH_L, 0.75]] },
        ], 3),
        8,
        { capStart: true, capEnd: true },
      );
    }
  }

  // 6. Sculpted Layered Cashmere Scarf (softly looped & tucked into the V-neck, never a flat pasted strip!)
  if (style.hasScarf) {
    const scRgb = pal.scarf;
    const scMid = shadeHex(pal.scarfHex, 0.90);
    const scDark = shadeHex(pal.scarfHex, 0.78);
    const scMat = [0.88, 0.02, 2.0, 0.96];

    // Soft cozy layered neck loop nestled gently into the collar V
    const scarfCollarPts = [];
    for (let k = 0; k < 14; k += 1) {
      const a = (k / 14) * TAU;
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      const front = Math.max(0, cz);
      const frontDip = front * 0.044;
      const rad = 0.074 + front * 0.026;
      scarfCollarPts.push({
        p: [sx * rad, 1.416 - frontDip + 0.006 * Math.sin(a * 2 + 0.5), cz * rad + 0.005],
        rx: 0.019 + front * 0.009,
        ry: 0.015 + front * 0.006,
        outNorm: [sx, 0.30, cz],
        rgb: k % 2 === 0 ? scRgb : scMid,
        mat: scMat,
        w: torsoSpineWeights(1.40 - frontDip),
      });
    }
    b.addTube(smoothStations(scarfCollarPts, 2, true), 10, { capStart: false, capEnd: false });

    // Soft asymmetrical tucked inner fold inside the V-opening (adds real woven depth)
    const innerTuck = smoothStations([
      { p: [-0.022, 1.376, 0.104], rx: 0.024, ry: 0.014, outNorm: [-0.2, 0.1, 1], rgb: scMid, mat: scMat, w: [[BONES.CHEST, 0.9], [BONES.NECK, 0.1]] },
      { p: [-0.006, 1.326, 0.125], rx: 0.027, ry: 0.012, outNorm: [-0.08, 0.0, 1], rgb: scDark, mat: scMat, w: [[BONES.CHEST, 1]] },
      { p: [ 0.006, 1.268, 0.129], rx: 0.024, ry: 0.009, outNorm: [0.05, 0.0, 1], rgb: scDark, mat: scMat, w: [[BONES.CHEST, 0.85], [BONES.SPINE, 0.15]] },
    ], 3);
    b.addTube(innerTuck, 8, { capStart: true, capEnd: true });

    // Contoured rounded outer drape curving softly down the sternum and tapering organically into the closure
    const tailStations = smoothStations([
      { p: [0.016, 1.378, 0.110], rx: 0.027, ry: 0.015, outNorm: [0.12, 0.12, 1], rgb: scRgb, mat: scMat, w: [[BONES.CHEST, 0.85], [BONES.NECK, 0.15]] },
      { p: [0.024, 1.322, 0.133], rx: 0.029, ry: 0.013, outNorm: [0.16, 0.0, 1], rgb: scRgb, mat: scMat, w: [[BONES.CHEST, 1]] },
      { p: [0.020, 1.258, 0.136], rx: 0.027, ry: 0.011, outNorm: [0.12, 0.0, 1], rgb: scMid, mat: scMat, w: [[BONES.CHEST, 0.8], [BONES.SPINE, 0.2]] },
      { p: [0.012, 1.202, 0.133], rx: 0.022, ry: 0.009, outNorm: [0.08, 0.0, 1], rgb: scDark, mat: scMat, w: [[BONES.CHEST, 0.45], [BONES.SPINE, 0.55]] },
      { p: [0.006, 1.168, 0.128], rx: 0.014, ry: 0.005, outNorm: [0.05, 0.0, 1], rgb: scDark, mat: scMat, w: [[BONES.SPINE, 1]] },
    ], 3);
    b.addTube(tailStations, 10, { capStart: true, capEnd: true });
  }
}

/**
 * Hole-free deltoid sleeveheads + smooth continuous wrist-to-palm transition +
 * naturally proportioned, arched 5-finger hands + dorsal wristwatch.
 */
function buildArmsAndHands(b, dims, pal, archetype, style, carriesBriefcase) {
  const { shoulderHalfX, shoulderY, elbowY, wristY, armZ } = dims;
  const coatMat = [0.84, 0.03, 1.0, 1.0];
  const coatDark = shadeHex(pal.coatHex, 0.72);
  const ribMat = [0.88, 0.02, 2.0, 0.94];
  const skinMat = [0.58, 0.02, 0.0, 0.98];
  const skinShadow = shadeHex(pal.skinHex, 0.85);
  const watchMetal = [0.76, 0.72, 0.66];
  const watchDial = [0.10, 0.14, 0.18];
  const watchStrap = [0.22, 0.17, 0.14];

  for (const side of [+1, -1]) {
    const sx = side * shoulderHalfX;
    const bClav = side === +1 ? BONES.CLAV_L : BONES.CLAV_R;
    const bUp = side === +1 ? BONES.UP_ARM_L : BONES.UP_ARM_R;
    const bFore = side === +1 ? BONES.FORE_L : BONES.FORE_R;
    const bHand = side === +1 ? BONES.HAND_L : BONES.HAND_R;
    const bFing = side === +1 ? BONES.FINGERS_L : BONES.FINGERS_R;
    const bThumb = side === +1 ? BONES.THUMB_L : BONES.THUMB_R;

    // 1. Continuous Tailored Sleeve with Softly Sloped Rounded Deltoid Sleevehead (zero boxy shoulder pads!)
    const sleeveRings = [
      [wristY + 0.012, 0.035, 0.040, 0, 0, 0.86, true],
      [wristY + 0.016, 0.040, 0.044, 0, 0, 0.96, true],
      [wristY + 0.055, 0.041, 0.046, 0, 0, 0.97, true],
      [wristY + 0.130, 0.045, 0.049, 0, -0.002, 0.98, false],
      [elbowY - 0.035, 0.049, 0.053, 0, -0.003, 0.96, false],
      [elbowY,         0.050, 0.054, 0, -0.004, 0.97, false],
      [elbowY + 0.055, 0.053, 0.057, 0,  0.000, 0.99, false],
      [elbowY + 0.155, 0.058, 0.061, -side * 0.002, 0.002, 1.00, false],
      [shoulderY - 0.048, 0.063, 0.064, -side * 0.010, 0.000, 0.98, false],
      [shoulderY - 0.002, 0.062, 0.062, -side * 0.020, 0.000, 0.99, false], // smooth organic rounded deltoid curve
      [shoulderY + 0.030, 0.046, 0.048, -side * 0.034, 0.000, 0.98, false], // gently sloping into shoulder line
      [shoulderY + 0.050, 0.022, 0.024, -side * 0.050, 0.000, 0.92, false], // tucked cleanly inside torso shoulder!
    ];

    b.addVerticalLoft(
      sleeveRings.map(([y, rx, rz, xOff, zOff, ao, isCuff]) => ({
        y,
        capCenter: () => ({ x: sx + xOff, z: armZ + zOff, rgb: coatDark, mat: [0.85, 0.02, 1, 0.72], w: [[y > elbowY ? bUp : bFore, 1]] }),
        eval: (theta) => {
          const s = Math.sin(theta);
          const c = Math.cos(theta);
          const x = sx + xOff + s * rx;
          const z = armZ + zOff + c * rz;

          // Smooth cosine transition from 85% CHEST/CLAV at shoulder crest -> 100% UP_ARM at mid-bicep!
          let w;
          if (y > shoulderY - 0.075) {
            const st = smooth(shoulderY - 0.075, shoulderY + 0.058, y);
            const medial = s * side < 0 ? 0.18 * (1 - st) : 0;
            const torsoW = clamp(st * 0.84 + medial, 0, 0.90);
            const clavW = torsoW * 0.28;
            const chestW = torsoW - clavW;
            w = [[bUp, Math.max(0.10, 1 - torsoW)], [BONES.CHEST, chestW], [bClav, clavW]];
          } else if (Math.abs(y - elbowY) < 0.052) {
            const et = smooth(elbowY - 0.052, elbowY + 0.052, y);
            w = [[bFore, 1 - et], [bUp, et]];
          } else if (y > elbowY) {
            w = [[bUp, 1]];
          } else {
            w = [[bFore, 1]];
          }

          const useRib = isCuff && archetype === 2;
          const rgb = useRib ? coatDark : pal.coat;
          const m = useRib ? ribMat : coatMat;
          const armpitAO = y > shoulderY - 0.06 && s * side < -0.42 ? 0.78 : 1.0;
          return { x, y, z, rgb, mat: [m[0], m[1], m[2], ao * armpitAO], w };
        },
      })),
      16,
      { capBottom: true, capTop: true },
    );

    // Peeking tailored shirt cuff + cuff buttons
    if (archetype === 0 || archetype === 1) {
      b.addVerticalLoft(
        [
          { y: wristY - 0.002, rx: 0.031, rz: 0.035, ao: 0.92 },
          { y: wristY + 0.020, rx: 0.033, rz: 0.037, ao: 0.85 },
        ].map((rg) => ({
          y: rg.y,
          eval: (theta) => ({
            x: sx + Math.sin(theta) * rg.rx,
            y: rg.y,
            z: armZ + Math.cos(theta) * rg.rz,
            rgb: pal.shirt,
            mat: [0.76, 0.02, 1.0, rg.ao],
            w: [[bFore, 0.82], [bHand, 0.18]],
          }),
        })),
        12,
        { capBottom: false, capTop: false },
      );
      for (let k = 0; k < 2; k += 1) {
        b.addBox(sx + side * 0.040, wristY + 0.028 + k * 0.017, armZ - 0.014, 0.006, 0.010, 0.010, 0, 0, 0, coatDark, [0.35, 0.25, 0, 0.95], [[bFore, 1]]);
      }
    }

    // Left Wristwatch (leather strap + metallic bezel + dark watch face)
    if (side === +1 && style.hasWatch) {
      const wy = wristY + 0.004;
      b.addVerticalLoft(
        [
          { y: wy - 0.008, rx: 0.026, rz: 0.032 },
          { y: wy + 0.008, rx: 0.026, rz: 0.032 },
        ].map((rg) => ({
          y: rg.y,
          eval: (theta) => ({
            x: sx + Math.sin(theta) * rg.rx,
            y: rg.y,
            z: armZ + Math.cos(theta) * rg.rz,
            rgb: watchStrap,
            mat: [0.42, 0.15, 0, 0.94],
            w: [[bFore, 0.55], [bHand, 0.45]],
          }),
        })),
        12,
        { capBottom: false, capTop: false },
      );
      b.addBox(sx + 0.026, wy, armZ + 0.002, 0.008, 0.030, 0.030, 0, 0, 0, watchMetal, [0.20, 0.90, 0, 1.0], [[bFore, 0.55], [bHand, 0.45]]);
      b.addBox(sx + 0.030, wy, armZ + 0.002, 0.003, 0.023, 0.023, 0, 0, 0, watchDial, [0.12, 0.35, 0, 1.0], [[bFore, 0.55], [bHand, 0.45]]);
    }

    // 2. CONTINUOUS WRIST-TO-PALM + PROPORTIONED, PLUMP, ARCHED 5-FINGER HAND!
    const palmRings = [
      [wristY - 0.072, 0.012, 0.033, -side * 0.002, 0.001, 0.90], // metacarpal web
      [wristY - 0.060, 0.016, 0.037, -side * 0.001, 0.002, 1.00], // knuckle ridge
      [wristY - 0.032, 0.019, 0.036, -side * 0.002, 0.003, 0.98], // fleshy palm & thenar
      [wristY - 0.006, 0.021, 0.030,  0.000,        0.000, 0.96], // anatomical wrist joint (no skinny pinch!)
      [wristY + 0.014, 0.023, 0.031,  0.000,        0.000, 0.92], // distal forearm wrist
      [wristY + 0.036, 0.025, 0.033,  0.000,        0.000, 0.84], // deeply seated inside sleeve cuff
    ];

    b.addVerticalLoft(
      palmRings.map(([y, rx, rz, xOff, zOff, ao]) => ({
        y,
        capCenter: () => ({ x: sx + xOff, z: armZ + zOff, rgb: pal.skin, mat: skinMat, w: [[bHand, 1]] }),
        eval: (theta) => {
          const s = Math.sin(theta);
          const c = Math.cos(theta);
          const isPalmFace = s * side < 0;
          const cup = isPalmFace && y < wristY - 0.012 ? side * 0.0035 * (1 - Math.abs(c)) : 0;
          const thenar = y < wristY - 0.010 && y > wristY - 0.052 && c > 0.30 && isPalmFace ? -side * 0.0055 * c : 0;
          const x = sx + xOff + s * rx + cup + thenar;
          const z = armZ + zOff + c * rz;
          let w;
          if (y > wristY + 0.012) w = [[bFore, 0.92], [bHand, 0.08]];
          else if (y > wristY - 0.012) {
            const wt = smooth(wristY - 0.012, wristY + 0.012, y);
            w = [[bHand, 1 - wt * 0.80], [bFore, wt * 0.80]];
          } else if (y < wristY - 0.064) {
            w = [[bHand, 0.72], [bFing, 0.28]];
          } else {
            w = [[bHand, 1]];
          }
          const palmAO = isPalmFace ? 0.92 : 1.0;
          return {
            x,
            y,
            z,
            rgb: isPalmFace ? mixRgb(pal.skin, skinShadow, 0.16) : pal.skin,
            mat: [skinMat[0], skinMat[1], skinMat[2], ao * palmAO],
            w,
          };
        },
      })),
      14,
      { capBottom: true, capTop: true },
    );

    // 4 Proportioned, Rounded, Naturally Arched Fingers (16% shorter, 8-sided plump phalanges, palmar arch!)
    const isGripHand = side === -1 && carriesBriefcase;
    const fingerSpecs = [
      // [zOff, len, baseR, tipR, arcS, knuckleXArch]
      [+0.023, 0.054, 0.0079, 0.0053, 0.85, -0.0015], // Index
      [+0.007, 0.061, 0.0083, 0.0056, 1.00, +0.0020], // Middle (slightly proud dorsal arch)
      [-0.009, 0.055, 0.0078, 0.0052, 1.15, +0.0005], // Ring
      [-0.023, 0.044, 0.0068, 0.0046, 1.30, -0.0025], // Pinky (naturally cupped inward)
    ];

    for (const [fz, fLen, r0, r1, arcS, xArch] of fingerSpecs) {
      const baseY = wristY - 0.066;
      const hook = isGripHand ? 1.50 : 1.05;
      const c1 = 0.007 * arcS * hook;
      const c2 = 0.019 * arcS * hook;
      const c3 = 0.032 * arcS * hook;
      const kx = sx + side * xArch;
      const stations = [
        { p: [kx - side * 0.001, baseY + 0.003, armZ + fz], rx: r0 * 1.06, ry: r0 * 1.02, rgb: pal.skin, mat: [skinMat[0], skinMat[1], 0, 0.86], w: [[bHand, 0.56], [bFing, 0.44]] },
        { p: [kx - side * c1,    baseY - fLen * 0.36, armZ + fz], rx: r0 * 0.96, ry: r0 * 0.94, rgb: pal.skin, mat: [skinMat[0], skinMat[1], 0, 0.98], w: [[bHand, 0.14], [bFing, 0.86]] },
        { p: [kx - side * c2,    baseY - fLen * 0.72, armZ + fz], rx: r0 * 0.84, ry: r0 * 0.82, rgb: pal.skin, mat: [skinMat[0], skinMat[1], 0, 0.96], w: [[bFing, 1]] },
        { p: [kx - side * c3,    baseY - fLen * (isGripHand ? 0.86 : 0.94), armZ + fz], rx: r1, ry: r1 * 0.94, rgb: pal.skin, mat: [skinMat[0], skinMat[1], 0, 0.94], w: [[bFing, 1]] },
      ];
      b.addTube(stations, 8, { capStart: false, capEnd: true, refNormal: [1, 0, 0] });
    }

    // Proportioned Opposable Thumb (fuller thenar pad, natural compact 48mm arc)
    const thumbStations = [
      { p: [sx - side * 0.005, wristY - 0.022, armZ + 0.023], rx: 0.0115, ry: 0.0110, rgb: pal.skin, mat: [skinMat[0], skinMat[1], 0, 0.88], w: [[bHand, 0.65], [bThumb, 0.35]] },
      { p: [sx - side * 0.013, wristY - 0.044, armZ + 0.036], rx: 0.0096, ry: 0.0092, rgb: pal.skin, mat: [skinMat[0], skinMat[1], 0, 0.98], w: [[bHand, 0.15], [bThumb, 0.85]] },
      { p: [sx - side * 0.019, wristY - 0.063, armZ + 0.042], rx: 0.0082, ry: 0.0078, rgb: pal.skin, mat: [skinMat[0], skinMat[1], 0, 0.98], w: [[bThumb, 1]] },
      { p: [sx - side * 0.022, wristY - 0.076, armZ + 0.040], rx: 0.0064, ry: 0.0060, rgb: pal.skin, mat: [skinMat[0], skinMat[1], 0, 0.94], w: [[bThumb, 1]] },
    ];
    b.addTube(thumbStations, 8, { capStart: false, capEnd: true, refNormal: [1, 0, 0] });
  }
}

/**
 * Catmull-Rom smooth coat-hugging backpack & crossbody straps (zero armpit jut-out!),
 * rounded briefcases & packs, and sleek dark-mode smartphone cradled in palm.
 */
function buildAccessories(b, dims, pal, style, hasPhoneProp) {
  const { shScale, shoulderHalfX, wristY, armZ } = dims;
  const bagRgb = pal.bag;
  const bagDark = shadeHex(pal.bagHex, 0.72);
  const bagTrim = shadeHex(pal.bagHex, 0.54);
  const bagMat = [0.42, 0.14, 0.0, 0.98];
  const strapMat = [0.68, 0.08, 1.0, 0.95];
  const brassRgb = [0.68, 0.56, 0.38];
  const brassMat = [0.26, 0.86, 0.0, 1.0];

  if (style.bagType === 'backpack') {
    const packRings = [
      [1.015, 0.126, 0.054, -0.160, 0.82],
      [1.060, 0.142, 0.070, -0.168, 0.96],
      [1.238, 0.138, 0.068, -0.168, 1.00],
      [1.338, 0.116, 0.054, -0.158, 0.96],
      [1.368, 0.078, 0.032, -0.146, 0.88],
    ];
    b.addVerticalLoft(
      packRings.map(([y, rx, rz, zOff, ao]) => ({
        y,
        capCenter: () => ({ x: 0, z: zOff, rgb: bagDark, mat: bagMat, w: [[BONES.CHEST, 1]] }),
        eval: (theta) => {
          const s = Math.sin(theta);
          const c = Math.cos(theta);
          const z = zOff + (c > 0 ? c * rz * 0.52 : c * rz);
          const isLeatherBoot = y < 1.075;
          return {
            x: s * rx,
            y,
            z,
            rgb: isLeatherBoot ? bagTrim : bagRgb,
            mat: [bagMat[0], bagMat[1], isLeatherBoot ? 0 : 1, ao],
            w: y < 1.12 ? [[BONES.SPINE, 0.65], [BONES.CHEST, 0.35]] : [[BONES.CHEST, 1]],
          };
        },
      })),
      16,
      { capBottom: true, capTop: true },
    );

    b.addRoundedPack(0, 1.122, -0.228, 0.212, 0.160, 0.042, 0, 0, 0, bagDark, bagMat, [[BONES.SPINE, 0.45], [BONES.CHEST, 0.55]]);
    b.addBox(0, 1.196, -0.249, 0.172, 0.007, 0.005, 0, 0, 0, brassRgb, brassMat, [[BONES.CHEST, 1]]);
    b.addTube(
      [
        { p: [-0.046, 1.360, -0.144], rx: 0.007, ry: 0.006, rgb: bagTrim, mat: bagMat, w: [[BONES.CHEST, 1]] },
        { p: [-0.030, 1.398, -0.148], rx: 0.007, ry: 0.006, rgb: bagTrim, mat: bagMat, w: [[BONES.CHEST, 1]] },
        { p: [ 0.030, 1.398, -0.148], rx: 0.007, ry: 0.006, rgb: bagTrim, mat: bagMat, w: [[BONES.CHEST, 1]] },
        { p: [ 0.046, 1.360, -0.144], rx: 0.007, ry: 0.006, rgb: bagTrim, mat: bagMat, w: [[BONES.CHEST, 1]] },
      ],
      6,
      { capStart: false, capEnd: false },
    );

    // Smooth Catmull-Rom padded shoulder straps hugging strictly flush to the ribcage into the lower pack gusset
    for (const side of [+1, -1]) {
      const s = side * shScale;
      const ctrl = [
        { p: [s * 0.088, 1.344, -0.130], rx: 0.019, ry: 0.0045, outNorm: [0, 0.2, -1],        rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 1]] },
        { p: [s * 0.108, 1.388, -0.036], rx: 0.020, ry: 0.0045, outNorm: [side * 0.18, 1, -0.1], rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 1]] },
        { p: [s * 0.116, 1.368,  0.066], rx: 0.020, ry: 0.0045, outNorm: [side * 0.22, 0.5, 0.9], rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 1]] },
        { p: [s * 0.122, 1.270,  0.130], rx: 0.019, ry: 0.0045, outNorm: [side * 0.30, 0, 1],    rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 1]] },
        { p: [s * 0.130, 1.168,  0.114], rx: 0.017, ry: 0.0045, outNorm: [side * 0.55, 0, 0.85], rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 0.55], [BONES.SPINE, 0.45]] },
        { p: [s * 0.156, 1.095,  0.036], rx: 0.014, ry: 0.004,  outNorm: [side * 0.95, 0, 0.30], rgb: bagTrim, mat: strapMat, w: [[BONES.SPINE, 0.70], [BONES.CHEST, 0.30]] },
        { p: [s * 0.152, 1.064, -0.056], rx: 0.014, ry: 0.004,  outNorm: [side * 0.90, 0, -0.4], rgb: bagTrim, mat: strapMat, w: [[BONES.SPINE, 0.70], [BONES.CHEST, 0.30]] },
        { p: [s * 0.114, 1.048, -0.134], rx: 0.014, ry: 0.004,  outNorm: [side * 0.40, 0, -1],   rgb: bagTrim, mat: strapMat, w: [[BONES.SPINE, 0.70], [BONES.CHEST, 0.30]] },
      ];
      b.addTube(smoothStations(ctrl, 3, false), 8, { capStart: false, capEnd: false });
      b.addBox(s * 0.126, 1.210, 0.132, 0.030, 0.014, 0.007, 0.04, side * 0.30, 0, brassRgb, brassMat, [[BONES.CHEST, 0.8], [BONES.SPINE, 0.2]]);
    }
  } else if (style.bagType === 'satchel') {
    if (style.satchelMode === 'briefcase') {
      const hx = -shoulderHalfX + 0.002;
      const handleY = wristY - 0.080;
      const bagTopY = handleY - 0.056;
      const bagMidY = bagTopY - 0.130;
      const wHandR = [[BONES.HAND_R, 1]];

      b.addTube(
        [
          { p: [hx - 0.010, bagTopY + 0.002, armZ - 0.068], rx: 0.007, ry: 0.007, rgb: bagTrim, mat: bagMat, w: wHandR },
          { p: [hx - 0.004, handleY - 0.006, armZ - 0.052], rx: 0.008, ry: 0.008, rgb: bagTrim, mat: bagMat, w: wHandR },
          { p: [hx,         handleY,         armZ],         rx: 0.009, ry: 0.009, rgb: bagTrim, mat: bagMat, w: wHandR },
          { p: [hx - 0.004, handleY - 0.006, armZ + 0.052], rx: 0.008, ry: 0.008, rgb: bagTrim, mat: bagMat, w: wHandR },
          { p: [hx - 0.010, bagTopY + 0.002, armZ + 0.068], rx: 0.007, ry: 0.007, rgb: bagTrim, mat: bagMat, w: wHandR },
        ],
        8,
        { capStart: false, capEnd: false, refNormal: [1, 0, 0] },
      );

      for (const dz of [-0.068, 0.068]) {
        b.addBox(hx - 0.010, bagTopY + 0.008, armZ + dz, 0.018, 0.015, 0.012, 0, 0, 0, brassRgb, brassMat, wHandR);
      }

      const bodyX = hx - 0.014;
      b.addRoundedPack(bodyX, bagMidY, armZ, 0.088, 0.260, 0.368, 0, 0, 0, bagRgb, bagMat, wHandR);
      b.addRoundedPack(bodyX - 0.044, bagMidY + 0.040, armZ, 0.014, 0.162, 0.370, 0, 0, 0, bagDark, bagMat, wHandR);
      for (const dz of [-0.102, 0.102]) {
        b.addBox(bodyX - 0.052, bagMidY + 0.025, armZ + dz, 0.007, 0.188, 0.022, 0, 0, 0, bagTrim, bagMat, wHandR);
        b.addBox(bodyX - 0.055, bagMidY - 0.026, armZ + dz, 0.008, 0.020, 0.024, 0, 0, 0, brassRgb, brassMat, wHandR);
      }
    } else {
      // Smooth Catmull-Rom wide coat-conforming crossbody strap anchored cleanly at REAR-right hip (zero arm clip!)
      const strapCtrl = [
        { p: [ 0.104 * shScale, 1.390,  0.016], rx: 0.018, ry: 0.0045, outNorm: [0.2, 1.0, 0.2],   rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 1]] },
        { p: [ 0.082 * shScale, 1.334,  0.128], rx: 0.019, ry: 0.0045, outNorm: [0.22, 0.2, 1.0],  rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 1]] },
        { p: [ 0.004,           1.198,  0.136], rx: 0.019, ry: 0.0045, outNorm: [0.0, 0.0, 1.0],   rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 0.6], [BONES.SPINE, 0.4]] },
        { p: [-0.110 * shScale, 1.055,  0.110], rx: 0.018, ry: 0.0045, outNorm: [-0.55, 0.0, 0.85], rgb: bagTrim, mat: strapMat, w: [[BONES.SPINE, 0.55], [BONES.PELVIS, 0.45]] },
        { p: [-0.194 * shScale, 0.945, -0.025], rx: 0.017, ry: 0.0045, outNorm: [-0.95, 0.0, -0.2], rgb: bagTrim, mat: strapMat, w: [[BONES.PELVIS, 1]] },
        { p: [-0.175 * shScale, 0.940, -0.140], rx: 0.017, ry: 0.0045, outNorm: [-0.70, 0.0, -0.7], rgb: bagTrim, mat: strapMat, w: [[BONES.PELVIS, 1]] },
        { p: [-0.095 * shScale, 1.060, -0.140], rx: 0.018, ry: 0.0045, outNorm: [-0.4, 0.0, -1.0], rgb: bagTrim, mat: strapMat, w: [[BONES.SPINE, 0.55], [BONES.PELVIS, 0.45]] },
        { p: [ 0.008,           1.205, -0.138], rx: 0.019, ry: 0.0045, outNorm: [0.0, 0.0, -1.0],  rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 0.6], [BONES.SPINE, 0.4]] },
        { p: [ 0.094 * shScale, 1.355, -0.112], rx: 0.019, ry: 0.0045, outNorm: [0.22, 0.3, -1.0], rgb: bagTrim, mat: strapMat, w: [[BONES.CHEST, 1]] },
      ];
      b.addTube(smoothStations(strapCtrl, 3, true), 8, { capStart: false, capEnd: false });
      b.addBox(0.044 * shScale, 1.265, 0.137, 0.030, 0.015, 0.006, 0, 0, -0.72, brassRgb, brassMat, [[BONES.CHEST, 0.85], [BONES.SPINE, 0.15]]);

      // Messenger bag tucked cleanly behind swinging right hand on rear-right hip
      const bx = -0.194 * shScale;
      const by = 0.820;
      const bz = -0.112;
      const ryBag = -0.34;
      const wBag = [[BONES.PELVIS, 0.84], [BONES.THIGH_R, 0.16]];
      b.addRoundedPack(bx, by, bz, 0.084, 0.228, 0.290, 0, ryBag, 0.06, bagRgb, bagMat, wBag);
      b.addRoundedPack(bx - 0.038 * Math.cos(ryBag), by + 0.032, bz + 0.038 * Math.sin(ryBag), 0.012, 0.144, 0.292, 0, ryBag, 0.06, bagDark, bagMat, wBag);
      for (const dz of [-0.078, 0.078]) {
        b.addBox(
          bx - 0.044 * Math.cos(ryBag) + dz * Math.sin(ryBag),
          by - 0.020,
          bz + 0.044 * Math.sin(ryBag) + dz * Math.cos(ryBag),
          0.008,
          0.019,
          0.019,
          0,
          ryBag,
          0.06,
          brassRgb,
          brassMat,
          wBag,
        );
      }
    }
  }

  // Sleek slim rounded smartphone nestled cleanly on right palm (+X faces out of palm toward eyes!)
  if (hasPhoneProp) {
    const px = -shoulderHalfX + 0.022;
    const py = wristY - 0.062;
    const pz = armZ + 0.006;
    const wHandR = [[BONES.HAND_R, 1]];
    // Slim anodized dark-graphite rounded chassis (7.5mm thick x 134mm tall x 64mm wide)
    b.addRoundedPack(px, py, pz, 0.0075, 0.134, 0.064, 0, 0, 0.06, [0.10, 0.12, 0.15], [0.22, 0.84, 0, 1.0], wHandR);
    // Subtle dark-mode OLED glass screen facing palm-outward (+X -> reader's face!)
    b.addBox(px + 0.0042, py, pz, 0.0018, 0.122, 0.056, 0, 0, 0.06, [0.36, 0.44, 0.52], [0.12, 0.14, 4.0, 1.0], wHandR);
    // Tiny dark camera bump on dorsal back (-X) so phone reads crisp even from behind
    b.addBox(px - 0.0044, py + 0.044, pz - 0.014, 0.0022, 0.026, 0.022, 0, 0, 0.06, [0.06, 0.07, 0.09], [0.18, 0.70, 0, 1.0], wHandR);
  }
}

export function createHumanSkeleton(buildRatio = 1.0) {
  const d = getBindCoords(buildRatio);
  const bones = [];
  for (let i = 0; i < 24; i += 1) {
    const bone = new T.Bone();
    bone.name = `b${i}`;
    bones.push(bone);
  }

  const attach = (childIdx, parentIdx, x, y, z) => {
    bones[childIdx].position.set(x, y, z);
    if (parentIdx >= 0) bones[parentIdx].add(bones[childIdx]);
  };

  attach(BONES.PELVIS, -1, 0, GAIT_DIMS.HIP_Y, 0);
  attach(BONES.SPINE, BONES.PELVIS, 0, 0.160, 0);
  attach(BONES.CHEST, BONES.SPINE, 0, 0.165, 0);
  attach(BONES.NECK, BONES.CHEST, 0, GAIT_DIMS.NECK_Y - (GAIT_DIMS.HIP_Y + 0.325), 0);

  attach(BONES.THIGH_L, BONES.PELVIS, +d.hipHalfX, 0, 0);
  attach(BONES.SHIN_L, BONES.THIGH_L, 0, -GAIT_DIMS.THIGH_LEN, 0);
  attach(BONES.FOOT_L, BONES.SHIN_L, 0, -GAIT_DIMS.SHIN_LEN, 0);
  attach(BONES.TOE_L, BONES.FOOT_L, 0, -0.066, 0.108);

  attach(BONES.THIGH_R, BONES.PELVIS, -d.hipHalfX, 0, 0);
  attach(BONES.SHIN_R, BONES.THIGH_R, 0, -GAIT_DIMS.THIGH_LEN, 0);
  attach(BONES.FOOT_R, BONES.SHIN_R, 0, -GAIT_DIMS.SHIN_LEN, 0);
  attach(BONES.TOE_R, BONES.FOOT_R, 0, -0.066, 0.108);

  const chestY = GAIT_DIMS.HIP_Y + 0.325;
  attach(BONES.CLAV_L, BONES.CHEST, +0.052 * d.shScale, 1.358 - chestY, d.armZ);
  attach(BONES.UP_ARM_L, BONES.CLAV_L, d.shoulderHalfX - 0.052 * d.shScale, d.shoulderY - 1.358, 0);
  attach(BONES.FORE_L, BONES.UP_ARM_L, 0, -GAIT_DIMS.UPPER_ARM_LEN, 0);
  attach(BONES.HAND_L, BONES.FORE_L, 0, -GAIT_DIMS.FOREARM_LEN, 0);
  attach(BONES.FINGERS_L, BONES.HAND_L, 0, -0.066, 0);
  attach(BONES.THUMB_L, BONES.HAND_L, -0.007, -0.028, 0.022);

  attach(BONES.CLAV_R, BONES.CHEST, -0.052 * d.shScale, 1.358 - chestY, d.armZ);
  attach(BONES.UP_ARM_R, BONES.CLAV_R, -(d.shoulderHalfX - 0.052 * d.shScale), d.shoulderY - 1.358, 0);
  attach(BONES.FORE_R, BONES.UP_ARM_R, 0, -GAIT_DIMS.UPPER_ARM_LEN, 0);
  attach(BONES.HAND_R, BONES.FORE_R, 0, -GAIT_DIMS.FOREARM_LEN, 0);
  attach(BONES.FINGERS_R, BONES.HAND_R, 0, -0.066, 0);
  attach(BONES.THUMB_R, BONES.HAND_R, +0.007, -0.028, 0.022);

  bones[BONES.PELVIS].updateMatrixWorld(true);
  return { bones, skeleton: new T.Skeleton(bones), dims: d };
}

export function applyPoseToSkeleton(bones, pose, dims) {
  const p = pose.pelvis;
  const sp = pose.spine || { yaw: 0, rx: pose.torso.rx * 0.5, rz: pose.torso.rz * 0.5, breath: 0 };

  const bPelvis = bones[BONES.PELVIS];
  bPelvis.position.set(p.x, p.y, p.z);
  bPelvis.rotation.set(0, p.yaw, p.roll || 0, 'YXZ');

  bones[BONES.SPINE].rotation.set(sp.rx, sp.yaw, sp.rz, 'YXZ');

  const chestRx = pose.torso.rx - sp.rx;
  const chestYaw = pose.torso.yaw - p.yaw - sp.yaw;
  const chestRz = pose.torso.rz - sp.rz;
  bones[BONES.CHEST].rotation.set(chestRx, chestYaw, chestRz, 'YXZ');

  bones[BONES.NECK].position.y = GAIT_DIMS.NECK_Y - (GAIT_DIMS.HIP_Y + 0.325) + (sp.breath || 0);
  bones[BONES.NECK].rotation.set(0, 0, 0, 'YXZ');

  const legPairs = [
    [BONES.THIGH_L, BONES.SHIN_L, BONES.FOOT_L, BONES.TOE_L, pose.leftLeg, pose.leftFoot],
    [BONES.THIGH_R, BONES.SHIN_R, BONES.FOOT_R, BONES.TOE_R, pose.rightLeg, pose.rightFoot],
  ];
  for (let s = 0; s < 2; s += 1) {
    const [iThigh, iShin, iFoot, iToe, leg, foot] = legPairs[s];
    bones[iThigh].rotation.set(leg.thighRx, -p.yaw * 0.65 + (leg.thighYaw || 0), -(p.roll || 0), 'ZYX');
    bones[iShin].rotation.set(leg.shinRx - leg.thighRx, 0, 0, 'YXZ');
    bones[iFoot].rotation.set(
      (foot.footPitch || 0) - leg.shinRx,
      (foot.yawOffset || 0) - p.yaw * 0.20,
      0,
      'YXZ',
    );
    bones[iToe].rotation.set(foot.toePitch || 0, 0, 0, 'YXZ');
  }

  const armPairs = [
    [+1, BONES.CLAV_L, BONES.UP_ARM_L, BONES.FORE_L, BONES.HAND_L, BONES.FINGERS_L, BONES.THUMB_L, pose.leftArm],
    [-1, BONES.CLAV_R, BONES.UP_ARM_R, BONES.FORE_R, BONES.HAND_R, BONES.FINGERS_R, BONES.THUMB_R, pose.rightArm],
  ];
  const chestY = GAIT_DIMS.HIP_Y + 0.325;
  for (let s = 0; s < 2; s += 1) {
    const [side, iClav, iUp, iFore, iHand, iFing, iThumb, arm] = armPairs[s];
    const clavLift = arm.clavicleLift || 0;
    const clavProt = arm.clavicleProtract || 0;

    bones[iClav].position.set(side * 0.052 * dims.shScale, 1.358 - chestY + clavLift * 0.65, dims.armZ + clavProt * 0.5);
    bones[iClav].rotation.set(0, -side * clavProt * 2.2, side * clavLift * 2.4, 'YXZ');

    bones[iUp].rotation.set(
      arm.upperRx - pose.torso.rx * 0.85,
      arm.upperYaw || 0,
      arm.abductRz - pose.torso.rz * 0.65,
      'YXZ',
    );

    const elbowRx = arm.forearmRx - arm.upperRx;
    // XYZ applies Y-axis forearm pronation/supination FIRST around the forearm's own shaft, then X elbow flexion!
    bones[iFore].rotation.set(elbowRx, arm.forearmPronation || 0, 0, 'XYZ');
    bones[iHand].rotation.set(arm.wristPitch || 0, arm.wristYaw || 0, 0, 'YXZ');

    const curl = arm.fingerCurl ?? 0.25;
    bones[iFing].rotation.set(0, 0, -side * curl * 0.90, 'YXZ');

    if (arm.thumbPose === 'grip') {
      bones[iThumb].rotation.set(0.46, -side * 0.32, -side * 0.62, 'YXZ');
    } else if (arm.thumbPose === 'phone') {
      bones[iThumb].rotation.set(0.20, -side * 0.16, -side * 0.42, 'YXZ');
    } else if (arm.thumbPose === 'gesture') {
      bones[iThumb].rotation.set(-0.06, 0, side * 0.12, 'YXZ');
    } else {
      bones[iThumb].rotation.set(0.16, -side * 0.08, -side * 0.20, 'YXZ');
    }
  }
}

export function createNearBodyMaterial() {
  const material = new T.MeshStandardNodeMaterial({
    name: 'Commuter anatomical tailored PBR',
    roughness: 0.74,
    metalness: 0.05,
  });

  const vCol = vertexColor().rgb;
  const aMat = attribute('aMat', 'vec4');
  const baseRough = aMat.x;
  const baseMetal = aMat.y;
  const fabricKind = aMat.z;
  const bakedAO = tslClamp(aMat.w, float(0.48), float(1.0));
  const texUV = uv();

  const isTwill = smoothstep(float(0.5), float(1.0), fabricKind).mul(
    float(1.0).sub(smoothstep(float(1.4), float(1.8), fabricKind)),
  );
  const isRib = smoothstep(float(1.5), float(2.0), fabricKind).mul(
    float(1.0).sub(smoothstep(float(2.4), float(2.8), fabricKind)),
  );
  const isScreen = smoothstep(float(3.4), float(3.9), fabricKind);
  const isSkin = float(1.0)
    .sub(smoothstep(float(0.1), float(0.5), fabricKind))
    .mul(smoothstep(float(0.50), float(0.62), baseRough))
    .mul(float(1.0).sub(smoothstep(float(0.62), float(0.72), baseRough)));

  const twillWave = sin(texUV.x.mul(290.0).add(texUV.y.mul(260.0)))
    .mul(sin(texUV.x.mul(290.0).sub(texUV.y.mul(260.0))));
  const ribWave = sin(texUV.x.mul(210.0));

  const weaveMod = float(1.0).add(twillWave.mul(0.022).mul(isTwill)).add(ribWave.mul(0.055).mul(isRib));
  const roughMod = tslClamp(
    baseRough.add(twillWave.mul(0.025).mul(isTwill)).add(ribWave.mul(0.04).mul(isRib)),
    float(0.12),
    float(0.96),
  );

  const litBase = vCol.mul(weaveMod).mul(mix(float(0.56), float(1.0), bakedAO));

  const ndotv = tslClamp(dot(normalView, positionViewDirection), float(0.0), float(1.0));
  const fresnel = pow(max(float(1.0).sub(ndotv), float(0.0001)), float(2.9));
  const rimStrength = mix(float(0.20), float(0.05), isSkin).mul(bakedAO);
  const rimGlow = tslColor('#ffbe78').mul(fresnel.mul(rimStrength));

  const portraitSkinFill = vCol
    .mul(vec3(0.93, 0.82, 0.79))
    .mul(ndotv.mul(0.11).add(0.07))
    .mul(isSkin)
    .mul(bakedAO);

  const fabricFill = litBase.mul(vec3(0.065, 0.068, 0.075)).mul(float(1.0).sub(isSkin)).mul(float(1.0).sub(isScreen));
  // Subtle dark-mode OLED phone display glow (never a blown-out white rectangle!)
  const screenGlow = vec3(0.40, 0.46, 0.54).mul(isScreen);

  material.colorNode = litBase;
  material.roughnessNode = roughMod;
  material.metalnessNode = baseMetal;
  material.emissiveNode = rimGlow.add(portraitSkinFill).add(fabricFill).add(screenGlow);

  return material;
}

export function buildNearCommuterRig(style, material, { castShadow = true, hasPhoneProp = false } = {}) {
  const dims = getBindCoords(style.buildRatio ?? 1.0);
  const carriesBriefcase = style.bagType === 'satchel' && style.satchelMode === 'briefcase';
  const pal = {
    coatHex: style.coatColor,
    trouserHex: style.trouserColor,
    shirtHex: style.shirtColor || '#dcd6cb',
    skinHex: style.skinColor,
    shoeHex: style.shoeColor,
    soleHex: style.soleColor || '#22262c',
    bagHex: style.bagColor,
    scarfHex: style.scarfColor,
    coat: shadeHex(style.coatColor, 1),
    trouser: shadeHex(style.trouserColor, 1),
    shirt: shadeHex(style.shirtColor || '#dcd6cb', 1),
    skin: shadeHex(style.skinColor, 1),
    shoe: shadeHex(style.shoeColor, 1),
    sole: shadeHex(style.soleColor || '#22262c', 1),
    bag: shadeHex(style.bagColor, 1),
    scarf: shadeHex(style.scarfColor, 1),
  };

  const archetype = style.archetype ?? (style.longCoat ? 0 : 1);
  const shoeStyle = style.shoeStyle || (archetype === 2 ? 'sneaker' : archetype === 3 ? 'boot' : 'oxford');

  const builder = new SkinnedBuilder();
  buildTrousers(builder, dims, pal, archetype);
  buildShoes(builder, dims, pal, shoeStyle);
  buildTorsoAndCoat(builder, dims, pal, archetype, style);
  buildArmsAndHands(builder, dims, pal, archetype, style, carriesBriefcase);
  buildAccessories(builder, dims, pal, style, hasPhoneProp);

  const geometry = builder.toGeometry();
  const { bones, skeleton } = createHumanSkeleton(style.buildRatio ?? 1.0);

  const mesh = new T.SkinnedMesh(geometry, material);
  mesh.name = `CommuterNear_${archetype}`;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.add(bones[BONES.PELVIS]);
  mesh.bind(skeleton);

  const triangles = geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3;

  function dispose() {
    geometry.dispose();
    skeleton.dispose();
  }

  return { mesh, bones, skeleton, dims, triangles, dispose };
}
