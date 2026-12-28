import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';

import { createCommuters } from '../src/world/commuters.js';
import { computeCommuterPose, GAIT_DIMS } from '../src/world/commuters/gait.js';
import {
  buildCommuterCast,
  crossingSurfaceY,
  HERO_CROSSING_X,
  HERO_PERIOD,
  sampleCommuterState,
} from '../src/world/commuters/paths.js';
import { boards, onBoard, PLATFORM, TRACK } from '../src/world/layout.js';

test('createCommuters respects <= 20 draw calls, <= 100k triangles, deterministic updates, and clean dispose', () => {
  const scene = new T.Scene();
  const world = {
    scene,
    camera: null, // null camera exercises worst-case unculled triangle budget (100% active)
    quality: 'high',
    hires: true,
    time: 21,
  };

  const commuters = createCommuters(world);
  assert.equal(typeof commuters.update, 'function');
  assert.equal(typeof commuters.dispose, 'function');

  const group = scene.getObjectByName('Commuters');
  assert.ok(group, 'Commuters group should be added to world.scene');

  commuters.update(21.0);
  const stats = group.userData.stats;
  assert.ok(stats.maxLayers <= 20, `Expected <= 20 layers, got ${stats.maxLayers}`);
  assert.ok(stats.drawCalls <= 20, `Expected <= 20 draw calls, got ${stats.drawCalls}`);
  assert.ok(stats.activeCommuters >= 80, `Expected rich crowd, got ${stats.activeCommuters}`);
  assert.ok(
    stats.activeTriangles <= 100000,
    `Worst-case unculled triangles must be <= 100k, got ${stats.activeTriangles}`,
  );

  // Verify deterministic absolute-time pose (no dt drift)
  const snapshotA = Float32Array.from(group.children[0].instanceMatrix.array);
  commuters.update(77.4);
  commuters.update(21.0);
  const snapshotB = Float32Array.from(group.children[0].instanceMatrix.array);
  assert.deepEqual(Array.from(snapshotA), Array.from(snapshotB));

  // Verify distance + frustum culling & near-LOD activation when camera views Omarchy platform close-up
  const cam = new T.PerspectiveCamera(58, 16 / 9, 0.1, 1000);
  cam.position.set(-4.9, 5.95, 2.35);
  cam.lookAt(-4.9, 5.82, 4.75);
  cam.updateMatrixWorld();
  world.camera = cam;
  commuters.update(21.0);
  const nearStats = group.userData.stats;
  assert.ok(nearStats.activeCommuters < stats.activeCommuters, 'Expected frustum/distance culling to drop unseen boards');
  assert.ok(nearStats.nearCommuters >= 2, `Expected near detailed bodies on platform close-up, got ${nearStats.nearCommuters}`);
  assert.ok(
    nearStats.nearBodyDrawCalls + nearStats.portraitDrawCalls <= 80,
    `Near extra draw calls must stay well within <= 80 combined budget, got ${nearStats.nearBodyDrawCalls + nearStats.portraitDrawCalls}`,
  );
  assert.ok(
    nearStats.nearBodyTriangles + nearStats.portraitTriangles <= 150000,
    `Near extra triangles must stay within <= 150k combined budget, got ${nearStats.nearBodyTriangles + nearStats.portraitTriangles}`,
  );

  // Verify near SkinnedMesh rigs exist, have 24-bone skeletons, zero NaN positions, and grounded soles
  const nearMeshes = group.children.filter((c) => c.isSkinnedMesh && c.visible);
  assert.equal(nearMeshes.length, nearStats.nearCommuters);
  for (const sm of nearMeshes) {
    assert.equal(sm.skeleton.bones.length, 24, 'Expected 24-bone articulated human skeleton');
    const pos = sm.geometry.attributes.position;
    let minY = Infinity;
    for (let k = 0; k < pos.count; k += 1) {
      const y = pos.getY(k);
      assert.ok(Number.isFinite(y), 'Near mesh vertex must be finite');
      if (y < minY) minY = y;
    }
    assert.ok(Math.abs(minY) < 0.005, `Expected flat shoe sole at y=0, got minY=${minY}`);
  }

  // Verify low quality cleanly skips near skinned meshes while keeping distant crowd fast
  const lowScene = new T.Scene();
  const lowWorld = { scene: lowScene, camera: cam, quality: 'low', hires: false, time: 21 };
  const lowCommuters = createCommuters(lowWorld);
  const lowStats = lowScene.getObjectByName('Commuters').userData.stats;
  assert.equal(lowStats.nearCommuters, 0, 'Low quality should skip heavy near skinned bodies');
  assert.ok(lowStats.distantDrawCalls <= 20, `Low quality distant draw calls must be <= 20, got ${lowStats.distantDrawCalls}`);
  assert.ok(lowStats.distantTriangles <= 100000);
  lowCommuters.dispose();

  commuters.dispose();
  assert.equal(scene.getObjectByName('Commuters'), undefined);
});

test('Seated bench posture plants soles on y=0 and seats pelvis cleanly at bench slat height', () => {
  for (const seatHeight of [0.612, 0.485]) {
    const pose = computeCommuterPose({
      speed: 0,
      arcDist: 0,
      time: 12,
      phaseOffset: 0.3,
      heightScale: 1.0,
      idleStyle: 'seated',
      seatHeight,
    });
    assert.equal(pose.isSeated, true);
    assert.ok(Math.abs(pose.leftAnkle.y - GAIT_DIMS.SOLE_OFFSET) < 1e-4, 'Left sole must sit flat on pavement');
    assert.ok(Math.abs(pose.rightAnkle.y - GAIT_DIMS.SOLE_OFFSET) < 1e-4, 'Right sole must sit flat on pavement');
    assert.ok(
      pose.pelvis.y > seatHeight + 0.05 && pose.pelvis.y < seatHeight + 0.14,
      `Seated pelvis should rest at seatHeight ${seatHeight}, got ${pose.pelvis.y}`,
    );
    assert.ok(pose.leftLeg.knee.z > 0.25 && pose.rightLeg.knee.z > 0.25, 'Seated knees must extend forward over bench');
  }
});

test('Omarchy platform commuters never clip into each other or station obstructions', () => {
  const cast = buildCommuterCast();
  // Confirm platform bench commuters are appended at the very end without shifting existing tram cast indexes
  assert.equal(cast.length, 104);
  assert.equal(cast[0].id, 'hero-0-0');
  assert.equal(cast[6].id, 'om-plat-1');
  const platBenches = cast.slice(-2);
  assert.ok(platBenches[0].id.startsWith('om-plat-bench-'));
  assert.ok(platBenches[1].id.startsWith('om-plat-bench-'));
  assert.equal(platBenches[0].y, PLATFORM);
  assert.equal(platBenches[1].y, PLATFORM);
  assert.equal(platBenches[0].seatHeight, 0.485);
  assert.equal(platBenches[1].seatHeight, 0.485);

  const omPlat = cast.filter((a) => a.boardId === 'om' && (a.role === 'platform-idle' || a.yMode === 'platform' || (a.role === 'bench-seated' && a.y === PLATFORM)));
  assert.equal(omPlat.length, 10);

  // Station obstructions from art/claude/out/station_collision.json (world z = local z + 2.35)
  const bins = [[-6.35, 6.70, 0.28], [6.35, 6.70, 0.28]];
  const benches = [
    [-14.25, -11.55, 6.40, 7.07],
    [-10.05, -7.35, 6.40, 7.07],
    [7.55, 10.25, 6.40, 7.07],
  ];

  for (let t = 0; t < 84; t += 0.5) {
    const states = omPlat.map((a) => ({ a, st: sampleCommuterState(a, t) }));
    // Pairwise separation across all Omarchy platform commuters
    for (let i = 0; i < states.length; i += 1) {
      for (let j = i + 1; j < states.length; j += 1) {
        const d = Math.hypot(states[i].st.x - states[j].st.x, states[i].st.z - states[j].st.z);
        assert.ok(
          d >= 0.65,
          `Platform commuters ${states[i].a.id} and ${states[j].a.id} collided (d=${d.toFixed(2)}m) at t=${t}`,
        );
      }
      // Walking/standing commuters stay clear of bins and benches
      const { a, st } = states[i];
      for (const [bx, bz, br] of bins) {
        assert.ok(Math.hypot(st.x - bx, st.z - bz) > br + 0.30, `${a.id} clipped bin at t=${t}`);
      }
      if (a.role !== 'bench-seated') {
        for (const [x0, x1, z0, z1] of benches) {
          const inBench = st.x >= x0 - 0.25 && st.x <= x1 + 0.25 && st.z >= z0 - 0.35 && st.z <= z1 + 0.25;
          assert.equal(inBench, false, `Walking/standing ${a.id} clipped bench at (${st.x.toFixed(2)}, ${st.z.toFixed(2)})`);
        }
      }
    }
  }
});

test('Hero pedestrian crossing pair matches exact 28s tram stop choreography without teleporting', () => {
  const cast = buildCommuterCast();
  const heroes = cast.filter((a) => a.role === 'hero-crossing');
  assert.equal(heroes.length, 6);

  // Check across 4 consecutive 28-second periods
  for (let cycle = 0; cycle < 4; cycle += 1) {
    const base = cycle * HERO_PERIOD;

    // At t mod 28 = 21.0, find the crossing pair closest to z = 0
    const at21 = heroes
      .map((a) => ({ a, st: sampleCommuterState(a, base + 21.0) }))
      .filter(({ st }) => Math.abs(st.x - HERO_CROSSING_X) < 1.8 && Math.abs(st.z) < 2.0);
    assert.equal(at21.length, 2, `Expected exactly 2 hero pedestrians at crossing on cycle ${cycle}`);

    const midZ21 = (at21[0].st.z + at21[1].st.z) * 0.5;
    assert.ok(Math.abs(midZ21) < 0.08, `Expected pair centered at z=0 at t=21s, got ${midZ21.toFixed(3)}`);
    for (const { st } of at21) {
      assert.ok(st.x >= -46.5 && st.x <= -42.7, `Hero x=${st.x} must stay inside zebra crossing`);
      assert.ok(Math.abs(st.speed - 2.0) < 0.25, `Expected ~2 m/s crossing speed, got ${st.speed}`);
      assert.equal(st.visibilityScale, 1);
    }

    // Track that exact pair from approach (16.7) -> stop (19.5) -> clear (22.5) -> north exit (25.4)
    const pairAgents = at21.map((item) => item.a);
    const z167 = pairAgents.map((a) => sampleCommuterState(a, base + 16.7).z);
    const z195 = pairAgents.map((a) => sampleCommuterState(a, base + 19.5).z);
    const z225 = pairAgents.map((a) => sampleCommuterState(a, base + 22.5).z);
    const z254 = pairAgents.map((a) => sampleCommuterState(a, base + 25.4).z);

    assert.ok((z167[0] + z167[1]) / 2 > 7.8 && (z167[0] + z167[1]) / 2 < 9.6, `Expected z~+9 at 16.7s, got ${z167}`);
    assert.ok(Math.min(...z195) > 2.4, `Pair must still be south of rail at 19.5s, got ${z195}`);
    assert.ok(Math.max(...z225) < -2.4, `Pair must be clear north of rail by 22.5s, got ${z225}`);
    assert.ok((z254[0] + z254[1]) / 2 < -7.8 && (z254[0] + z254[1]) / 2 > -9.8, `Expected z~-9 at 25.4s, got ${z254}`);

    // Verify smooth motion with zero jumps over 0.25s steps across crossing window
    for (const a of pairAgents) {
      let prev = sampleCommuterState(a, base + 14.0);
      for (let dt = 14.25; dt <= 27.0; dt += 0.25) {
        const cur = sampleCommuterState(a, base + dt);
        const stepDist = Math.hypot(cur.x - prev.x, cur.z - prev.z);
        assert.ok(stepDist < 0.75, `Unexpected jump of ${stepDist}m at t=${base + dt}`);
        prev = cur;
      }
    }
  }
});

test('Biomechanical gait enforces planted soles, forward knees, and opposite arm/leg swing', () => {
  for (let i = 0; i < 40; i += 1) {
    const arcDist = i * 0.08;
    const pose = computeCommuterPose({
      speed: 1.9,
      arcDist,
      time: i * 0.05,
      phaseOffset: 0,
      heightScale: 1,
    });

    // Neither ankle ever sinks below flat sole height
    assert.ok(pose.leftAnkle.y >= GAIT_DIMS.SOLE_OFFSET - 0.001);
    assert.ok(pose.rightAnkle.y >= GAIT_DIMS.SOLE_OFFSET - 0.001);

    // At least one foot is always grounded (no floating double-flight running)
    const minAnkleY = Math.min(pose.leftAnkle.y, pose.rightAnkle.y);
    assert.ok(minAnkleY <= GAIT_DIMS.SOLE_OFFSET + 0.015, `Both feet lifted off ground: ${minAnkleY}`);

    // Both knees bend naturally forward (+Z) and stay within exact thigh length
    const leftThighLen = Math.hypot(
      pose.leftLeg.knee.y - pose.leftHip.y,
      pose.leftLeg.knee.z - pose.leftHip.z,
    );
    assert.ok(Math.abs(leftThighLen - GAIT_DIMS.THIGH_LEN) < 0.002);
    assert.ok(pose.leftLeg.knee.z >= Math.min(pose.leftHip.z, pose.leftAnkle.z) - 0.01);
    assert.ok(pose.rightLeg.knee.z >= Math.min(pose.rightHip.z, pose.rightAnkle.z) - 0.01);

    // Opposite arm & leg swing check when stride is clearly extended
    if (pose.leftAnkle.z > pose.rightAnkle.z + 0.14) {
      assert.ok(
        pose.rightArm.upperPitch > pose.leftArm.upperPitch,
        'Right arm must swing forward when left leg steps forward',
      );
    } else if (pose.rightAnkle.z > pose.leftAnkle.z + 0.14) {
      assert.ok(
        pose.leftArm.upperPitch > pose.rightArm.upperPitch,
        'Left arm must swing forward when right leg steps forward',
      );
    }
  }
});

test('Platform sightlines, live sign zone, board bounds, and live-rail safety hold across time', () => {
  const cast = buildCommuterCast();
  const omPlatform = cast.filter((a) => a.boardId === 'om' && (a.role === 'platform-idle' || a.yMode === 'platform'));
  assert.ok(omPlatform.length >= 5 && omPlatform.length <= 9, `Expected 5-9 Omarchy platform commuters, got ${omPlatform.length}`);

  for (let t = 0; t < 112; t += 1.5) {
    for (const a of cast) {
      const st = sampleCommuterState(a, t);
      const b = boards.find((board) => board.id === a.boardId);
      assert.ok(b, `Unknown board ${a.boardId}`);
      assert.ok(onBoard(b, st.x, st.z), `Commuter ${a.id} stepped off board ${b.id} at (${st.x.toFixed(1)}, ${st.z.toFixed(1)})`);

      const dx = st.x - b.x;
      const dz = st.z - b.z;

      if (a.boardId === 'om' && Math.abs(st.y - PLATFORM) < 0.1 && dz < 9) {
        // Keep central photo corridor x = -2..2 unobstructed
        assert.ok(Math.abs(dx) > 2.0, `Omarchy platform commuter ${a.id} entered photo corridor x=${dx.toFixed(2)}`);
        // Keep live departure sign footprint x = 4..8, z = 3..4.2 clear
        const inSign = dx >= 3.8 && dx <= 8.2 && dz >= 2.8 && dz <= 4.35;
        assert.equal(inSign, false, `Omarchy commuter ${a.id} clipped live sign zone at (${dx.toFixed(2)}, ${dz.toFixed(2)})`);
      }

      // Non-hero commuters never cross live ground tracks (|localZ| < 3.5 at ground level)
      if (a.role !== 'hero-crossing' && st.y < 4.0) {
        assert.ok(Math.abs(dz) > 4.0, `Non-hero commuter ${a.id} entered live track at dz=${dz.toFixed(2)}`);
      }

      // No ground boulevard walkers along DGX z = 44
      if (a.boardId === 'dgx') {
        assert.ok(Math.abs(dz - 44) > 4.0, `DGX commuter ${a.id} walked on excluded z=44 corridor`);
      }

      // Omarchy south boulevard walkers & hero pedestrians stay clear of the z=45.75 Cybercab lane (z <= 44.1)
      if (a.boardId === 'om' && a.role !== 'bench-seated' && st.y < 1.0 && dz > 35) {
        assert.ok(dz <= 44.1, `Omarchy street commuter ${a.id} entered Cybercab lane at z=${dz.toFixed(2)}`);
      }
    }
  }
});

test('Crossing surface profile matches y=0.21 pad on |z|<=2.3 ramping smoothly to y=0 at |z|=3.4', () => {
  assert.ok(Math.abs(crossingSurfaceY(HERO_CROSSING_X, 0) - TRACK) < 1e-6);
  assert.ok(Math.abs(crossingSurfaceY(HERO_CROSSING_X, 2.3) - TRACK) < 1e-6);
  assert.ok(Math.abs(crossingSurfaceY(HERO_CROSSING_X, -2.3) - TRACK) < 1e-6);
  const midRamp = crossingSurfaceY(HERO_CROSSING_X, 2.85);
  assert.ok(midRamp > 0.05 && midRamp < TRACK - 0.05, `Expected smooth ramp midpoint, got ${midRamp}`);
  assert.equal(crossingSurfaceY(HERO_CROSSING_X, 3.4), 0);
  assert.equal(crossingSurfaceY(HERO_CROSSING_X, -3.4), 0);
});

test('Third-person clearance blocks lens/hero overlap ONLY while world.avatar.root.visible', () => {
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(62, 1.6, 0.1, 1000);
  const avatarRoot = new T.Group();
  avatarRoot.visible = false;
  avatarRoot.position.set(0, PLATFORM, 7.75);
  scene.add(avatarRoot);

  const world = {
    scene,
    camera: cam,
    avatar: { root: avatarRoot },
    quality: 'high',
    hires: false,
    time: 10.015,
  };
  const commuters = createCommuters(world);
  const group = scene.getObjectByName('Commuters');

  // Repro camera at g.pilot.yaw = Math.PI * 0.65, t = 10.035 (lands ~0.24 m from om-plat-8's head!)
  const yaw = Math.PI * 0.65;
  const pitch = 0.265 - 0.25 * 0.93;
  const arm = 3.83;
  const back = arm * Math.cos(pitch);
  const side = 0.55;
  cam.position.set(back * Math.sin(yaw) + side * Math.cos(yaw), PLATFORM + 1.52 + arm * Math.sin(pitch), 7.75 + back * Math.cos(yaw) - side * Math.sin(yaw));
  cam.rotation.order = 'YXZ';
  cam.rotation.set(-Math.atan2(arm * Math.sin(pitch), back), yaw, 0);
  cam.updateMatrixWorld();

  // 1. With avatar.root.visible = false (first-person / film), output must be bit-for-bit identical to no avatar at all
  commuters.update(10.035);
  const visibleHidden = group.children.filter((c) => c.isSkinnedMesh && c.visible).map((c) => [c.position.x, c.position.y, c.position.z]);
  const fpDistMin = Math.min(...visibleHidden.map(([x, y, z]) => Math.hypot(x - cam.position.x, y + 1.5 - cam.position.y, z - cam.position.z)));
  assert.ok(fpDistMin < 0.6, `Baseline first-person repro should include near-lens commuter (got minDist=${fpDistMin.toFixed(2)})`);

  // Compare against a clean world without world.avatar at all
  const cleanScene = new T.Scene();
  const cleanCommuters = createCommuters({ scene: cleanScene, camera: cam, quality: 'high', hires: false, time: 10.035 });
  const cleanVisible = cleanScene.getObjectByName('Commuters').children.filter((c) => c.isSkinnedMesh && c.visible).map((c) => [c.position.x, c.position.y, c.position.z]);
  assert.deepEqual(visibleHidden, cleanVisible, 'Hidden avatar must leave commuters bit-for-bit unchanged');
  cleanCommuters.dispose();

  // 2. Enable third-person mode (avatar.root.visible = true) -> repro lens-blocker must be cleared while crowd remains visible
  avatarRoot.visible = true;
  commuters.update(10.015);
  commuters.update(10.035);
  const tpVisible = group.children.filter((c) => c.isSkinnedMesh && c.visible);
  assert.ok(tpVisible.length >= 2, `Platform crowd beyond lens must remain visible (got ${tpVisible.length})`);
  for (const sm of tpVisible) {
    const qY = Math.max(sm.position.y + 0.05, Math.min(sm.position.y + 1.8, cam.position.y));
    const dCam = Math.hypot(sm.position.x - cam.position.x, qY - cam.position.y, sm.position.z - cam.position.z);
    assert.ok(dCam >= 1.24, `Commuter clipped camera lens in third person (dCam=${dCam.toFixed(2)}m)`);
  }

  // 3. Natural smooth hero avoidance: place hero directly on east platform stroller's line (z = 5.65) and step time smoothly
  const cast = buildCommuterCast();
  const stroller = cast.find((a) => a.id === 'om-plat-8');
  const stAt14 = sampleCommuterState(stroller, 14.0);
  avatarRoot.position.set(stAt14.x, PLATFORM, 5.65);
  cam.position.set(stAt14.x, PLATFORM + 1.8, 9.5);
  cam.lookAt(stAt14.x, PLATFORM + 1.4, 5.65);
  cam.updateMatrixWorld();

  for (let s = 11.5; s <= 15.5; s += 0.05) {
    commuters.update(s);
    const activeMeshes = group.children.filter((c) => c.isSkinnedMesh && c.visible);
    for (const sm of activeMeshes) {
      const dHero = Math.hypot(sm.position.x - avatarRoot.position.x, sm.position.z - avatarRoot.position.z);
      assert.ok(dHero >= 0.67, `Commuter overlapped hero body at t=${s.toFixed(2)} (dHero=${dHero.toFixed(2)}m)`);
      // Stay strictly inside safe Omarchy platform deck edges
      if (Math.abs(sm.position.y - PLATFORM) < 0.2) {
        assert.ok(sm.position.z >= 3.20 && sm.position.z <= 11.80, `Deflected platform commuter left safe deck (z=${sm.position.z.toFixed(2)})`);
      }
    }
  }

  // 4. Turning avatar.root.visible back to false immediately restores exact baseline determinism
  avatarRoot.visible = false;
  cam.position.set(back * Math.sin(yaw) + side * Math.cos(yaw), PLATFORM + 1.52 + arm * Math.sin(pitch), 7.75 + back * Math.cos(yaw) - side * Math.sin(yaw));
  cam.rotation.set(-Math.atan2(arm * Math.sin(pitch), back), yaw, 0);
  cam.updateMatrixWorld();
  commuters.update(10.035);
  const restored = group.children.filter((c) => c.isSkinnedMesh && c.visible).map((c) => [c.position.x, c.position.y, c.position.z]);
  assert.deepEqual(restored, visibleHidden, 'Disabling third-person must immediately restore deterministic poses');

  commuters.dispose();
});
