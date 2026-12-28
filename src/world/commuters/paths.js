/**
 * Deterministic city-wide commuter cast, contemporary dusk styling, safe street /
 * platform / ramp routes, and the hero pedestrian crossing at Omarchy x = -44.6.
 *
 * Pure JS (no Three/DOM imports) so routes, timings, and obstacle clearances can
 * be unit-tested exhaustively under Node.
 */

import { boards, clamp, mod, PLATFORM, random, smooth, STEP, TRACK, walkHeight } from '../layout.js';

export const HERO_CROSSING_X = -44.6;
export const HERO_PERIOD = STEP; // 28 s
export const HERO_CYCLE = STEP * 3; // 84 s continuous street-to-street relay (3 staggered pairs)

// Stylish, legible contemporary dusk clothing palettes for the platform crowds
const COAT_PALETTES = {
  om: ['#394657', '#c89b5d', '#36615f', '#4b657e', '#cfc7b8', '#965045', '#323f52', '#d99e49', '#664658', '#4d5b68'],
  win: ['#364860', '#4f6d8e', '#b69874', '#3f5062', '#c3cbd2', '#68526c', '#334254', '#7a92a8'],
  mac: ['#cfd4da', '#4c5463', '#a6adb8', '#3c4350', '#dcd6cc', '#6d7387', '#5a6170', '#beb7af'],
  dgx: ['#324743', '#446656', '#3c4b56', '#b8925b', '#527064', '#2e3e44', '#869a88', '#705442'],
};

const TROUSER_COLORS = ['#2a323e', '#354861', '#3b424d', '#5c554c', '#31423e', '#444c59', '#2b313c'];
const SKIN_TONES = ['#f0ceb6', '#e2b494', '#cb926d', '#a66d4a', '#7c4c33', '#593625'];
const HAIR_COLORS = ['#1e1b1c', '#382c23', '#5e4330', '#8b6240', '#b89468', '#a8acb2'];
const SHOE_COLORS = ['#262b33', '#45352b', '#525761', '#694b36', '#333b47', '#dfd9ce'];
const BAG_COLORS = ['#2a313b', '#6d4d38', '#354e52', '#4c5260', '#8f6544', '#3f4554'];
const SCARF_COLORS = ['#ebb052', '#64dfc4', '#ded8ca', '#b84c58', '#83a4c4', '#cfa875'];
const SHIRT_COLORS = ['#e6e2d8', '#cfd8e2', '#2f3844', '#c5b8a4', '#4d5d6b', '#d9cfc0', '#3d4c49', '#b89f86'];
const SOLE_COLORS = ['#1d2128', '#2a2624', '#dcd6ca', '#343942', '#d2cabd'];

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function makeStyle(rng, boardId = 'om', overrides = {}) {
  const coats = COAT_PALETTES[boardId] || COAT_PALETTES.om;
  const coatColor = overrides.coatColor || pick(rng, coats);
  const bagRoll = rng();
  const bagType = overrides.bagType !== undefined
    ? overrides.bagType
    : bagRoll < 0.44
      ? 'backpack'
      : bagRoll < 0.78
        ? 'satchel'
        : 'none';
  const longCoat = overrides.longCoat !== undefined ? overrides.longCoat : rng() < 0.42;
  const longHair = overrides.longHair !== undefined ? overrides.longHair : rng() < 0.45;
  const hasScarf = overrides.hasScarf !== undefined ? overrides.hasScarf : rng() < 0.44;
  // Wardrobe archetype: 0 = tailored trench/overcoat, 1 = structured blazer/field jacket,
  // 2 = contemporary zip bomber/overshirt, 3 = belted architectural wrap coat
  const archetype = overrides.archetype !== undefined
    ? overrides.archetype
    : longCoat
      ? (rng() < 0.62 ? 0 : 3)
      : (rng() < 0.56 ? 1 : 2);
  // Half of satchel carriers carry a hand-gripped briefcase; half wear a crossbody messenger strap
  const satchelMode = overrides.satchelMode || (rng() < 0.54 ? 'briefcase' : 'crossbody');
  const shoeStyle = overrides.shoeStyle || (archetype === 2 ? 'sneaker' : archetype === 3 ? 'boot' : (rng() < 0.55 ? 'oxford' : 'boot'));
  const shoeColor = overrides.shoeColor || pick(rng, SHOE_COLORS);
  const soleColor = overrides.soleColor || (shoeStyle === 'sneaker' ? '#dfd9ce' : pick(rng, SOLE_COLORS.slice(0, 2)));
  const buildPreset = rng();
  const buildRatio = overrides.buildRatio ?? (longHair ? 0.90 + buildPreset * 0.14 : 0.96 + buildPreset * 0.16);

  return {
    coatColor,
    trouserColor: overrides.trouserColor || pick(rng, TROUSER_COLORS),
    shirtColor: overrides.shirtColor || pick(rng, SHIRT_COLORS),
    skinColor: overrides.skinColor || pick(rng, SKIN_TONES),
    hairColor: overrides.hairColor || pick(rng, HAIR_COLORS),
    shoeColor,
    soleColor,
    shoeStyle,
    bagColor: overrides.bagColor || pick(rng, BAG_COLORS),
    scarfColor: overrides.scarfColor || pick(rng, SCARF_COLORS),
    longCoat,
    longHair,
    hasScarf,
    bagType,
    satchelMode,
    archetype,
    hasWatch: overrides.hasWatch !== undefined ? overrides.hasWatch : rng() < 0.68,
    buildRatio,
    heightScale: overrides.heightScale ?? (0.93 + rng() * 0.14),
    widthScale: overrides.widthScale ?? (0.92 + rng() * 0.16),
    phaseOffset: overrides.phaseOffset ?? rng(),
  };
}

/**
 * Builds a smooth tangent-continuous rounded polyline for realistic street turns.
 */
function buildSmoothPath(points, cornerRadius = 3.2, samplesPerCorner = 8) {
  const dense = [];
  for (let i = 0; i < points.length; i += 1) {
    if (i === 0 || i === points.length - 1) {
      dense.push(points[i]);
      continue;
    }
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];
    const dx0 = prev[0] - curr[0];
    const dz0 = prev[1] - curr[1];
    const dx1 = next[0] - curr[0];
    const dz1 = next[1] - curr[1];
    const len0 = Math.hypot(dx0, dz0);
    const len1 = Math.hypot(dx1, dz1);
    const r = Math.min(cornerRadius, len0 * 0.45, len1 * 0.45);
    const ax = curr[0] + (dx0 / len0) * r;
    const az = curr[1] + (dz0 / len0) * r;
    const bx = curr[0] + (dx1 / len1) * r;
    const bz = curr[1] + (dz1 / len1) * r;
    for (let k = 0; k <= samplesPerCorner; k += 1) {
      const t = k / samplesPerCorner;
      const omt = 1 - t;
      const px = omt * omt * ax + 2 * omt * t * curr[0] + t * t * bx;
      const pz = omt * omt * az + 2 * omt * t * curr[1] + t * t * bz;
      dense.push([px, pz]);
    }
  }

  const cum = [0];
  for (let i = 1; i < dense.length; i += 1) {
    cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  }
  return { points: dense, cum, totalLen: cum[cum.length - 1] };
}

function samplePath(path, dist) {
  const s = clamp(dist, 0, path.totalLen);
  const { points, cum } = path;
  let lo = 0;
  let hi = cum.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(1e-6, cum[hi] - cum[lo]);
  const f = (s - cum[lo]) / segLen;
  const x = points[lo][0] + (points[hi][0] - points[lo][0]) * f;
  const z = points[lo][1] + (points[hi][1] - points[lo][1]) * f;

  // Smooth tangent using small symmetric window to avoid discrete vertex kinks
  const sA = clamp(s - 0.35, 0, path.totalLen);
  const sB = clamp(s + 0.35, 0, path.totalLen);
  const pA = samplePointRaw(path, sA);
  const pB = samplePointRaw(path, sB);
  const tx = pB[0] - pA[0];
  const tz = pB[1] - pA[1];
  const tLen = Math.max(1e-6, Math.hypot(tx, tz));
  const dx = tx / tLen;
  const dz = tz / tLen;
  return { x, z, dx, dz, heading: Math.atan2(dx, dz) };
}

function samplePointRaw(path, s) {
  const { points, cum } = path;
  let lo = 0;
  let hi = cum.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(1e-6, cum[hi] - cum[lo]);
  const f = (s - cum[lo]) / segLen;
  return [
    points[lo][0] + (points[hi][0] - points[lo][0]) * f,
    points[lo][1] + (points[hi][1] - points[lo][1]) * f,
  ];
}

// Prebuild the Omarchy hero crossing spline on real printed streets:
// West along z=+43.45 sidewalk (keeps lateral ±0.58m strictly <= 44.03m, clear of Cybercab road z=45.75!) ->
// round corner north onto x=-42.8 (clears C346 resistor at x=-47.25, z=29.3!) ->
// smoothly align to x=-44.6 by z=+11.5 -> cross z=0 zebra -> round corner west onto z=-17 boulevard -> x=-98.
const HERO_PATH = buildSmoothPath(
  [
    [10.0, 43.45],
    [-42.8, 43.45],
    [-42.8, 19.5],
    [HERO_CROSSING_X, 11.5],
    [HERO_CROSSING_X, 0.0],
    [HERO_CROSSING_X, -17.0],
    [-98.0, -17.0],
  ],
  3.2,
  10,
);

/**
 * Exact continuous surface elevation across the Omarchy x = -44.6 crossing:
 * Matches Codex's layout.js crossing pad: flat at y = TRACK (0.21 m) between
 * z = -2.3 and +2.3 with a smooth ramp down to y = 0 at |z| = 3.4.
 */
export function crossingSurfaceY(x, z) {
  const az = Math.abs(z);
  if (az >= 3.4 || Math.abs(x - HERO_CROSSING_X) > 4.5) return 0;
  return TRACK * (1 - smooth(2.3, 3.4, az));
}

// Exact arc-length coordinate where the hero spline passes (x = -44.6, z = 0.0)
function findHeroCrossingS() {
  let bestS = 0;
  let bestD = Infinity;
  for (let i = 0; i < HERO_PATH.points.length; i += 1) {
    const [x, z] = HERO_PATH.points[i];
    const d = Math.hypot(x - HERO_CROSSING_X, z);
    if (d < bestD) {
      bestD = d;
      bestS = HERO_PATH.cum[i];
    }
  }
  return bestS;
}

export const HERO_CROSSING_S = findHeroCrossingS();
// Speed chosen so crossing occurs at EXACTLY localT = 49.0 (49 mod 28 = 21.0)
// and z = +9 occurs at localT ~ 44.58 (44.58 mod 28 = 16.58 ~ 16.7)!
export const HERO_SPEED = 2.02; // m/s
export const HERO_CROSS_TIME = 49.0; // 49 mod 28 = 21.0

/**
 * Smooth ease-in-out ping-pong along a 1D segment [0, L] with natural standing
 * pauses at both ends and exact analytical speed + monotonic cumulative arc distance.
 */
function samplePingPong(time, len, speed, pauseSec, phaseSec) {
  const accelTime = 0.9;
  const moveTime = len / speed + accelTime;
  const halfCycle = moveTime + pauseSec;
  const fullCycle = halfCycle * 2;

  const shifted = time + phaseSec;
  const cycleIndex = Math.floor(shifted / fullCycle);
  const local = mod(shifted, fullCycle);

  // Smooth trapezoid distance from 0..len over [0, moveTime]
  const evalLeg = (t) => {
    if (t <= 0) return { p: 0, v: 0 };
    if (t >= moveTime) return { p: len, v: 0 };
    const cruiseV = len / (moveTime - accelTime);
    if (t < accelTime) {
      const a = cruiseV / accelTime;
      return { p: 0.5 * a * t * t, v: a * t };
    }
    if (t > moveTime - accelTime) {
      const rem = moveTime - t;
      const a = cruiseV / accelTime;
      return { p: len - 0.5 * a * rem * rem, v: a * rem };
    }
    return { p: 0.5 * cruiseV * accelTime + cruiseV * (t - accelTime), v: cruiseV };
  };

  let pos;
  let vel;
  let dir;
  let legArc;

  if (local < moveTime) {
    const r = evalLeg(local);
    pos = r.p;
    vel = r.v;
    dir = +1;
    legArc = r.p;
  } else if (local < halfCycle) {
    pos = len;
    vel = 0;
    // Turn smoothly during the second half of the pause
    const pauseFrac = (local - moveTime) / Math.max(0.1, pauseSec);
    dir = pauseFrac > 0.72 ? -1 : +1;
    legArc = len;
  } else if (local < halfCycle + moveTime) {
    const r = evalLeg(local - halfCycle);
    pos = len - r.p;
    vel = r.v;
    dir = -1;
    legArc = len + r.p;
  } else {
    pos = 0;
    vel = 0;
    const pauseFrac = (local - halfCycle - moveTime) / Math.max(0.1, pauseSec);
    dir = pauseFrac > 0.72 ? +1 : -1;
    legArc = len * 2;
  }

  return {
    pos,
    speed: vel,
    dir,
    arcDist: cycleIndex * len * 2 + legArc,
  };
}

/**
 * Creates the full deterministic commuter cast across all four Circuit City boards.
 */
export function buildCommuterCast() {
  const rng = random(4217);
  const cast = [];
  let nextId = 1;

  // 1. HERO CROSSING RELAY (3 staggered pairs = 6 hero pedestrians at Omarchy x = -44.6)
  // Distinct, tasteful high-legibility dusk outfits so they read crisply from both aerial & crossing cameras.
  const heroWardrobes = [
    [
      { coatColor: '#cca05e', shirtColor: '#e6e0d4', longCoat: true, archetype: 0, scarfColor: '#364958', hasScarf: true, bagType: 'satchel', satchelMode: 'briefcase', bagColor: '#694732', trouserColor: '#2d3542', shoeStyle: 'oxford', heightScale: 1.03 },
      { coatColor: '#356261', shirtColor: '#dcd8cf', longCoat: false, archetype: 1, scarfColor: '#f0b657', hasScarf: true, bagType: 'backpack', bagColor: '#2d3844', trouserColor: '#35455a', shoeStyle: 'sneaker', longHair: true, heightScale: 0.97 },
    ],
    [
      { coatColor: '#d2cab8', shirtColor: '#2e3844', longCoat: true, archetype: 3, scarfColor: '#a84752', hasScarf: true, bagType: 'backpack', bagColor: '#333b48', trouserColor: '#2f3745', shoeStyle: 'boot', longHair: true, heightScale: 0.99 },
      { coatColor: '#3c526e', shirtColor: '#e4dfd6', longCoat: false, archetype: 2, scarfColor: '#63e0c4', hasScarf: true, bagType: 'satchel', satchelMode: 'crossbody', bagColor: '#6e4e38', trouserColor: '#524c45', shoeStyle: 'sneaker', heightScale: 1.04 },
    ],
    [
      { coatColor: '#9e5347', shirtColor: '#e8e2d6', longCoat: true, archetype: 0, scarfColor: '#e4ded0', hasScarf: true, bagType: 'satchel', satchelMode: 'briefcase', bagColor: '#323a46', trouserColor: '#2a323e', shoeStyle: 'oxford', heightScale: 1.01 },
      { coatColor: '#44586a', shirtColor: '#d6d2c8', longCoat: false, archetype: 1, scarfColor: '#f2b859', hasScarf: true, bagType: 'backpack', bagColor: '#524338', shoeStyle: 'boot', longHair: true, heightScale: 0.96 },
    ],
  ];

  for (let pair = 0; pair < 3; pair += 1) {
    for (let sideIdx = 0; sideIdx < 2; sideIdx += 1) {
      const lateralOffset = sideIdx === 0 ? -0.58 : +0.58;
      const leadOffset = sideIdx === 0 ? +0.34 : -0.34;
      cast.push({
        id: `hero-${pair}-${sideIdx}`,
        role: 'hero-crossing',
        boardId: 'om',
        pair,
        sideIdx,
        lateralOffset,
        leadOffset,
        timeOffset: pair * HERO_PERIOD,
        style: makeStyle(rng, 'om', heroWardrobes[pair][sideIdx]),
      });
    }
  }

  // 2. OMARCHY CENTRAL PLATFORM (8 commuters — y = 4.9, x = -12.5..12.4, z = 3.8..5.8)
  // Core photo corridor x = -2..2 kept clear; live sign x = 4..8, z = 3..4.2 kept clear.
  const omarchyPlatformSpecs = [
    // Conversing pair on west platform facing one another naturally in an open 3/4 conversation
    { type: 'platform-idle', x: -5.48, z: 4.62, baseYaw: 1.72, idleStyle: 'converse', lookAtBoard: false, overrides: { coatColor: '#c79a5b', shirtColor: '#2d3744', longCoat: true, archetype: 0, hasScarf: true, scarfColor: '#354858', bagType: 'satchel', satchelMode: 'crossbody', bagColor: '#694732', shoeStyle: 'oxford' } },
    { type: 'platform-idle', x: -4.32, z: 4.86, baseYaw: -1.96, idleStyle: 'converse', lookAtBoard: false, overrides: { coatColor: '#396162', shirtColor: '#e6e0d4', longCoat: false, archetype: 1, longHair: true, hasScarf: true, scarfColor: '#ded8ca', bagType: 'backpack', bagColor: '#2f3a47', shoeStyle: 'boot' } },
    // Departure-board watcher standing cleanly west of the x=4..8 sign & framed inside view
    { type: 'platform-idle', x: 2.95, z: 4.35, baseYaw: Math.PI - 0.36, idleStyle: 'board', lookAtBoard: true, overrides: { coatColor: '#d0c8b8', shirtColor: '#2d3743', longCoat: true, archetype: 3, hasScarf: true, scarfColor: '#64dfc4', bagType: 'backpack', bagColor: '#323a46', shoeStyle: 'boot' } },
    // Smartphone reader on west side (z = 4.65 leaves 0.97 m clearance to west platform stroller at z = 5.62!)
    { type: 'platform-idle', x: -9.45, z: 4.65, baseYaw: Math.PI + 0.14, idleStyle: 'phone', lookAtBoard: false, overrides: { coatColor: '#4a635e', shirtColor: '#ece6db', trouserColor: '#2d333d', longCoat: false, archetype: 2, bagType: 'backpack', bagColor: '#4c463e', shoeStyle: 'sneaker' } },
    // Briefcase commuter waiting near east platform doors (clear of sign z=3..4.2, x=4..8)
    { type: 'platform-idle', x: 9.25, z: 4.10, baseYaw: Math.PI + 0.08, idleStyle: 'stand', lookAtBoard: true, overrides: { coatColor: '#394554', shirtColor: '#e8e4dc', longCoat: true, archetype: 0, bagType: 'satchel', satchelMode: 'briefcase', bagColor: '#6e4e38', shoeStyle: 'oxford' } },
    // East commuter admiring Omarchy Tower & checking trains (z = 4.60 leaves 1.10 m clearance to east stroller!)
    { type: 'platform-idle', x: 11.45, z: 4.60, baseYaw: Math.PI - 0.16, idleStyle: 'board', lookAtBoard: true, overrides: { coatColor: '#965147', longHair: true, hasScarf: true, scarfColor: '#e8d8be', bagType: 'backpack' } },
    // West platform stroller (x: -12.4 <-> -2.85, z = 5.62 cleanly clears all idle commuters, benches & bins!)
    { type: 'segment', boardIdx: 0, x0: -12.4, z0: 5.62, x1: -2.85, z1: 5.62, speed: 1.12, pauseSec: 2.8, yMode: 'platform', overrides: { coatColor: '#4b657e', bagType: 'backpack' } },
    // East platform stroller (x: +2.85 <-> +11.9, z = 5.65 cleanly clears idle commuters, benches, help point & sign!)
    { type: 'segment', boardIdx: 0, x0: 2.85, z0: 5.65, x1: 11.9, z1: 5.65, speed: 1.08, pauseSec: 3.1, yMode: 'platform', overrides: { coatColor: '#b89466', longHair: true, bagType: 'satchel' } },
  ];

  for (const spec of omarchyPlatformSpecs) {
    cast.push({
      id: `om-plat-${nextId++}`,
      role: spec.type,
      boardId: 'om',
      boardIdx: 0,
      ...spec,
      phaseSec: rng() * 40,
      style: makeStyle(rng, 'om', spec.overrides || {}),
    });
  }

  // 3. OTHER THREE STATION PLATFORMS (Windows, Mac, DGX — 6 commuters each = 18 commuters)
  for (let bIdx = 1; bIdx < boards.length; bIdx += 1) {
    const b = boards[bIdx];
    const idleSpots = [
      { dx: b.id === "dgx" ? -9.4 : -7.4, dz: 4.5, baseYaw: 1.72, idleStyle: 'converse' },
      { dx: b.id === "dgx" ? -8.3 : -6.3, dz: 4.85, baseYaw: -1.96, idleStyle: 'converse' },
      { dx: 3.1, dz: 4.9, baseYaw: Math.PI - 0.25, idleStyle: 'board' },
      { dx: 9.8, dz: 4.3, baseYaw: Math.PI + 0.1, idleStyle: 'phone' },
    ];
    for (const s of idleSpots) {
      cast.push({
        id: `${b.id}-plat-${nextId++}`,
        role: 'platform-idle',
        boardId: b.id,
        boardIdx: bIdx,
        x: b.x + s.dx,
        z: b.z + s.dz,
        baseYaw: s.baseYaw,
        idleStyle: s.idleStyle,
        lookAtBoard: s.idleStyle === 'board',
        phaseSec: rng() * 40,
        style: makeStyle(rng, b.id),
      });
    }
    // Two platform strollers per board (west and east of central corridor)
    cast.push({
      id: `${b.id}-plat-walk-${nextId++}`,
      role: 'segment',
      boardId: b.id,
      boardIdx: bIdx,
      x0: b.x - 12.2,
      z0: b.z + 5.4,
      x1: b.x - 2.9,
      z1: b.z + 5.4,
      speed: 1.05 + rng() * 0.2,
      pauseSec: 2.6,
      yMode: 'platform',
      phaseSec: rng() * 40,
      style: makeStyle(rng, b.id),
    });
    cast.push({
      id: `${b.id}-plat-walk-${nextId++}`,
      role: 'segment',
      boardId: b.id,
      boardIdx: bIdx,
      x0: b.x + 2.9,
      z0: b.z + 5.65,
      x1: b.x + 12.0,
      z1: b.z + 5.65,
      speed: 1.05 + rng() * 0.2,
      pauseSec: 2.9,
      yMode: 'platform',
      phaseSec: rng() * 40,
      style: makeStyle(rng, b.id),
    });
  }

  // 4. NORTH-SOUTH PLATFORM RAMPS (all 4 boards, x in [-3.2, 3.2], z in [13.5, 36.8])
  // 3 walkers per board climbing/descending with per-foot slope IK = 12 commuters
  // Keep x = 0 center guide & tram-door sightline clear across all four stations
  for (let bIdx = 0; bIdx < boards.length; bIdx += 1) {
    const b = boards[bIdx];
    const lanes = [-2.05, -0.87, 1.63];
    for (let i = 0; i < lanes.length; i += 1) {
      cast.push({
        id: `${b.id}-ramp-${nextId++}`,
        role: 'segment',
        boardId: b.id,
        boardIdx: bIdx,
        x0: b.x + lanes[i],
        z0: b.z + 13.4,
        x1: b.x + lanes[i],
        z1: b.z + 36.8,
        speed: 1.18 + rng() * 0.26,
        pauseSec: 1.4,
        yMode: 'walkHeight',
        phaseSec: i * 11.5 + rng() * 6,
        style: makeStyle(rng, b.id),
      });
    }
  }

  // 5. SAFE GROUND STREET BOULEVARDS (z = 44 ± 1.1m on om, win, mac — excluding dgx)
  const boulevardSpecs = [
    { bIdx: 0, count: 14 }, // Omarchy z = 44
    { bIdx: 1, count: 14 }, // Windows z = 44
    { bIdx: 2, count: 12 }, // Mac z = -244
  ];

  for (const { bIdx, count } of boulevardSpecs) {
    const b = boards[bIdx];
    const coats = COAT_PALETTES[b.id] || COAT_PALETTES.om;
    let created = 0;
    while (created < count) {
      const eastbound = created % 2 === 0;
      // On Omarchy +44 boulevard, shift pedestrians cleanly north of the Cybercab lane (z = 45.75):
      // eastbound at z = 43.95, westbound at z = 42.40. Other boards remain untouched.
      const laneZ = b.id === 'om'
        ? (eastbound ? 43.95 : 42.40)
        : b.z + 44 + (eastbound ? 1.1 : -1.1);
      const speed = 1.22 + rng() * 0.42;
      const xStart = b.x - 92;
      const xEnd = b.x + 92;
      const phaseSec = rng() * 140;

      // Occasional friendly walking pair (2 walkers side-by-side at shared speed & phase)
      const makePair = created + 1 < count && rng() < 0.34;
      if (makePair) {
        const pairPhase = phaseSec;
        const pairOffsets = b.id === 'om' && eastbound ? [-0.58, +0.08] : [-0.42, +0.42];
        let prevStyle = null;
        for (const offset of pairOffsets) {
          const style = makeStyle(rng, b.id);
          // Deconflict adjacent walking twins without consuming extra RNG draws or shifting cast indexes
          if (prevStyle) {
            if (style.coatColor === prevStyle.coatColor) {
              const ci = coats.indexOf(style.coatColor);
              style.coatColor = coats[(ci + 3) % coats.length];
            }
            if (style.hairColor === prevStyle.hairColor) {
              const hi = HAIR_COLORS.indexOf(style.hairColor);
              style.hairColor = HAIR_COLORS[(hi + 2) % HAIR_COLORS.length];
            }
            if (style.longCoat === prevStyle.longCoat && style.archetype === prevStyle.archetype) {
              style.longCoat = !prevStyle.longCoat;
              style.archetype = style.longCoat ? 0 : 1;
            }
          }
          prevStyle = style;
          cast.push({
            id: `${b.id}-blvd-${nextId++}`,
            role: 'segment',
            boardId: b.id,
            boardIdx: bIdx,
            x0: eastbound ? xStart : xEnd,
            z0: laneZ + offset,
            x1: eastbound ? xEnd : xStart,
            z1: laneZ + offset,
            speed,
            pauseSec: 0.6,
            yMode: 'ground',
            phaseSec: pairPhase + (offset > 0 ? 0.25 : 0),
            style,
          });
        }
        created += 2;
      } else {
        cast.push({
          id: `${b.id}-blvd-${nextId++}`,
          role: 'segment',
          boardId: b.id,
          boardIdx: bIdx,
          x0: eastbound ? xStart : xEnd,
          z0: laneZ,
          x1: eastbound ? xEnd : xStart,
          z1: laneZ,
          speed,
          pauseSec: 0.5,
          yMode: 'ground',
          phaseSec,
          style: makeStyle(rng, b.id),
        });
        created += 1;
      }
    }
  }

  // 6. OMARCHY CROSSING AVENUE APPROACHES & NORTH/EAST BOULEVARDS (strictly clear of live track |z| < 7.5 & resistor C346 at x=-47.25, z=29.3)
  const omExtraSegments = [
    // South approach staying east of C346 (x = -43.2..-42.2) turning cleanly before crossing curb (z = 9.2..38.0)
    { x0: -43.4, z0: 9.2, x1: -43.4, z1: 38.0, speed: 1.32 },
    { x0: -42.1, z0: 38.0, x1: -42.1, z1: 9.2, speed: 1.28 },
    // North of crossing (z = -16.0..-8.8)
    { x0: -45.6, z0: -16.0, x1: -45.6, z1: -8.8, speed: 1.18 },
    { x0: -43.6, z0: -8.8, x1: -43.6, z1: -16.0, speed: 1.22 },
    // East side of z = -17 boulevard (x = 48..92, clear of Omarchy Tower & capacitors)
    { x0: 48.0, z0: -15.9, x1: 92.0, z1: -15.9, speed: 1.35 },
    { x0: 92.0, z0: -18.1, x1: 48.0, z1: -18.1, speed: 1.42 },
    // West side of z = -17 boulevard (x = -92..-50)
    { x0: -92.0, z0: -15.9, x1: -50.0, z1: -15.9, speed: 1.30 },
    { x0: -50.0, z0: -18.1, x1: -92.0, z1: -18.1, speed: 1.36 },
    // Central south connector from ramp foot (z=38) to Omarchy sidewalk north of Cybercab lane
    { x0: -1.1, z0: 37.8, x1: -1.1, z1: 43.95, speed: 1.24 },
    { x0: 1.1, z0: 43.95, x1: 1.1, z1: 37.8, speed: 1.20 },
  ];

  for (const seg of omExtraSegments) {
    cast.push({
      id: `om-st-${nextId++}`,
      role: 'segment',
      boardId: 'om',
      boardIdx: 0,
      ...seg,
      pauseSec: 1.2,
      yMode: 'ground',
      phaseSec: rng() * 50,
      style: makeStyle(rng, 'om'),
    });
  }

  // 7. WINDOWS & DGX CLEAR SIDE AVENUES (local x = ±104 ± 1.0, clear of all blocks and rails)
  const sideAvenues = [
    // Windows west/east clear avenues (z = 14..84)
    { bIdx: 1, x0: 360 - 105.0, z0: 14, x1: 360 - 105.0, z1: 84, speed: 1.38 },
    { bIdx: 1, x0: 360 - 103.0, z0: 84, x1: 360 - 103.0, z1: 14, speed: 1.32 },
    { bIdx: 1, x0: 360 + 105.0, z0: 14, x1: 360 + 105.0, z1: 84, speed: 1.35 },
    { bIdx: 1, x0: 360 + 103.0, z0: 84, x1: 360 + 103.0, z1: 14, speed: 1.41 },
    // DGX clear north-south avenues at local x = ±104 (local z = 14..38 and -38..-14; no z=44 on DGX!)
    { bIdx: 3, x0: -105.0, z0: -288 + 14, x1: -105.0, z1: -288 + 38, speed: 1.30 },
    { bIdx: 3, x0: 105.0, z0: -288 - 38, x1: 105.0, z1: -288 - 14, speed: 1.34 },
  ];

  for (const seg of sideAvenues) {
    const b = boards[seg.bIdx];
    cast.push({
      id: `${b.id}-ave-${nextId++}`,
      role: 'segment',
      boardId: b.id,
      boardIdx: seg.bIdx,
      ...seg,
      pauseSec: 1.1,
      yMode: 'ground',
      phaseSec: rng() * 60,
      style: makeStyle(rng, b.id),
    });
  }

  // 8. SEATED STREET BENCH COMMUTERS (Omarchy south boulevard benches at x = 20.35 & 54.35, z = 48.04)
  // Seated comfortably on wooden bench slats (seat top y = 0.612) facing north across the z = 44 avenue.
  const benchSpecs = [
    {
      x: 19.75,
      z: 47.88,
      baseYaw: Math.PI + 0.08,
      overrides: {
        coatColor: '#3f566b',
        shirtColor: '#e4ddd0',
        longCoat: false,
        archetype: 1,
        hasScarf: true,
        scarfColor: '#e2a854',
        bagType: 'satchel',
        satchelMode: 'crossbody',
        bagColor: '#6d4d38',
        trouserColor: '#2e3642',
        shoeStyle: 'oxford',
        shoeColor: '#45352b',
        heightScale: 1.01,
      },
    },
    {
      x: 54.65,
      z: 47.92,
      baseYaw: Math.PI - 0.12,
      overrides: {
        coatColor: '#b98f5c',
        shirtColor: '#2c3440',
        longCoat: true,
        archetype: 3,
        longHair: true,
        hasScarf: false,
        bagType: 'none',
        trouserColor: '#344150',
        shoeStyle: 'boot',
        shoeColor: '#2c2928',
        heightScale: 0.96,
      },
    },
  ];

  for (const spec of benchSpecs) {
    cast.push({
      id: `om-bench-${nextId++}`,
      role: 'bench-seated',
      boardId: 'om',
      boardIdx: 0,
      x: spec.x,
      z: spec.z,
      y: 0,
      seatHeight: 0.612,
      baseYaw: spec.baseYaw,
      idleStyle: 'seated',
      phaseSec: rng() * 40,
      style: makeStyle(rng, 'om', spec.overrides),
    });
  }

  // 9. SEATED OMARCHY PLATFORM BENCH COMMUTERS (appended strictly at end of cast to preserve tram indexes!)
  // Benches centered at x = -12.9 & +8.9, z = 6.70, platform floor y = 4.9, seat height = 0.485 m, backs at z = 6.98.
  const platformBenchSpecs = [
    {
      x: -12.75,
      z: 6.66,
      baseYaw: Math.PI - 0.08,
      overrides: {
        coatColor: '#465e6d',
        shirtColor: '#e5dfd2',
        trouserColor: '#2c333f',
        longCoat: false,
        archetype: 1,
        hasScarf: true,
        scarfColor: '#d9a458',
        bagType: 'satchel',
        satchelMode: 'crossbody',
        bagColor: '#694732',
        shoeStyle: 'oxford',
        shoeColor: '#44342a',
        heightScale: 1.00,
        phaseOffset: 0.25, // holds phone comfortably while waiting for tram
      },
    },
    {
      x: 8.75,
      z: 6.66,
      baseYaw: Math.PI + 0.10,
      overrides: {
        coatColor: '#9e5347',
        shirtColor: '#2d3744',
        trouserColor: '#303945',
        longCoat: true,
        archetype: 3,
        longHair: true,
        hasScarf: false,
        bagType: 'none',
        shoeStyle: 'boot',
        shoeColor: '#2c2928',
        heightScale: 0.97,
        phaseOffset: 0.72, // relaxed seated commuter watching the tracks & trains
      },
    },
  ];

  for (const spec of platformBenchSpecs) {
    cast.push({
      id: `om-plat-bench-${nextId++}`,
      role: 'bench-seated',
      boardId: 'om',
      boardIdx: 0,
      x: spec.x,
      z: spec.z,
      y: PLATFORM,
      seatHeight: 0.485,
      baseYaw: spec.baseYaw,
      idleStyle: 'seated',
      phaseSec: rng() * 40,
      style: makeStyle(rng, 'om', spec.overrides),
    });
  }

  return cast;
}

/**
 * Evaluates a commuter's exact deterministic world transform, velocity, arc distance,
 * head glance, and visibility scale at absolute time `t`.
 */
export function sampleCommuterState(agent, time) {
  if (agent.role === 'hero-crossing') {
    const localT = mod(time + agent.timeOffset, HERO_CYCLE);
    const sCenter = HERO_CROSSING_S + (localT - HERO_CROSS_TIME) * HERO_SPEED + agent.leadOffset;
    const sample = samplePath(HERO_PATH, sCenter);

    // Offset laterally perpendicular to path tangent (right-hand normal: (-dz, dx))
    const perpX = -sample.dz;
    const perpZ = sample.dx;
    const x = sample.x + perpX * agent.lateralOffset;
    const z = sample.z + perpZ * agent.lateralOffset;

    // Gentle fade-scale only at far off-camera endpoints (>50m away from crossing)
    const edgeIn = clamp(localT / 0.9, 0, 1);
    const edgeOut = clamp((HERO_CYCLE - localT) / 0.9, 0, 1);
    const visibilityScale = Math.min(edgeIn, edgeOut);

    // Subtle human story: as they approach and step onto the zebra crossing (localT 46.5..50.2),
    // glance left (+yaw) toward the yielding Amber Line 01 tram stopped at x = -47!
    let lookYaw = 0;
    if (localT > 45.8 && localT < 50.6) {
      const u = (localT - 45.8) / (50.6 - 45.8);
      lookYaw = Math.sin(u * Math.PI) * (agent.sideIdx === 0 ? 0.42 : 0.34);
    } else if (agent.sideIdx === 0) {
      // Casual conversational micro-glance toward companion
      lookYaw = -0.14 * Math.max(0, Math.sin(time * 0.55 + agent.pair));
    } else {
      lookYaw = 0.14 * Math.max(0, Math.sin(time * 0.55 + agent.pair + 0.4));
    }

    const cycleIdx = Math.floor((time + agent.timeOffset) / HERO_CYCLE);
    const arcDist = cycleIdx * (HERO_CYCLE * HERO_SPEED) + localT * HERO_SPEED + agent.leadOffset;

    return {
      x,
      y: crossingSurfaceY(x, z),
      z,
      heading: sample.heading,
      speed: HERO_SPEED,
      arcDist,
      lookYaw,
      lookPitch: 0,
      idleStyle: 'stand',
      visibilityScale,
    };
  }

  if (agent.role === 'platform-idle') {
    const b = boards[agent.boardIdx];
    const y = PLATFORM;

    // React subtly to an approaching train on this station's loop!
    let lookYaw = 0;
    let lookPitch = 0;
    const localStep = mod(time, STEP);
    if (agent.boardIdx === 0 && localStep > 22.0 && localStep < 27.6) {
      // Tram is rolling in from west (-X) into Omarchy Central -> glance left (-X)
      const approach = Math.sin(((localStep - 22.0) / 5.6) * Math.PI);
      lookYaw = 0.45 * approach;
    } else if (agent.lookAtBoard) {
      // Periodically glance slightly right & up toward the station departure sign at x=4..8, z=3..4.2
      const glance = Math.max(0, Math.sin(time * 0.36 + agent.phaseSec));
      const toSignX = b.x + 6.0 - agent.x;
      const toSignZ = b.z + 3.6 - agent.z;
      const targetHeading = Math.atan2(toSignX, toSignZ);
      let delta = ((targetHeading - agent.baseYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      delta = clamp(delta, -0.68, 0.68);
      lookYaw = delta * glance * 0.85;
      lookPitch = -0.18 * glance;
    } else if (agent.idleStyle === 'converse') {
      lookYaw = Math.sin(time * 0.72 + agent.phaseSec) * 0.16;
      lookPitch = Math.sin(time * 0.45 + agent.phaseSec) * 0.05;
    }

    return {
      x: agent.x,
      y,
      z: agent.z,
      heading: agent.baseYaw,
      speed: 0,
      arcDist: 0,
      lookYaw,
      lookPitch,
      idleStyle: agent.idleStyle || 'stand',
      visibilityScale: 1,
    };
  }

  if (agent.role === 'bench-seated') {
    const lookYaw = Math.sin(time * 0.34 + agent.phaseSec) * 0.22;
    const lookPitch = Math.sin(time * 0.22 + agent.phaseSec) * 0.05;
    return {
      x: agent.x,
      y: agent.y ?? 0,
      z: agent.z,
      heading: agent.baseYaw,
      speed: 0,
      arcDist: 0,
      lookYaw,
      lookPitch,
      idleStyle: 'seated',
      seatHeight: agent.seatHeight ?? 0.612,
      visibilityScale: 1,
    };
  }

  // Standard 1D segment walker (platform stroll, ramp climb/descent, or boulevard walk)
  const dx = agent.x1 - agent.x0;
  const dz = agent.z1 - agent.z0;
  const len = Math.max(0.01, Math.hypot(dx, dz));
  const ux = dx / len;
  const uz = dz / len;

  const pp = samplePingPong(time, len, agent.speed, agent.pauseSec, agent.phaseSec);
  const x = agent.x0 + ux * pp.pos;
  const z = agent.z0 + uz * pp.pos;
  const heading = Math.atan2(ux * pp.dir, uz * pp.dir);

  let y = 0;
  if (agent.yMode === 'platform') {
    y = PLATFORM;
  } else if (agent.yMode === 'walkHeight') {
    const h = walkHeight(x, z);
    y = Number.isFinite(h) ? h : 0;
  }

  return {
    x,
    y,
    z,
    heading,
    speed: pp.speed,
    arcDist: pp.arcDist,
    lookYaw: 0,
    lookPitch: 0,
    idleStyle: 'stand',
    visibilityScale: 1,
  };
}

export function getSurfaceHeight(x, z, yMode) {
  if (yMode === 'platform') return PLATFORM;
  if (yMode === 'hero-crossing') return crossingSurfaceY(x, z);
  if (yMode === 'ground') return 0;
  const h = walkHeight(x, z);
  return Number.isFinite(h) ? h : 0;
}
