import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';

import { AVATAR_SPEEDS, createAvatarMotion, strideLengthForSpeed } from '../src/world/avatar/motion.js';
import { PACK_CONTACT } from '../src/world/avatar/pack.js';
import { createAvatar } from '../src/world/avatar/player.js';
import { BONES } from '../src/world/commuters/anatomy.js';

function measureBodyBoundsInRoot(root) {
  const body = root.getObjectByName('Avatar_Body');
  assert.ok(body && body.isSkinnedMesh, 'Hero avatar must expose SkinnedMesh Avatar_Body');
  const pos = body.geometry.attributes.position;
  const v = new T.Vector3();
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    body.applyBoneTransform(i, v);
    v.applyMatrix4(body.matrix);
    assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), 'All skinned vertices must be finite');
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

test('createAvatar satisfies public contract: initially hidden root, mount anchor, pose() returning stepPhase 0..1, and dispose()', () => {
  const scene = new T.Scene();
  const avatar = createAvatar({ scene, quality: 'high' });

  assert.ok(avatar.root && avatar.root.isGroup, 'root must be a THREE.Group');
  assert.ok(avatar.mount && avatar.mount.isGroup, 'mount must be a THREE.Group');
  assert.equal(typeof avatar.pose, 'function');
  assert.equal(typeof avatar.dispose, 'function');

  // Added to world.scene, initially hidden, initial heading PI
  assert.equal(avatar.root.parent, scene);
  assert.equal(avatar.root.visible, false);
  assert.ok(Math.abs(avatar.root.rotation.y - Math.PI) < 1e-6);

  // Mount rests centered on upper-back jacket surface mid-spine ~y=1.205, z=-0.13 with unit scale
  assert.ok(Math.abs(avatar.mount.position.x) < 0.03, `Mount X should be near 0, got ${avatar.mount.position.x}`);
  assert.ok(Math.abs(avatar.mount.position.y - 1.205) < 0.025, `Mount Y should be ~1.205, got ${avatar.mount.position.y}`);
  assert.ok(Math.abs(avatar.mount.position.z - -0.130) < 0.025, `Mount Z should be ~-0.130, got ${avatar.mount.position.z}`);
  assert.ok(avatar.mount.scale.distanceTo(new T.Vector3(1, 1, 1)) < 1e-6);

  // Caller sets root.visible and drives pose() with world position & heading
  avatar.root.visible = true;
  const phase = avatar.pose({
    x: 12.5,
    z: -4.25,
    floor: 4.9,
    yaw: 0.75,
    speed: 0,
    distance: 0,
    dt: 1 / 60,
    time: 1.5,
    reduce: false,
    slope: 0,
  });
  assert.ok(Number.isFinite(phase) && phase >= 0 && phase < 1);
  assert.ok(avatar.root.position.distanceTo(new T.Vector3(12.5, 4.9, -4.25)) < 1e-6);
  assert.ok(Math.abs(avatar.root.rotation.y - 0.75) < 1e-6);

  // World transform on mount tracks root position & heading cleanly
  const worldMount = new T.Vector3();
  avatar.mount.getWorldPosition(worldMount);
  assert.ok(worldMount.y > 6.0 && worldMount.y < 6.2, `Expected mount world Y near 4.9+1.205, got ${worldMount.y}`);

  // Local -Z of mount points outward from back (opposite to body local +Z world heading)
  const worldForward = new T.Vector3(0, 0, 1).applyQuaternion(avatar.root.quaternion);
  const mountOutBack = new T.Vector3(0, 0, -1).applyQuaternion(avatar.mount.getWorldQuaternion(new T.Quaternion()));
  assert.ok(mountOutBack.dot(worldForward) < -0.92, 'Mount -Z must face straight out from hero upper back');

  // Verify closeup portrait with expression attribute (smile, eyeX, eyeY) and contact shadow exist
  let hasCloseupPortrait = false;
  avatar.root.traverse((o) => {
    if (o.isInstancedMesh && o.visible && o.geometry.attributes.expression) hasCloseupPortrait = true;
  });
  assert.ok(hasCloseupPortrait, 'Hero avatar must render a closeup-quality portrait');
  assert.ok(avatar.root.getObjectByName('Avatar_Shadow'), 'Hero avatar must include a ground contact shadow');

  avatar.dispose();
  assert.equal(scene.getObjectByName('Hero_Avatar'), undefined);
});

test('Walk (2.2), jog (3.6), and sprint (6.6 m/s) produce monotonic stepPhase, distinct stride envelopes, and animated back mount', () => {
  const scene = new T.Scene();
  const avatar = createAvatar({ scene, quality: 'high' });
  avatar.root.visible = true;

  // Check stride length scales cleanly from walk -> jog -> sprint
  const sWalk = strideLengthForSpeed(AVATAR_SPEEDS.WALK);
  const sJog = strideLengthForSpeed(AVATAR_SPEEDS.JOG);
  const sSprint = strideLengthForSpeed(AVATAR_SPEEDS.SPRINT);
  assert.ok(sWalk < sJog && sJog < sSprint, `Stride lengths must increase with speed: ${sWalk}, ${sJog}, ${sSprint}`);

  const dt = 1 / 60;
  let dist = 0;
  let time = 0;

  // Sweep smooth acceleration from idle -> walk -> jog -> sprint: stepPhase must advance smoothly without backward jumps
  let prevPhase = avatar.pose({ x: 0, z: 0, floor: 0, yaw: Math.PI, speed: 0, distance: 0, dt, time: 0, reduce: false, slope: 0 });
  const mountPosIdle = avatar.mount.position.clone();
  const mountQuatIdle = avatar.mount.quaternion.clone();

  for (let frame = 1; frame <= 240; frame += 1) {
    const speed = frame < 60 ? 2.2 : frame < 140 ? 3.6 : 6.6;
    dist += speed * dt;
    time += dt;
    const phase = avatar.pose({ x: 0, z: -dist, floor: 0, yaw: Math.PI, speed, distance: dist, dt, time, reduce: false, slope: 0 });
    assert.ok(phase >= 0 && phase < 1, `stepPhase out of [0,1): ${phase}`);
    const delta = ((phase - prevPhase) + 1) % 1;
    assert.ok(delta > 0 && delta < 0.25, `Expected smooth forward stepPhase increment at frame ${frame}, got delta=${delta}`);
    prevPhase = phase;
  }

  // At 6.6 m/s sprint, mount leans forward with chest (higher Z, forward pitch rotation) while staying flush on back
  const mountPosSprint = avatar.mount.position.clone();
  const mountQuatSprint = avatar.mount.quaternion.clone();
  assert.ok(mountPosSprint.z > mountPosIdle.z + 0.015, `Expected mount to lean forward during sprint: idle=${mountPosIdle.z.toFixed(3)}, sprint=${mountPosSprint.z.toFixed(3)}`);
  assert.ok(mountQuatSprint.angleTo(mountQuatIdle) > 0.12, 'Mount must rotate dynamically with upper spine during sprint');

  // Verify body skinned geometry stays finite and grounded at sprint
  const bounds = measureBodyBoundsInRoot(avatar.root);
  assert.ok(bounds.minY >= -0.04 && bounds.maxY < 1.65, `Unexpected body Y bounds during sprint: [${bounds.minY}, ${bounds.maxY}]`);

  avatar.dispose();
});

test('Ramp slope tilts grounded soles & shadow cleanly, and reduce mode damps motion smoothly', () => {
  const motion = createAvatarMotion({ heightScale: 1.0 });

  // Compare flat ground vs uphill ramp (slope = +0.16) at identical stride instant
  const flat = motion.step({ speed: 2.2, distance: 0.4, yaw: Math.PI, dt: 0, time: 1.0, reduce: false, slope: 0 });
  const uphill = createAvatarMotion({ heightScale: 1.0 }).step({ speed: 2.2, distance: 0.4, yaw: Math.PI, dt: 0, time: 1.0, reduce: false, slope: 0.16 });
  assert.ok(uphill.pose.torso.rx > flat.pose.torso.rx + 0.04, 'Uphill slope should increase forward torso lean');
  assert.ok(uphill.slopeAngle > 0.15);

  // Downhill vs uphill planted foot pitch must oppose the slope angle so soles remain flush
  const flatFootPitch = flat.pose.leftFoot.footPitch;
  const uphillFootPitch = uphill.pose.leftFoot.footPitch;
  assert.ok(uphillFootPitch < flatFootPitch - 0.10, `Planted uphill foot should tilt toe up: flat=${flatFootPitch}, up=${uphillFootPitch}`);

  // Reduced motion damps vertical bounce and sway cleanly
  const scene = new T.Scene();
  const avatar = createAvatar({ scene, quality: 'high' });
  avatar.root.visible = true;
  // Walk onto a 14% uphill ramp over 0.4 s so smoothed ramp tilt settles
  for (let i = 0; i < 25; i += 1) {
    avatar.pose({ x: 0, z: i * 0.036, floor: i * 0.005, yaw: Math.PI, speed: 2.2, distance: i * 0.036, dt: 1 / 60, time: 2.0 + i / 60, reduce: false, slope: 0.14 });
  }
  const shadow = avatar.root.getObjectByName('Avatar_Shadow');
  assert.ok(shadow.rotation.x < -0.10, `Contact shadow must tilt to match ramp slope, got ${shadow.rotation.x}`);

  const normalMotion = createAvatarMotion({ heightScale: 1.0 });
  const reducedMotion = createAvatarMotion({ heightScale: 1.0 });
  let maxNormalRoll = 0, maxReducedRoll = 0;
  for (let i = 0; i < 60; i += 1) {
    const t = i / 60;
    const d = t * 6.6;
    const a = normalMotion.step({ speed: 6.6, distance: d, yaw: Math.PI + t * 0.8, dt: 1 / 60, time: t, reduce: false, slope: 0 });
    const b = reducedMotion.step({ speed: 6.6, distance: d, yaw: Math.PI + t * 0.8, dt: 1 / 60, time: t, reduce: true, slope: 0 });
    maxNormalRoll = Math.max(maxNormalRoll, Math.abs(a.pose.torso.rz));
    maxReducedRoll = Math.max(maxReducedRoll, Math.abs(b.pose.torso.rz));
  }
  assert.ok(maxReducedRoll < maxNormalRoll * 0.55, `Reduced motion must damp torso roll: normal=${maxNormalRoll}, reduced=${maxReducedRoll}`);

  avatar.dispose();
});

test('Courier wardrobe color-blocks bright saffron/gold shoulders & sleeves on rich ink-blue jacket with ivory high-tops', () => {
  const scene = new T.Scene();
  const avatar = createAvatar({ scene, quality: 'high' });
  const body = avatar.root.getObjectByName('Avatar_Body');
  const pos = body.geometry.attributes.position;
  const col = body.geometry.attributes.color;
  const sIdx = body.geometry.attributes.skinIndex;

  let saffronSleeveVerts = 0;
  let inkBackVerts = 0;
  let ivoryShoeVerts = 0;

  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = col.getX(i), g = col.getY(i), b = col.getZ(i);
    const bone = sIdx.getX(i);

    if ((bone === BONES.UP_ARM_L || bone === BONES.UP_ARM_R || bone === BONES.FORE_L || bone === BONES.FORE_R) && y > 0.90 && r > 0.55 && g > 0.30 && b < 0.08) {
      saffronSleeveVerts += 1;
    }
    if (y > 0.90 && y < 1.32 && z < -0.08 && b > r * 1.8 && r < 0.05) {
      inkBackVerts += 1;
    }
    if (y < 0.13 && r > 0.65 && g > 0.60 && b > 0.50) {
      ivoryShoeVerts += 1;
    }
  }

  assert.ok(saffronSleeveVerts > 120, `Expected saffron/gold sleeve vertices, found ${saffronSleeveVerts}`);
  assert.ok(inkBackVerts > 20, `Expected rich ink-blue jacket back vertices, found ${inkBackVerts}`);
  assert.ok(ivoryShoeVerts > 80, `Expected ivory high-top vertices, found ${ivoryShoeVerts}`);

  avatar.dispose();
});

test('Fitted stand collar, throat zipper pull, bind-space tailoring, and PACK_CONTACT AO stay single-draw and clear of straps', () => {
  const scene = new T.Scene();
  const avatar = createAvatar({ scene, quality: 'high' });
  const body = avatar.root.getObjectByName('Avatar_Body');

  // Verify single-draw-call body (no extra SkinnedMesh / Mesh children added beyond body + shadow + portrait instanced meshes)
  const skinnedMeshes = [];
  avatar.root.traverse((o) => {
    if (o.isSkinnedMesh) skinnedMeshes.push(o);
  });
  assert.equal(skinnedMeshes.length, 1, 'Avatar body must remain a single SkinnedMesh draw call');

  const pos = body.geometry.attributes.position;
  const mat = body.geometry.attributes.aMat;
  const bind = body.geometry.attributes.aBindPos;
  assert.ok(bind && bind.itemSize === 4, 'Avatar_Body must expose vec4 aBindPos for zero-texture procedural TSL tailoring');

  // Measure stand collar geometry (partFlag === 3) and ensure zero intersection with shoulder straps
  let collarVerts = 0;
  let collarMaxY = -Infinity;
  let collarMaxAbsXAbove140 = 0;
  let throatZipVerts = 0;
  let torsoCount = 0;
  let sleeveCount = 0;

  // Compare average AO inside pack back footprint vs uncovered lower-front torso
  let underPackAOSum = 0, underPackCount = 0;
  let frontChestAOSum = 0, frontChestCount = 0;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const metal = mat.getY(i);
    const ao = mat.getW(i);
    const part = bind.getW(i);

    if (part > 2.5) {
      collarVerts += 1;
      if (y > collarMaxY) collarMaxY = y;
      if (y >= 1.40) collarMaxAbsXAbove140 = Math.max(collarMaxAbsXAbove140, Math.abs(x * body.scale.x));
    } else if (part > 1.5) {
      sleeveCount += 1;
    } else if (part > 0.5) {
      torsoCount += 1;
      // Center back panel inside PACK_CONTACT footprint (mount |x|<0.12, y in [-0.20,+0.10], back z<-0.08)
      if (Math.abs(x) < 0.12 && y > 0.98 && y < 1.31 && z < -0.08) {
        underPackAOSum += ao;
        underPackCount += 1;
      }
      // Clean uncovered mid-chest center (mount |x|<0.065, away from straps, front z>0.09)
      if (Math.abs(x) < 0.065 && y > 0.98 && y < 1.31 && z > 0.09) {
        frontChestAOSum += ao;
        frontChestCount += 1;
      }
    } else if (metal > 0.70 && y > 1.40 && y < 1.44 && Math.abs(x) < 0.01 && z > 0.065) {
      throatZipVerts += 1;
    }
  }

  assert.ok(collarVerts >= 120, `Expected sculpted stand collar vertices, found ${collarVerts}`);
  assert.ok(collarMaxY >= 1.442 && collarMaxY <= 1.455, `Expected stand collar top ~1.449m, got ${collarMaxY.toFixed(4)}`);
  // Shoulder strap crest inner edge sits at |x| = 0.106 - 0.026 = 0.080m in mount space
  const strapCrestInnerX = PACK_CONTACT.stations[1].s[0] - 0.026;
  assert.ok(
    collarMaxAbsXAbove140 < strapCrestInnerX - 0.005,
    `Stand collar width ${collarMaxAbsXAbove140.toFixed(4)}m must stay clear of strap inner edge ${strapCrestInnerX.toFixed(4)}m`,
  );
  assert.ok(throatZipVerts >= 24, `Expected flush throat zipper pull vertices, found ${throatZipVerts}`);
  assert.ok(torsoCount > 150 && sleeveCount > 150, `Expected tagged torso (${torsoCount}) and sleeve (${sleeveCount}) vertices`);

  // Verify PACK_CONTACT baked AO darkens the back panel under Claude's pack relative to uncovered chest
  assert.ok(underPackCount > 10 && frontChestCount > 5);
  const avgBackAO = underPackAOSum / underPackCount;
  const avgFrontAO = frontChestAOSum / frontChestCount;
  assert.ok(
    avgBackAO < avgFrontAO - 0.08,
    `Expected PACK_CONTACT back AO (${avgBackAO.toFixed(3)}) noticeably darker than uncovered front (${avgFrontAO.toFixed(3)})`,
  );

  avatar.dispose();
});
