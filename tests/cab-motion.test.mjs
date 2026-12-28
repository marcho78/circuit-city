import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';

import cabSpec from '../art/claude/cab/cab.json' with { type: 'json' };
import { createCab } from '../src/world/cab/car.js';
import { CAB_DISPLAY_HEIGHT, CAB_DISPLAY_WIDTH } from '../src/world/cab/display.js';
import { CAB_LOOP, cabForwardDistance, cabLength, cabRoute, cabStops, wrapCabDistance } from '../src/world/cab/route.js';

const PI = Math.PI;
const HALF_PI = PI * 0.5;

function angleDiff(a, b) {
  return ((a - b + PI) % (PI * 2) + PI * 2) % (PI * 2) - PI;
}

/**
 * Replicates src/play/lens.js `camera.rotation.set(pitch, yaw, 0, 'YXZ')`
 * and returns the resulting unit forward direction vector `(0, 0, -1)` in world space.
 */
function lensForwardVector(v) {
  const cam = new T.PerspectiveCamera(v.fov, 16 / 9, 0.1, 100);
  cam.position.fromArray(v.p);
  cam.rotation.set(v.pitch || 0, v.yaw || 0, v.roll || 0, 'YXZ');
  cam.updateMatrixWorld(true);
  return new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
}

test('cabRoute defines exact clockwise filleted rounded rectangle loop with R=11m corners', () => {
  const expectedLength = 186 + 129.25 + 186 + 129.25 + 2 * PI * 11;
  assert.ok(Math.abs(cabLength - expectedLength) < 1e-9, `Expected cabLength=${expectedLength}, got ${cabLength}`);

  // Origin s = 0 at (-93, 45.75) heading east (angle = 0)
  const p0 = cabRoute(0);
  assert.ok(Math.abs(p0.x - -93) < 1e-9);
  assert.ok(Math.abs(p0.z - 45.75) < 1e-9);
  assert.ok(Math.abs(p0.angle) < 1e-9);
  assert.equal(p0.curvature, 0);

  // Wrap-around modulo cabLength matches origin seamlessly
  const pWrap = cabRoute(cabLength);
  assert.ok(Math.hypot(pWrap.x - p0.x, pWrap.z - p0.z) < 1e-9);
  assert.ok(Math.abs(angleDiff(pWrap.angle, p0.angle)) < 1e-9);

  const pNeg = cabRoute(-1e-6);
  assert.ok(Math.hypot(pNeg.x - p0.x, pNeg.z - p0.z) < 2e-6);

  // Midpoints of all 4 straight legs
  const pEast = cabRoute(93);
  assert.ok(Math.abs(pEast.x - 0) < 1e-9 && Math.abs(pEast.z - 45.75) < 1e-9);
  assert.ok(Math.abs(angleDiff(pEast.angle, 0)) < 1e-9);

  const pSouth = cabRoute(186 + HALF_PI * 11 + 60);
  assert.ok(Math.abs(pSouth.x - 104) < 1e-9);
  assert.ok(Math.abs(angleDiff(pSouth.angle, -HALF_PI)) < 1e-9);

  const pWest = cabRoute(186 + PI * 11 + 129.25 + 93);
  assert.ok(Math.abs(pWest.x - 0) < 1e-9 && Math.abs(pWest.z - 197) < 1e-9);
  assert.ok(Math.abs(angleDiff(pWest.angle, PI)) < 1e-9);

  const pNorth = cabRoute(186 + 1.5 * PI * 11 + 129.25 + 186 + 60);
  assert.ok(Math.abs(pNorth.x - -104) < 1e-9);
  assert.ok(Math.abs(angleDiff(pNorth.angle, HALF_PI)) < 1e-9);
});

test('cabRoute is C1 continuous with exact unit-speed tangent and signed curvature', () => {
  const N = 1400;
  const ds = cabLength / N;
  const eps = 1e-4;

  for (let i = 0; i < N; i += 1) {
    const s = i * ds;
    const p = cabRoute(s);
    const pA = cabRoute(s - eps);
    const pB = cabRoute(s + eps);

    const dx = (pB.x - pA.x) / (2 * eps);
    const dz = (pB.z - pA.z) / (2 * eps);
    const speed = Math.hypot(dx, dz);
    assert.ok(Math.abs(speed - 1) < 1e-4, `Arc-length parameterization drift at s=${s.toFixed(2)}: speed=${speed}`);

    const fx = Math.cos(p.angle);
    const fz = -Math.sin(p.angle);
    const dot = dx * fx + dz * fz;
    assert.ok(dot > 0.9999, `Tangent mismatch at s=${s.toFixed(2)}: dot=${dot}`);

    if (pA.curvature === pB.curvature) {
      const dAngle = angleDiff(pB.angle, pA.angle) / (2 * eps);
      assert.ok(
        Math.abs(dAngle - p.curvature) < 1e-3,
        `Curvature mismatch at s=${s.toFixed(2)}: dAngle/ds=${dAngle}, k=${p.curvature}`,
      );
      if (p.curvature !== 0) {
        assert.ok(Math.abs(p.curvature - -1 / CAB_LOOP.radius) < 1e-9);
      }
    }

    assert.ok(p.x >= -104 - 1e-9 && p.x <= 104 + 1e-9);
    assert.ok(p.z >= 45.75 - 1e-9 && p.z <= 197 + 1e-9);
  }
});

test('cabStops lists all 6 stops in exact clockwise order with matching route coordinates', () => {
  assert.equal(cabStops.length, 6);
  const expected = [
    ['Clock Terrace',  -64, 45.75, 0],
    ['Central Arcade',   0, 45.75, 0],
    ['Archive Walk',    64, 45.75, 0],
    ['Camera Works',    64, 197.0, PI],
    ['Vision Plaza',     0, 197.0, PI],
    ['West Circuit',   -64, 197.0, PI],
  ];

  for (let i = 0; i < expected.length; i += 1) {
    const [name, x, z, angle] = expected[i];
    const st = cabStops[i];
    assert.equal(st.name, name);
    assert.ok(Math.abs(st.x - x) < 1e-9, `${name} x mismatch: ${st.x}`);
    assert.ok(Math.abs(st.z - z) < 1e-9, `${name} z mismatch: ${st.z}`);
    assert.ok(Math.abs(angleDiff(st.angle, angle)) < 1e-9, `${name} angle mismatch: ${st.angle}`);

    const sampled = cabRoute(st.s);
    assert.ok(Math.hypot(sampled.x - st.x, sampled.z - st.z) < 1e-9);

    if (i > 0) {
      assert.ok(st.s > cabStops[i - 1].s, 'Stops must be strictly increasing in s');
    }
  }

  const wrapLeg = cabForwardDistance(cabStops[5].s, cabStops[0].s);
  assert.ok(wrapLeg > 100 && wrapLeg < cabLength);
  assert.ok(Math.abs(wrapCabDistance(cabStops[5].s + wrapLeg) - cabStops[0].s) < 1e-9);
});

test('createCab binds cab.json contract: Ackermann steering, wheel spin, right-curb door only, and display aspect', async () => {
  // Display canvas resolution matches cab.json 0.56 x 0.24 exact 7:3 aspect ratio
  const expectedAspect = cabSpec.display.width / cabSpec.display.height;
  assert.ok(Math.abs(CAB_DISPLAY_WIDTH / CAB_DISPLAY_HEIGHT - expectedAspect) < 1e-6);

  const scene = new T.Scene();
  const accentMat = new T.MeshStandardMaterial({ name: 'CC_ACCENT_TEST' });
  const world = { scene, quality: 'high', m: { accent: accentMat } };
  const cab = await createCab(world, null);

  assert.ok(cab.root && cab.root.isObject3D);
  assert.equal(typeof cab.update, 'function');
  assert.equal(typeof cab.view, 'function');

  // Contract rig nodes exist
  const steerFL = cab.root.getObjectByName(cabSpec.wheels.FL.steer);
  const steerFR = cab.root.getObjectByName(cabSpec.wheels.FR.steer);
  const spinFL = cab.root.getObjectByName(cabSpec.wheels.FL.spin);
  const doorR = cab.root.getObjectByName(cabSpec.doors.R.node);
  const doorL = cab.root.getObjectByName(cabSpec.doors.L.node);
  assert.ok(steerFL && steerFR && spinFL && doorR && doorL);

  // On a straight road there is no steer and wheel rotation equals distance / tyre radius.
  cab.update({ s: cabStops[1].s, speed: 12, door: 0, stop: 1, destination: 4, time: 5 });
  assert.ok(Math.abs(cab.root.position.x - 0) < 1e-6);
  assert.ok(Math.abs(cab.root.position.y - 0) < 1e-6);
  assert.ok(Math.abs(cab.root.position.z - 45.75) < 1e-6);
  assert.ok(Math.abs(steerFL.rotation.y) < 1e-6);
  assert.ok(Math.abs(steerFR.rotation.y) < 1e-6);
  const spinAt93 = spinFL.rotation.z;

  // Advance through exactly ten radians of wheel spin.
  cab.update({ s: cabStops[1].s + 10*cabSpec.wheels.radius, speed: 12, door: 0, stop: 1, destination: 4, time: 5.3 });
  const dSpin = spinFL.rotation.z - spinAt93;
  assert.ok(Math.abs(dSpin - -10.0) < 1e-4, `Expected -10 rad wheel spin, got ${dSpin}`);

  // Mid-corner NE R=11m right turn: both wheels steer right (< 0), inner FR turns sharper than outer FL
  const neMidS = 186 + HALF_PI * 11 * 0.5;
  cab.update({ s: neMidS, speed: 9, door: 0, stop: 2, destination: 3, time: 12.1 });
  assert.ok(steerFL.rotation.y < -0.15 && steerFR.rotation.y < -0.15, 'Front wheels must steer right on NE corner');
  assert.ok(steerFR.rotation.y < steerFL.rotation.y, 'Inner FR wheel must steer sharper (Ackermann)');
  assert.ok(Math.abs(steerFR.rotation.y) <= 0.55 && Math.abs(steerFL.rotation.y) <= 0.55);

  // Only the curb door lifts, around the hinge axis supplied by the artist.
  cab.update({ s: cabStops[4].s, speed: 0, door: 1, stop: 4, destination: 4, time: 18 });
  const axis = new T.Vector3().fromArray(cabSpec.doors.R.axis).normalize();
  assert.ok(doorR.quaternion.angleTo(new T.Quaternion().setFromAxisAngle(axis, cabSpec.doors.R.thetaOpen)) < 1e-6);
  assert.equal(doorL.rotation.x, 0);

  cab.dispose();
  accentMat.dispose();
  assert.equal(scene.getObjectByName('Cybercab'), undefined);
});

test('the luggage shelf and both front seats follow the booking, camera and exit', async () => {
  const cab = await createCab({ scene: new T.Scene(), quality: 'high' }, null);
  const find = id => cab.root.getObjectByName(id);
  assert.equal(find('Cab_Shelf_Bag'), undefined);
  for (const [passengers, firstPerson, left, right, luggage] of [
    [2, false, true, true, true],
    [2, true, false, true, true],
    [0, false, false, false, false],
    [1, false, true, false, true],
    [1, true, false, false, true],
    [0, true, false, false, false],
    [2, false, true, true, true],
  ]) {
    cab.update({ s: cabStops[4].s, stop: 4, destination: 1, time: 82.5, passengers, firstPerson });
    assert.equal(find('Cab_Passenger_L').visible, left);
    assert.equal(find('Cab_Passenger_R').visible, right);
    assert.equal(find('Cab_Shelf_Bag').visible, luggage);
  }
  assert.equal(cab.root.getObjectsByProperty('name', 'Cab_Shelf_Bag').length, 1);
  cab.dispose();
});

test('cab monitor slides clear of the dash, faces the open door and retracts without accumulating rotation', async () => {
  const cab = await createCab({ scene: new T.Scene(), quality: 'high' }, null);
  const mount = cab.root.getObjectByName(cabSpec.display.anchor);
  const ram = cab.root.getObjectByName('Cab_Display_Ram');
  const center = new T.Vector3().fromArray(cabSpec.display.center);
  const home = new T.Quaternion().fromArray(cabSpec.display.anchorQuaternionXYZW);
  const up = new T.Vector3(0,1,0);
  const socket = new T.Vector3(0,-.02,-.016);
  const base = socket.clone().applyQuaternion(home).add(center);
  for (const door of [0, .14, .68, 1, .68, .14, 0, 1, 0]) {
    cab.update({ s: cabStops[4].s, door, stop: 4, destination: 1 });
    const k = T.MathUtils.smoothstep(door,0,1);
    const slide = .098*T.MathUtils.smoothstep(k,.01,.78);
    const turn = .442*T.MathUtils.smoothstep(k,.1,.978);
    const facing = new T.Quaternion().setFromAxisAngle(up,turn).multiply(home);
    assert.ok(mount.quaternion.angleTo(facing)<1e-6);
    assert.ok(mount.position.distanceTo(center.clone().setX(center.x-slide))<1e-7);
    const tip = socket.clone().applyQuaternion(mount.quaternion).add(mount.position);
    assert.equal(ram.visible,tip.distanceTo(base)>.001);
    if (!ram.visible) continue;
    const axis = up.clone().applyQuaternion(ram.quaternion).multiplyScalar(ram.scale.y/2);
    assert.ok(ram.position.clone().sub(axis).distanceTo(base)<1e-6);
    assert.ok(ram.position.clone().add(axis).distanceTo(tip)<1e-6);
  }
  cab.dispose();
});

test('cab.view() aligns with src/play/lens.js Three.js -Z camera convention across all 4 cardinal headings', async () => {
  const scene = new T.Scene();
  const cab = await createCab({ scene, quality: 'high' }, null);

  // Test all 4 straight legs: East (+X), South (+Z), West (-X), North (-Z)
  const samples = [
    ['East (Omarchy)', cabStops[1].s, [1, 0, 0]],
    ['South (East leg)', 186 + HALF_PI * 11 + 60, [0, 0, 1]],
    ['West (Tesla FSD)', cabStops[4].s, [-1, 0, 0]],
    ['North (West leg)', 186 + 1.5 * PI * 11 + 129.25 + 186 + 60, [0, 0, -1]],
  ];

  for (const [label, s, [fx, fy, fz]] of samples) {
    cab.update({ s, speed: 10, door: 0, stop: 0, destination: 3, time: 4 });
    const v = cab.view(0, 0);
    assert.equal(v.p.length, 3);
    assert.ok(Math.abs(v.p[1] - cabSpec.cameras.eyeLeft.position[1]) < 1e-4);
    assert.equal(v.fov, cabSpec.cameras.eyeLeft.fovY);

    const fwd = lensForwardVector(v);
    const dot = fwd.x * fx + fwd.y * fy + fwd.z * fz;
    assert.ok(dot > 0.98, `${label}: camera forward (${fwd.x.toFixed(3)}, ${fwd.y.toFixed(3)}, ${fwd.z.toFixed(3)}) must look forward along (${fx}, ${fy}, ${fz}), dot=${dot.toFixed(3)}`);
    assert.ok(fwd.y < -0.05 && fwd.y > -0.22, `${label}: slight downward pitch to frame windshield + center dash, got fwd.y=${fwd.y.toFixed(3)}`);
  }

  // Verify user look offsets (yaw left / pitch up) rotate camera naturally
  cab.update({ s: cabStops[1].s, speed: 8, door: 0, stop: 1, destination: 4, time: 6 });
  const vCenter = cab.view(0, 0);
  const vLeft = cab.view(0.45, 0.15);
  assert.ok(Math.abs(vLeft.yaw - (vCenter.yaw + 0.45)) < 1e-6);
  assert.ok(vLeft.pitch > vCenter.pitch);

  cab.dispose();
});
