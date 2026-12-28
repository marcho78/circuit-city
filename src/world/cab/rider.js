/**
 * Circuit City — Two-Passenger Tesla Cybercab Occupants & 3-Point Seat Belts
 *
 * Public runtime contract:
 *   export function createCabRider(root, cab, quality)
 *     -> { update(passengers, time, turn, inside = false), dispose() }
 *
 * Seat & visibility rules:
 *   - Front row only (two distinct, stylish seated adult passengers; no driver, no rear seats).
 *   - Cab_Passenger_L (z = -0.36): player guest, visible only from outside (`passengers >= 1 && !inside`).
 *   - Cab_Passenger_R (z = +0.36): companion, always visible in paired mode (`passengers >= 2`),
 *     including inside first-person POV (`inside === true`).
 *   - Each named group (`Cab_Passenger_L`, `Cab_Passenger_R`) is positioned at its real seat anchor
 *     and updates its world matrix cleanly on every `update()` call.
 *   - Drives Codex's closeup portrait facial reaction contract (`closeup: true`, `pose.head.smile`,
 *     `pose.head.eyeX`, `pose.head.eyeY` in millimetres with ~130 ms pupil-lead gaze).
 *   - Real 3-point shoulder + lap seat belts anchored between the upper outer seat bolster guide,
 *     Claude's CC_CAB_Buckle_Red inner hip buckle ([0, 0.462, ±0.098]), and outer hip anchor,
 *     dynamically conforming to the posed chest/spine/pelvis bones.
 */

import * as T from 'three/webgpu'
import { vec3, vertexColor } from 'three/tsl'
import { group, PI } from '../../render/parts.js'
import { createPortraits } from '../commuters/portraits.js'
import { buildCommuterCast } from '../commuters/paths.js'
import { computeCommuterPose } from '../commuters/gait.js'
import { BONES, applyPoseToSkeleton, buildNearCommuterRig, createNearBodyMaterial } from '../commuters/anatomy.js'

const INTERACTION_T0 = 82.125 // Hero 2-second film close-up start (82.125..84.125)
const CYCLE_PERIOD = 12.85    // Repeats smoothly; aligns t=31.72 review stills right on peak interaction (~1.0 s)

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Tailors each passenger's private skinned geometry for close-up cabin viewing:
 *  1) For crew-neck knit (archetype 2), strips anatomy.js's rigid metallic front zipper boxes so
 *     the torso renders as a clean, seamless ribbed crew-neck sweater with zero chest protrusion.
 *  2) Uses the exact vertex roughness attribute (`aMat.x ~ 0.78`, inner shirt ONLY — never outer coat
 *     at `0.84..0.88`) to recess hidden inner-shirt vertices tucked beneath the outer shell, completely
 *     eliminating chest diamond poke-through at deep lounge recline regardless of dark/light colors.
 *  3) Replaces anatomy.js's coarse upper-chest collarbone skin smear and gently lowers the front
 *     collar rim (~1.2–1.5 cm scoop) so 2–3 cm of clean, natural neck shows above both collars.
 */
function refineCabinWardrobe(geometry, { shirtHex, skinHex, coatHex, stripZipper = false }) {
  const pos = geometry.attributes.position
  const col = geometry.attributes.color
  const mat = geometry.attributes.aMat
  if (!pos || !col || !mat) return

  const shirt = new T.Color(shirtHex)
  const shirtRim = shirt.clone().multiplyScalar(0.90)
  const skin = new T.Color(skinHex)
  const collarDark = new T.Color(coatHex).multiplyScalar(0.76)

  // 1. Strip rigid metallic front zipper bar + pull tab on archetype 2 -> pure ribbed crew-neck knit
  if (stripZipper && geometry.index) {
    const idx = geometry.index.array
    const isZipVert = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const metal = mat.getY(i)
      if (metal > 0.70 && y > 0.84 && y < 1.44 && Math.abs(x) < 0.032 && z > 0.115) {
        isZipVert[i] = 1
      }
    }
    const kept = []
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2]
      if (isZipVert[a] || isZipVert[b] || isZipVert[c]) continue
      kept.push(a, b, c)
    }
    geometry.setIndex(kept)
  }

  let posChanged = false
  let colChanged = false

  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    if (y < 0.86 || y > 1.45) continue

    const rough = mat.getX(i)
    const fabricKind = mat.getZ(i)
    const isInnerShirt = rough > 0.74 && rough < 0.81 && fabricKind > 0.5 && Math.abs(x) < 0.19
    const isInnerSkinV = rough > 0.54 && rough < 0.62 && fabricKind < 0.2 && y >= 1.34 && Math.abs(x) < 0.14 && z > 0.01

    // 2. Replace upper-chest collarbone skin bleed on inner-shirt loft with clean tailored neckline
    if (isInnerSkinV) {
      const r = col.getX(i), g = col.getY(i), b = col.getZ(i)
      const sdr = r - skin.r, sdg = g - skin.g, sdb = b - skin.b
      if (sdr * sdr + sdg * sdg + sdb * sdb < 0.025) {
        const c = stripZipper ? collarDark : (y > 1.40 ? shirtRim : shirt)
        col.setXYZ(i, c.r, c.g, c.b)
        colChanged = true
      }
    }

    // 3. Recess hidden inner-shirt vertices strictly via roughness (NEVER touches outer coat at rough >= 0.84!)
    if (isInnerShirt && y <= 1.385 && z > 0.01) {
      const openHalfX = !stripZipper && y > 1.165 ? smooth(1.165, 1.425, y) * 0.068 : 0
      if (stripZipper || Math.abs(x) > openHalfX) {
        x *= 0.84
        z *= 0.74
        posChanged = true
      }
    }

    // 4. Gently lower the front collar rim so ~2 cm of natural neck shows cleanly (never giraffe-long or buried)
    if (y > 1.375 && Math.abs(x) < 0.12) {
      const rimT = smooth(1.375, 1.428, y)
      const frontBias = clamp((z + 0.02) / 0.085, 0.25, 1.0)
      const drop = (stripZipper ? 0.010 : 0.012) * rimT * frontBias
      if (drop > 1e-4) {
        y -= drop
        posChanged = true
      }
    }

    if (posChanged) pos.setXYZ(i, x, y, z)
  }

  if (colChanged) col.needsUpdate = true
  if (posChanged) {
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
}

/**
 * Evaluates a dynamic flat ribbon mesh along a smooth Catmull-Rom curve.
 * Pre-allocates geometry once and updates vertex positions/normals in place (zero GC in update()).
 */
function createBeltRibbon(name, material, segs = 20, halfWidth = 0.019, halfThick = 0.0016) {
  const rings = segs + 1
  const vertsPerRing = 4 // top-left, top-right, bot-right, bot-left
  const positions = new Float32Array(rings * vertsPerRing * 3)
  const indices = []

  for (let i = 0; i < segs; i += 1) {
    const a = i * 4
    const b = (i + 1) * 4
    indices.push(a + 0, a + 1, b + 1, a + 0, b + 1, b + 0)
    indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1)
    indices.push(a + 2, a + 3, b + 3, a + 2, b + 3, b + 2)
    indices.push(a + 3, a + 0, b + 0, a + 3, b + 0, b + 3)
  }
  indices.push(0, 3, 2, 0, 2, 1)
  const last = segs * 4
  indices.push(last + 0, last + 1, last + 2, last + 0, last + 2, last + 3)

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setIndex(indices)

  const mesh = new T.Mesh(geo, material)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.castShadow = false
  mesh.receiveShadow = true

  const pArr = []
  const nArr = []
  const tan = new T.Vector3()
  const norm = new T.Vector3()
  const sideVec = new T.Vector3()
  const tmp = new T.Vector3()

  function sampleCR(pts, u, out) {
    const n = pts.length
    const scaled = u * (n - 1)
    const i = clamp(Math.floor(scaled), 0, n - 2)
    const t = scaled - i
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(n - 1, i + 2)]
    const t2 = t * t
    const t3 = t2 * t
    out.set(
      0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
    )
    return out
  }

  for (let i = 0; i < rings; i += 1) {
    pArr.push(new T.Vector3())
    nArr.push(new T.Vector3())
  }

  function setFromPoints(ctrlPts, ctrlNorms) {
    for (let i = 0; i < rings; i += 1) {
      const u = i / segs
      sampleCR(ctrlPts, u, pArr[i])
      const s = u * (ctrlNorms.length - 1)
      const k = clamp(Math.floor(s), 0, ctrlNorms.length - 2)
      const f = s - k
      nArr[i].copy(ctrlNorms[k]).lerp(ctrlNorms[k + 1], f).normalize()
    }

    const posAttr = geo.attributes.position
    for (let i = 0; i < rings; i += 1) {
      const prev = pArr[Math.max(0, i - 1)]
      const next = pArr[Math.min(segs, i + 1)]
      tan.subVectors(next, prev)
      if (tan.lengthSq() < 1e-10) tan.set(0, -1, 0)
      else tan.normalize()

      norm.copy(nArr[i]).addScaledVector(tan, -nArr[i].dot(tan))
      if (norm.lengthSq() < 1e-8) norm.set(1, 0, 0)
      else norm.normalize()

      sideVec.crossVectors(tan, norm).normalize()

      const c = pArr[i]
      const base = i * 4
      tmp.copy(c).addScaledVector(sideVec, -halfWidth).addScaledVector(norm, halfThick)
      posAttr.setXYZ(base + 0, tmp.x, tmp.y, tmp.z)
      tmp.copy(c).addScaledVector(sideVec, halfWidth).addScaledVector(norm, halfThick)
      posAttr.setXYZ(base + 1, tmp.x, tmp.y, tmp.z)
      tmp.copy(c).addScaledVector(sideVec, halfWidth).addScaledVector(norm, -halfThick)
      posAttr.setXYZ(base + 2, tmp.x, tmp.y, tmp.z)
      tmp.copy(c).addScaledVector(sideVec, -halfWidth).addScaledVector(norm, -halfThick)
      posAttr.setXYZ(base + 3, tmp.x, tmp.y, tmp.z)
    }

    posAttr.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }

  function dispose() {
    geo.dispose()
  }

  return { mesh, setFromPoints, dispose }
}

/**
 * Builds the 3-point seat belt hardware & live bone-conforming webbing for one front seat,
 * positioned cleanly in `Cab_Passenger_{L,R}` local coordinates relative to `seatOrigin`.
 */
function createSeatBelt(parent, side, seatOrigin, disposables) {
  const s = side === 'R' ? 1 : -1 // +1 right curb (+Z), -1 left (-Z)
  const beltGroup = group(parent, 'Cab_Belt_' + side)

  const toLocal = (cx, cy, cz) => new T.Vector3(cx - seatOrigin.x, cy - seatOrigin.y, cz - seatOrigin.z)

  const webbingMat = new T.MeshStandardMaterial({
    name: 'Cab Seatbelt Webbing ' + side,
    color: '#252b34',
    emissive: '#0c1016',
    emissiveIntensity: 0.45,
    roughness: 0.80,
    metalness: 0.05,
  })
  const steelMat = new T.MeshStandardMaterial({
    name: 'Cab Seatbelt Steel ' + side,
    color: '#b4bcc6',
    roughness: 0.26,
    metalness: 0.84,
  })
  const housingMat = new T.MeshStandardMaterial({
    name: 'Cab Seatbelt Housing ' + side,
    color: '#191e26',
    roughness: 0.44,
    metalness: 0.22,
  })
  disposables.push(webbingMat, steelMat, housingMat)

  // 1. Seat-integrated upper shoulder guide bezel flush on the outer seat shoulder bolster crest
  const guidePos = toLocal(-0.236, 0.996, s * 0.464)
  const guideGeo = new T.BoxGeometry(0.030, 0.015, 0.048)
  const guideMesh = new T.Mesh(guideGeo, housingMat)
  guideMesh.name = 'Cab_Belt_Guide_' + side
  guideMesh.position.copy(guidePos)
  guideMesh.rotation.set(0, s * -0.14, 0.30)
  beltGroup.add(guideMesh)
  disposables.push(guideGeo)

  // 2. Brushed steel latch tongue + dark grip shroud seated directly into Claude's CC_CAB_Buckle_Red ([0, 0.462, ±0.098])
  const bucklePos = toLocal(0.010, 0.492, s * 0.099)
  const tongueGeo = new T.BoxGeometry(0.026, 0.026, 0.005)
  const tongueMesh = new T.Mesh(tongueGeo, steelMat)
  tongueMesh.name = 'Cab_Belt_Tongue_' + side
  tongueMesh.position.copy(toLocal(0.001, 0.474, s * 0.098))
  tongueMesh.rotation.set(s * -0.18, 0, 0.14)
  beltGroup.add(tongueMesh)

  const shroudGeo = new T.BoxGeometry(0.042, 0.038, 0.013)
  const shroudMesh = new T.Mesh(shroudGeo, housingMat)
  shroudMesh.position.copy(toLocal(0.006, 0.494, s * 0.104))
  shroudMesh.rotation.set(s * -0.26, 0, 0.18)
  beltGroup.add(shroudMesh)
  disposables.push(tongueGeo, shroudGeo)

  // 3. Outer lower hip anchor tucked cleanly into the outer lower seat bolster
  const outerHipAnchor = toLocal(-0.068, 0.432, s * 0.548)

  // 4. Dynamic shoulder & lap webbing ribbons (38 mm wide x 3.2 mm thick)
  const shoulderRibbon = createBeltRibbon('Cab_Belt_Shoulder_' + side, webbingMat, 26, 0.019, 0.0016)
  const lapRibbon = createBeltRibbon('Cab_Belt_Lap_' + side, webbingMat, 14, 0.019, 0.0016)
  beltGroup.add(shoulderRibbon.mesh, lapRibbon.mesh)
  disposables.push(shoulderRibbon, lapRibbon)

  // 7-point continuous over-the-shoulder spline: hugs over the rounded shoulder dome, collarbone,
  // upper chest/lapel, sternum, and lower inner waist all the way into the inboard red buckle with zero gaps!
  const shPts = Array.from({ length: 7 }, () => new T.Vector3())
  const shNorms = [
    new T.Vector3(0.42, 0.88, s * 0.12).normalize(),
    new T.Vector3(0.24, 0.96, s * 0.08).normalize(),
    new T.Vector3(0.76, 0.64, s * 0.10).normalize(),
    new T.Vector3(0.96, 0.26, s * 0.08).normalize(),
    new T.Vector3(0.98, 0.14, -s * 0.10).normalize(),
    new T.Vector3(0.86, 0.06, -s * 0.50).normalize(),
    new T.Vector3(0.55, 0.12, -s * 0.82).normalize(),
  ]

  const lapPts = Array.from({ length: 5 }, () => new T.Vector3())
  const lapNorms = [
    new T.Vector3(0.45, 0.35, -s * 0.82).normalize(),
    new T.Vector3(0.70, 0.64, -s * 0.32).normalize(),
    new T.Vector3(0.65, 0.76, 0.0).normalize(),
    new T.Vector3(0.68, 0.62, s * 0.38).normalize(),
    new T.Vector3(0.35, 0.25, s * 0.90).normalize(),
  ]

  function fromBone(boneMat, lx, ly, lz, out) {
    return out.set(lx, ly, lz).applyMatrix4(boneMat)
  }

  function update(pelvisToRider, spineToRider, chestToRider) {
    // In character bind frame: +X = character left (car -Z), +Y = up, +Z = forward (car +X).
    // Outer shoulder = -s in character local X, inner hip buckle = +s in character local X.
    // CHEST bone sits at y=1.215, SPINE bone at y=1.030: every station clears the outer coat & lapel by 4-7 mm.
    shPts[0].copy(guidePos)
    fromBone(chestToRider, -s * 0.094, 0.186, 0.014, shPts[1])  // snugly over top of trapezius/shoulder crest
    fromBone(chestToRider, -s * 0.082, 0.143, 0.114, shPts[2])  // cleanly over front collarbone / deltoid slope
    fromBone(chestToRider, -s * 0.044, 0.070, 0.145, shPts[3])  // proud over upper chest & blazer lapel (zero split!)
    fromBone(chestToRider,  s * 0.026, -0.016, 0.148, shPts[4]) // flat across center sternum
    fromBone(spineToRider,  s * 0.118, -0.014, 0.146, shPts[5]) // continuous across inner waist toward buckle
    shPts[6].copy(bucklePos)
    shoulderRibbon.setFromPoints(shPts, shNorms)

    lapPts[0].copy(bucklePos)
    fromBone(pelvisToRider, s * 0.126, 0.070, 0.130, lapPts[1])
    fromBone(pelvisToRider, 0.0, 0.082, 0.156, lapPts[2])
    fromBone(pelvisToRider, -s * 0.126, 0.066, 0.128, lapPts[3])
    lapPts[4].copy(outerHipAnchor)
    lapRibbon.setFromPoints(lapPts, lapNorms)
  }

  return { group: beltGroup, update }
}

/**
 * Evaluates the synchronized two-passenger interaction, genuine ~0.95-1.05 rad passenger-to-passenger
 * head turns (turning briskly past the centered camera axis so they NEVER stare into the lens!),
 * ~130 ms pupil lead, smile arc (0.08 -> 0.88 -> 0.35), and conversational gesture envelope.
 * Anchored at film t = 82.125..84.125 and repeating cleanly on a shared 12.85 s natural cycle.
 *
 * Character local frame:
 *   +yaw / +eyeX -> character left = car -Z (toward L / left window)
 *   -yaw / -eyeX -> character right = car +Z (toward R / right window)
 */
function evaluateCabinPerformance(time, right, cornerYaw) {
  const u = ((time - INTERACTION_T0) % CYCLE_PERIOD + CYCLE_PERIOD) % CYCLE_PERIOD

  if (right) {
    // --- Passenger R (right seat, blue crew-neck knit + wristwatch) ---
    // 1. Eyes lead ~130 ms toward L (+eyeX), then head turns crisply past the 0.42 rad camera lens
    //    all the way to ~+1.02 rad (+58 deg) to make genuine eye contact with L!
    const eyeTowardL = smooth(0.04, 0.24, u) * (1 - smooth(1.52, 1.92, u))
    const headTowardL = smooth(0.16, 0.56, u) * (1 - smooth(1.62, 2.18, u))
    const nodR = 0.048 * Math.sin(clamp((u - 0.52) / 0.96, 0, 1) * PI)

    // Wide inward open-palm gesture (outer right arm, elbow nearer door) reserved strictly for this 2s window
    const gesture = smooth(0.20, 0.56, u) * (1 - smooth(1.38, 1.86, u))

    // Ambient road / display / right-window looks outside the hero interaction window
    const eyeScreen = smooth(5.75, 5.98, u) * (1 - smooth(7.45, 7.85, u))
    const headScreen = smooth(5.88, 6.45, u) * (1 - smooth(7.58, 8.20, u))
    const eyeWin = smooth(9.10, 9.35, u) * (1 - smooth(10.75, 11.20, u))
    const headWin = smooth(9.23, 9.85, u) * (1 - smooth(10.88, 11.55, u))

    const headYaw =
      -0.04 +
      1.06 * headTowardL +
      0.16 * headScreen -
      0.42 * headWin +
      0.030 * Math.sin(time * 0.44 + 0.5) +
      cornerYaw

    // Softened natural chin (+0.055 base) + subtle approving nod + gentle display glance
    const headPitch =
      0.055 +
      nodR +
      0.068 * headScreen +
      0.015 * Math.cos(time * 0.52 + 0.4)

    const headRoll = 0.048 * headTowardL - 0.022 * headWin + Math.sin(time * 0.34 + 1.0) * 0.012
    const torsoYaw = 0.16 * headTowardL - 0.04 * headWin

    // Pupils lead ~130 ms to +3.8 mm inward to lock onto L across the cabin, then ease back toward center
    const socialEyeR = eyeTowardL * 3.80
    const eyeX = clamp(
      socialEyeR +
        (eyeScreen - 0.55 * headScreen) * 2.2 -
        (eyeWin - 0.65 * headWin) * 3.4 +
        cornerYaw * 4.5,
      -4.3,
      4.3,
    )
    const eyeY = clamp(
      0.35 * eyeTowardL - 0.85 * eyeScreen + 0.25 * eyeWin + Math.sin(time * 0.65) * 0.12,
      -2.0,
      2.0,
    )

    // Warm conversational smile: starts 0.08, warms to 0.72 during exchange, settles cleanly to 0.35 by u=2.0
    const rise = smooth(0.24, 0.86, u)
    const settle = smooth(1.42, 1.98, u)
    const fadeOut = smooth(4.6, 6.2, u)
    const smile = clamp(0.08 + 0.64 * rise - 0.37 * settle - 0.27 * fadeOut, 0.08, 0.95)

    return { headYaw, headPitch, headRoll, torsoYaw, eyeX, eyeY, smile, gesture, u }
  }

  // --- Passenger L (left seat, tailored emerald-teal blazer) ---
  // 1. Responds warmly to R: eyes lead ~130 ms toward R (-eyeX), then head turns crisply past
  //    the -0.42 rad camera axis all the way to ~-0.98 rad (-56 deg) to look genuinely AT R!
  const eyeToR = smooth(0.28, 0.48, u) * (1 - smooth(1.22, 1.44, u))
  const headToR = smooth(0.40, 0.78, u) * (1 - smooth(1.30, 1.66, u))
  const nodL = 0.045 * Math.sin(clamp((u - 0.70) / 0.76, 0, 1) * PI)

  // 2. Then glides smoothly past forward out through her left side window (+0.78 rad = +45 deg left!)
  const eyeToWin = smooth(1.34, 1.56, u) * (1 - smooth(2.45, 3.05, u))
  const headToWin = smooth(1.47, 1.98, u) * (1 - smooth(2.58, 3.45, u))

  // Ambient center-screen look later in the cycle
  const eyeScreen = smooth(6.50, 6.72, u) * (1 - smooth(8.10, 8.55, u))
  const headScreen = smooth(6.63, 7.18, u) * (1 - smooth(8.23, 8.85, u))

  const headYaw =
    0.04 -
    1.02 * headToR +
    0.74 * headToWin -
    0.16 * headScreen +
    0.028 * Math.sin(time * 0.40 + 2.6) +
    cornerYaw

  const headPitch =
    0.055 +
    nodL -
    0.024 * headToWin +
    0.065 * headScreen +
    0.015 * Math.cos(time * 0.48 + 2.1)

  const headRoll = -0.042 * headToR + 0.030 * headToWin + Math.sin(time * 0.31 + 3.1) * 0.012
  const torsoYaw = -0.14 * headToR + 0.08 * headToWin

  // Pupils lead ~130 ms to -3.8 mm inward to meet R's gaze, then lead +3.6 mm out side window & ease on settle
  const inwardToR = -eyeToR * 3.80
  const outToWin = eyeToWin * (3.60 - 2.65 * headToWin)
  const eyeX = clamp(
    inwardToR + outToWin - (eyeScreen - 0.55 * headScreen) * 2.2 + cornerYaw * 4.5,
    -4.3,
    4.3,
  )
  const eyeY = clamp(
    0.35 * eyeToR + 0.45 * eyeToWin - 0.85 * eyeScreen + Math.sin(time * 0.60 + 1.4) * 0.12,
    -2.0,
    2.0,
  )

  // Signature responsive smile: starts 0.08, peaks 0.88 responding to R (~u=1.05), settles smoothly to 0.35 by u=2.0
  const bloom = smooth(0.46, 1.02, u)
  const settle = smooth(1.36, 1.98, u)
  const fadeOut = smooth(4.8, 6.4, u)
  const smile = clamp(0.08 + 0.80 * bloom - 0.53 * settle - 0.27 * fadeOut, 0.08, 0.95)

  return { headYaw, headPitch, headRoll, torsoYaw, eyeX, eyeY, smile, gesture: 0, u }
}

/**
 * Creates the two front-row Cybercab adult passengers (`Cab_Passenger_L` and `Cab_Passenger_R`).
 *
 * @param {T.Object3D} root Cybercab root group
 * @param {object} cab Parsed art/claude/cab/cab.json contract
 * @param {string} [quality='high'] Quality tier ('low' | 'medium' | 'high')
 */
export function createCabRider(root, cab, quality = 'high') {
  const cast = buildCommuterCast()
  const guests = ['L', 'R'].map((side) => createPassenger(root, cab, quality, side, cast))

  return {
    update(passengers = 0, time = 0, turn = 0, inside = false) {
      const count = passengers >= 2 ? 2 : passengers >= 1 ? 1 : 0
      root.updateWorldMatrix(true, false)
      guests[0].update(count >= 1 && !inside, time, turn)
      guests[1].update(count === 2, time, turn)
    },
    dispose() {
      for (const guest of guests) guest.dispose()
    },
  }
}

function createPassenger(root, cab, quality, side, cast) {
  const right = side === 'R'
  const s = right ? 1 : -1 // +1 = right curb (+Z), -1 = left (-Z)

  // Fit precisely into Claude's v2 sculpted lounge seat (cushion top y = 0.43..0.447 above floorY = 0.24,
  // backrest reclined 18.8 deg, head target [-0.177, 1.167], headTop 1.287, roof ~1.36):
  // Hips rest directly on the sculpted pearl cushion (cushionHeight = 0.198) while shoulders & upper back
  // cradle flush against the pearl backrest with natural 2-3 cm visible neck and ~7.5 cm roof headroom.
  const floorY = cab?.seats?.floorY ?? 0.24
  const seat = cab?.seats?.[side] ?? { hip: [0.05, 0.45, s * 0.36], seatPanY: 0.37 }
  const seatOrigin = new T.Vector3(seat.hip[0] - 0.110, floorY, seat.hip[2])
  const cushionHeight = Math.max(seat.seatPanY - floorY, 0.198)

  const rider = group(root, 'Cab_Passenger_' + side)
  rider.position.copy(seatOrigin)
  rider.updateMatrix()

  const portrait = createPortraits(rider, { quality, cabin: true, closeup: true })
  const clothes = createNearBodyMaterial()
  clothes.emissiveNode = clothes.emissiveNode.add(vertexColor().rgb.mul(vec3(0.28, 0.21, 0.16)))
  const disposables = [clothes]

  // Two distinct modern adult outfits without scarves (so 3-point seat belts lie sleek and flat),
  // fuller ~0.93 torso width, softened whites, varied silhouettes:
  //   R (companion): deep dusk-blue fine-knit crew neck (zipper stripped -> pure knit) + wristwatch
  //   L (player guest): stylish deep emerald-teal tailored blazer with contrasting softened oatmeal-ivory neckline
  // phaseOffset >= 0.64 ensures seated mode never triggers gait.js's phantom smartphone pose.
  const style = right
    ? {
        ...cast[0].style,
        bagType: 'none',
        longCoat: false,
        longHair: false,
        hasScarf: false,
        hasWatch: true,
        archetype: 2, // ribbed crew-neck sweater knit (metallic zipper stripped in refineCabinWardrobe)
        coatColor: '#314968',
        shirtColor: '#2a3c54',
        trouserColor: '#232830',
        shoeColor: '#3c2b21',
        shoeStyle: 'oxford',
        hairColor: '#231b19',
        skinColor: '#b57b59',
        buildRatio: 1.02,
        widthScale: 0.94,
        heightScale: 0.955,
        phaseOffset: 0.64,
      }
    : {
        ...cast[11].style,
        bagType: 'none',
        longCoat: false,
        longHair: true,
        hasScarf: false,
        hasWatch: true,
        archetype: 1, // stylish tailored emerald-teal blazer with contrasting softened champagne-ivory neckline
        coatColor: '#245d58',
        shirtColor: '#dcd2c0', // softened warm oatmeal-ivory (never harsh blown-out white)
        trouserColor: '#252c36',
        shoeColor: '#2a2424',
        shoeStyle: 'boot',
        hairColor: '#3f281f',
        skinColor: '#cb906e',
        buildRatio: 0.95,
        widthScale: 0.915,
        heightScale: 0.940,
        phaseOffset: 0.79,
      }

  const faceId = right ? 0 : 4 // R: swept dark hair + dark glasses; L: wavy chestnut bob
  const rig = buildNearCommuterRig(style, clothes, { castShadow: false, hasPhoneProp: false })
  refineCabinWardrobe(rig.mesh.geometry, {
    shirtHex: style.shirtColor,
    skinHex: style.skinColor,
    coatHex: style.coatColor,
    stripZipper: right,
  })

  const body = rig.mesh
  body.name = 'Cab_Passenger_Body_' + side
  body.rotation.y = PI * 0.5
  body.position.set(0, 0, 0)
  body.scale.set(style.widthScale, style.heightScale, style.heightScale)
  body.visible = true
  body.updateMatrix()
  rider.add(body)

  const seatBelt = createSeatBelt(rider, side, seatOrigin, disposables)

  // Reusable scratch matrices (zero per-frame GC)
  const pelvisToBody = new T.Matrix4()
  const spineToBody = new T.Matrix4()
  const chestToBody = new T.Matrix4()
  const neckToBody = new T.Matrix4()
  const pelvisToRider = new T.Matrix4()
  const spineToRider = new T.Matrix4()
  const chestToRider = new T.Matrix4()

  function update(visible, time = 0, turn = 0) {
    rider.visible = visible
    if (!visible) {
      rider.updateMatrixWorld(false)
      return
    }

    const t = Number.isFinite(time) ? time : 0
    const k = Number.isFinite(turn) ? clamp(turn, -0.25, 0.25) : 0
    const cornerYaw = clamp(k * 2.4, -0.34, 0.34)
    const perf = evaluateCabinPerformance(t, right, cornerYaw)

    const pose = computeCommuterPose({
      time: t,
      phaseOffset: style.phaseOffset,
      idleStyle: 'seated',
      heightScale: style.heightScale,
      seatHeight: cushionHeight,
      recline: 0.300, // torsoLeanPitch = -0.355 rad (-20.3 deg): shoulders & back rest flush against pearl seat!
      legRoom: 0.225, // feet planted flat on carpet, knees comfortably clear of dash & floating display
      lookYaw: perf.headYaw,
      lookPitch: perf.headPitch,
    })

    // Subtle lateral inertial sway + warm social torso engagement + subtle breathing roll
    const cornerRoll = clamp(k * 0.42, -0.06, 0.06)
    const breathPhase = t * 1.48 + (right ? 0.3 : 2.5)
    const breathLift = Math.sin(breathPhase) * 0.0055
    pose.torso.rz += cornerRoll + Math.sin(breathPhase * 0.5) * 0.006
    pose.spine.rz += cornerRoll * 0.52
    pose.torso.yaw += perf.torsoYaw

    // Drive true body-local head gaze (overcoming tight clamps so ~0.95-1.05 rad social glance really turns to partner!)
    // plus Codex closeup facial reaction parameters (smile + mm eyeX/eyeY)
    pose.head.yaw = clamp(perf.headYaw, -1.25, 1.25)
    pose.head.rx = clamp(perf.headPitch, -0.20, 0.34)
    pose.head.rz = clamp(perf.headRoll + clamp(k * 0.18, -0.04, 0.04), -0.16, 0.16)
    pose.head.smile = perf.smile
    pose.head.eyeX = perf.eyeX
    pose.head.eyeY = perf.eyeY

    // Hands supported cleanly ON TOP OF upper thighs (zero thigh clipping!).
    // During the 2-second hero window, R gestures with his OUTER RIGHT ARM (elbow near the door side,
    // forearm & open palm sweeping INWARD (+upperYaw -> car -Z) toward L and the shared screen!).
    const drift = Math.sin(t * 0.52 + (right ? 0.7 : 2.4)) * 0.014
    const setLoungeArm = (arm, armSide, isOuter, gestureAmt = 0) => {
      // Base resting pose: elbow comfortably along side, palm resting cleanly ON TOP OF thigh
      // while keeping inner forearm gently clear of the inboard belt-to-buckle path!
      let upperPitch = (isOuter ? 0.15 : 0.17) + drift * (isOuter ? 1 : -0.7)
      let elbowBend = (isOuter ? 1.18 : 1.12) - drift * 0.45
      let abductRz = armSide * (isOuter ? 0.045 : 0.025)
      // In character frame: +X = car -Z, -X = car +Z.
      // For left arm (+1): negative upperYaw moves forearm inward toward torso center (-X);
      // for right arm (-1): positive upperYaw moves forearm inward toward torso center & L (+X = car -Z)!
      let upperYaw = -armSide * (isOuter ? 0.18 : 0.06)
      let forearmPronation = -armSide * (isOuter ? 0.62 : 0.74)
      let wristPitch = -0.04
      let wristYaw = armSide * 0.03
      let fingerCurl = isOuter ? 0.34 : 0.32
      let thumbPose = 'relaxed'

      // Wide expressive inward open-palm gesture for R's outer right arm (armSide = -1, elbow nearer door):
      // Keeps elbow resting near door side (abductRz negative -> car +Z) while rotating forearm + open palm
      // cleanly INWARD (+upperYaw -> car -Z) toward L and the shared screen!
      if (gestureAmt > 0.001) {
        const beat = Math.sin(perf.u * 4.4) * 0.055 * gestureAmt
        upperPitch += 0.21 * gestureAmt + beat * 0.35
        elbowBend += 0.42 * gestureAmt + beat
        abductRz = armSide * (0.045 + 0.075 * gestureAmt) // elbow stays relaxed near door side
        upperYaw = -armSide * (0.18 + 0.64 * gestureAmt)  // +0.82 rad on right arm -> sweeps clearly INWARD toward L & screen!
        // Open palm rotated upward & inward toward companion (supinate from pronated rest!)
        forearmPronation = -armSide * (0.62 - 1.55 * gestureAmt)
        wristPitch = -0.04 + 0.16 * gestureAmt + beat * 0.45
        wristYaw = -armSide * 0.12 * gestureAmt
        fingerCurl = 0.34 - 0.20 * gestureAmt
        thumbPose = gestureAmt > 0.25 ? 'gesture' : 'relaxed'
      }

      arm.upperPitch = upperPitch
      arm.forearmPitch = upperPitch + elbowBend
      arm.upperRx = -upperPitch
      arm.forearmRx = -arm.forearmPitch
      arm.abductRz = abductRz
      arm.upperYaw = upperYaw
      arm.forearmPronation = forearmPronation
      arm.wristPitch = wristPitch
      arm.wristYaw = wristYaw
      arm.fingerCurl = fingerCurl
      arm.thumbPose = thumbPose

      // Subtle asymmetric shoulder lift & breath
      arm.clavicleLift = breathLift * (isOuter ? 0.85 : 1.15) + (isOuter ? -0.003 : 0.004) + 0.009 * gestureAmt
      arm.clavicleProtract = (isOuter ? -0.002 : 0.004) + 0.012 * gestureAmt
    }

    // Character +1 = left arm (outer for L, inner resting arm w/ watch for R);
    // Character -1 = right arm (inner resting arm for L, outer door-side gesturing arm for R!)
    setLoungeArm(pose.leftArm, +1, !right, 0)
    setLoungeArm(pose.rightArm, -1, right, right ? perf.gesture : 0)

    applyPoseToSkeleton(rig.bones, pose, rig.dims)

    // Compute exact 2-bone curved spine matrices in body-local space so:
    // 1) Portrait neck rises cleanly 2-3 cm above the scooped collar (neck base still seated 2.5 cm inside collar!)
    // 2) Seat belt webbing tracks the posed chest/spine/pelvis bones millimeter-accurately
    const bPelvis = rig.bones[BONES.PELVIS]
    const bSpine = rig.bones[BONES.SPINE]
    const bChest = rig.bones[BONES.CHEST]
    const bNeck = rig.bones[BONES.NECK]
    bPelvis.updateMatrix()
    bSpine.updateMatrix()
    bChest.updateMatrix()
    bNeck.updateMatrix()

    pelvisToBody.copy(bPelvis.matrix)
    spineToBody.multiplyMatrices(pelvisToBody, bSpine.matrix)
    chestToBody.multiplyMatrices(spineToBody, bChest.matrix)
    neckToBody.multiplyMatrices(chestToBody, bNeck.matrix)

    // Balanced anatomical neck height above scooped collar (R lowered 9 mm from v5, L lowered 5 mm)
    pose.neck.x = neckToBody.elements[12]
    pose.neck.y = neckToBody.elements[13] + (right ? -0.003 : 0.001)
    pose.neck.z = neckToBody.elements[14] - 0.002

    // Transform bone frames into passenger-group space for 3-point seat belt webbing
    pelvisToRider.multiplyMatrices(body.matrix, pelvisToBody)
    spineToRider.multiplyMatrices(body.matrix, spineToBody)
    chestToRider.multiplyMatrices(body.matrix, chestToBody)
    seatBelt.update(pelvisToRider, spineToRider, chestToRider)

    portrait.begin(t)
    portrait.put(right ? 1 : 0, style, pose, body.matrix, faceId)
    portrait.end()

    // Ensure real world transforms on Cab_Passenger_L / Cab_Passenger_R and all child bones/meshes are fresh
    rider.updateMatrixWorld(true)
  }

  function dispose() {
    portrait.dispose()
    rig.dispose()
    for (const d of disposables) d.dispose()
    rider.removeFromParent()
  }

  return { update, dispose }
}
