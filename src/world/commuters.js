/**
 * Circuit City — Art-Directed Articulated Commuters System
 *
 * Exports:
 *   createCommuters(world) -> { update(time), dispose() }
 *
 * Architecture:
 *   - Two-tier LOD with matching silhouettes & palettes (zero visual pop):
 *     1. Distant crowd (> 17 m normal / > 32 m hires): 17 dynamic InstancedMesh
 *        layers globally (<= 20 draw calls, <= 100k tris worst-case unculled).
 *     2. Near anatomical humans (<= 17 m normal / <= 32 m hires): lazily-cached
 *        single-draw-call 24-bone SkinnedMesh figures with tailored wardrobes,
 *        sculpted 5-finger hands, multi-part footwear, flush straps/bags & PBR TSL.
 *   - Seamless portraits.js integration: calls portraits.begin(), portraits.put()
 *     for commuters within <= 21 m (<= 38 m hires) skipping distant head+hair when
 *     accepted, portraits.end() included in stats, and portraits.dispose() on cleanup.
 *   - Deterministic absolute-time animation (world.tick compatible, zero dt drift).
 */

import * as T from 'three/webgpu';
import { applyPoseToSkeleton, buildNearCommuterRig, createNearBodyMaterial } from './commuters/anatomy.js';
import { computeCommuterPose } from './commuters/gait.js';
import { buildCommuterCast, getSurfaceHeight, sampleCommuterState } from './commuters/paths.js';
import { createPortraits } from './commuters/portraits.js';
import { createCommuterAssets, triangleCount } from './commuters/rig.js';
import { boards, clamp, nearest, onBoard, PLATFORM, smooth, walkHeight, withinLink } from './layout.js';

const MAX_ACTIVE_COMMUTERS = 110;

function hitsSolid(solids, u, v, r = 0.36) {
  if (!solids) return false;
  for (let k = 0; k < solids.length; k += 1) {
    const f = solids[k];
    if (f.ux !== undefined) {
      const dx = u - f.x;
      const dz = v - f.z;
      if (Math.abs(dx) > f.w + r || Math.abs(dz) > f.w + r) continue;
      if (Math.abs(dx * f.ux + dz * f.uz) < f.w * 0.5 + r && Math.abs(dz * f.ux - dx * f.uz) < f.d * 0.5 + r) {
        return true;
      }
    } else {
      const dx = Math.abs(f.x - u);
      const dz = Math.abs(f.z - v);
      if (f.circle ? dx * dx + dz * dz < (f.w * 0.5 + r) ** 2 : dx < f.w * 0.5 + r && dz < f.d * 0.5 + r) {
        return true;
      }
    }
  }
  return false;
}

function isSafeCommuterPos(world, agent, stY, nx, nz) {
  const bi = nearest(nx, nz);
  const b = boards[bi];
  if (!onBoard(b, nx, nz) && !withinLink(nx, nz)) return false;

  const u = nx - b.x;
  const v = nz - b.z;
  const surfaceMode = agent.role === 'hero-crossing' ? 'hero-crossing' : agent.yMode;

  if (surfaceMode === 'hero-crossing') {
    if (Math.abs(v) < 4.5 && Math.abs(u + 44.6) > 2.0) return false;
  } else {
    const h = walkHeight(nx, nz);
    if (!Number.isFinite(h)) return false;
    if (agent.yMode === 'platform') {
      if (Math.abs(h - PLATFORM) > 0.08) return false;
    } else if (Math.abs(h - stY) > 0.28) {
      return false;
    }
  }

  // Keep elevated platform & ramp walkers strictly inside deck edges & railings
  if (stY > 3.5) {
    if (v < 3.22) return false;
    if (Math.abs(u) > 4.65 && v > 11.75) return false;
    if (v > 12.3 && Math.abs(u) > 4.55) return false;
    if (b.id === 'om' && stY > 4.5 && u >= 3.8 && u <= 8.2 && v >= 2.8 && v <= 4.35) return false;
  } else if (stY < 1.0 && surfaceMode !== 'hero-crossing') {
    if (Math.abs(v) < 4.0 && Math.abs(u) < 48) return false;
    // Stay strictly clear of the Omarchy south Cybercab lane (z = 45.75)
    if (b.id === 'om' && v > 35 && v < 47 && v > 44.05) return false;
  }

  return !hitsSolid(world.areas?.[bi]?.solids, u, v, 0.36);
}

function clampSafeOffset(world, agent, st, tx, tz) {
  const mag = Math.hypot(tx, tz);
  if (mag < 1e-4) return [0, 0];
  const maxShift = st.speed > 0.08 ? 1.38 : 0.68;
  const scale = mag > maxShift ? maxShift / mag : 1;
  const bx = tx * scale;
  const bz = tz * scale;
  for (const f of [1, 0.75, 0.5, 0.25]) {
    const ox = bx * f;
    const oz = bz * f;
    if (isSafeCommuterPos(world, agent, st.y, st.x + ox, st.z + oz)) return [ox, oz];
  }
  return [0, 0];
}

function wrapAngleDelta(a) {
  let d = ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return d;
}

export function createCommuters(world) {
  if (!world || !world.scene) {
    throw new Error('createCommuters(world) requires world.scene');
  }

  const assets = createCommuterAssets();
  const cast = buildCommuterCast();
  world.addResidents?.(cast);
  const totalCount = cast.length;
  const castShadows = world.quality !== 'low';

  const root = new T.Group();
  root.name = 'Commuters';
  world.scene.add(root);

  // Detailed near portraits module (owned by Codex; stubbed safely in non-DOM tests)
  const portraits = createPortraits(root, world);

  // Shared single-material PBR shader for all near-LOD anatomical SkinnedMesh figures
  const nearBodyMaterial = createNearBodyMaterial();
  const nearRigCache = new Map(); // cast index i -> { mesh, bones, skeleton, dims, triangles, dispose }

  function makeLayer(name, geometry, material, capacity, shadow = true) {
    const im = new T.InstancedMesh(geometry, material, capacity);
    im.name = name;
    im.count = 0;
    im.frustumCulled = false; // managed explicitly per commuter in update()
    im.castShadow = shadow && castShadows;
    im.receiveShadow = shadow;
    im.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const colors = new Float32Array(capacity * 3);
    colors.fill(1);
    im.instanceColor = new T.InstancedBufferAttribute(colors, 3);
    im.instanceColor.setUsage(T.DynamicDrawUsage);
    root.add(im);
    return im;
  }

  // 17 global distant InstancedMesh layers (<= 20 draw calls across all 4 boards)
  const layers = {
    torsoShort: makeLayer('Commuter jackets', assets.geometries.torsoShort, assets.materials.fabric, totalCount),
    torsoCoat: makeLayer('Commuter coats', assets.geometries.torsoCoat, assets.materials.fabric, totalCount),
    pelvis: makeLayer('Commuter pelvis', assets.geometries.pelvis, assets.materials.trouser, totalCount),
    head: makeLayer('Commuter heads', assets.geometries.head, assets.materials.skin, totalCount),
    hairShort: makeLayer('Commuter short hair', assets.geometries.hairShort, assets.materials.hair, totalCount),
    hairLong: makeLayer('Commuter long hair', assets.geometries.hairLong, assets.materials.hair, totalCount),
    thigh: makeLayer('Commuter thighs', assets.geometries.thigh, assets.materials.trouser, totalCount * 2),
    shin: makeLayer('Commuter shins', assets.geometries.shin, assets.materials.trouser, totalCount * 2),
    shoe: makeLayer('Commuter shoes', assets.geometries.shoe, assets.materials.leather, totalCount * 2),
    upperArm: makeLayer('Commuter upper arms', assets.geometries.upperArm, assets.materials.fabric, totalCount * 2),
    forearm: makeLayer('Commuter forearms', assets.geometries.forearm, assets.materials.fabric, totalCount * 2),
    hand: makeLayer('Commuter hands', assets.geometries.hand, assets.materials.skin, totalCount * 2),
    backpack: makeLayer('Commuter backpacks', assets.geometries.backpack, assets.materials.leather, totalCount),
    satchel: makeLayer('Commuter satchels', assets.geometries.satchel, assets.materials.leather, totalCount),
    scarf: makeLayer('Commuter scarves', assets.geometries.scarf, assets.materials.fabric, totalCount),
    handProp: makeLayer('Commuter handhelds', assets.geometries.handProp, assets.materials.propGlow, totalCount, false),
    contactShadow: makeLayer(
      'Commuter contact shadows',
      assets.geometries.contactShadow,
      assets.materials.contactShadow,
      totalCount,
      false,
    ),
  };

  const layerTris = {};
  for (const [k, im] of Object.entries(layers)) {
    layerTris[k] = triangleCount(im.geometry);
  }

  // Reusable scratch math objects (zero allocations inside update())
  const baseMat = new T.Matrix4();
  const partMat = new T.Matrix4();
  const worldMat = new T.Matrix4();
  const tmpPos = new T.Vector3();
  const tmpQuat = new T.Quaternion();
  const tmpEuler = new T.Euler(0, 0, 0, 'YXZ');
  const tmpScale = new T.Vector3();
  const tmpColor = new T.Color();
  const frustum = new T.Frustum();
  const projScreen = new T.Matrix4();
  const cullSphere = new T.Sphere(new T.Vector3(), 1.4);

  const counts = {};
  const layerList = Object.entries(layers);
  const visibleEntries = [];
  const nearCandidates = [];
  const avoidState = new Map();
  let lastThirdTime = NaN;

  function pushInstance(key, lx, ly, lz, rx, ry, rz, sx, sy, sz, hexColor) {
    const im = layers[key];
    const idx = counts[key];
    tmpPos.set(lx, ly, lz);
    tmpEuler.set(rx, ry, rz, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(sx, sy, sz);
    partMat.compose(tmpPos, tmpQuat, tmpScale);
    worldMat.multiplyMatrices(baseMat, partMat);
    im.setMatrixAt(idx, worldMat);
    tmpColor.set(hexColor);
    im.setColorAt(idx, tmpColor);
    counts[key] = idx + 1;
  }

  function getOrCreateNearRig(castIdx, agent, hasPhoneProp) {
    let rig = nearRigCache.get(castIdx);
    if (!rig) {
      rig = buildNearCommuterRig(agent.style, nearBodyMaterial, {
        castShadow: castShadows,
        hasPhoneProp,
      });
      root.add(rig.mesh);
      nearRigCache.set(castIdx, rig);
    }
    return rig;
  }

  function update(time = 0) {
    const t = Number.isFinite(time) ? time : 0;
    const cam = world.camera;
    const hasCam = Boolean(cam && cam.position);
    const maxDist = world.hires ? 275 : world.quality === 'low' ? 110 : 165;
    const heroMaxDist = world.hires ? 340 : 240;

    // LOD thresholds from specification:
    // - Detailed near anatomical body: <= 17 m (hires <= 32 m), off on low quality
    // - Detailed near portraits: <= 21 m (hires <= 38 m)
    const bodyNearDist = world.quality === 'low' ? 0 : world.hires ? 32 : 17;
    const portraitNearDist = world.hires ? 38 : 21;
    const maxNearBodies = world.hires ? 24 : 16;

    if (hasCam) {
      cam.updateMatrixWorld();
      projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projScreen);
    }

    // Third-person camera & hero clearance (strictly active ONLY while world.avatar?.root.visible)
    const heroRoot = world.avatar?.root;
    const thirdPerson = Boolean(heroRoot?.visible && hasCam);
    let tpDt = 0;
    let hx = 0;
    let hy = 0;
    let hz = 0;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let cfx = 0;
    let cfy = 0;
    let cfz = -1;
    let armDist = 0;

    if (thirdPerson) {
      if (Number.isFinite(lastThirdTime) && t >= lastThirdTime && t - lastThirdTime <= 0.5) {
        tpDt = t - lastThirdTime;
      } else {
        avoidState.clear();
      }
      lastThirdTime = t;
      hx = heroRoot.position.x;
      hy = heroRoot.position.y;
      hz = heroRoot.position.z;
      cx = cam.position.x;
      cy = cam.position.y;
      cz = cam.position.z;
      const ce = cam.matrixWorld.elements;
      const fl = Math.hypot(ce[8], ce[9], ce[10]) || 1;
      cfx = -ce[8] / fl;
      cfy = -ce[9] / fl;
      cfz = -ce[10] / fl;
      armDist = Math.hypot(hx - cx, (hy + 1.38) - cy, hz - cz);
    } else if (avoidState.size > 0 || Number.isFinite(lastThirdTime)) {
      avoidState.clear();
      lastThirdTime = NaN;
    }

    for (const [k] of layerList) counts[k] = 0;
    for (const rig of nearRigCache.values()) {
      rig.mesh.visible = false;
    }

    portraits.begin(t);

    // Pass 1: frustum & distance culling + deterministic state sampling
    visibleEntries.length = 0;
    nearCandidates.length = 0;

    for (let i = 0; i < totalCount; i += 1) {
      if (visibleEntries.length >= MAX_ACTIVE_COMMUTERS) break;
      const agent = cast[i];
      let st = agent.pose ? agent.pose(t) : sampleCommuterState(agent, t);
      if (st.visibilityScale < 0.02) continue;

      if (thirdPerson) {
        const dHeroRaw = Math.hypot(st.x - hx, st.z - hz);
        const dCamRaw = Math.hypot(st.x - cx, st.z - cz);
        if (dHeroRaw < 5.5 || dCamRaw < 5.5 || avoidState.has(i)) {
          let mem = avoidState.get(i);
          if (!mem) {
            mem = { ox: 0, oz: 0, heroSide: 0, camSide: 0, hidden: false, extraArc: 0 };
            avoidState.set(i, mem);
          }

          const isSeated = st.idleStyle === 'seated' || agent.role === 'bench-seated';
          const isWalker = st.speed > 0.08;
          let tx = 0;
          let tz = 0;

          if (!isSeated) {
            const fx = Math.sin(st.heading);
            const fz = Math.cos(st.heading);
            const rx = Math.cos(st.heading);
            const rz = -Math.sin(st.heading);

            // 1. Natural personal-space avoidance around hero avatar
            if (Math.abs(st.y - hy) < 1.55) {
              if (isWalker) {
                const dx = st.x - hx;
                const dz = st.z - hz;
                const along = dx * fx + dz * fz;
                const lat = dx * rx + dz * rz;
                if (Math.abs(along) < 2.35 && Math.abs(lat) < 1.85) {
                  if (!mem.heroSide) mem.heroSide = lat >= -0.06 ? 1 : -1;
                  const tryMain = isSafeCommuterPos(world, agent, st.y, st.x + rx * mem.heroSide * 1.12, st.z + rz * mem.heroSide * 1.12);
                  if (!tryMain && isSafeCommuterPos(world, agent, st.y, st.x - rx * mem.heroSide * 1.12, st.z - rz * mem.heroSide * 1.12)) {
                    mem.heroSide = -mem.heroSide;
                  }
                  const bell = smooth(2.35, 0.55, Math.abs(along));
                  const need = Math.max(0, 1.12 - lat * mem.heroSide);
                  tx += rx * mem.heroSide * need * bell;
                  tz += rz * mem.heroSide * need * bell;
                } else if (dHeroRaw > 2.95) {
                  mem.heroSide = 0;
                }
              } else if (dHeroRaw < 1.25) {
                const inv = dHeroRaw > 0.05 ? 1 / dHeroRaw : 0;
                const ux = inv ? (st.x - hx) * inv : rx;
                const uz = inv ? (st.z - hz) * inv : rz;
                const need = Math.max(0, 1.04 - dHeroRaw);
                tx += ux * need;
                tz += uz * need;
              }
            } else if (dHeroRaw > 2.95) {
              mem.heroSide = 0;
            }

            // 2. Smooth lane curve around third-person camera lens for walking commuters
            if (isWalker && cy >= st.y - 0.35 && cy <= st.y + 2.35) {
              const cdx = st.x - cx;
              const cdz = st.z - cz;
              const cAlong = cdx * fx + cdz * fz;
              const cLat = cdx * rx + cdz * rz;
              if (Math.abs(cAlong) < 2.55 && Math.abs(cLat) < 2.05) {
                if (!mem.camSide) {
                  const pPlusX = st.x + rx * 1.68;
                  const pPlusZ = st.z + rz * 1.68;
                  const pMinusX = st.x - rx * 1.68;
                  const pMinusZ = st.z - rz * 1.68;
                  const okPlus = isSafeCommuterPos(world, agent, st.y, pPlusX, pPlusZ);
                  const okMinus = isSafeCommuterPos(world, agent, st.y, pMinusX, pMinusZ);
                  if (okPlus && !okMinus) mem.camSide = 1;
                  else if (okMinus && !okPlus) mem.camSide = -1;
                  else {
                    // Prefer the side farther from the hero sightline (or natural passing side)
                    const dPlus = Math.hypot(pPlusX - hx, pPlusZ - hz);
                    const dMinus = Math.hypot(pMinusX - hx, pMinusZ - hz);
                    mem.camSide = Math.abs(cLat) > 0.28 ? (cLat > 0 ? 1 : -1) : (dPlus >= dMinus ? 1 : -1);
                  }
                }
                const okCur = isSafeCommuterPos(world, agent, st.y, st.x + rx * mem.camSide * 1.3, st.z + rz * mem.camSide * 1.3);
                if (!okCur && isSafeCommuterPos(world, agent, st.y, st.x - rx * mem.camSide * 1.3, st.z - rz * mem.camSide * 1.3)) {
                  mem.camSide = -mem.camSide;
                }
                const bellC = smooth(2.55, 0.50, Math.abs(cAlong));
                const needC = Math.max(0, 1.68 - cLat * mem.camSide);
                tx += rx * mem.camSide * needC * bellC;
                tz += rz * mem.camSide * needC * bellC;
              } else if (dCamRaw > 3.2) {
                mem.camSide = 0;
              }
            } else if (dCamRaw > 3.2) {
              mem.camSide = 0;
            }

            [tx, tz] = clampSafeOffset(world, agent, st, tx, tz);
          }

          const prevOx = mem.ox;
          const prevOz = mem.oz;
          if (tpDt > 0) {
            const alpha = 1 - Math.exp(-tpDt * 5.5);
            let stepX = (tx - mem.ox) * alpha;
            let stepZ = (tz - mem.oz) * alpha;
            const stepLen = Math.hypot(stepX, stepZ);
            const maxStep = 1.45 * tpDt;
            if (stepLen > maxStep && stepLen > 1e-6) {
              stepX *= maxStep / stepLen;
              stepZ *= maxStep / stepLen;
            }
            const candX = mem.ox + stepX;
            const candZ = mem.oz + stepZ;
            if (isSafeCommuterPos(world, agent, st.y, st.x + candX, st.z + candZ)) {
              mem.ox = candX;
              mem.oz = candZ;
            } else {
              [mem.ox, mem.oz] = clampSafeOffset(world, agent, st, candX, candZ);
            }
          } else if (dHeroRaw < 1.35) {
            // Immediate hero personal-space separation on fresh third-person entry (no camera-jump sideways pop)
            mem.ox = tx;
            mem.oz = tz;
          }

          const offMag = Math.hypot(mem.ox, mem.oz);
          if (offMag > 1e-4) {
            const nx = st.x + mem.ox;
            const nz = st.z + mem.oz;
            const surfaceMode = agent.role === 'hero-crossing' ? 'hero-crossing' : agent.yMode;
            const ny = (surfaceMode === 'walkHeight' || surfaceMode === 'hero-crossing')
              ? getSurfaceHeight(nx, nz, surfaceMode)
              : st.y;
            let nHeading = st.heading;
            let effSpeed = st.speed;
            if (tpDt > 1e-4) {
              const vx = (mem.ox - prevOx) / tpDt;
              const vz = (mem.oz - prevOz) / tpDt;
              const sideSpd = Math.hypot(vx, vz);
              if (isWalker && sideSpd > 0.05) {
                const velH = Math.atan2(Math.sin(st.heading) * st.speed + vx, Math.cos(st.heading) * st.speed + vz);
                nHeading = st.heading + clamp(wrapAngleDelta(velH - st.heading), -0.45, 0.45);
              } else if (!isWalker && sideSpd > 0.06) {
                mem.extraArc += sideSpd * tpDt;
                effSpeed = Math.min(1.15, sideSpd);
              }
            }
            st = { ...st, x: nx, y: ny, z: nz, heading: nHeading, speed: effSpeed, arcDist: st.arcDist + mem.extraArc };
          }

          // 3. Tight lens-collision & hard-hero-overlap safety cull (with hysteresis to prevent popping/flicker)
          const hs = agent.style.heightScale * st.visibilityScale;
          const bodyLo = st.y + 0.05;
          const bodyHi = st.y + (isSeated ? 1.38 : 1.80) * hs;
          const qCamY = clamp(cy, bodyLo, bodyHi);
          const rxCam = st.x - cx;
          const ryCam = qCamY - cy;
          const rzCam = st.z - cz;
          const dCam3D = Math.hypot(rxCam, ryCam, rzCam);
          const alongFwd = rxCam * cfx + ryCam * cfy + rzCam * cfz;
          const perpFwd = Math.hypot(rxCam - alongFwd * cfx, ryCam - alongFwd * cfy, rzCam - alongFwd * cfz);

          const svx = hx - cx;
          const svy = (hy + 1.35) - cy;
          const svz = hz - cz;
          const svLen2 = svx * svx + svy * svy + svz * svz;
          const u = svLen2 > 1e-4 ? clamp((rxCam * svx + ryCam * svy + rzCam * svz) / svLen2, 0, 1) : 0;
          const sx = cx + u * svx;
          const sy = cy + u * svy;
          const sz = cz + u * svz;
          const dv = sy < bodyLo ? bodyLo - sy : sy > bodyHi ? sy - bodyHi : 0;
          const segDist = Math.hypot(st.x - sx, dv, st.z - sz);

          const dHeroH = Math.hypot(st.x - hx, st.z - hz);
          const sameLevel = Math.abs(st.y - hy) < 1.55;
          const margin = mem.hidden ? 0.16 : 0;
          const heroOverlap = sameLevel && dHeroH < 0.68 + margin;
          const inLensBubble = dCam3D < 1.25 + margin;
          const maxNearBlocker = Math.min(armDist - 0.50, 1.48);
          const blocksLens =
            armDist > 1.2 &&
            alongFwd > -0.22 &&
            alongFwd < maxNearBlocker + margin &&
            (segDist < 0.52 + margin || perpFwd < 0.56 + margin);

          mem.hidden = heroOverlap || inLensBubble || blocksLens;

          if (!mem.hidden && offMag < 0.004 && !mem.heroSide && !mem.camSide && dHeroRaw > 4.6 && dCamRaw > 4.6) {
            avoidState.delete(i);
          }
          if (mem.hidden) continue;
        }
      }

      let dist = Infinity;
      if (hasCam) {
        dist = Math.hypot(st.x - cam.position.x, st.y + 0.9 - cam.position.y, st.z - cam.position.z);
        const limit = agent.role === 'hero-crossing' ? heroMaxDist : maxDist;
        if (dist > limit) continue;
        cullSphere.center.set(st.x, st.y + 0.95, st.z);
        cullSphere.radius = 1.65;
        if (!frustum.intersectsSphere(cullSphere)) continue;
      }

      const entry = { i, agent, st, dist, useNearBody: false };
      visibleEntries.push(entry);
      if (hasCam && dist <= bodyNearDist) {
        nearCandidates.push(entry);
      }
    }

    // Prioritize closest figures for near detailed SkinnedMesh within budget
    if (nearCandidates.length > maxNearBodies) {
      nearCandidates.sort((a, b) => a.dist - b.dist);
    }
    const nearLimit = Math.min(nearCandidates.length, maxNearBodies);
    for (let k = 0; k < nearLimit; k += 1) {
      nearCandidates[k].useNearBody = true;
    }

    let nearBodyDrawCalls = 0;
    let nearBodyTriangles = 0;

    // Pass 2: pose & emit near skinned rigs, portraits, and distant instanced layers
    for (let idx = 0; idx < visibleEntries.length; idx += 1) {
      const { i, agent, st, dist, useNearBody } = visibleEntries[idx];
      const style = agent.style;
      const hs = style.heightScale * st.visibilityScale;
      const ws = style.widthScale * st.visibilityScale;
      const carriesBriefcase = style.bagType === 'satchel' && style.satchelMode === 'briefcase';

      // Per-foot slope ground delta for ramp walkers & elevated rail-crossing deck
      let leftGroundDelta = 0;
      let rightGroundDelta = 0;
      let slopePitch = 0;
      const surfaceMode = agent.role === 'hero-crossing' ? 'hero-crossing' : agent.yMode;
      if (surfaceMode === 'walkHeight' || surfaceMode === 'hero-crossing') {
        const sinH = Math.sin(st.heading);
        const cosH = Math.cos(st.heading);
        const fStep = 0.24 * (st.speed > 0.2 ? 1 : 0);
        const lx = st.x + cosH * 0.10 + sinH * fStep;
        const lz = st.z - sinH * 0.10 + cosH * fStep;
        const rx = st.x - cosH * 0.10 - sinH * fStep;
        const rz = st.z + sinH * 0.10 - cosH * fStep;
        leftGroundDelta = getSurfaceHeight(lx, lz, surfaceMode) - st.y;
        rightGroundDelta = getSurfaceHeight(rx, rz, surfaceMode) - st.y;
        const frontY = getSurfaceHeight(st.x + sinH * 0.45, st.z + cosH * 0.45, surfaceMode);
        const backY = getSurfaceHeight(st.x - sinH * 0.45, st.z - cosH * 0.45, surfaceMode);
        slopePitch = -Math.atan2(frontY - backY, 0.90);
      }

      const pose = computeCommuterPose({
        speed: st.speed,
        arcDist: st.arcDist,
        time: t,
        phaseOffset: style.phaseOffset,
        heightScale: style.heightScale,
        lookYaw: st.lookYaw,
        lookPitch: st.lookPitch,
        idleStyle: st.idleStyle,
        carriesSatchel: style.bagType === 'satchel',
        carriesBriefcase,
        leftGroundDelta,
        rightGroundDelta,
        seatHeight: st.seatHeight ?? 0.612,
      });

      // Compose commuter world root transform at ground/platform contact (y = st.y)
      tmpPos.set(st.x, st.y, st.z);
      tmpEuler.set(0, st.heading, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.set(ws, hs, hs);
      baseMat.compose(tmpPos, tmpQuat, tmpScale);

      // Detailed Portrait handoff (<= 21 m normal, <= 38 m hires)
      const portraitAccepted = hasCam && dist <= portraitNearDist && Boolean(portraits.put(i, style, pose, baseMat));

      if (!portraitAccepted) {
        // Fallback distant head + hair (shown when far OR while portraits.put returns false)
        pushInstance('head', pose.neck.x, pose.neck.y, pose.neck.z, pose.head.rx, pose.head.yaw, 0, 1, 1, 1, style.skinColor);
        pushInstance(
          style.longHair ? 'hairLong' : 'hairShort',
          pose.neck.x,
          pose.neck.y,
          pose.neck.z,
          pose.head.rx,
          pose.head.yaw,
          0,
          1,
          1,
          1,
          style.hairColor,
        );
      }

      if (useNearBody) {
        // NEAR ANATOMICAL SKINNED CHARACTER (1 draw call: torso, clothes, 5-finger hands, shoes, straps & bags)
        const hasStaticPhone =
          (st.idleStyle === 'phone' || (st.idleStyle === 'seated' && style.phaseOffset < 0.55)) && !carriesBriefcase;
        const rig = getOrCreateNearRig(i, agent, hasStaticPhone);
        rig.mesh.position.set(st.x, st.y, st.z);
        rig.mesh.rotation.set(0, st.heading, 0, 'YXZ');
        rig.mesh.scale.set(ws, hs, hs);
        applyPoseToSkeleton(rig.bones, pose, rig.dims);
        rig.mesh.visible = true;
        rig.mesh.updateMatrixWorld(true);
        nearBodyDrawCalls += 1;
        nearBodyTriangles += rig.triangles;
      } else {
        // DISTANT INSTANCED CROWD BODY (matching silhouettes & colors -> seamless LOD switch)
        const torsoKey = style.longCoat ? 'torsoCoat' : 'torsoShort';
        pushInstance(
          torsoKey,
          pose.torso.x,
          pose.torso.y,
          pose.torso.z,
          pose.torso.rx,
          pose.torso.yaw,
          pose.torso.rz,
          1,
          1,
          1,
          style.coatColor,
        );

        pushInstance('pelvis', pose.pelvis.x, pose.pelvis.y, pose.pelvis.z, 0, pose.pelvis.yaw, 0, 1, 1, 1, style.trouserColor);

        if (style.hasScarf) {
          pushInstance(
            'scarf',
            pose.neck.x,
            pose.neck.y - 0.01,
            pose.neck.z + 0.008,
            pose.torso.rx * 0.6,
            pose.torso.yaw,
            pose.torso.rz * 0.5,
            1,
            1,
            1,
            style.scarfColor,
          );
        }

        const legs = [
          [pose.leftHip, pose.leftLeg, pose.leftAnkle, pose.leftFoot],
          [pose.rightHip, pose.rightLeg, pose.rightAnkle, pose.rightFoot],
        ];
        for (let s = 0; s < 2; s += 1) {
          const [hip, leg, ankle, foot] = legs[s];
          pushInstance('thigh', hip.x, hip.y, hip.z, leg.thighRx, pose.pelvis.yaw * 0.35, 0, 1, 1, 1, style.trouserColor);
          pushInstance('shin', leg.knee.x, leg.knee.y, leg.knee.z, leg.shinRx, pose.pelvis.yaw * 0.25, 0, 1, 1, 1, style.trouserColor);
          pushInstance('shoe', ankle.x, ankle.y, ankle.z, foot.footPitch, pose.pelvis.yaw * 0.15 + (foot.yawOffset || 0), 0, 1, 1, 1, style.shoeColor);
        }

        const arms = [pose.leftArm, pose.rightArm];
        for (let s = 0; s < 2; s += 1) {
          const arm = arms[s];
          pushInstance(
            'upperArm',
            arm.shoulder.x,
            arm.shoulder.y,
            arm.shoulder.z,
            arm.upperRx,
            pose.torso.yaw * 0.4,
            arm.abductRz,
            1,
            1,
            1,
            style.coatColor,
          );
          pushInstance(
            'forearm',
            arm.elbow.x,
            arm.elbow.y,
            arm.elbow.z,
            arm.forearmRx,
            pose.torso.yaw * 0.3,
            arm.abductRz * 0.45,
            1,
            1,
            1,
            style.coatColor,
          );
          pushInstance(
            'hand',
            arm.wrist.x,
            arm.wrist.y,
            arm.wrist.z,
            arm.forearmRx,
            pose.torso.yaw * 0.3,
            arm.abductRz * 0.3,
            1,
            1,
            1,
            style.skinColor,
          );
        }

        if (style.bagType === 'backpack') {
          pushInstance(
            'backpack',
            pose.torso.x,
            pose.torso.y + 0.26,
            pose.torso.z - 0.165,
            pose.torso.rx + 0.04,
            pose.torso.yaw,
            pose.torso.rz,
            1,
            1,
            1,
            style.bagColor,
          );
        } else if (style.bagType === 'satchel') {
          const w = pose.rightArm.wrist;
          pushInstance(
            'satchel',
            w.x - 0.055,
            w.y - 0.17,
            w.z + 0.02,
            pose.rightArm.upperRx * 0.35,
            pose.torso.yaw * 0.25,
            0,
            1,
            1,
            1,
            style.bagColor,
          );
        }

        if (pose.holdingPhone) {
          const w = pose.rightArm.wrist;
          pushInstance('handProp', w.x + 0.04, w.y + 0.06, w.z + 0.06, -0.58, pose.torso.yaw - 0.15, 0, 1, 1, 1, '#fff2d2');
        }
      }

      // Grounded soft contact shadow directly under planted feet (both near & distant!)
      const strideStretch = 1 + Math.abs(pose.leftAnkle.z - pose.rightAnkle.z) * 0.9;
      const shadowCenterZ = (pose.leftAnkle.z + pose.rightAnkle.z) * 0.5;
      pushInstance(
        'contactShadow',
        pose.pelvis.x * 0.65,
        0.022,
        shadowCenterZ,
        slopePitch,
        0,
        0,
        1.06,
        1,
        strideStretch,
        '#ffffff',
      );
    }

    const portraitStats = portraits.end() || { drawCalls: 0, activeTriangles: 0 };

    let distantDrawCalls = 0;
    let distantTriangles = 0;

    for (const [k, im] of layerList) {
      const c = counts[k];
      im.count = c;
      im.visible = c > 0;
      if (c > 0) {
        distantDrawCalls += 1;
        distantTriangles += c * layerTris[k];
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    }

    root.userData.stats = {
      drawCalls: distantDrawCalls + nearBodyDrawCalls + (portraitStats.drawCalls || 0),
      distantDrawCalls,
      nearBodyDrawCalls,
      portraitDrawCalls: portraitStats.drawCalls || 0,
      activeCommuters: visibleEntries.length,
      nearCommuters: nearBodyDrawCalls,
      distantCommuters: visibleEntries.length - nearBodyDrawCalls,
      activeTriangles: distantTriangles + nearBodyTriangles + (portraitStats.activeTriangles || 0),
      distantTriangles,
      nearBodyTriangles,
      portraitTriangles: portraitStats.activeTriangles || 0,
      totalCommuters: totalCount,
      maxLayers: layerList.length,
    };
  }

  function dispose() {
    avoidState.clear();
    portraits.dispose();
    for (const rig of nearRigCache.values()) {
      root.remove(rig.mesh);
      rig.dispose();
    }
    nearRigCache.clear();
    nearBodyMaterial.dispose();
    world.scene.remove(root);
    for (const [, im] of layerList) {
      im.dispose();
    }
    assets.dispose();
  }

  // Initialize deterministic pose at world.time (or 0) immediately on creation
  update(world.time ?? 0);

  return { update, dispose };
}
