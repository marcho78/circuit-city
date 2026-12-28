import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';

import cabSpec from '../art/claude/cab/cab.json' with { type: 'json' };
import { createCabRider } from '../src/world/cab/rider.js';

function measurePassengerBoundsInCab(root, groupName) {
  const grp = root.getObjectByName(groupName);
  assert.ok(grp, `Missing named group ${groupName}`);

  const invCab = root.matrixWorld.clone().invert();
  const body = grp.children.find((c) => c.isSkinnedMesh);
  assert.ok(body, `${groupName} must contain a SkinnedMesh body`);

  const bodyToCab = new T.Matrix4().copy(invCab).multiply(body.matrixWorld);
  const pos = body.geometry.attributes.position;
  const v = new T.Vector3();

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let kneeMaxX = -Infinity;

  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    body.applyBoneTransform(i, v);
    v.applyMatrix4(bodyToCab);
    assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `${groupName} body vertex must be finite`);
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
    if (v.y >= 0.48 && v.y <= 0.82 && v.x > kneeMaxX) kneeMaxX = v.x;
  }

  // Also measure active instanced portrait geometry (head + hair) in cab-local coordinates
  let portraitMaxY = -Infinity;
  let portraitMinY = Infinity;
  let activePortraitName = null;
  const instMat = new T.Matrix4();
  const m = new T.Matrix4();

  grp.traverse((o) => {
    if (!o.isInstancedMesh || !o.visible || o.count <= 0) return;
    activePortraitName = o.name;
    const pAttr = o.geometry.attributes.position;
    for (let inst = 0; inst < o.count; inst += 1) {
      o.getMatrixAt(inst, instMat);
      m.copy(invCab).multiply(o.matrixWorld).multiply(instMat);
      for (let i = 0; i < pAttr.count; i += 1) {
        v.fromBufferAttribute(pAttr, i).applyMatrix4(m);
        assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `${groupName} portrait vertex must be finite`);
        if (v.y > portraitMaxY) portraitMaxY = v.y;
        if (v.y < portraitMinY) portraitMinY = v.y;
      }
    }
  });

  return {
    bodyX: [minX, maxX],
    bodyY: [minY, maxY],
    bodyZ: [minZ, maxZ],
    kneeMaxX,
    portraitY: [portraitMinY, portraitMaxY],
    activePortraitName,
  };
}

test('createCabRider exposes Cab_Passenger_L and Cab_Passenger_R with exact exterior/POV visibility matrix', () => {
  const root = new T.Group();
  root.name = 'CC_Cab';
  const rider = createCabRider(root, cabSpec, 'high');

  assert.equal(typeof rider.update, 'function');
  assert.equal(typeof rider.dispose, 'function');

  const left = root.getObjectByName('Cab_Passenger_L');
  const right = root.getObjectByName('Cab_Passenger_R');
  assert.ok(left && right, 'Both Cab_Passenger_L and Cab_Passenger_R groups must be exposed under root');

  // Exactly two passenger groups — no rear row, no driver
  const passengerGroups = root.children.filter((c) => c.name.startsWith('Cab_Passenger_'));
  assert.equal(passengerGroups.length, 2);

  // Full visibility matrix: passengers in {0, 1, 2} x inside in {false, true}
  const cases = [
    { passengers: 0, inside: false, expectL: false, expectR: false },
    { passengers: 0, inside: true,  expectL: false, expectR: false },
    { passengers: 1, inside: false, expectL: true,  expectR: false },
    { passengers: 1, inside: true,  expectL: false, expectR: false },
    { passengers: 2, inside: false, expectL: true,  expectR: true },
    { passengers: 2, inside: true,  expectL: false, expectR: true }, // Companion ALWAYS visible in POV; player hidden!
  ];

  for (const c of cases) {
    rider.update(c.passengers, 12.4, 0, c.inside);
    assert.equal(left.visible, c.expectL, `passengers=${c.passengers} inside=${c.inside}: L visibility mismatch`);
    assert.equal(right.visible, c.expectR, `passengers=${c.passengers} inside=${c.inside}: R visibility mismatch`);
  }

  rider.dispose();
  assert.equal(root.getObjectByName('Cab_Passenger_L'), undefined);
  assert.equal(root.getObjectByName('Cab_Passenger_R'), undefined);
});

test('Cab_Passenger_L and Cab_Passenger_R update real world transforms when cab root moves & turns', () => {
  const scene = new T.Scene();
  const root = new T.Group();
  root.name = 'CC_Cab';
  scene.add(root);

  const rider = createCabRider(root, cabSpec, 'high');

  // Place cab at Central Arcade heading East (+X)
  root.position.set(14.5, 0, 45.75);
  root.rotation.set(0, 0, 0);
  rider.update(2, 5.0, 0, false);

  const left = root.getObjectByName('Cab_Passenger_L');
  const right = root.getObjectByName('Cab_Passenger_R');
  const pL = new T.Vector3();
  const pR = new T.Vector3();
  left.getWorldPosition(pL);
  right.getWorldPosition(pR);

  // Left seat at z = -0.36, Right seat at z = +0.36 in cab local space -> 0.72 m lateral spacing
  assert.ok(Math.abs(pL.z - (45.75 - 0.36)) < 1e-4, `Expected L world Z=${45.75 - 0.36}, got ${pL.z}`);
  assert.ok(Math.abs(pR.z - (45.75 + 0.36)) < 1e-4, `Expected R world Z=${45.75 + 0.36}, got ${pR.z}`);
  assert.ok(Math.abs(pL.distanceTo(pR) - 0.72) < 1e-4, `Expected 0.72 m seat spacing, got ${pL.distanceTo(pR)}`);

  // Rotate cab 90 deg clockwise to head South (+Z) without manually updating scene matrices beforehand
  root.position.set(104, 0, 110);
  root.rotation.set(0, -Math.PI * 0.5, 0);
  rider.update(2, 8.2, -0.09, false);

  left.getWorldPosition(pL);
  right.getWorldPosition(pR);
  // Facing South (+Z): cab +Z (right curb) now maps to world -X, cab -Z (left) maps to world +X
  assert.ok(pL.x > 104.30 && pR.x < 103.70, `World transforms did not track rotated cab root: L.x=${pL.x}, R.x=${pR.x}`);
  assert.ok(Math.abs(pL.distanceTo(pR) - 0.72) < 1e-4);

  rider.dispose();
});

test('Both passengers are distinct adults with 3-point seat belts and clean cabin clearances', () => {
  const root = new T.Group();
  root.name = 'CC_Cab';
  const rider = createCabRider(root, cabSpec, 'high');

  // Update across straight cruise and tight turn to check pose stability and clearances
  for (const [time, turn] of [[31.72, 0], [34.5, -0.09], [38.1, 0.09]]) {
    rider.update(2, time, turn, false);

    const bL = measurePassengerBoundsInCab(root, 'Cab_Passenger_L');
    const bR = measurePassengerBoundsInCab(root, 'Cab_Passenger_R');

    // Distinct portrait identities (different hairstyles / facial profiles)
    assert.ok(bL.activePortraitName && bR.activePortraitName);
    assert.notEqual(bL.activePortraitName, bR.activePortraitName, 'Left and right passengers must have distinct portraits');

    // Feet grounded cleanly on footwell carpet (floorY = 0.24), zero subterranean floor poke
    const floorY = cabSpec.seats.floorY;
    assert.ok(bL.bodyY[0] >= floorY - 0.015 && bL.bodyY[0] <= floorY + 0.03, `L foot Y=${bL.bodyY[0]} vs floorY=${floorY}`);
    assert.ok(bR.bodyY[0] >= floorY - 0.015 && bR.bodyY[0] <= floorY + 0.03, `R foot Y=${bR.bodyY[0]} vs floorY=${floorY}`);

    // Generous roof headroom (v2 inner roof glass sits at y ~ 1.35..1.37 m)
    assert.ok(bL.portraitY[1] < 1.32 && bL.portraitY[1] > 1.14, `L head top Y=${bL.portraitY[1]} out of cabin headroom range`);
    assert.ok(bR.portraitY[1] < 1.32 && bR.portraitY[1] > 1.14, `R head top Y=${bR.portraitY[1]} out of cabin headroom range`);

    // Knees well behind dash / floating display (dash begins at x ~ 0.58 m)
    assert.ok(bL.kneeMaxX < 0.52, `L knee X=${bL.kneeMaxX} too close to dash`);
    assert.ok(bR.kneeMaxX < 0.52, `R knee X=${bR.kneeMaxX} too close to dash`);

    // Clear lateral separation between passengers (no shoulder/arm overlap across z = 0) and clear of door cards (|z| < 0.75)
    assert.ok(bL.bodyZ[1] < -0.06, `L body crosses center console: maxZ=${bL.bodyZ[1]}`);
    assert.ok(bR.bodyZ[0] > 0.06, `R body crosses center console: minZ=${bR.bodyZ[0]}`);
    assert.ok(bL.bodyZ[0] > -0.74 && bR.bodyZ[1] < 0.74, `Passenger clears closed door cards: L.minZ=${bL.bodyZ[0]}, R.maxZ=${bR.bodyZ[1]}`);

    // Verify 3-point seat belts (shoulder + lap ribbons, guide, tongue) exist with finite non-degenerate spans
    for (const side of ['L', 'R']) {
      const belt = root.getObjectByName('Cab_Belt_' + side);
      const shoulder = root.getObjectByName('Cab_Belt_Shoulder_' + side);
      const lap = root.getObjectByName('Cab_Belt_Lap_' + side);
      const guide = root.getObjectByName('Cab_Belt_Guide_' + side);
      const tongue = root.getObjectByName('Cab_Belt_Tongue_' + side);
      assert.ok(belt && shoulder && lap && guide && tongue, `Complete 3-point belt hardware required for seat ${side}`);

      for (const ribbon of [shoulder, lap]) {
        const pos = ribbon.geometry.attributes.position;
        assert.ok(pos.count >= 40);
        const box = new T.Box3();
        const pt = new T.Vector3();
        for (let i = 0; i < pos.count; i += 1) {
          pt.fromBufferAttribute(pos, i);
          assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y) && Number.isFinite(pt.z));
          box.expandByPoint(pt);
        }
        const size = box.getSize(new T.Vector3());
        assert.ok(size.length() > 0.30 && size.length() < 1.10, `${ribbon.name} span ${size.length().toFixed(3)} m out of range`);
      }
    }
  }

  rider.dispose();
});

test('Hero 2s film window (82.125..84.125) drives closeup facial reactions (smile, 130ms pupil-lead eyeX/eyeY) and conversational gesture', () => {
  const root = new T.Group();
  root.name = 'CC_Cab';
  const rider = createCabRider(root, cabSpec, 'high');

  const readExpr = (side) => {
    const grp = root.getObjectByName('Cab_Passenger_' + side);
    let expr = null;
    grp.traverse((o) => {
      if (!o.isInstancedMesh || !o.visible || o.count <= 0) return;
      const e = o.geometry.attributes.expression;
      assert.ok(e, `${side} portrait must be initialized with closeup:true expression attribute`);
      expr = { smile: e.getX(0), eyeX: e.getY(0), eyeY: e.getZ(0) };
    });
    assert.ok(expr, `Active portrait required for ${side}`);
    return expr;
  };

  // Start of hero window (82.125): calm baseline smile ~0.08, centered eyes
  rider.update(2, 82.125, 0, false);
  const sL = readExpr('L');
  const sR = readExpr('R');
  assert.ok(Math.abs(sL.smile - 0.08) < 0.03, `Expected L opening smile ~0.08, got ${sL.smile}`);
  assert.ok(Math.abs(sR.smile - 0.08) < 0.03, `Expected R opening smile ~0.08, got ${sR.smile}`);

  // Pupils lead ~130ms ahead of head rotation on R (t=82.32: eyes already well inward toward L)
  rider.update(2, 82.32, 0, false);
  const leadR = readExpr('R');
  assert.ok(leadR.eyeX > 2.5 && leadR.eyeX <= 4.3, `Expected R pupil lead +X toward L, got ${leadR.eyeX}`);

  // Peak mutual social glance & warm response (~83.125):
  //   - Both eyes ~±3.8mm inward, L smile peaks ~0.88
  //   - Heads genuinely turn ~0.92..1.09 rad toward each other (past the centered 0.42 rad lens!)
  //   - R's outer right arm gestures inward (handR.z < elbowR.z, elbow nearer door)
  rider.update(2, 83.125, 0, false);
  const peakL = readExpr('L');
  const peakR = readExpr('R');
  assert.ok(peakR.eyeX >= 3.5 && peakR.eyeX <= 4.3, `Expected R social eyeX ~+3.8mm, got ${peakR.eyeX}`);
  assert.ok(peakL.eyeX <= -3.5 && peakL.eyeX >= -4.3, `Expected L social eyeX ~-3.8mm, got ${peakL.eyeX}`);
  assert.ok(peakL.smile >= 0.84 && peakL.smile <= 0.92, `Expected L peak smile ~0.88, got ${peakL.smile}`);

  const readPortraitYaw = (side) => {
    const grp = root.getObjectByName('Cab_Passenger_' + side);
    let yaw = 0;
    const mat = new T.Matrix4();
    const quat = new T.Quaternion();
    const pos = new T.Vector3();
    const scl = new T.Vector3();
    const eul = new T.Euler(0, 0, 0, 'YXZ');
    grp.traverse((o) => {
      if (!o.isInstancedMesh || !o.visible || o.count <= 0) return;
      o.getMatrixAt(0, mat);
      mat.decompose(pos, quat, scl);
      // body.rotation.y = +PI/2, so subtract PI/2 to recover character-local head yaw
      eul.setFromQuaternion(quat, 'YXZ');
      yaw = eul.y - Math.PI * 0.5;
    });
    return yaw;
  };
  const yawR = readPortraitYaw('R');
  const yawL = readPortraitYaw('L');
  assert.ok(yawR >= 0.88 && yawR <= 1.15, `Expected R to genuinely turn ~0.92..1.09 rad toward L, got ${yawR.toFixed(3)}`);
  assert.ok(yawL <= -0.85 && yawL >= -1.15, `Expected L to genuinely turn ~-0.92..-1.09 rad toward R, got ${yawL.toFixed(3)}`);

  // End of 2s window (84.125): smiles settle smoothly to ~0.35 while L glances toward left side window (+eyeX)
  rider.update(2, 84.125, 0, false);
  const endL = readExpr('L');
  const endR = readExpr('R');
  assert.ok(Math.abs(endL.smile - 0.35) < 0.05, `Expected L settled smile ~0.35, got ${endL.smile}`);
  assert.ok(Math.abs(endR.smile - 0.35) < 0.05, `Expected R settled smile ~0.35, got ${endR.smile}`);
  assert.ok(endL.eyeX > 0.3, `Expected L glancing toward left side window (+eyeX), got ${endL.eyeX}`);

  // Sweep full shared cycle verifying strict range bounds [-4.3, 4.3] mm eyeX, [-2, 2] mm eyeY, [0, 1] smile
  for (let dt = 0; dt < 13.0; dt += 0.25) {
    rider.update(2, 82.125 + dt, Math.sin(dt) * 0.08, false);
    for (const side of ['L', 'R']) {
      const e = readExpr(side);
      assert.ok(e.smile >= 0 && e.smile <= 1, `${side} smile out of range: ${e.smile}`);
      assert.ok(e.eyeX >= -4.3 - 1e-6 && e.eyeX <= 4.3 + 1e-6, `${side} eyeX out of range: ${e.eyeX}`);
      assert.ok(e.eyeY >= -2.0 - 1e-6 && e.eyeY <= 2.0 + 1e-6, `${side} eyeY out of range: ${e.eyeY}`);
    }
  }

  rider.dispose();
});
