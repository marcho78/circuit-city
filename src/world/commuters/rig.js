/**
 * Sculpted low-poly anatomical miniature human geometry and tactile dusk
 * materials for Circuit City commuters.
 *
 * Uses custom elliptical lofted cross-sections (never toy boxes or stick limbs)
 * so every commuter reads realistically from 2 m eye-level through 140 m aerial views
 * while staying within <= 20 global draw calls and <= 100k active triangles.
 */

import * as T from 'three/webgpu';
import { color as tslColor, dot, float, max, normalView, positionViewDirection, pow } from 'three/tsl';

export const RIG_DIMS = {
  SOLE_OFFSET: 0.09,   // ankle height above flat shoe sole (y=0)
  SHIN_LEN: 0.40,      // ankle to knee
  THIGH_LEN: 0.42,     // knee to hip
  HIP_Y: 0.91,         // standing hip center above ground
  HIP_HALF_X: 0.094,   // left/right hip joint offset
  TORSO_H: 0.49,       // hip-waist seam to shoulder base
  SHOULDER_Y: 1.330,   // shoulder pivot welded deeply inside broad shoulder yoke
  SHOULDER_HALF_X: 0.148,
  NECK_Y: 1.435,       // base of neck / head pivot
  UPPER_ARM_LEN: 0.285,
  FOREARM_LEN: 0.245,
  HAND_LEN: 0.125,
};

/**
 * Builds an organic closed manifold from elliptical cross-section rings.
 * Each ring: [y, rx, rz, zOffset = 0, xOffset = 0]
 */
function buildSculptedProfile(rings, radialSegs = 8) {
  const ringCount = rings.length;
  const cols = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const yMin = rings[0][0];
  const yMax = rings[ringCount - 1][0];
  const ySpan = Math.max(1e-4, yMax - yMin);

  for (let r = 0; r < ringCount; r += 1) {
    const [y, rx, rz, zOff = 0, xOff = 0] = rings[r];
    const v = (y - yMin) / ySpan;
    for (let s = 0; s <= radialSegs; s += 1) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const x = xOff + Math.sin(theta) * rx;
      const z = zOff + Math.cos(theta) * rz;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < ringCount - 1; r += 1) {
    for (let s = 0; s < radialSegs; s += 1) {
      const a = r * cols + s;
      const b = a + 1;
      const c = (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  // Bottom and top caps if end ring radius > 0
  const bottomR = rings[0];
  if (bottomR[1] > 1e-4 || bottomR[2] > 1e-4) {
    const centerIdx = positions.length / 3;
    positions.push(bottomR[4] || 0, bottomR[0], bottomR[3] || 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegs; s += 1) {
      indices.push(centerIdx, s + 1, s);
    }
  }

  const topR = rings[ringCount - 1];
  if (topR[1] > 1e-4 || topR[2] > 1e-4) {
    const baseRow = (ringCount - 1) * cols;
    const centerIdx = positions.length / 3;
    positions.push(topR[4] || 0, topR[0], topR[3] || 0);
    uvs.push(0.5, 1);
    for (let s = 0; s < radialSegs; s += 1) {
      indices.push(centerIdx, baseRow + s, baseRow + s + 1);
    }
  }

  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a realistic sculpted commuter shoe / chelsea boot.
 * Origin (0,0,0) is at the ankle joint; flat outsole sits at y = -SOLE_OFFSET (-0.09).
 * Heel extends toward -Z (-0.072), rounded toe box extends toward +Z (+0.172).
 */
function buildShoeGeometry() {
  // Loft along Z (heel -> midfoot -> toe) with flat bottom at y = -0.09
  const slices = [
    // [z, halfWidth, bottomY, topY]
    [-0.074, 0.032, -0.088, -0.036],
    [-0.044, 0.044, -0.090, 0.016],
    [0.028, 0.046, -0.090, -0.012],
    [0.112, 0.048, -0.090, -0.038],
    [0.172, 0.022, -0.082, -0.064],
  ];

  const radial = 6;
  const cols = radial + 1;
  const pos = [];
  const uvs = [];
  const idx = [];

  for (let i = 0; i < slices.length; i += 1) {
    const [z, hw, by, ty] = slices[i];
    const cy = (by + ty) * 0.5;
    const hy = Math.max(0.004, (ty - by) * 0.5);
    const v = i / (slices.length - 1);
    for (let s = 0; s <= radial; s += 1) {
      const u = s / radial;
      const a = u * Math.PI * 2;
      const x = Math.sin(a) * hw;
      const rawY = Math.cos(a);
      // Flatten the bottom half so the outsole reads crisp and grounded
      const y = rawY < 0 ? by + (1 + rawY) * hy * 0.28 : cy + rawY * hy;
      pos.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < slices.length - 1; i += 1) {
    for (let s = 0; s < radial; s += 1) {
      const a = i * cols + s;
      const b = a + 1;
      const c = (i + 1) * cols + s;
      const d = c + 1;
      idx.push(a, c, d, a, d, b);
    }
  }

  // Cap heel and toe
  const heelCenter = pos.length / 3;
  pos.push(0, -0.064, -0.078);
  uvs.push(0.5, 0);
  for (let s = 0; s < radial; s += 1) idx.push(heelCenter, s, s + 1);

  const toeRow = (slices.length - 1) * cols;
  const toeCenter = pos.length / 3;
  pos.push(0, -0.074, 0.178);
  uvs.push(0.5, 1);
  for (let s = 0; s < radial; s += 1) idx.push(toeCenter, toeRow + s + 1, toeRow + s);

  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Builds sleek rounded commuter bag geometry (backpack or slim messenger satchel).
 */
function buildPackGeometry(w, h, d, taperTop = 0.84) {
  return buildSculptedProfile(
    [
      [-h * 0.50, w * 0.44, d * 0.42, 0],
      [-h * 0.22, w * 0.52, d * 0.50, 0.002],
      [h * 0.28, w * 0.50 * taperTop, d * 0.46 * taperTop, 0.008],
      [h * 0.50, w * 0.36 * taperTop, d * 0.32 * taperTop, 0.012],
    ],
    6,
  );
}

function makeFabricTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Smooth tailored shading gradient + subtle woven wool micro-grain (safe across torsos, sleeves, and scarves)
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#dedbd4');
  g.addColorStop(0.24, '#ffffff');
  g.addColorStop(0.62, '#f2f0ec');
  g.addColorStop(1, '#d4d1ca');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical tailored panel seam along center front (+Z maps to u=0 and u=1)
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 10, 3, 246);
  ctx.fillRect(253, 10, 3, 246);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(5, 18, 2, 110);
  ctx.fillRect(249, 18, 2, 110);

  // Fine woven wool/technical texture grain (no horizontal band so sleeves stay clean)
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(x, 0, 1, 256);
  }

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  return tex;
}

function makeHeadTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Understated sculptural shading (neck shadow, soft brow/orbital shadow, warm cheek)
  // No cartoon eyes — legible and dignified from 2m to 40m.
  ctx.fillStyle = '#f2efec';
  ctx.fillRect(0, 0, 128, 128);

  // Soft neck-under-chin ambient occlusion near bottom of head UV
  const neck = ctx.createLinearGradient(0, 102, 0, 128);
  neck.addColorStop(0, 'rgba(0,0,0,0)');
  neck.addColorStop(1, 'rgba(35,20,18,0.28)');
  ctx.fillStyle = neck;
  ctx.fillRect(0, 102, 128, 26);

  // Gentle orbital/brow shadow centered near front (u=0 and u=1)
  const drawBrowShadow = (cx) => {
    const r = ctx.createRadialGradient(cx, 54, 2, cx, 54, 20);
    r.addColorStop(0, 'rgba(30,22,22,0.17)');
    r.addColorStop(1, 'rgba(30,22,22,0)');
    ctx.fillStyle = r;
    ctx.fillRect(cx - 22, 32, 44, 42);
  };
  drawBrowShadow(10);
  drawBrowShadow(118);

  // Subtle ear / temple shading on sides
  ctx.fillStyle = 'rgba(28,18,18,0.08)';
  ctx.fillRect(28, 48, 10, 26);
  ctx.fillRect(90, 48, 10, 26);

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  return tex;
}

function makeContactShadowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(2, 6, 12, 0.72)');
  grad.addColorStop(0.45, 'rgba(2, 6, 12, 0.42)');
  grad.addColorStop(0.78, 'rgba(2, 6, 12, 0.12)');
  grad.addColorStop(1, 'rgba(2, 6, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function createCommuterAssets() {
  // 1. Short modern technical jacket / sweater (welded shoulder yoke + full pelvis/hip hem clearance)
  const torsoShort = buildSculptedProfile(
    [
      [-0.085, 0.194, 0.156, 0.000],
      [0.095, 0.168, 0.122, 0.002],
      [0.315, 0.204, 0.126, 0.005],
      [0.425, 0.214, 0.114, 0.004], // envelopes upperArm socket at x=±0.148, y=0.420 seamlessly
      [0.478, 0.156, 0.096, 0.002],
      [0.518, 0.068, 0.070, 0.000],
    ],
    8,
  );

  // 2. Tailored A-line overcoat / trench (generous front/back hem clearance rz=0.196 -> zero thigh clipping at 2 m/s!)
  const torsoCoat = buildSculptedProfile(
    [
      [-0.155, 0.222, 0.196, -0.002],
      [-0.025, 0.188, 0.148, 0.000],
      [0.115, 0.170, 0.122, 0.002],
      [0.325, 0.208, 0.128, 0.005],
      [0.430, 0.218, 0.116, 0.004], // welded shoulder yoke
      [0.482, 0.160, 0.098, 0.002],
      [0.524, 0.072, 0.072, 0.000],
    ],
    8,
  );

  // 3. Hip / trouser pelvis block nested cleanly inside both jacket & coat hems
  const pelvis = buildSculptedProfile(
    [
      [-0.095, 0.146, 0.098, -0.002],
      [-0.015, 0.154, 0.104, 0.000],
      [0.080, 0.142, 0.096, 0.000],
    ],
    8,
  );

  // 4. Sculpted human head + neck (origin at neck base y = 0, crown at y = 0.252)
  const head = buildSculptedProfile(
    [
      [-0.022, 0.054, 0.054, -0.002],
      [0.044, 0.049, 0.053, 0.002],
      [0.084, 0.067, 0.078, 0.016],  // chin / jawline
      [0.148, 0.080, 0.095, 0.014],  // cheekbones / brow
      [0.214, 0.073, 0.085, -0.002], // upper cranium
      [0.252, 0.024, 0.028, -0.004], // crown
    ],
    8,
  );

  // 5. Cropped modern hair cap (sits snugly over upper/back cranium, leaving face clear)
  const hairShort = buildSculptedProfile(
    [
      [0.112, 0.081, 0.084, -0.024],
      [0.184, 0.088, 0.098, -0.012],
      [0.242, 0.070, 0.080, -0.006],
      [0.266, 0.024, 0.026, -0.006],
    ],
    8,
  );

  // 6. Collar-length bob / swept hair silhouette
  const hairLong = buildSculptedProfile(
    [
      [0.024, 0.094, 0.084, -0.032],
      [0.110, 0.097, 0.093, -0.022],
      [0.196, 0.090, 0.098, -0.010],
      [0.250, 0.068, 0.078, -0.006],
      [0.268, 0.022, 0.024, -0.006],
    ],
    8,
  );

  // 7. Tapered anatomical thigh (hip at y=0, knee at y=-0.42)
  const thigh = buildSculptedProfile(
    [
      [-0.438, 0.048, 0.050, 0.002],
      [-0.260, 0.066, 0.070, 0.002],
      [-0.080, 0.078, 0.082, 0.000],
      [0.022, 0.058, 0.058, 0.000],
    ],
    6,
  );

  // 8. Tapered calf & ankle (knee at y=0, ankle at y=-0.40)
  const shin = buildSculptedProfile(
    [
      [-0.404, 0.037, 0.040, 0.000],
      [-0.200, 0.056, 0.061, -0.012], // anatomical calf curve
      [-0.045, 0.054, 0.057, -0.001],
      [0.022, 0.048, 0.050, 0.002],
    ],
    6,
  );

  // 9. Sculpted commuter shoe / boot
  const shoe = buildShoeGeometry();

  // 10. Upper arm sleeve (full deltoid cap embedded 60+ mm inside torso shoulder yoke — zero detachment!)
  const upperArm = buildSculptedProfile(
    [
      [-0.298, 0.043, 0.045, 0.000],
      [-0.155, 0.052, 0.055, 0.000],
      [-0.032, 0.064, 0.064, 0.000],
      [0.014, 0.062, 0.062, 0.000],
      [0.044, 0.032, 0.032, 0.000],
    ],
    6,
  );

  // 11. Forearm sleeve + tapered cuff (generous rounded elbow cap overlap)
  const forearm = buildSculptedProfile(
    [
      [-0.254, 0.034, 0.036, 0.000],
      [-0.120, 0.043, 0.045, 0.000],
      [0.024, 0.043, 0.045, 0.000],
    ],
    6,
  );

  // 12. Sculpted hand (wrist overlap at y=+0.02, fingertips at y=-0.125)
  const hand = buildSculptedProfile(
    [
      [-0.125, 0.015, 0.022, 0.002],
      [-0.055, 0.022, 0.035, 0.002],
      [0.018, 0.020, 0.026, 0.000],
    ],
    5,
  );

  // 13. Structured commuter backpack
  const backpack = buildPackGeometry(0.30, 0.40, 0.16, 0.82);

  // 14. Slim commuter briefcase / crossbody satchel
  const satchel = buildPackGeometry(0.11, 0.27, 0.36, 0.94);

  // 15. Sculpted warm dusk collar scarf
  const scarf = buildSculptedProfile(
    [
      [-0.055, 0.102, 0.104, 0.022],
      [0.000, 0.106, 0.106, 0.012],
      [0.048, 0.092, 0.094, 0.004],
    ],
    8,
  );

  // 16. Minimal glowing smartphone / travel cup prop
  const handProp = new T.BoxGeometry(0.068, 0.128, 0.012);

  // 17. Ground contact shadow quad
  const contactShadow = new T.PlaneGeometry(0.74, 0.74);
  contactShadow.rotateX(-Math.PI / 2);

  const fabricTex = makeFabricTexture();
  const headTex = makeHeadTexture();
  const shadowTex = makeContactShadowTexture();

  // Subtle warm dusk work-lamp Fresnel rim node (gives tactile silhouette pop against twilight streets)
  function warmRimMaterial(name, { map = null, roughness = 0.78, metalness = 0.05, rimStrength = 0.24, rimHex = '#ffc078' }) {
    const m = new T.MeshStandardNodeMaterial({
      name,
      color: '#ffffff',
      map,
      roughness,
      metalness,
    });
    const ndotv = max(float(0), dot(normalView, positionViewDirection));
    const fresnel = pow(float(1).sub(ndotv), float(2.7));
    m.emissiveNode = tslColor(rimHex).mul(fresnel.mul(float(rimStrength)));
    return m;
  }

  const materials = {
    fabric: warmRimMaterial('Commuter fabric', { map: fabricTex, roughness: 0.74, metalness: 0.06, rimStrength: 0.30 }),
    trouser: warmRimMaterial('Commuter trouser', { roughness: 0.80, metalness: 0.04, rimStrength: 0.16 }),
    skin: warmRimMaterial('Commuter skin', { map: headTex, roughness: 0.64, metalness: 0.02, rimStrength: 0.12, rimHex: '#ffcca0' }),
    hair: warmRimMaterial('Commuter hair', { roughness: 0.50, metalness: 0.12, rimStrength: 0.26 }),
    leather: warmRimMaterial('Commuter leather & gear', { roughness: 0.42, metalness: 0.18, rimStrength: 0.28 }),
    propGlow: new T.MeshStandardMaterial({
      name: 'Commuter handheld screen',
      color: '#dceeff',
      emissive: '#ffdfaa',
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.1,
    }),
    contactShadow: new T.MeshBasicMaterial({
      name: 'Commuter contact shadow',
      map: shadowTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  };

  const geometries = {
    torsoShort,
    torsoCoat,
    pelvis,
    head,
    hairShort,
    hairLong,
    thigh,
    shin,
    shoe,
    upperArm,
    forearm,
    hand,
    backpack,
    satchel,
    scarf,
    handProp,
    contactShadow,
  };

  const textures = [fabricTex, headTex, shadowTex].filter(Boolean);

  function dispose() {
    for (const g of Object.values(geometries)) g.dispose();
    for (const m of Object.values(materials)) m.dispose();
    for (const t of textures) t.dispose();
  }

  return { geometries, materials, dispose };
}

export function triangleCount(geom) {
  if (!geom) return 0;
  if (geom.index) return geom.index.count / 3;
  const pos = geom.attributes?.position;
  return pos ? pos.count / 3 : 0;
}
