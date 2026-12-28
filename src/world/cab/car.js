/**
 * Circuit City — Summonable Yellow Tesla Cybercab Runtime
 *
 * Exports:
 *   export async function createCab(world, url) -> { root, update, view, dispose }
 *
 * Binds strictly to Claude's fixed contract in art/claude/cab/cab.json:
 *   - Frame: +Y up, nose +X, +Z right-hand curb, origin y = 0 at ground center
 *   - GLTFLoader + MeshoptDecoder (with contract-identical sculpted Cybercab
 *     fallback when offline / in Node tests / while GLB asset is finalizing)
 *   - Ackermann front steering and wheel spin from arc length and tyre radius.
 *   - The right-side door turns around the exported hinge axis.
 *   - Dynamic material hooks: CC_CAB_Screen (1120x480 live FSD touchscreen,
 *     flipY = false), CC_CAB_Status (roof hail light), CC_CAB_Light_Head/Tail,
 *     CC_CAB_Light_Brake (decel/stop), CC_CAB_Turn_R (corner/curb blinker),
 *     CC_ACCENT_Jade (linked to world.m.accent for live theme wave harmony)
 *   - World-space passenger camera `view(yaw = 0, pitch = 0)` matching
 *     src/play/lens.js (`rotation.set(pitch, yaw, 0, 'YXZ')`, -Z forward),
 *     looking out the windshield from Cab_Eye_L while framing the center dash.
 */

import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import cabSpec from '../../../art/claude/cab/cab.json' with { type: 'json' };
import { createCabDisplay } from './display.js';
import { cabFinish } from './finish.js';
import { createCabRider } from './rider.js';
import { travelBag } from './luggage.js';
import { setCurbDoor } from './hinge.js';
import { cabForwardDistance, cabLength, cabRoute, cabStops, wrapCabDistance } from './route.js';

const WHEELBASE = cabSpec.dimensions.wheelbase; // 2.78 m
const HALF_TRACK = cabSpec.dimensions.track * 0.5; // 0.855 m
const WHEEL_RADIUS = cabSpec.wheels.radius;
const WHEEL_WIDTH = cabSpec.wheels.width; // 0.235 m
const MAX_STEER = 0.55; // rad (contract limit)

const EYE_SPEC = cabSpec.cameras.eyeLeft;
const EYE_DX = EYE_SPEC.lookAt[0] - EYE_SPEC.position[0];
const EYE_DY = EYE_SPEC.lookAt[1] - EYE_SPEC.position[1];
const EYE_DZ = EYE_SPEC.lookAt[2] - EYE_SPEC.position[2];
// Three.js camera looks down local -Z; align local +X to -PI/2, then yaw slightly
// toward +Z (right/center screen) matching Cab_Eye_L lookAt vector.
const EYE_BASE_YAW_OFFSET = -Math.PI * 0.5 - Math.atan2(EYE_DZ, EYE_DX);
const EYE_BASE_PITCH = Math.atan2(EYE_DY, Math.hypot(EYE_DX, EYE_DZ));

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Flips PlaneGeometry V coordinates so glTF `texture.flipY = false` renders
 * right-side-up identically to Claude's `Cab_Display_Screen` UVs.
 */
function flipPlaneGeometryV(geometry) {
  const uv = geometry.attributes.uv;
  if (!uv) return geometry;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setY(i, 1 - uv.getY(i));
  }
  uv.needsUpdate = true;
  return geometry;
}

/**
 * Generates a soft elliptical under-body contact shadow texture so the Cybercab
 * sits solidly grounded on any road tone without hard rectangular edges.
 */
function createContactShadowTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);

  const drawLayer = (cx, cy, rx, ry, alpha) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
    g.addColorStop(0, `rgba(2, 6, 12, ${alpha})`);
    g.addColorStop(0.58, `rgba(2, 6, 12, ${alpha * 0.72})`);
    g.addColorStop(0.84, `rgba(2, 6, 12, ${alpha * 0.22})`);
    g.addColorStop(1, 'rgba(2, 6, 12, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawLayer(128, 64, 118, 56, 0.72);
  drawLayer(128, 64, 92, 42, 0.54);

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Builds a live MeshStandardMaterial bound to the FSD CanvasTexture.
 */
function createScreenMaterial(displayTexture) {
  return new T.MeshStandardMaterial({
    name: 'CC_CAB_Screen',
    color: '#000000',
    map: displayTexture || null,
    emissive: '#ffffff',
    emissiveMap: displayTexture || null,
    // Keep peak display luminance just below stage.js bloom threshold (0.94)
    // and use anti-glare roughness so cabin/street lamps never blob over text.
    emissiveIntensity: 0.88,
    roughness: 0.92,
    metalness: 0.0,
  });
}

// A short ram links the hinged display to the fixed puck below the dash.
function monitorMount(anchor,disposables) {
  if (!anchor?.getObjectByName('Cab_Display_Bezel')) return;
  const home=anchor.quaternion.clone();
  const vertical=new T.Vector3(0,1,0);
  const axis=new T.Vector3(),target=new T.Vector3();
  const socket=new T.Vector3(0,-.02,-.016);
  const source=socket.clone().applyQuaternion(home).add(anchor.position);
  const geo=new T.CylinderGeometry(.014,.015,1,12);
  const alloy=new T.MeshStandardMaterial({color:'#807266',metalness:.62,roughness:.28});
  const strut=new T.Mesh(geo,alloy);
  strut.name='Cab_Display_Ram';
  anchor.parent.add(strut);
  disposables.push(geo,alloy);
  return opening=>{
    // Slide clear of the dash before turning toward the passenger.
    const reach=T.MathUtils.smoothstep(opening,.01,.78);
    const turn=T.MathUtils.smoothstep(opening,.1,.978);
    anchor.position.fromArray(cabSpec.display.center);
    anchor.position.x-=.098*reach;
    anchor.quaternion.setFromAxisAngle(vertical,.442*turn).multiply(home);
    target.copy(socket).applyQuaternion(anchor.quaternion).add(anchor.position);
    const travel=axis.subVectors(target,source).length();
    strut.visible=travel>.001;
    if(!strut.visible)return;
    strut.scale.y=travel;
    strut.position.lerpVectors(source,target,.5);
    strut.quaternion.setFromUnitVectors(vertical,axis.normalize());
  };
}

// Capture the animation nodes and light materials on the loaded or fallback model.
function bindCabRig(modelRoot, { displayTexture, screenMaterial, accentMaterial, castShadow, disposables }) {
  const hooks = {
    status: [],
    head: [],
    tail: [],
    brake: [],
    turnL: [],
    turnR: [],
  };

  let screenBound = false;

  modelRoot.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasTransparent = mats.some((m) => m?.transparent);
    obj.castShadow = !hasTransparent && castShadow;
    obj.receiveShadow = true;

    const updatedMats = mats.map((mat) => {
      const mName = mat?.name || '';
      if (mName === 'CC_CAB_Screen' || obj.name === cabSpec.display.mesh) {
        screenBound = true;
        return screenMaterial;
      }
      if (mName.startsWith('CC_ACCENT') && accentMaterial) {
        return accentMaterial;
      }
      if (mName === 'CC_CAB_Status') {
        const cloned = mat.clone();
        disposables.push(cloned);
        hooks.status.push(cloned);
        return cloned;
      }
      if (mName === 'CC_CAB_Light_Head') {
        const cloned = mat.clone();
        if (cloned.emissiveIntensity != null) cloned.emissiveIntensity = Math.min(4.4, cloned.emissiveIntensity || 3.4);
        disposables.push(cloned);
        hooks.head.push(cloned);
        return cloned;
      }
      if (mName === 'CC_CAB_Light_Tail') {
        const cloned = mat.clone();
        if (cloned.emissiveIntensity != null) cloned.emissiveIntensity = Math.min(2.6, cloned.emissiveIntensity || 2.0);
        disposables.push(cloned);
        hooks.tail.push(cloned);
        return cloned;
      }
      if (mName === 'CC_CAB_Light_Brake') {
        const cloned = mat.clone();
        if (cloned.emissive && cloned.emissive.r + cloned.emissive.g + cloned.emissive.b < 0.05) {
          cloned.emissive.set('#ff1f18');
        }
        disposables.push(cloned);
        hooks.brake.push(cloned);
        return cloned;
      }
      if (mName === 'CC_CAB_Turn_L') {
        const cloned = mat.clone();
        if (cloned.emissive && cloned.emissive.r + cloned.emissive.g + cloned.emissive.b < 0.05) {
          cloned.emissive.set('#ff9d1c');
        }
        disposables.push(cloned);
        hooks.turnL.push(cloned);
        return cloned;
      }
      if (mName === 'CC_CAB_Turn_R') {
        const cloned = mat.clone();
        if (cloned.emissive && cloned.emissive.r + cloned.emissive.g + cloned.emissive.b < 0.05) {
          cloned.emissive.set('#ff9d1c');
        }
        disposables.push(cloned);
        hooks.turnR.push(cloned);
        return cloned;
      }
      return mat;
    });

    obj.material = Array.isArray(obj.material) ? updatedMats : updatedMats[0];
  });

  // Fallback overlay plane on Cab_Display_Anchor if a GLB lacks CC_CAB_Screen mesh
  const displayAnchor = modelRoot.getObjectByName(cabSpec.display.anchor) || null;
  if (!screenBound && displayAnchor && displayTexture) {
    const geo = flipPlaneGeometryV(new T.PlaneGeometry(cabSpec.display.width, cabSpec.display.height));
    disposables.push(geo);
    const overlay = new T.Mesh(geo, screenMaterial);
    overlay.name = 'Cab_Display_Overlay';
    overlay.position.set(0, 0, 0.002);
    displayAnchor.add(overlay);
  }

  return {
    root: modelRoot,
    aimScreen: monitorMount(displayAnchor,disposables),
    steerFL: modelRoot.getObjectByName(cabSpec.wheels.FL.steer) || null,
    steerFR: modelRoot.getObjectByName(cabSpec.wheels.FR.steer) || null,
    spinWheels: [
      modelRoot.getObjectByName(cabSpec.wheels.FL.spin),
      modelRoot.getObjectByName(cabSpec.wheels.FR.spin),
      modelRoot.getObjectByName(cabSpec.wheels.RL.spin),
      modelRoot.getObjectByName(cabSpec.wheels.RR.spin),
    ].filter(Boolean),
    doorR: modelRoot.getObjectByName(cabSpec.doors.R.node) || null,
    doorL: modelRoot.getObjectByName(cabSpec.doors.L.node) || null,
    eyeLeft: modelRoot.getObjectByName(EYE_SPEC.node) || null,
    hooks,
  };
}

/**
 * Contract-exact sculpted yellow Tesla Cybercab fallback matching every node name,
 * dimension, pivot, display anchor, and material hook in art/claude/cab/cab.json.
 * Used in headless Node tests or while Claude's cab.glb is being finalized.
 */
function createFallbackCybercab(screenMaterial, accentMaterial, castShadow) {
  const group = new T.Group();
  group.name = 'CC_Cab';

  const goldMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Paint',
    color: '#e5b734',
    roughness: 0.24,
    metalness: 0.72,
  });
  const darkTrimMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Trim',
    color: '#18202a',
    roughness: 0.56,
    metalness: 0.28,
  });
  const glassClearMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Glass_Clear',
    color: '#1b2c3b',
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.24,
    side: T.DoubleSide,
  });
  const glassBlackMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Glass_Black',
    color: '#0e1722',
    roughness: 0.12,
    metalness: 0.22,
    transparent: true,
    opacity: 0.62,
    side: T.DoubleSide,
  });
  const cabinMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Interior',
    color: '#242c36',
    roughness: 0.82,
    metalness: 0.06,
  });
  const headMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Light_Head',
    color: '#ffffff',
    emissive: '#fff4d6',
    emissiveIntensity: 3.6,
    roughness: 0.14,
  });
  const tailMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Light_Tail',
    color: '#d91f1f',
    emissive: '#ff2b22',
    emissiveIntensity: 2.2,
    roughness: 0.18,
  });
  const brakeMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Light_Brake',
    color: '#ff2424',
    emissive: '#ff1f18',
    emissiveIntensity: 0.4,
    roughness: 0.16,
  });
  const turnLMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Turn_L',
    color: '#c47b14',
    emissive: '#ff9d1c',
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  const turnRMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Turn_R',
    color: '#c47b14',
    emissive: '#ff9d1c',
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  const statusMat = new T.MeshStandardMaterial({
    name: 'CC_CAB_Status',
    color: '#ffe078',
    emissive: '#f5c842',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const fallbackAccent = accentMaterial || new T.MeshStandardMaterial({
    name: 'CC_ACCENT_Jade',
    color: '#64dfc4',
    emissive: '#64dfc4',
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });

  const disposables = [
    goldMat, darkTrimMat, glassClearMat, glassBlackMat, cabinMat,
    headMat, tailMat, brakeMat, turnLMat, turnRMat, statusMat,
  ];
  if (!accentMaterial) disposables.push(fallbackAccent);

  const addBox = (parent, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, name = '') => {
    const g = new T.BoxGeometry(w, h, d);
    disposables.push(g);
    const m = new T.Mesh(g, mat);
    if (name) m.name = name;
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = !mat.transparent && castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Lower battery skateboard (ground clearance 0.13m) & sleek cyber-gold coupe silhouette
  addBox(group, darkTrimMat, 4.22, 0.18, 1.78, 0.0, 0.22, 0.0);
  addBox(group, goldMat, 4.44, 0.38, 1.92, 0.0, 0.50, 0.0);
  // Tapered low nose hood (clears Cab_Eye_L cowl sight line above display top edge) & fastback rear wedge
  addBox(group, goldMat, 1.38, 0.18, 1.84, 1.52, 0.67, 0.0, 0, 0, -0.18);
  addBox(group, goldMat, 1.48, 0.46, 1.76, -1.42, 0.96, 0.0, 0, 0, 0.24);
  // Roof spine arch + roof hail/status strip
  addBox(group, goldMat, 1.65, 0.08, 0.56, -0.18, 1.40, 0.0);
  addBox(group, statusMat, 0.92, 0.035, 0.09, -0.15, 1.435, 0.0);

  // Windshield (lighter tint for clean POV) & rear canopy glass
  addBox(group, glassClearMat, 1.24, 0.04, 1.44, 0.94, 1.12, 0.0, 0, 0, -0.46);
  addBox(group, glassBlackMat, 1.28, 0.04, 1.42, -1.12, 1.18, 0.0, 0, 0, 0.34);

  // Cabin floor, minimalist dash cowl, two lounge seats, jade ambient strip
  addBox(group, cabinMat, 1.92, 0.10, 1.48, -0.05, 0.36, 0.0);
  addBox(group, darkTrimMat, 0.52, 0.20, 1.54, 0.92, 0.74, 0.0);
  addBox(group, fallbackAccent, 0.04, 0.022, 1.48, 0.67, 0.72, 0.0);
  for (const sz of [-0.36, 0.36]) {
    addBox(group, cabinMat, 0.52, 0.14, 0.50, 0.05, 0.43, sz);
    addBox(group, cabinMat, 0.16, 0.60, 0.48, -0.24, 0.76, sz, 0, 0, 0.18);
  }

  // Front full-width white light bar + corner turn amber accents
  addBox(group, headMat, 0.06, 0.065, 1.68, 2.22, 0.68, 0.0);
  addBox(group, turnLMat, 0.08, 0.05, 0.14, 2.21, 0.68, -0.84);
  addBox(group, turnRMat, 0.08, 0.05, 0.14, 2.21, 0.68, +0.84);

  // Rear red light bar + dedicated brake segments + rear corner indicators
  addBox(group, tailMat, 0.06, 0.075, 1.66, -2.22, 0.86, 0.0);
  addBox(group, brakeMat, 0.07, 0.055, 0.42, -2.225, 0.86, -0.58);
  addBox(group, brakeMat, 0.07, 0.055, 0.42, -2.225, 0.86, +0.58);
  addBox(group, turnLMat, 0.07, 0.055, 0.14, -2.225, 0.86, -0.84);
  addBox(group, turnRMat, 0.07, 0.055, 0.14, -2.225, 0.86, +0.84);

  // Exact Cab_Display_Anchor + Cab_Display_Screen from cab.json
  const displayAnchor = new T.Group();
  displayAnchor.name = cabSpec.display.anchor;
  displayAnchor.position.fromArray(cabSpec.display.center);
  displayAnchor.quaternion.fromArray(cabSpec.display.anchorQuaternionXYZW);
  group.add(displayAnchor);

  const bezelGeo = new T.BoxGeometry(cabSpec.display.width + 0.032, cabSpec.display.height + 0.028, 0.026);
  const screenGeo = flipPlaneGeometryV(new T.PlaneGeometry(cabSpec.display.width, cabSpec.display.height));
  disposables.push(bezelGeo, screenGeo);
  const bezel = new T.Mesh(bezelGeo, darkTrimMat);
  bezel.name = 'Cab_Display_Bezel';
  bezel.position.set(0, 0, -0.015);
  const screenMesh = new T.Mesh(screenGeo, screenMaterial);
  screenMesh.name = cabSpec.display.mesh;
  screenMesh.position.set(0, 0, 0.001);
  displayAnchor.add(bezel, screenMesh);

  // Exact Cab_Eye_L camera anchor from cab.json
  const eyeL = new T.Group();
  eyeL.name = EYE_SPEC.node;
  eyeL.position.fromArray(EYE_SPEC.position);
  eyeL.quaternion.fromArray(EYE_SPEC.quaternionXYZW);
  group.add(eyeL);

  // Doors matching cab.json pivots & child names
  const buildDoor = (sideSpec, sign) => {
    const pivot = new T.Group();
    pivot.name = sideSpec.node;
    pivot.position.fromArray(sideSpec.pivot);
    group.add(pivot);
    const [u,y,z] = sideSpec.pivot;
    addBox(pivot, goldMat, 1.56, 0.56, 0.08, -0.03-u, 0.638-y, sign * 0.94-z, 0, 0, 0, sideSpec.children[0]);
    addBox(pivot, glassBlackMat, 1.38, 0.44, 0.04, -0.05-u, 1.158-y, sign * 0.77-z, sign * -0.44, 0, 0, sideSpec.children[1]);
    return pivot;
  };
  buildDoor(cabSpec.doors.R, +1);
  buildDoor(cabSpec.doors.L, -1);

  // Shared axle height and radius keep the contact patches at road level.
  const tireGeo = new T.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 20);
  tireGeo.rotateX(Math.PI * 0.5);
  const aeroCoverGeo = new T.CylinderGeometry(WHEEL_RADIUS * 0.72, WHEEL_RADIUS * 0.72, WHEEL_WIDTH + 0.014, 16);
  aeroCoverGeo.rotateX(Math.PI * 0.5);
  const hubMarkGeo = new T.BoxGeometry(0.16, 0.04, WHEEL_WIDTH + 0.022);
  disposables.push(tireGeo, aeroCoverGeo, hubMarkGeo);

  for (const key of ['FL', 'FR', 'RL', 'RR']) {
    const wSpec = cabSpec.wheels[key];
    const spin = new T.Group();
    spin.name = wSpec.spin;
    const tire = new T.Mesh(tireGeo, darkTrimMat);
    tire.castShadow = castShadow;
    tire.receiveShadow = true;
    const cover = new T.Mesh(aeroCoverGeo, goldMat);
    const spoke = new T.Mesh(hubMarkGeo, darkTrimMat);
    spin.add(tire, cover, spoke);

    if (wSpec.steer) {
      const steer = new T.Group();
      steer.name = wSpec.steer;
      steer.position.fromArray(wSpec.center);
      steer.add(spin);
      group.add(steer);
    } else {
      spin.position.fromArray(wSpec.center);
      group.add(spin);
    }
  }

  return { group, disposables };
}

/**
 * Creates a summonable yellow Tesla Cybercab runtime instance.
 *
 * @param {object} world Circuit City world object (expects world.scene; optional world.m, world.quality)
 * @param {string|null} [url] URL to cab.glb (defaults to cabSpec.asset = 'art/claude/cab/cab.glb'; pass null to skip fetch)
 * @returns {Promise<{ root: T.Group, update: Function, view: Function, dispose: Function }>}
 */
export async function createCab(world, url = cabSpec.asset) {
  const root = new T.Group();
  root.name = 'Cybercab';
  if (world?.scene) {
    world.scene.add(root);
  }

  const castShadow = world?.quality !== 'low';
  const accentMaterial = world?.m?.accent || null;
  const display = createCabDisplay();
  const screenMaterial = createScreenMaterial(display.texture);
  const disposables = [screenMaterial];

  // Soft radial contact shadow grounded cleanly on the road deck
  const shadowTex = createContactShadowTexture();
  if (shadowTex) disposables.push(shadowTex);
  const shadowGeo = new T.PlaneGeometry(5.1, 2.55);
  shadowGeo.rotateX(-Math.PI * 0.5);
  const shadowMat = new T.MeshBasicMaterial({
    name: 'Cybercab Ground Shadow',
    color: shadowTex ? '#ffffff' : '#03070c',
    map: shadowTex || null,
    transparent: true,
    opacity: shadowTex ? 0.92 : 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  disposables.push(shadowGeo, shadowMat);
  const groundShadow = new T.Mesh(shadowGeo, shadowMat);
  groundShadow.position.set(0, 0.018, 0);
  root.add(groundShadow);

  // Mount contract-exact procedural Cybercab immediately; replaced seamlessly once GLB loads
  const fallback = createFallbackCybercab(screenMaterial, accentMaterial, castShadow);
  disposables.push(...fallback.disposables);
  root.add(fallback.group);

  let activeRig = bindCabRig(fallback.group, {
    displayTexture: display.texture,
    screenMaterial,
    accentMaterial,
    castShadow,
    disposables,
  });

  let lighting, rider, bag;
  if (typeof window !== 'undefined' && url) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    try {
      const gltf = await loader.loadAsync(url);
      if (gltf?.scene) {
        const glbRoot = gltf.scene;
        glbRoot.name = 'CybercabGLB';
        activeRig = bindCabRig(glbRoot, {
          displayTexture: display.texture,
          screenMaterial,
          accentMaterial,
          castShadow,
          disposables,
        });
        lighting = cabFinish(root, glbRoot, disposables);
        root.add(glbRoot);
        fallback.group.visible = false;
      }
    } catch (err) {
      console.warn('Cybercab fallback active:', err?.message || err);
    }
  }

  await display.ready;
  // Mutable live vehicle state for kinematics, lighting, display, and passenger camera
  const state = {
    s: cabStops[0].s,
    x: cabStops[0].x,
    z: cabStops[0].z,
    angle: cabStops[0].angle,
    curvature: 0,
    speed: 0,
    door: 0,
    stop: 0,
    destination: 0,
    wheelSpin: 0,
    lastS: null,
    lastSpeed: 0,
    lastTime: null,
    braking: false,
  };

  const tmpVec = new T.Vector3();
  const statusGold = new T.Color('#f5c842');
  const statusJade = new T.Color('#64dfc4');
  const statusReady = new T.Color('#ffe29a');

  /**
   * Advances Cybercab world pose, Ackermann steering, rolling wheels, right-curb
   * butterfly door, dynamic lights, and live 1120x480 FSD center display.
   */
  function update({ s = 0, speed = 0, door = 0, stop = 0, destination = 0, time = 0, remaining,
                    passengers = 0, party = 2, firstPerson = false } = {}) {
    const wrappedS = wrapCabDistance(s);
    const pt = cabRoute(wrappedS);

    // Smooth lookahead curvature across corner tangent entries/exits
    const kPrev = cabRoute(wrappedS - 2.0).curvature;
    const kNext = cabRoute(wrappedS + 2.0).curvature;
    const smoothK = kPrev * 0.25 + pt.curvature * 0.5 + kNext * 0.25;

    // Exact signed rolling travel delta ds (handles wrap-around modulo cabLength)
    if (state.lastS !== null) {
      let ds = wrappedS - state.lastS;
      if (ds < -cabLength * 0.5) ds += cabLength;
      else if (ds > cabLength * 0.5) ds -= cabLength;
      state.wheelSpin += ds / WHEEL_RADIUS;
    } else {
      state.wheelSpin = wrappedS / WHEEL_RADIUS;
    }
    state.lastS = wrappedS;

    // Detect braking from speed deceleration or stationary hold
    let decel = 0;
    if (state.lastTime !== null && time > state.lastTime) {
      decel = (speed - state.lastSpeed) / Math.max(1e-3, time - state.lastTime);
    }
    state.lastSpeed = speed;
    state.lastTime = time;
    const braking = decel < -0.45 || speed < 0.25;

    const clampedDoor = clamp(door, 0, 1);
    const doorEase = clampedDoor * clampedDoor * (3 - 2 * clampedDoor);

    const stopIdx = clamp(Math.floor(Number.isFinite(stop) ? stop : 0), 0, cabStops.length - 1);
    const destIdx = clamp(Math.floor(Number.isFinite(destination) ? destination : 0), 0, cabStops.length - 1);

    state.s = wrappedS;
    state.x = pt.x;
    state.z = pt.z;
    state.angle = pt.angle;
    state.curvature = smoothK;
    state.speed = speed;
    state.door = doorEase;
    state.stop = stopIdx;
    state.destination = destIdx;
    state.braking = braking;

    // 1. Grounded world chassis transform (y = 0, +X forward along pt.angle)
    root.position.set(pt.x, 0, pt.z);
    root.rotation.set(0, pt.angle, 0, 'YXZ');

    // 2. True Ackermann front wheel steering (inner wheel turns sharper than outer)
    //    k < 0 = clockwise right turn toward +Z -> FR is inner (1 + h*k < 1), FL is outer (1 - h*k > 1)
    const denomFL = Math.max(0.25, 1 - HALF_TRACK * smoothK);
    const denomFR = Math.max(0.25, 1 + HALF_TRACK * smoothK);
    const steerFL = clamp(Math.atan((WHEELBASE * smoothK) / denomFL), -MAX_STEER, MAX_STEER);
    const steerFR = clamp(Math.atan((WHEELBASE * smoothK) / denomFR), -MAX_STEER, MAX_STEER);

    if (activeRig.steerFL) activeRig.steerFL.rotation.y = steerFL;
    if (activeRig.steerFR) activeRig.steerFR.rotation.y = steerFR;

    // 3. All 4 wheels roll cleanly forward: wheel.rotation.z = -wheelSpin
    for (let i = 0; i < activeRig.spinWheels.length; i += 1) {
      activeRig.spinWheels[i].rotation.z = -state.wheelSpin;
    }

    // 4. Rotate the whole right-hand door around the hinge in the Blender asset.
    if (activeRig.doorR) {
      setCurbDoor(activeRig.doorR,doorEase);
    }
    if (activeRig.doorL) {
      activeRig.doorL.rotation.set(0, 0, 0, 'XYZ');
    }
    activeRig.aimScreen?.(doorEase);

    // 5. Dynamic exterior & cabin lighting hooks
    const remToDest = cabForwardDistance(wrappedS, cabStops[destIdx].s);
    const turningRight = smoothK < -0.015;
    const pullingIn = speed > 0.2 && remToDest > 0.5 && remToDest < 18.0;
    const blinkOn = (turningRight || pullingIn) && Math.sin(time * Math.PI * 3.2) > 0;

    for (let i = 0; i < activeRig.hooks.brake.length; i += 1) {
      activeRig.hooks.brake[i].emissiveIntensity = braking ? 4.2 : 0.35;
    }
    for (let i = 0; i < activeRig.hooks.turnR.length; i += 1) {
      activeRig.hooks.turnR[i].emissiveIntensity = blinkOn ? 3.8 : 0.08;
    }
    for (let i = 0; i < activeRig.hooks.turnL.length; i += 1) {
      activeRig.hooks.turnL[i].emissiveIntensity = 0.08;
    }
    for (let i = 0; i < activeRig.hooks.status.length; i += 1) {
      const m = activeRig.hooks.status[i];
      if (doorEase > 0.05) {
        m.emissive.copy(statusJade);
        m.emissiveIntensity = 2.6;
      } else if (speed > 0.25) {
        m.emissive.copy(statusGold);
        m.emissiveIntensity = 2.4;
      } else {
        m.emissive.copy(statusReady);
        m.emissiveIntensity = 1.65;
      }
    }

    lighting?.(state, world.inCab);
    const seated=passengers>=2?2:passengers>=1?1:0;
    if (seated && !rider) {
      rider = createCabRider(root, cabSpec, world.quality);
      bag = travelBag(root, disposables);
    }
    if (bag) bag.visible = seated > 0;
    rider?.update(seated, time, smoothK, firstPerson);
    // 6. Refresh live 1120x480 FSD center console touchscreen when visible
    if (root.visible && (!world.camera || root.position.distanceToSquared(world.camera.position) < 625)) {
      display.draw({
        party,
        s: wrappedS,
        speed,
        door: doorEase,
        stop: stopIdx,
        destination: destIdx,
        time,
        remaining,
        curvature: smoothK,
        braking,
      });
    }

    root.updateMatrixWorld(true);
  }

  /**
   * Computes the world-space passenger camera `{ p: [x, y, z], yaw, pitch, fov }`
   * matching Circuit City's lens convention (`src/play/lens.js` `rotation.set(pitch, yaw, 0, 'YXZ')`,
   * where Three.js cameras look down `-Z`, so heading East `+X` corresponds to `yaw ≈ -PI/2`).
   *
   * Default `(yaw = 0, pitch = 0)` uses Claude's `Cab_Eye_L` cockpit sight line:
   * clear forward view through the windshield with the live FSD center console framed below the cowl.
   */
  function view(yaw = 0, pitch = 0) {
    root.updateMatrixWorld(true);
    if (activeRig.eyeLeft) {
      activeRig.eyeLeft.getWorldPosition(tmpVec);
    } else {
      tmpVec.set(EYE_SPEC.position[0], EYE_SPEC.position[1], EYE_SPEC.position[2]).applyMatrix4(root.matrixWorld);
    }
    return {
      p: [tmpVec.x, tmpVec.y, tmpVec.z],
      yaw: state.angle + EYE_BASE_YAW_OFFSET + yaw,
      pitch: clamp(EYE_BASE_PITCH + pitch, -0.75, 0.65),
      fov: EYE_SPEC.fovY,
    };
  }

  function dispose() {
    if (root.parent) root.parent.remove(root);
    rider?.dispose();
    for (let i = 0; i < disposables.length; i += 1) {
      disposables[i].dispose();
    }
    display.dispose();
  }

  // Initialize cleanly parked at Stop 0 (Clock Terrace)
  update({ s: cabStops[0].s, speed: 0, door: 0, stop: 0, destination: 1, time: 0 });

  return { root, update, view, dispose };
}
