/**
 * Circuit City — Tesla Cybercab Loop Route Geometry (Pure Math)
 *
 * Coordinate convention:
 *   +X = East  (angle = 0)
 *   +Z = South (angle = -PI / 2)
 *   +Y = Up
 *   Vehicle local frame: +X forward, +Y up, +Z right-hand curb
 *   Rotating local +X by rotation.y = angle yields forward = (cos(angle), 0, -sin(angle))
 *   Rotating local +Z by rotation.y = angle yields right   = (sin(angle), 0,  cos(angle))
 *
 * Clockwise filleted rounded rectangle loop (fillet radius R = 11 m):
 *   s = 0 at (-93, 45.75) heading East (angle = 0)
 *   1. North straight (Omarchy):   z = 45.75,  x: -93 -> +93   (186.00 m, angle = 0)
 *   2. NE corner arc (R = 11 m):   center (+93, 56.75),        angle: 0 -> -PI/2
 *   3. East straight:              x = +104,   z: 56.75 -> 186 (129.25 m, angle = -PI/2)
 *   4. SE corner arc (R = 11 m):   center (+93, 186.0),        angle: -PI/2 -> -PI
 *   5. South straight (Tesla FSD): z = 197.0,  x: +93 -> -93   (186.00 m, angle = PI)
 *   6. SW corner arc (R = 11 m):   center (-93, 186.0),        angle: -PI -> -3*PI/2 (+PI/2)
 *   7. West straight:              x = -104,   z: 186 -> 56.75 (129.25 m, angle = +PI/2)
 *   8. NW corner arc (R = 11 m):   center (-93, 56.75),        angle: +PI/2 -> 0
 *
 * Pure JS (zero Three.js or DOM imports) for deterministic Node testing and shared runtime use.
 */

const PI = Math.PI;
const HALF_PI = PI * 0.5;
const TAU = PI * 2;

export const CAB_LOOP = Object.freeze({
  xMin: -93,
  xMax: 93,
  xWest: -104,
  xEast: 104,
  zNorth: 45.75,
  zSouth: 197,
  radius: 11,
});

const R = CAB_LOOP.radius;
const L_EAST = CAB_LOOP.xMax - CAB_LOOP.xMin; // 186
const L_SOUTH = (CAB_LOOP.zSouth - R) - (CAB_LOOP.zNorth + R); // 129.25
const L_WEST = L_EAST; // 186
const L_NORTH = L_SOUTH; // 129.25
const L_ARC = HALF_PI * R; // 5.5 * PI (~17.27876 m)
const K_RIGHT = -1 / R; // d(angle)/ds < 0 for clockwise right turn

const CX_EAST = CAB_LOOP.xMax; // +93
const CX_WEST = CAB_LOOP.xMin; // -93
const CZ_NORTH = CAB_LOOP.zNorth + R; // 56.75
const CZ_SOUTH = CAB_LOOP.zSouth - R; // 186.0

// Segment cumulative arc-length boundaries
const S0 = 0;
const S1 = S0 + L_EAST;  // end of north (eastbound) straight
const S2 = S1 + L_ARC;   // end of NE corner
const S3 = S2 + L_SOUTH; // end of east (southbound) straight
const S4 = S3 + L_ARC;   // end of SE corner
const S5 = S4 + L_WEST;  // end of south (westbound) straight
const S6 = S5 + L_ARC;   // end of SW corner
const S7 = S6 + L_NORTH; // end of west (northbound) straight
const S8 = S7 + L_ARC;   // end of NW corner (= total length)

export const cabLength = S8;

/**
 * Normalizes any angle into (-PI, PI] for canonical heading comparisons.
 */
function normalizeAngle(a) {
  let r = ((a + PI) % TAU + TAU) % TAU - PI;
  if (r <= -PI + 1e-12) r = PI;
  return r;
}

/**
 * Wraps any distance s cleanly onto [0, cabLength).
 */
export function wrapCabDistance(distance) {
  const s = Number.isFinite(distance) ? distance : 0;
  return ((s % cabLength) + cabLength) % cabLength;
}

/**
 * Non-negative clockwise travel distance along the loop from fromS to toS.
 */
export function cabForwardDistance(fromS, toS) {
  return wrapCabDistance(toS - fromS);
}

/**
 * Evaluates exact position, yaw heading angle, and signed path curvature at arc-length `distance`.
 *
 * @param {number} distance Arc length along the loop in metres (wraps cleanly modulo cabLength).
 * @returns {{ x: number, z: number, angle: number, curvature: number }}
 */
export function cabRoute(distance) {
  const s = wrapCabDistance(distance);

  if (s < S1) {
    // 1. Eastbound along Omarchy z = 45.75
    const u = s - S0;
    return { x: CAB_LOOP.xMin + u, z: CAB_LOOP.zNorth, angle: 0, curvature: 0 };
  }
  if (s < S2) {
    // 2. NE right turn (0 -> -PI/2)
    const u = (s - S1) / R;
    const angle = -u;
    return {
      x: CX_EAST - R * Math.sin(angle),
      z: CZ_NORTH - R * Math.cos(angle),
      angle: normalizeAngle(angle),
      curvature: K_RIGHT,
    };
  }
  if (s < S3) {
    // 3. Southbound along x = +104
    const u = s - S2;
    return { x: CAB_LOOP.xEast, z: CZ_NORTH + u, angle: -HALF_PI, curvature: 0 };
  }
  if (s < S4) {
    // 4. SE right turn (-PI/2 -> -PI)
    const u = (s - S3) / R;
    const angle = -HALF_PI - u;
    return {
      x: CX_EAST - R * Math.sin(angle),
      z: CZ_SOUTH - R * Math.cos(angle),
      angle: normalizeAngle(angle),
      curvature: K_RIGHT,
    };
  }
  if (s < S5) {
    // 5. Westbound along Tesla FSD z = 197
    const u = s - S4;
    return { x: CAB_LOOP.xMax - u, z: CAB_LOOP.zSouth, angle: PI, curvature: 0 };
  }
  if (s < S6) {
    // 6. SW right turn (-PI -> +PI/2)
    const u = (s - S5) / R;
    const angle = -PI - u;
    return {
      x: CX_WEST - R * Math.sin(angle),
      z: CZ_SOUTH - R * Math.cos(angle),
      angle: normalizeAngle(angle),
      curvature: K_RIGHT,
    };
  }
  if (s < S7) {
    // 7. Northbound along x = -104
    const u = s - S6;
    return { x: CAB_LOOP.xWest, z: CZ_SOUTH - u, angle: HALF_PI, curvature: 0 };
  }

  // 8. NW right turn (+PI/2 -> 0) back into origin (-93, 45.75)
  const u = (s - S7) / R;
  const angle = HALF_PI - u;
  return {
    x: CX_WEST - R * Math.sin(angle),
    z: CZ_NORTH - R * Math.cos(angle),
    angle: normalizeAngle(angle),
    curvature: K_RIGHT,
  };
}

/**
 * Six ordered passenger stops along the Omarchy (eastbound z = 45.75) and
 * Tesla FSD (westbound z = 197) boulevards.
 */
const STOP_SPECS = [
  { name: 'Clock Terrace',  s: S0 + (-64 - CAB_LOOP.xMin) }, // x = -64, z = 45.75 (s = 29)
  { name: 'Central Arcade', s: S0 + (0   - CAB_LOOP.xMin) }, // x =   0, z = 45.75 (s = 93)
  { name: 'Archive Walk',   s: S0 + (64  - CAB_LOOP.xMin) }, // x = +64, z = 45.75 (s = 157)
  { name: 'Camera Works',   s: S4 + (CAB_LOOP.xMax - 64)  }, // x = +64, z = 197
  { name: 'Vision Plaza',   s: S4 + (CAB_LOOP.xMax - 0)   }, // x =   0, z = 197
  { name: 'West Circuit',   s: S4 + (CAB_LOOP.xMax - (-64)) }, // x = -64, z = 197
];

export const cabStops = Object.freeze(
  STOP_SPECS.map(({ name, s }) => {
    const p = cabRoute(s);
    return Object.freeze({
      name,
      s,
      x: p.x,
      z: p.z,
      angle: p.angle,
    });
  }),
);
