/**
 * Circuit City — Third-Person Hero Urban Courier Avatar
 *
 * Public runtime contract:
 *   export function createAvatar(world) -> { root, mount, pose(state), dispose() }
 *
 * Contract details:
 *   - Adds initially hidden `root` (`THREE.Group`, `root.visible = false`) to `world.scene`.
 *   - Caller toggles `root.visible` and invokes `pose({ x, z, floor, yaw, speed, distance, dt, time, reduce, slope })`
 *     before `world.tick()` whenever visible.
 *   - `yaw` is the world heading of body local `+Z` (`root.rotation.y = yaw`, initial `Math.PI`).
 *   - `pose()` returns normalized `stepPhase` in `[0, 1)` covering one full two-footfall cycle.
 *   - `mount` (`THREE.Group`) rides animated on the hero's upper-back jacket surface mid-spine
 *     (`~y = 1.205, z = -0.13` at bind pose; local `+X` left, `+Y` up, `-Z` out from back, unit scale `[1, 1, 1]`)
 *     for Claude's custom illuminated compact backpack.
 */

import * as T from 'three/webgpu';
import {
  abs,
  attribute,
  clamp as tslClamp,
  color as tslColor,
  dot,
  exp,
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
import { PI } from '../../render/parts.js';
import { BONES, applyPoseToSkeleton, buildNearCommuterRig } from '../commuters/anatomy.js';
import { GAIT_DIMS } from '../commuters/gait.js';
import { createPortraits } from '../commuters/portraits.js';
import { createAvatarMotion } from './motion.js';
import { PACK_CONTACT } from './pack.js';

// Exact upper-back jacket surface anchor synced with Claude (t9):
// CHEST bone rests at y = GAIT_DIMS.HIP_Y + 0.325 = 1.235 in bind pose -> dy = 1.205 - 1.235 = -0.030.
const CHEST_BIND_Y = GAIT_DIMS.HIP_Y + 0.325;
const MOUNT_BIND_LOCAL = new T.Vector3(0, 1.205 - CHEST_BIND_Y, -0.130);
const BODY_WIDTH_SCALE = 0.99;

const COURIER_COLORS = {
  inkJacket: '#1e3860',     // Rich ink-blue fitted technical jacket torso (legible at dusk)
  inkRib: '#13223b',        // Crisp deep ink-navy stand collar, cuffs & waist rib
  inkTape: '#0d1626',       // Matte waterproof PU aquaguard zip tape & pocket welts
  saffron: '#f2b22e',       // Bright saffron/gold technical shoulders & sleeves
  saffronTrim: '#ce8e1c',   // Subtle shaded under-arm saffron depth
  piping: '#f0cf88',        // Fine technical champagne-gold seam piping edge
  zipMetal: '#7a8494',      // Brushed dark gunmetal coil zipper & throat pull
  trouser: '#212733',       // Tapered dark slate-charcoal trousers
  ivoryShoe: '#f0ebe0',     // Crisp ivory high-tops
  ivorySole: '#dcd5c7',     // Clean warm-ivory high-top cupsole
  skin: '#c98e6a',          // Warm natural adult skin tone
  hair: '#1e1b20',          // Textured short dark hair
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Signed distance (negative inside, positive outside) to Claude's 2D pack
 * footprint polyline in mount-local XY space, plus closest distance to both
 * mirrored 7-station shoulder/rib strap polylines for soft baked contact AO.
 */
function computePackContactAO(bx, by, bz) {
  const mx = bx * BODY_WIDTH_SCALE;
  const my = by - 1.205;
  const mz = bz + 0.130;

  let ao = 1.0;

  // 1. Soft ~16% contact AO under Claude's backpack footprint on the jacket back
  if (mz < 0.085 && my > -0.245 && my < 0.195 && Math.abs(mx) < 0.185) {
    const poly = PACK_CONTACT.footprint;
    let inside = false;
    let minEdgeD = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if ((yi > my) !== (yj > my) && mx < ((xj - xi) * (my - yi)) / ((yj - yi) || 1e-9) + xi) {
        inside = !inside;
      }
      const dx = xj - xi, dy = yj - yi;
      const l2 = dx * dx + dy * dy;
      const t = l2 > 1e-9 ? clamp(((mx - xi) * dx + (my - yi) * dy) / l2, 0, 1) : 0;
      const d = Math.hypot(mx - (xi + t * dx), my - (yi + t * dy));
      if (d < minEdgeD) minEdgeD = d;
    }
    const signedD = inside ? -minEdgeD : minEdgeD;
    const band = 1 - smooth(-0.008, 0.026, signedD);
    const backFade = 1 - smooth(0.068, 0.115, mz);
    ao *= 1 - 0.18 * band * backFade;
  }

  // 2. Soft ~15% contact AO along both mirrored 7-station strap paths (26 mm feather band)
  const stations = PACK_CONTACT.stations;
  let minStrapD = Infinity;
  for (const sx of [1, -1]) {
    for (let k = 0; k < stations.length - 1; k += 1) {
      const a = stations[k].s;
      const b = stations[k + 1].s;
      const ax = a[0] * sx, ay = a[1], az = a[2];
      const px = b[0] * sx - ax, py = b[1] - ay, pz = b[2] - az;
      const l2 = px * px + py * py + pz * pz;
      const t = l2 > 1e-9 ? clamp(((mx - ax) * px + (my - ay) * py + (mz - az) * pz) / l2, 0, 1) : 0;
      const d = Math.hypot(mx - (ax + t * px), my - (ay + t * py), mz - (az + t * pz));
      if (d < minStrapD) minStrapD = d;
    }
  }
  if (minStrapD < 0.048) {
    const strapBand = 1 - smooth(0.018, 0.046, minStrapD);
    ao *= 1 - 0.15 * strapBand;
  }

  return ao;
}

/**
 * Appends a fitted dark technical stand collar + flush throat zipper pull directly
 * into the hero's single SkinnedMesh geometry (0 extra draw calls, 9 mm+ clear of
 * Claude's shoulder straps at |x| >= 0.080 m, 14.8 cm above the sternum strap).
 */
function appendStandCollarAndThroatZip(geometry, bindPartArray) {
  const srcPos = geometry.attributes.position;
  const srcUv = geometry.attributes.uv;
  const srcCol = geometry.attributes.color;
  const srcMat = geometry.attributes.aMat;
  const srcSIdx = geometry.attributes.skinIndex;
  const srcSWgt = geometry.attributes.skinWeight;
  const srcIdx = geometry.index;

  const extraPos = [];
  const extraUv = [];
  const extraCol = [];
  const extraMat = [];
  const extraSIdx = [];
  const extraSWgt = [];
  const extraBind = [];
  const extraIdx = [];

  const baseCount = srcPos.count;
  const addVert = (x, y, z, u, v, rgb, mat4, partFlag, bone = BONES.CHEST) => {
    const idx = baseCount + extraPos.length / 3;
    extraPos.push(x, y, z);
    extraUv.push(u, v);
    extraCol.push(rgb.r, rgb.g, rgb.b);
    extraMat.push(mat4[0], mat4[1], mat4[2], mat4[3]);
    extraSIdx.push(bone, 0, 0, 0);
    extraSWgt.push(1, 0, 0, 0);
    extraBind.push(x, y, z, partFlag);
    return idx;
  };

  const collarOuter = new T.Color(COURIER_COLORS.inkRib);
  const collarInner = new T.Color('#0c1729');
  const zipMetal = new T.Color(COURIER_COLORS.zipMetal);
  const zipDark = new T.Color(COURIER_COLORS.inkTape);

  // 1. Sculpted fitted stand collar (24 segments, smooth rolled 5 mm top lip + inner lining)
  // Max outer radius rx = 0.072 above y = 1.40 -> >= 8-15 mm clear of shoulder straps (|x| >= 0.080)
  // Inner radius 0.059 -> 4-6 mm clean clearance around portrait neck
  const segs = 24;
  const collarProfile = [
    // [baseY, frontDip, rx, rz, zOff, col, rough, ao]
    [1.382, 0.008, 0.081, 0.076, -0.001, collarOuter, 0.78, 0.86], // tucked smoothly into neckline slope
    [1.404, 0.010, 0.072, 0.071, -0.002, collarOuter, 0.76, 0.96], // fitted stand wall lower
    [1.428, 0.012, 0.071, 0.070, -0.002, collarOuter, 0.74, 1.00], // fitted stand wall upper
    [1.445, 0.013, 0.069, 0.068, -0.002, collarOuter, 0.73, 0.99], // outer top bevel
    [1.449, 0.013, 0.064, 0.063, -0.002, collarOuter, 0.74, 0.94], // rolled top crest
    [1.444, 0.012, 0.060, 0.059, -0.002, collarInner, 0.84, 0.76], // inner lip
    [1.404, 0.008, 0.059, 0.058, -0.002, collarInner, 0.86, 0.62], // inner collar lining
  ];

  const ringStarts = [];
  for (let r = 0; r < collarProfile.length; r += 1) {
    const [baseY, dip, rx, rz, zOff, col, rough, ao] = collarProfile[r];
    ringStarts.push(baseCount + extraPos.length / 3);
    for (let k = 0; k <= segs; k += 1) {
      const u = k / segs;
      const th = u * PI * 2;
      const s = Math.sin(th);
      const c = Math.cos(th);
      // Slight gentle anatomical front throat dip (+Z) so chin & jaw frame cleanly
      const frontAmt = Math.max(0, c);
      const y = baseY - dip * frontAmt * frontAmt;
      // Subtle center-front zipper seam notch at top front (s ~ 0, c > 0.95)
      const throatNotch = frontAmt > 0.94 && r >= 2 && r <= 5 ? smooth(0.94, 1.0, frontAmt) * 0.0028 : 0;
      const x = s * rx;
      const z = zOff + c * (rz - throatNotch);
      addVert(x, y, z, u * 3.0, r / (collarProfile.length - 1), col, [rough, 0.04, 1.0, ao], 3.0);
    }
  }

  for (let r = 0; r < collarProfile.length - 1; r += 1) {
    const a0 = ringStarts[r];
    const b0 = ringStarts[r + 1];
    for (let k = 0; k < segs; k += 1) {
      const i0 = a0 + k;
      const i1 = a0 + k + 1;
      const j0 = b0 + k;
      const j1 = b0 + k + 1;
      extraIdx.push(i0, i1, j1, i0, j1, j0);
    }
  }

  // 2. Tiny flush brushed-gunmetal zipper slider & pull tab tucked at collar throat
  // Located at y = 1.416..1.430, z = +0.068..+0.073 -> 14.8 cm above sternum strap, zero protrusion
  const addBox = (cx, cy, cz, sx, sy, sz, col, mat4) => {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const faces = [
      [[+hx, -hy, +hz], [+hx, +hy, +hz], [-hx, +hy, +hz], [-hx, -hy, +hz]], // +Z
      [[-hx, -hy, -hz], [-hx, +hy, -hz], [+hx, +hy, -hz], [+hx, -hy, -hz]], // -Z
      [[+hx, -hy, -hz], [+hx, +hy, -hz], [+hx, +hy, +hz], [+hx, -hy, +hz]], // +X
      [[-hx, -hy, +hz], [-hx, +hy, +hz], [-hx, +hy, -hz], [-hx, -hy, -hz]], // -X
      [[-hx, +hy, +hz], [+hx, +hy, +hz], [+hx, +hy, -hz], [-hx, +hy, -hz]], // +Y
      [[-hx, -hy, -hz], [+hx, -hy, -hz], [+hx, -hy, +hz], [-hx, -hy, +hz]], // -Y
    ];
    for (const f of faces) {
      const v0 = addVert(cx + f[0][0], cy + f[0][1], cz + f[0][2], 0, 0, col, mat4, 0.0);
      const v1 = addVert(cx + f[1][0], cy + f[1][1], cz + f[1][2], 1, 0, col, mat4, 0.0);
      const v2 = addVert(cx + f[2][0], cy + f[2][1], cz + f[2][2], 1, 1, col, mat4, 0.0);
      const v3 = addVert(cx + f[3][0], cy + f[3][1], cz + f[3][2], 0, 1, col, mat4, 0.0);
      extraIdx.push(v0, v1, v2, v0, v2, v3);
    }
  };
  // Zipper garage hood at top of stand collar front seam
  addBox(0, 1.430, 0.0695, 0.011, 0.008, 0.005, zipDark, [0.44, 0.06, 0.0, 0.94]);
  // Compact brushed gunmetal slider body & flush pull tab resting cleanly on front collar zip
  addBox(0, 1.421, 0.0722, 0.0070, 0.0092, 0.0044, zipMetal, [0.28, 0.80, 0.0, 0.99]);
  addBox(0, 1.409, 0.0742, 0.0048, 0.0145, 0.0026, zipMetal, [0.24, 0.86, 0.0, 1.00]);

  // Concatenate original + extra vertex buffers into one single SkinnedMesh BufferGeometry
  const totalVerts = baseCount + extraPos.length / 3;
  const concatFloat = (srcAttr, extraArr, itemSize) => {
    const out = new Float32Array(totalVerts * itemSize);
    out.set(srcAttr.array, 0);
    out.set(extraArr, baseCount * itemSize);
    return new T.BufferAttribute(out, itemSize);
  };
  const concatU16 = (srcAttr, extraArr, itemSize) => {
    const out = new Uint16Array(totalVerts * itemSize);
    out.set(srcAttr.array, 0);
    out.set(extraArr, baseCount * itemSize);
    return new T.BufferAttribute(out, itemSize);
  };

  geometry.setAttribute('position', concatFloat(srcPos, extraPos, 3));
  geometry.setAttribute('uv', concatFloat(srcUv, extraUv, 2));
  geometry.setAttribute('color', concatFloat(srcCol, extraCol, 3));
  geometry.setAttribute('aMat', concatFloat(srcMat, extraMat, 4));
  geometry.setAttribute('skinIndex', concatU16(srcSIdx, extraSIdx, 4));
  geometry.setAttribute('skinWeight', concatFloat(srcSWgt, extraSWgt, 4));

  const bindOut = new Float32Array(totalVerts * 4);
  bindOut.set(bindPartArray, 0);
  bindOut.set(extraBind, baseCount * 4);
  geometry.setAttribute('aBindPos', new T.BufferAttribute(bindOut, 4));

  const oldIdx = srcIdx.array;
  const newIdx = new Uint32Array(oldIdx.length + extraIdx.length);
  newIdx.set(oldIdx, 0);
  newIdx.set(extraIdx, oldIdx.length);
  geometry.setIndex(new T.BufferAttribute(newIdx, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

/**
 * Customizes the hero's private SkinnedMesh geometry into the signature Circuit City
 * urban courier silhouette without modifying shared anatomy.js:
 *   1) Strips anatomy.js's rigid straight metallic front zipper & chunky hip pocket boxes
 *      so the fitted ink-blue technical shell bends smoothly during 14 deg sprint leans.
 *   2) Tags exact bind-pose coordinates + garment part mask in `aBindPos` (vec4) for
 *      zero-extra-draw, zero-texture crisp TSL seams, raglan piping, waterproof zip & pockets.
 *   3) Bakes Claude's `PACK_CONTACT` (~15% soft contact AO under pack footprint & 7 strap
 *      stations) into vertex AO so the backpack and black straps feel physically seated.
 *   4) Merges a fitted dark technical stand collar + flush throat zipper pull directly into
 *      `Avatar_Body` (still 1 single draw call, >= 8 mm clear of shoulder straps).
 *   5) Sculpted ivory padded high-top collar above the cupsole + tapered lower trouser cuff.
 */
function styleCourierGeometry(geometry) {
  const pos = geometry.attributes.position;
  const col = geometry.attributes.color;
  const mat = geometry.attributes.aMat;
  const sIdx = geometry.attributes.skinIndex;
  const sWgt = geometry.attributes.skinWeight;
  if (!pos || !col || !mat || !sIdx || !sWgt) return;

  const ink = new T.Color(COURIER_COLORS.inkJacket);
  const inkRib = new T.Color(COURIER_COLORS.inkRib);
  const saffron = new T.Color(COURIER_COLORS.saffron);
  const saffronShade = new T.Color(COURIER_COLORS.saffronTrim);
  const ivory = new T.Color(COURIER_COLORS.ivoryShoe);
  const tmpCol = new T.Color();

  // 1. Strip rigid metallic front zipper bar + chunky floating hip pocket boxes
  if (geometry.index) {
    const idx = geometry.index.array;
    const stripVert = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const rough = mat.getX(i);
      const metal = mat.getY(i);
      const b0 = sIdx.getX(i);
      const isArm = b0 === BONES.UP_ARM_L || b0 === BONES.UP_ARM_R || b0 === BONES.FORE_L || b0 === BONES.FORE_R;
      const isZip = metal > 0.70 && y > 0.84 && y < 1.44 && Math.abs(x) < 0.030 && z > 0.115;
      const isPocketBox =
        !isArm &&
        rough > 0.83 &&
        rough < 0.85 &&
        metal > 0.03 &&
        metal < 0.05 &&
        y > 0.94 &&
        y < 1.02 &&
        Math.abs(x) > 0.06 &&
        z > 0.08;
      if (isZip || isPocketBox) stripVert[i] = 1;
    }
    const kept = [];
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      if (stripVert[a] || stripVert[b] || stripVert[c]) continue;
      kept.push(a, b, c);
    }
    geometry.setIndex(kept);
  }

  const bindPart = new Float32Array(pos.count * 4);

  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const rough = mat.getX(i);
    const metal = mat.getY(i);
    const fabricKind = mat.getZ(i);
    let ao = mat.getW(i);
    const cr = col.getX(i);
    const cb = col.getZ(i);

    const b0 = sIdx.getX(i), b1 = sIdx.getY(i);
    const w0 = sWgt.getX(i), w1 = sWgt.getY(i);
    const armWeight =
      (b0 === BONES.UP_ARM_L || b0 === BONES.FORE_L || b0 === BONES.UP_ARM_R || b0 === BONES.FORE_R ? w0 : 0) +
      (b1 === BONES.UP_ARM_L || b1 === BONES.FORE_L || b1 === BONES.UP_ARM_R || b1 === BONES.FORE_R ? w1 : 0);
    const clavWeight =
      (b0 === BONES.CLAV_L || b0 === BONES.CLAV_R ? w0 : 0) +
      (b1 === BONES.CLAV_L || b1 === BONES.CLAV_R ? w1 : 0);

    let partFlag = 0.0;

    // 2. Recess hidden inner-shirt vertices strictly via roughness (0.78) so sprint lean never pokes through chest
    const isInnerShirt = rough > 0.74 && rough < 0.81 && fabricKind > 0.5 && y > 0.86 && y < 1.39 && Math.abs(x) < 0.19;
    if (isInnerShirt && z > 0.01) {
      x *= 0.84;
      z *= 0.74;
    }

    // 3. Replace inner-collarbone skin bleed with crisp ink-navy technical stand-collar interior
    const isInnerSkin = rough > 0.54 && rough < 0.62 && fabricKind < 0.2 && y >= 1.34 && y <= 1.445 && Math.abs(x) < 0.14 && z > 0.01;
    if (isInnerSkin) {
      col.setXYZ(i, inkRib.r, inkRib.g, inkRib.b);
    }

    // 4. Identify jacket sleeves & torso outer shell, paint accurate vertex colors + bake PACK_CONTACT AO
    const isFabric = fabricKind > 0.5 && metal < 0.2;
    const isRib = fabricKind > 1.5;
    if (isFabric && !isInnerShirt && y > 0.81 && y < 1.435) {
      if (armWeight > 0.08) {
        partFlag = 2.0; // Jacket sleeve & wrist cuff
        if (y < 0.850) {
          col.setXYZ(i, inkRib.r, inkRib.g, inkRib.b);
        } else {
          const underArm = y > 1.18 && Math.abs(x) < 0.145 ? 0.22 : 0;
          tmpCol.copy(saffron).lerp(saffronShade, underArm);
          col.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
        }
      } else {
        // Distinguish outer bomber jacket shell from inner dark-charcoal pelvis trousers cleanly via ink-blue hue ratio
        const isJacketTorso = y > 1.055 || (y >= 0.883 && cb > cr * 3.0);
        if (isJacketTorso) {
          partFlag = 1.0; // Jacket torso & raglan shoulder yoke
          // Taper fitted bomber waist rib gently inward at hem (y <= 0.892) so it hugs hips cleanly
          if (y < 0.896) {
            const hemT = 1 - smooth(0.885, 0.896, y);
            x *= 1 - 0.036 * hemT;
            z = 0.004 + (z - 0.004) * (1 - 0.036 * hemT);
          }

          const absX = Math.abs(x);
          const raglanY = 1.386 - smooth(0.066, 0.168, absX) * 0.126;
          if (!isRib && rough > 0.81 && y >= raglanY && absX > 0.070) {
            const seamBlend = smooth(raglanY - 0.004, raglanY + 0.008, y);
            tmpCol.copy(ink).lerp(saffron, clamp(Math.max(seamBlend, clavWeight * 3), 0, 1));
            col.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
          } else if (y < 0.925) {
            col.setXYZ(i, inkRib.r, inkRib.g, inkRib.b);
          }

          // Bake Claude's PACK_CONTACT ~15% soft contact AO under pack footprint & 7 strap stations
          ao *= computePackContactAO(x, y, z);
          if (y < 0.898 && absX < 0.19) ao = Math.min(ao, 0.64);
          // Subtle soft collar-shadow AO right beneath the fitted stand collar join
          if (y > 1.375 && absX < 0.095) ao *= 0.88;
          mat.setW(i, clamp(ao, 0.48, 1.0));
        }
      }
    }

    // 5. Crisp tapered trouser lower calves & padded ivory high-top collar (y = 0.082..0.155)
    const isLegBone = b0 === BONES.SHIN_L || b0 === BONES.SHIN_R || b0 === BONES.FOOT_L || b0 === BONES.FOOT_R;
    if (isLegBone && y >= 0.082 && y <= 0.28) {
      const legCenter = x >= 0 ? GAIT_DIMS.HIP_HALF_X : -GAIT_DIMS.HIP_HALF_X;
      if (y <= 0.128 && (fabricKind > 0.5 || rough > 0.70)) {
        col.setXYZ(i, ivory.r, ivory.g, ivory.b);
        mat.setXYZ(i, 0.54, 0.04, 1.0);
        const pad = 1.05;
        x = legCenter + (x - legCenter) * pad;
        z *= pad;
      } else if (y > 0.128 && fabricKind > 0.5) {
        const taper = 1 - smooth(0.28, 0.132, y) * 0.10;
        x = legCenter + (x - legCenter) * taper;
        z *= taper;
      }
    }

    pos.setXYZ(i, x, y, z);
    bindPart[i * 4 + 0] = x;
    bindPart[i * 4 + 1] = y;
    bindPart[i * 4 + 2] = z;
    bindPart[i * 4 + 3] = partFlag;
  }

  col.needsUpdate = true;
  mat.needsUpdate = true;
  pos.needsUpdate = true;

  // 6. Merge fitted dark technical stand collar + flush throat zipper pull into the same SkinnedMesh
  appendStandCollarAndThroatZip(geometry, bindPart);
}

/**
 * Private hero courier PBR material extending the anatomical near-body shader with
 * zero-texture procedural bind-space tailoring:
 *   - Razor-sharp raglan shoulder color-block + recessed champagne-gold seam piping
 *   - Flush center-front waterproof PU aquaguard tape, brushed coil zipper teeth & twin topstitch
 *   - Left-chest Napoleon technical zip pocket (below sternum strap, inboard of shoulder strap)
 *   - Lower slanted hand-warmer taped welt pockets (below side-rib strap)
 *   - Horizontal chest/back yoke seams, vertical princess seams, crisp ribbed waist & wrist cuffs
 *   - Subtle soft contact shadow directly under Claude's horizontal sternum strap
 */
function createCourierBodyMaterial() {
  const material = new T.MeshStandardNodeMaterial({
    name: 'Courier hero technical jacket PBR',
    roughness: 0.74,
    metalness: 0.05,
  });

  const vCol = vertexColor().rgb;
  const aMat = attribute('aMat', 'vec4');
  const bindAttr = attribute('aBindPos', 'vec4');

  const bx = bindAttr.x;
  const by = bindAttr.y;
  const bz = bindAttr.z;
  const part = bindAttr.w;
  const ax = abs(bx);

  const baseRough = aMat.x;
  const baseMetal = aMat.y;
  const fabricKind = aMat.z;
  const bakedAO = tslClamp(aMat.w, float(0.46), float(1.0));
  const texUV = uv();

  // Garment sub-mesh masks (clean disconnected sub-meshes -> sharp region isolation)
  const isTorso = smoothstep(float(0.5), float(0.9), part).mul(float(1.0).sub(smoothstep(float(1.1), float(1.5), part)));
  const isSleeve = smoothstep(float(1.5), float(1.9), part).mul(float(1.0).sub(smoothstep(float(2.1), float(2.5), part)));
  const isCollar = smoothstep(float(2.5), float(2.9), part);

  const inkCol = tslColor(COURIER_COLORS.inkJacket);
  const inkRibCol = tslColor(COURIER_COLORS.inkRib);
  const tapeCol = tslColor(COURIER_COLORS.inkTape);
  const saffronCol = tslColor(COURIER_COLORS.saffron);
  const saffronShadeCol = tslColor(COURIER_COLORS.saffronTrim);
  const pipingCol = tslColor(COURIER_COLORS.piping);
  const zipMetalCol = tslColor(COURIER_COLORS.zipMetal);
  const stitchLight = tslColor('#3b557d');

  // === 1. TORSO SHELL: crisp raglan yoke + piping, waist rib, front zip, pockets & seams ===
  const raglanY = float(1.386).sub(smoothstep(float(0.066), float(0.168), ax).mul(0.126));
  const inSaffronYoke = smoothstep(raglanY.sub(0.0022), raglanY.add(0.0022), by).mul(
    smoothstep(float(0.068), float(0.074), ax),
  );
  const inWaistRib = float(1.0).sub(smoothstep(float(0.922), float(0.927), by));

  // Crisp technical torso base color (eliminates blurry vertex interpolation along raglan & waist!)
  let torsoRgb = mix(inkCol, saffronCol, inSaffronYoke);
  torsoRgb = mix(torsoRgb, inkRibCol, inWaistRib);

  // Subtle fine vertical knit ribbing on waist band + crisp waist join stitch
  const waistRibWave = sin(bx.mul(220.0).add(bz.mul(180.0))).mul(0.055).mul(inWaistRib);
  const waistJoinSeam = exp(pow(by.sub(0.925).div(0.0022), float(2.0)).negate());

  // Raglan piping: fine dark recessed seam groove + crisp champagne-gold micro-piping rim
  const dRaglan = abs(by.sub(raglanY));
  const raglanActive = smoothstep(float(0.068), float(0.076), ax).mul(float(1.0).sub(inWaistRib));
  const raglanGroove = exp(pow(dRaglan.div(0.0026), float(2.0)).negate()).mul(raglanActive);
  const raglanPipe = exp(pow(by.sub(raglanY.add(0.0024)).div(0.0014), float(2.0)).negate()).mul(raglanActive);

  // Front & back panel masks
  const frontMask = smoothstep(float(0.030), float(0.075), bz);
  const backMask = smoothstep(float(-0.030), float(-0.075), bz);

  // Center-front waterproof PU aquaguard storm placket, metallic coil teeth & twin topstitch
  const inZipY = smoothstep(float(0.888), float(0.896), by).mul(float(1.0).sub(smoothstep(float(1.422), float(1.430), by)));
  const zipMask = inZipY.mul(frontMask);
  const zipTape = float(1.0).sub(smoothstep(float(0.0072), float(0.0092), ax)).mul(zipMask);
  const zipCoil = float(1.0).sub(smoothstep(float(0.0014), float(0.0025), ax)).mul(zipMask);
  const zipTeeth = sin(by.mul(1380.0)).mul(0.20).add(0.85);
  const zipStitch = exp(pow(ax.sub(0.0112).div(0.0012), float(2.0)).negate()).mul(zipMask);

  // Horizontal chest yoke seam (y = 1.304, cleanly above sternum strap y = 1.279) & back yoke (y = 1.324)
  const chestYokeBand = exp(pow(by.sub(1.304).div(0.0019), float(2.0)).negate())
    .mul(smoothstep(float(0.011), float(0.016), ax))
    .mul(float(1.0).sub(inSaffronYoke))
    .mul(frontMask);
  const chestYokeLip = exp(pow(by.sub(1.3015).div(0.0014), float(2.0)).negate())
    .mul(smoothstep(float(0.011), float(0.016), ax))
    .mul(float(1.0).sub(inSaffronYoke))
    .mul(frontMask);
  const backYokeBand = exp(pow(by.sub(1.324).div(0.0020), float(2.0)).negate())
    .mul(float(1.0).sub(inSaffronYoke))
    .mul(backMask);
  const backSpineSeam = exp(pow(ax.div(0.0022), float(2.0)).negate()).mul(backMask).mul(float(1.0).sub(inWaistRib));

  // Left-chest Napoleon waterproof zip pocket (wearer's left +x, strictly below sternum strap & inboard of shoulder strap)
  const chestPktY = smoothstep(float(1.168), float(1.174), by).mul(float(1.0).sub(smoothstep(float(1.236), float(1.242), by)));
  const chestPktLineX = float(0.053).add(by.sub(1.204).mul(0.11));
  const dChestPkt = abs(bx.sub(chestPktLineX));
  const chestPktTape = float(1.0).sub(smoothstep(float(0.0036), float(0.0052), dChestPkt)).mul(chestPktY).mul(frontMask);
  const chestPktZip = float(1.0).sub(smoothstep(float(0.0009), float(0.0017), dChestPkt)).mul(chestPktY).mul(frontMask);
  const chestPktGarage = float(1.0)
    .sub(smoothstep(float(0.0042), float(0.0056), dChestPkt))
    .mul(smoothstep(float(1.234), float(1.237), by))
    .mul(float(1.0).sub(smoothstep(float(1.242), float(1.245), by)))
    .mul(frontMask);

  // Lower slanted hand-warmer taped welt pockets (both sides, ergonomic ~61 deg entry, well below side-rib strap)
  const hipPktX = smoothstep(float(0.074), float(0.079), ax).mul(float(1.0).sub(smoothstep(float(0.119), float(0.125), ax)));
  const hipPktLineY = float(1.044).sub(ax.sub(0.076).mul(1.78));
  const dHipPkt = abs(by.sub(hipPktLineY));
  const hipPktTape = float(1.0).sub(smoothstep(float(0.0046), float(0.0068), dHipPkt)).mul(hipPktX).mul(frontMask);
  const hipPktCrease = float(1.0).sub(smoothstep(float(0.0011), float(0.0022), dHipPkt)).mul(hipPktX).mul(frontMask);
  const hipPktLip = exp(pow(by.sub(hipPktLineY.sub(0.0064)).div(0.0018), float(2.0)).negate()).mul(hipPktX).mul(frontMask);

  // Subtle vertical tailored front princess seams & side-flank seams
  const princessX = float(0.088).add(smoothstep(float(1.26), float(0.92), by).mul(0.010));
  const princessSeam = exp(pow(ax.sub(princessX).div(0.0018), float(2.0)).negate())
    .mul(smoothstep(float(0.928), float(0.940), by))
    .mul(float(1.0).sub(smoothstep(float(1.285), float(1.302), by)))
    .mul(frontMask);
  const flankSeam = exp(pow(bz.sub(0.002).div(0.0032), float(2.0)).negate())
    .mul(smoothstep(float(0.926), float(0.940), by))
    .mul(float(1.0).sub(inSaffronYoke));

  // Subtle soft contact shadow on jacket front directly beneath Claude's horizontal sternum strap (y = 1.270)
  const sternumAO = float(1.0).sub(
    exp(pow(by.sub(1.270).div(0.018), float(2.0)).negate())
      .mul(float(1.0).sub(smoothstep(float(0.095), float(0.125), ax)))
      .mul(frontMask)
      .mul(0.16),
  );

  // Combine torso surface shading & technical trims
  const seamDark = max(
    max(raglanGroove.mul(0.55), waistJoinSeam.mul(0.45)),
    max(max(chestYokeBand.mul(0.36), backYokeBand.mul(0.34)), max(backSpineSeam.mul(0.28), max(princessSeam.mul(0.24), flankSeam.mul(0.26)))),
  );
  torsoRgb = torsoRgb.mul(float(1.0).sub(seamDark));
  torsoRgb = mix(torsoRgb, pipingCol, raglanPipe.mul(0.82));
  torsoRgb = mix(torsoRgb, stitchLight, max(chestYokeLip.mul(0.30), max(hipPktLip.mul(0.32), zipStitch.mul(0.28))));
  torsoRgb = mix(torsoRgb, tapeCol, max(zipTape, max(chestPktTape, max(chestPktGarage, hipPktTape))));
  torsoRgb = mix(torsoRgb, zipMetalCol.mul(zipTeeth), max(zipCoil, chestPktZip.mul(0.85)));
  torsoRgb = torsoRgb.mul(float(1.0).sub(hipPktCrease.mul(0.48)));
  torsoRgb = torsoRgb.mul(float(1.0).add(waistRibWave));

  // === 2. SLEEVES: razor-sharp saffron body + dark ink-navy ribbed wrist cuffs ===
  const inWristCuff = float(1.0).sub(smoothstep(float(0.848), float(0.853), by));
  const cuffJoin = exp(pow(by.sub(0.851).div(0.0020), float(2.0)).negate());
  const cuffRibWave = sin(bx.mul(250.0).add(bz.mul(250.0))).mul(0.055).mul(inWristCuff);
  const underArmShade = smoothstep(float(1.16), float(1.26), by).mul(float(1.0).sub(smoothstep(float(0.140), float(0.178), ax))).mul(0.22);
  const sleeveOuterSeam = exp(pow(bz.sub(0.004).div(0.0025), float(2.0)).negate()).mul(smoothstep(float(0.856), float(0.870), by)).mul(0.18);

  let sleeveRgb = mix(saffronCol, saffronShadeCol, underArmShade);
  sleeveRgb = mix(sleeveRgb, inkRibCol, inWristCuff);
  sleeveRgb = sleeveRgb.mul(float(1.0).sub(max(cuffJoin.mul(0.42), sleeveOuterSeam)));
  sleeveRgb = sleeveRgb.mul(float(1.0).add(cuffRibWave));

  // === 3. STAND COLLAR: deep ink-navy fitted shell + topstitch + base champagne piping ===
  const collarTopStitch = exp(pow(by.sub(1.434).div(0.0014), float(2.0)).negate()).mul(0.22);
  const collarBasePipe = exp(pow(by.sub(1.388).div(0.0014), float(2.0)).negate()).mul(float(1.0).sub(frontMask.mul(smoothstep(float(0.012), float(0.004), ax))));
  const collarFrontZip = float(1.0)
    .sub(smoothstep(float(0.0016), float(0.0032), ax))
    .mul(smoothstep(float(0.055), float(0.066), bz));
  let collarRgb = mix(vCol, stitchLight, collarTopStitch);
  collarRgb = mix(collarRgb, pipingCol, collarBasePipe.mul(0.55));
  collarRgb = mix(collarRgb, tapeCol, collarFrontZip);

  // Merge procedural jacket layers onto base vertex color (non-jacket parts pass through untouched!)
  const finalBaseCol = mix(mix(mix(vCol, torsoRgb, isTorso), sleeveRgb, isSleeve), collarRgb, isCollar);

  // Surface roughness & metalness contrast for PU waterproof tape & gunmetal coil zippers
  const tapeTotal = max(zipTape, max(chestPktTape, max(chestPktGarage, hipPktTape))).mul(isTorso);
  const coilTotal = max(zipCoil, chestPktZip).mul(isTorso);
  const effRough = mix(mix(baseRough, float(0.42), tapeTotal), float(0.32), coilTotal);
  const effMetal = mix(mix(baseMetal, float(0.08), tapeTotal), float(0.58), coilTotal);

  // Standard anatomical fabric twill / rib weave & lighting (matches anatomy.js aesthetic cleanly)
  const isTwill = smoothstep(float(0.5), float(1.0), fabricKind).mul(
    float(1.0).sub(smoothstep(float(1.4), float(1.8), fabricKind)),
  );
  const isRib = smoothstep(float(1.5), float(2.0), fabricKind).mul(
    float(1.0).sub(smoothstep(float(2.4), float(2.8), fabricKind)),
  );
  const isSkin = float(1.0)
    .sub(smoothstep(float(0.1), float(0.5), fabricKind))
    .mul(smoothstep(float(0.50), float(0.62), baseRough))
    .mul(float(1.0).sub(smoothstep(float(0.62), float(0.72), baseRough)));

  const twillWave = sin(texUV.x.mul(290.0).add(texUV.y.mul(260.0))).mul(
    sin(texUV.x.mul(290.0).sub(texUV.y.mul(260.0))),
  );
  const ribWave = sin(texUV.x.mul(210.0));
  const weaveMod = float(1.0).add(twillWave.mul(0.020).mul(isTwill)).add(ribWave.mul(0.045).mul(isRib));
  const roughMod = tslClamp(
    effRough.add(twillWave.mul(0.022).mul(isTwill)).add(ribWave.mul(0.035).mul(isRib)),
    float(0.14),
    float(0.95),
  );

  const effAO = bakedAO.mul(mix(float(1.0), sternumAO, isTorso));
  const litBase = finalBaseCol.mul(weaveMod).mul(mix(float(0.56), float(1.0), effAO));

  const ndotv = tslClamp(dot(normalView, positionViewDirection), float(0.0), float(1.0));
  const fresnel = pow(max(float(1.0).sub(ndotv), float(0.0001)), float(2.9));
  const rimStrength = mix(float(0.20), float(0.05), isSkin).mul(effAO);
  const rimGlow = tslColor('#ffbe78').mul(fresnel.mul(rimStrength));

  const portraitSkinFill = finalBaseCol
    .mul(vec3(0.93, 0.82, 0.79))
    .mul(ndotv.mul(0.11).add(0.07))
    .mul(isSkin)
    .mul(effAO);

  // Subtle dusk street readability fill so ink-blue, piping & saffron read crisply in third-person follow view
  const fabricFill = litBase.mul(vec3(0.225, 0.208, 0.205)).mul(float(1.0).sub(isSkin));

  material.colorNode = litBase;
  material.roughnessNode = roughMod;
  material.metalnessNode = effMetal;
  material.emissiveNode = rimGlow.add(portraitSkinFill).add(fabricFill);

  return material;
}

/**
 * Creates a soft elliptical ground contact shadow disc beneath the courier's shoes.
 */
function createAvatarShadow(parent, disposables) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - 31.5) / 31.5;
      const dy = (y - 31.5) / 31.5;
      const r = Math.hypot(dx, dy);
      const a = (1 - smooth(0.10, 1.0, r)) ** 1.4;
      const idx = (y * size + x) * 4;
      data[idx + 0] = 6;
      data[idx + 1] = 10;
      data[idx + 2] = 18;
      data[idx + 3] = Math.round(182 * a);
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;

  const geo = new T.PlaneGeometry(0.68, 0.78);
  geo.rotateX(-PI * 0.5);
  const mat = new T.MeshBasicMaterial({
    name: 'Avatar contact shadow',
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  });

  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Avatar_Shadow';
  mesh.position.set(0, 0.014, 0.02);
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  parent.add(mesh);
  disposables.push(tex, geo, mat);
  return mesh;
}

/**
 * Creates the switchable third-person urban courier hero avatar.
 *
 * @param {object} world Circuit City world ({ scene, quality })
 * @returns {{ root: T.Group, mount: T.Group, pose: (state: object) => number, dispose: () => void }}
 */
export function createAvatar(world) {
  if (!world || !world.scene) {
    throw new Error('createAvatar(world) requires world.scene');
  }

  const quality = world.quality || 'high';
  const root = new T.Group();
  root.name = 'Hero_Avatar';
  root.visible = false; // Initially hidden; caller toggles root.visible in third-person mode
  root.rotation.y = PI; // Initial heading PI along local +Z
  world.scene.add(root);

  const disposables = [];

  // Hero urban courier style: fitted ink-blue technical jacket w/ saffron-gold shoulders & sleeves,
  // tapered dark trousers, ivory high-tops, wristwatch, no bag template, textured short dark hair.
  const style = {
    coatColor: COURIER_COLORS.inkJacket,
    shirtColor: COURIER_COLORS.inkRib,
    trouserColor: COURIER_COLORS.trouser,
    shoeColor: COURIER_COLORS.ivoryShoe,
    soleColor: COURIER_COLORS.ivorySole,
    shoeStyle: 'sneaker',
    skinColor: COURIER_COLORS.skin,
    hairColor: COURIER_COLORS.hair,
    bagColor: '#222834',
    scarfColor: COURIER_COLORS.saffron,
    bagType: 'none',
    satchelMode: 'crossbody',
    longCoat: false,
    longHair: false,
    hasScarf: false,
    hasWatch: true,
    archetype: 2,
    buildRatio: 1.01,
    widthScale: BODY_WIDTH_SCALE,
    heightScale: 1.00,
    phaseOffset: 0.62,
  };

  // Portrait profile 1 ('crop'): textured short dark hair, personable adult face, close-up quality
  const faceId = 1;
  const portraits = createPortraits(root, { quality, cabin: false, closeup: true });

  const bodyMaterial = createCourierBodyMaterial();
  disposables.push(bodyMaterial);

  const rig = buildNearCommuterRig(style, bodyMaterial, {
    castShadow: quality !== 'low',
    hasPhoneProp: false,
  });
  styleCourierGeometry(rig.mesh.geometry);

  const body = rig.mesh;
  body.name = 'Avatar_Body';
  body.position.set(0, 0, 0);
  body.scale.set(style.widthScale, style.heightScale, style.heightScale);
  body.visible = true;
  body.updateMatrix();
  root.add(body);

  // Animated upper-back backpack mount (centered on jacket surface mid-spine ~y=1.205, z=-0.13,
  // local +X left, +Y up, -Z out from back, unit scale [1, 1, 1] for Claude's custom backpack)
  const mount = new T.Group();
  mount.name = 'Avatar_Back_Mount';
  mount.position.set(0, 1.205, -0.130);
  root.add(mount);

  const shadow = createAvatarShadow(root, disposables);
  const motion = createAvatarMotion({ heightScale: style.heightScale });

  // Reusable scratch matrices & vectors (zero per-frame GC inside pose())
  const pelvisToBody = new T.Matrix4();
  const spineToBody = new T.Matrix4();
  const chestToBody = new T.Matrix4();
  const neckToBody = new T.Matrix4();
  const chestToRoot = new T.Matrix4();
  const mountPos = new T.Vector3();
  const mountQuat = new T.Quaternion();
  const mountScale = new T.Vector3();

  function pose(state = {}) {
    const {
      x = 0,
      z = 0,
      floor = 0,
      yaw = PI,
      speed = 0,
      distance = 0,
      dt = 1 / 60,
      time = 0,
      reduce = false,
      slope = 0,
    } = state;

    root.position.set(
      Number.isFinite(x) ? x : 0,
      Number.isFinite(floor) ? floor : 0,
      Number.isFinite(z) ? z : 0,
    );
    root.rotation.set(0, Number.isFinite(yaw) ? yaw : PI, 0);

    const { pose: skelPose, stepPhase, slopeAngle, groundContact, regimes } = motion.step({
      speed,
      distance,
      yaw,
      dt,
      time,
      reduce,
      slope,
    });

    applyPoseToSkeleton(rig.bones, skelPose, rig.dims);

    // Compute exact 2-bone curved spine chain in body-local space so BOTH:
    //   1) Portrait neck locks seamlessly onto the collar during sprint lean & climbs (zero neck gap!)
    //   2) `mount` rides locked to the upper-back jacket surface at 1:1 scale!
    const bPelvis = rig.bones[BONES.PELVIS];
    const bSpine = rig.bones[BONES.SPINE];
    const bChest = rig.bones[BONES.CHEST];
    const bNeck = rig.bones[BONES.NECK];
    bPelvis.updateMatrix();
    bSpine.updateMatrix();
    bChest.updateMatrix();
    bNeck.updateMatrix();

    pelvisToBody.copy(bPelvis.matrix);
    spineToBody.multiplyMatrices(pelvisToBody, bSpine.matrix);
    chestToBody.multiplyMatrices(spineToBody, bChest.matrix);
    neckToBody.multiplyMatrices(chestToBody, bNeck.matrix);

    // Seat close-up portrait neck naturally inside the raised fitted stand collar
    skelPose.neck.x = neckToBody.elements[12];
    skelPose.neck.y = neckToBody.elements[13] - 0.015;
    skelPose.neck.z = neckToBody.elements[14] + 0.002;

    // Update upper-back `mount` transform cleanly in `root`-local space with unit scale [1, 1, 1]
    // so attached backpack geometry keeps exact physical metres while following spine lean/twist/breath
    chestToRoot.multiplyMatrices(body.matrix, chestToBody);
    mountPos.copy(MOUNT_BIND_LOCAL).applyMatrix4(chestToRoot);
    chestToBody.decompose(mountScale, mountQuat, mountScale); // extract pure rotation (no widthScale skew)
    mount.position.copy(mountPos);
    mount.quaternion.copy(mountQuat);
    mount.scale.set(1, 1, 1);

    // Grounded contact shadow follows ramp slope & softens slightly during sprint aerial flight
    const airScale = 0.88 + 0.12 * groundContact + 0.10 * regimes.sprintBlend;
    shadow.position.set(skelPose.pelvis.x * 0.45, 0.015, 0.02);
    shadow.rotation.set(-slopeAngle, 0, 0);
    shadow.scale.set(airScale, 1, airScale * (1 + 0.14 * regimes.moveBlend));
    shadow.material.opacity = 0.72 + 0.22 * groundContact;

    portraits.begin(Number.isFinite(time) ? time : 0);
    portraits.put(0, style, skelPose, body.matrix, faceId);
    portraits.end();

    root.updateMatrixWorld(true);
    // Keep GPU bone texture immediately fresh even across multiple renders within a single frame
    rig.skeleton.update();
    return stepPhase;
  }

  // Initialize resting bind pose immediately so `root` and `mount` have valid transforms even before first pose()
  pose({ x: 0, z: 0, floor: 0, yaw: PI, speed: 0, distance: 0, dt: 0, time: 0, reduce: false, slope: 0 });

  function dispose() {
    portraits.dispose();
    rig.dispose();
    for (const d of disposables) d.dispose();
    root.removeFromParent();
  }

  return { root, mount, pose, dispose };
}
