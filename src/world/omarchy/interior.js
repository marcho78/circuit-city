/**
 * Circuit City — Ray-Cast Architectural Interior Parallax Glazing Shader
 *
 * Exports:
 *   export function interiorGlass(ordinary, world)
 *
 * Returns a single portable Three.js TSL MeshStandardNodeMaterial (WebGPU & WebGL2
 * compatible, zero WGSL-only constructs) that preserves distant curtain-wall reads
 * while revealing deep 3D parallax architectural interiors up close:
 *   - Analytical tangent-bitangent-normal frame directly from curved normalWorldGeometry
 *   - 2-bay grouped room volumes (3.2m wide x 3.38m tall x 3.6-5.2m deep)
 *   - Ground-floor cafe / lobby / workshop atriums (y < 5m) vs upper offices & apartments
 *   - 3 analytical depth planes (near pendants/plants/pillars, midground desks/sofas/residents,
 *     back wall doors/bookshelves/art) + procedural 3D ceilings, floors, side walls & blinds
 *   - Recessed dark mullions, inner jamb bounce, view-dependent Fresnel glass reflection,
 *     and distance LOD blending cleanly into the baked atlas at skyline range.
 */

import * as T from 'three/webgpu';
import {waveField} from '../../render/illumination.js'
import {
  abs,
  cameraPosition,
  clamp,
  cross,
  dot,
  float,
  floor,
  Fn,
  fract,
  length,
  max,
  min,
  mix,
  normalWorldGeometry,
  normalize,
  positionWorld,
  pow,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { getInteriorAtlases } from './interior/atlas.js';

// Portable deterministic 2D -> float hashes in [0, 1)
const hash21 = Fn(([p]) => {
  const h = dot(p, vec2(127.1, 311.7));
  return fract(sin(h).mul(43758.5453123));
});

const hash21b = Fn(([p]) => {
  const h = dot(p, vec2(269.5, 183.3));
  return fract(sin(h).mul(43758.5453123));
});

const hash21c = Fn(([p]) => {
  const h = dot(p, vec2(419.2, 371.9));
  return fract(sin(h).mul(43758.5453123));
});

// Safe clamped UV into 4x2 room atlas (prevents mipmap bleeding across neighboring room tiles)
const tileUV = Fn(([localUV, col, row]) => {
  const safe = clamp(localUV, vec2(0.014, 0.014), vec2(0.986, 0.986));
  return vec2(col.add(safe.x).div(4.0), row.add(safe.y).div(2.0));
});

// Strict WGSL & GLSL ES 3.00 compliant inverted smoothstep (low < high guaranteed)
const invSmooth = (lo, hi, x) => float(1.0).sub(smoothstep(lo, hi, x));

export function interiorGlass(ordinary, world) {
  if (!world || world.quality === 'low') {
    return ordinary;
  }

  const { backMap, midMap, nearMap } = getInteriorAtlases(world);
  const baseTex = ordinary?.map;
  const emissiveTex = ordinary?.emissiveMap;

  const material = new T.MeshStandardNodeMaterial({
    name: ordinary?.name || 'Parallax architectural glazing',
    roughness: 0.14,
    metalness: 0.42,
  });

  const baseUV = uv();
  const wPos = positionWorld;
  const wNorm = normalize(normalWorldGeometry);

  // Distance LOD: full 3D ray-cast interiors up close, smooth blend to baked atlas at distance
  const camVec = wPos.sub(cameraPosition);
  const camDist = length(camVec);
  const nearFactor = float(1.0).sub(smoothstep(float(58.0), float(135.0), camDist));
  const detailFactor = float(1.0).sub(smoothstep(float(32.0), float(88.0), camDist));

  // Analytical TBN on curved vertical/domed facades (u increases right, v increases up)
  const worldUp = vec3(0.0, 1.0, 0.0);
  const tRaw = cross(worldUp, wNorm);
  const tLen = length(tRaw);
  const tangent = select(tLen.greaterThan(0.001), tRaw.div(max(tLen, 0.001)), vec3(1.0, 0.0, 0.0));
  const bitangent = normalize(cross(wNorm, tangent));

  // Incoming view ray into window space: rx right, ry up, rz inward depth (>0)
  const viewDir = camVec.div(max(camDist, 0.001));
  const rx = dot(viewDir, tangent);
  const ry = dot(viewDir, bitangent);
  const ndotv = clamp(dot(wNorm, viewDir.negate()), 0.0, 1.0);
  const rz = max(ndotv, 0.10);

  // Per-pane mullion & spandrel geometry (20 panes wide x 12 storeys per UV unit)
  const paneGrid = vec2(baseUV.x.mul(20.0), baseUV.y.mul(12.0));
  const paneLocal = fract(paneGrid);
  const rowIdx = floor(paneGrid.y);

  // Ground-floor lobby / cafe / workshop detection (plinth atrium sits below y = 5.0m)
  const isGround = invSmooth(float(4.65), float(5.15), wPos.y);

  // Mullions, spandrel slab band, and subtle inner recessed jamb
  const jambW = mix(float(0.044), float(0.032), isGround);
  const sillH = mix(float(0.088), float(0.038), isGround);
  const headH = float(0.052);
  const isVertMullion = invSmooth(jambW.mul(0.52), jambW, min(paneLocal.x, float(1.0).sub(paneLocal.x)));
  const isBottomSpandrel = invSmooth(sillH.mul(0.74), sillH, paneLocal.y);
  const isTopSpandrel = smoothstep(float(1.0).sub(headH), float(1.0).sub(headH.mul(0.52)), paneLocal.y);
  const frameMask = clamp(max(isVertMullion, max(isBottomSpandrel, isTopSpandrel)), 0.0, 1.0);

  // Inner bevel reveal catching warm interior spill just inside the recessed frame
  const revealLeft = invSmooth(jambW, jambW.add(0.048), paneLocal.x);
  const revealRight = invSmooth(jambW, jambW.add(0.048), float(1.0).sub(paneLocal.x));
  const revealTop = smoothstep(float(1.0).sub(headH).sub(0.045), float(1.0).sub(headH), paneLocal.y);
  const revealMask = clamp(max(max(revealLeft, revealRight), revealTop), 0.0, 1.0).mul(float(1.0).sub(frameMask));

  // Group every 2 window panes into one coherent 3.2m-wide architectural room
  // Alternate stagger by half a room per storey so room partitions never stack mechanically
  const rowStagger = fract(rowIdx.mul(0.5)).mul(0.5);
  const roomU = baseUV.x.mul(10.0).add(rowStagger);
  const roomCol = floor(roomU);
  const roomId = vec2(roomCol, rowIdx);

  const rndOcc = hash21(roomId);
  const rndTone = hash21b(roomId);
  const rndVar = hash21c(roomId);

  // Occupancy: preserve dark architectural glazing (~38% upper lit, ~76% welcoming ground lobbies/cafes)
  const litThreshold = mix(float(0.62), float(0.24), isGround);
  const isLit = smoothstep(litThreshold.sub(0.03), litThreshold.add(0.03), rndOcc);

  // Room archetype column (0..3) and row (0 = ground cafe/lobby/workshop/bookshop, 1 = upper office/apt/studio/loft)
  const archCol = floor(rndVar.mul(4.0));
  const archRow = select(isGround.greaterThan(0.5), float(0.0), float(1.0));

  // Curated warm dusk architectural lighting temperatures (honey amber, soft tungsten, rare pale studio ivory)
  const warmAmber = vec3(1.0, 0.70, 0.36);
  const warmHoney = vec3(1.0, 0.83, 0.56);
  const softStudio = vec3(0.84, 0.90, 0.95);
  const upperTone = select(
    rndTone.lessThan(0.54),
    warmAmber,
    select(rndTone.lessThan(0.88), warmHoney, softStudio),
  );
  const groundTone = mix(warmAmber, warmHoney, rndTone);
  const lightTone = mix(upperTone, groundTone, isGround);

  // Deep moody blue-charcoal interior depth for unlit rooms vs rich warm glow for lit rooms
  const darkAmbient = vec3(0.028, 0.048, 0.072);
  const roomBrightness = mix(float(0.10), float(0.76).add(rndOcc.mul(0.46)), isLit);
  const roomLight = mix(darkAmbient, lightTone.mul(roomBrightness), isLit);

  // Room normalized entry point (recessed cleanly behind mullions and spandrel)
  const roomX0 = fract(roomU);
  const openH = max(float(1.0).sub(sillH.mul(0.75)).sub(headH.mul(0.7)), float(0.2));
  const roomY0 = clamp(paneLocal.y.sub(sillH.mul(0.75)).div(openH), 0.0, 1.0);

  // True 3D room dimensions in metres: 3.2m wide x 3.38m tall x (3.6m..5.2m) deep
  const roomDepth = mix(float(3.6).add(rndVar.mul(0.9)), float(5.2), isGround);
  const dirX = rx.div(3.2);
  const dirY = ry.div(3.38);
  const dirZ = rz.div(roomDepth);

  // Exact analytical ray-box intersection with interior unit room [0,1]^3
  const tBack = float(1.0).div(max(dirZ, 0.001));
  const tSide = select(
    dirX.greaterThan(0.0),
    float(1.0).sub(roomX0).div(max(dirX, 0.0001)),
    roomX0.div(max(dirX.negate(), 0.0001)),
  );
  const tHoriz = select(
    dirY.greaterThan(0.0),
    float(1.0).sub(roomY0).div(max(dirY, 0.0001)),
    roomY0.div(max(dirY.negate(), 0.0001)),
  );

  const tHit = min(tBack, min(tSide, tHoriz));
  const hitX = clamp(roomX0.add(dirX.mul(tHit)), 0.0, 1.0);
  const hitY = clamp(roomY0.add(dirY.mul(tHit)), 0.0, 1.0);
  const hitZ = clamp(dirZ.mul(tHit), 0.0, 1.0);

  // Surface selection weights
  const hitBack = step(tBack.sub(0.001), tHit);
  const hitHoriz = step(tHoriz.sub(0.001), tHit).mul(float(1.0).sub(hitBack));
  const hitSide = float(1.0).sub(clamp(hitBack.add(hitHoriz), 0.0, 1.0));
  const isCeiling = hitHoriz.mul(step(float(0.0), dirY));
  const isFloor = hitHoriz.mul(float(1.0).sub(step(float(0.0), dirY)));

  // --- 1. BACK WALL (doors, bookshelves, framed art, backlit cafe shelves) ---
  const backSample = texture(backMap, tileUV(vec2(hitX, hitY), archCol, archRow)).rgb;
  const backLampDist = length(vec2(hitX.sub(0.5), hitY.sub(0.84)));
  const backFalloff = float(0.46).add(float(0.58).mul(float(1.0).sub(smoothstep(float(0.10), float(0.95), backLampDist))));
  const backLit = backSample.mul(roomLight).mul(backFalloff);

  // --- 2. SIDE WALLS (architectural pilasters, wainscot, wall sconce cone, recessed glass-edge AO) ---
  const pilaster = invSmooth(float(0.02), float(0.06), abs(fract(hitZ.mul(2.5)).sub(0.5)));
  const sideBase = mix(vec3(0.38, 0.33, 0.28), vec3(0.50, 0.43, 0.34), isGround);
  const sideWainscot = mix(sideBase.mul(0.66), sideBase, smoothstep(float(0.24), float(0.28), hitY));
  const sidePanel = mix(sideWainscot, sideWainscot.mul(0.58), pilaster.mul(0.55));
  const sideFrontAO = smoothstep(float(0.0), float(0.09), hitZ);
  const sideAO = smoothstep(float(0.0), float(0.14), hitY)
    .mul(smoothstep(float(0.0), float(0.12), float(1.0).sub(hitY)))
    .mul(float(0.56).add(float(0.44).mul(sideFrontAO)))
    .mul(float(0.50).add(float(0.50).mul(float(1.0).sub(hitZ.mul(0.55)))));
  const sideSconce = float(1.0).sub(smoothstep(float(0.05), float(0.36), length(vec2(hitZ.sub(0.52), hitY.sub(0.68)))));
  const sideWash = float(0.38)
    .add(float(0.58).mul(float(1.0).sub(smoothstep(float(0.08), float(0.85), length(vec2(hitZ.sub(0.42), hitY.sub(0.86)))))))
    .add(sideSconce.mul(0.32));
  const sideLit = sidePanel.mul(roomLight).mul(sideAO).mul(sideWash);

  // --- 3. CEILING (acoustic coffer grid + recessed warm linear troffers / downlights) ---
  const ceilGridX = invSmooth(float(0.01), float(0.035), abs(fract(hitX.mul(3.0)).sub(0.5)));
  const ceilGridZ = invSmooth(float(0.01), float(0.035), abs(fract(hitZ.mul(3.0)).sub(0.5)));
  const ceilTile = mix(vec3(0.44, 0.42, 0.39), vec3(0.22, 0.24, 0.26), max(ceilGridX, ceilGridZ).mul(0.65));

  const stripMask = invSmooth(float(0.24), float(0.28), abs(hitX.sub(0.5))).mul(
    invSmooth(float(0.035), float(0.075), abs(hitZ.sub(0.40))),
  );
  const downlightA = float(1.0).sub(smoothstep(float(0.045), float(0.085), length(vec2(hitX.sub(0.32), hitZ.sub(0.36)))));
  const downlightB = float(1.0).sub(smoothstep(float(0.045), float(0.085), length(vec2(hitX.sub(0.68), hitZ.sub(0.36)))));
  const downlightC = float(1.0).sub(smoothstep(float(0.045), float(0.085), length(vec2(hitX.sub(0.50), hitZ.sub(0.72)))));
  const fixtureMask = select(rndVar.lessThan(0.5), stripMask, clamp(downlightA.add(downlightB).add(downlightC), 0.0, 1.0));

  const ceilDepthAO = float(0.55).add(float(0.45).mul(float(1.0).sub(hitZ.mul(0.55))));
  const fixtureGlow = lightTone.mul(fixtureMask).mul(isLit).mul(mix(float(1.32), float(1.56), isGround));
  const ceilLit = ceilTile.mul(roomLight).mul(ceilDepthAO).mul(0.72).add(fixtureGlow);

  // --- 4. FLOOR (warm oak planks / terrazzo + soft furniture shadow + lamp pool) ---
  const plank = sin(hitX.mul(38.0)).mul(0.045).add(0.955);
  const floorBase = mix(vec3(0.32, 0.26, 0.20), vec3(0.42, 0.34, 0.26), isGround).mul(plank);
  const rugMask = invSmooth(float(0.30), float(0.34), abs(hitX.sub(0.5))).mul(invSmooth(float(0.20), float(0.24), abs(hitZ.sub(0.56))));
  const floorSurface = mix(floorBase, floorBase.mul(0.68), rugMask.mul(0.65));
  const floorPool = float(0.36).add(
    float(0.76).mul(float(1.0).sub(smoothstep(float(0.08), float(0.70), length(vec2(hitX.sub(0.5), hitZ.sub(0.42)))))),
  );
  const floorLit = floorSurface.mul(roomLight).mul(floorPool).mul(0.82);

  const shellCol = backLit.mul(hitBack).add(sideLit.mul(hitSide)).add(ceilLit.mul(isCeiling)).add(floorLit.mul(isFloor));

  // --- 5. MIDGROUND PARALLAX LAYER (z = 0.56: desks, bars, sofas, floor lamps, residents) ---
  const tMid = float(0.56).div(max(dirZ, 0.001));
  const midX = roomX0.add(dirX.mul(tMid));
  const midY = roomY0.add(dirY.mul(tMid));
  const midInside = step(float(0.0), midX)
    .mul(step(midX, float(1.0)))
    .mul(step(float(0.0), midY))
    .mul(step(midY, float(1.0)))
    .mul(step(tMid, tHit));
  const midSample = texture(midMap, tileUV(vec2(midX, midY), archCol, archRow));
  const midLum = max(midSample.r, max(midSample.g, midSample.b));
  const midIsLamp = smoothstep(float(0.76), float(0.92), midLum);
  // Suppress soft radial lamp halos in unlit rooms so turned-off fixtures never emit ghostly glow
  const midGlowMask = midIsLamp.mul(float(1.0).sub(smoothstep(float(0.45), float(0.88), midSample.a)));
  const midAlpha = midSample.a.mul(mix(float(1.0), isLit, midGlowMask));
  const midLit = mix(
    midSample.rgb.mul(roomLight).mul(0.95),
    midSample.rgb.mul(lightTone).mul(mix(float(0.04), float(1.42), isLit)),
    midIsLamp,
  );
  const withMid = mix(shellCol, midLit, midAlpha.mul(midInside).mul(detailFactor));

  // --- 6. NEAR FOREGROUND PARALLAX LAYER (z = 0.22: hanging lamps, plants, pillars, drapes) ---
  const tNear = float(0.22).div(max(dirZ, 0.001));
  const nearX = roomX0.add(dirX.mul(tNear));
  const nearY = roomY0.add(dirY.mul(tNear));
  const nearInside = step(float(0.0), nearX)
    .mul(step(nearX, float(1.0)))
    .mul(step(float(0.0), nearY))
    .mul(step(nearY, float(1.0)))
    .mul(step(tNear, tHit));
  const nearSample = texture(nearMap, tileUV(vec2(nearX, nearY), archCol, archRow));
  const nearLum = max(nearSample.r, max(nearSample.g, nearSample.b));
  const nearIsLamp = smoothstep(float(0.78), float(0.94), nearLum);
  const nearGlowMask = nearIsLamp.mul(float(1.0).sub(smoothstep(float(0.45), float(0.88), nearSample.a)));
  const nearAlpha = nearSample.a.mul(mix(float(1.0), isLit, nearGlowMask));
  const nearLit = mix(
    nearSample.rgb.mul(roomLight).mul(0.84),
    nearSample.rgb.mul(lightTone).mul(mix(float(0.04), float(1.52), isLit)),
    nearIsLamp,
  );
  const withNear = mix(withMid, nearLit, nearAlpha.mul(nearInside).mul(detailFactor));

  // --- 7. RECESSED VENETIAN BLINDS (upper floors, z = 0.05) ---
  const hasBlinds = step(float(0.48), rndTone).mul(float(1.0).sub(isGround));
  const blindDrop = float(0.18).add(rndVar.mul(0.40));
  const inBlindZone = smoothstep(float(1.0).sub(blindDrop).sub(0.015), float(1.0).sub(blindDrop), roomY0).mul(hasBlinds);
  const louver = float(0.5).add(float(0.5).mul(sin(roomY0.mul(165.0))));
  // Blinds stay deep dark slate in unlit rooms and catch soft warm backlit slits in lit rooms
  const blindCol = vec3(0.012, 0.018, 0.024).add(roomLight.mul(mix(float(0.08), float(0.32), louver)));
  const interiorFinal = mix(withNear, blindCol, inBlindZone.mul(0.86));

  // --- 8. VIEW-DEPENDENT FRESNEL GLAZING & DISTANCE LOD BLEND ---
  // Physical dielectric glass: crystal-clear looking straight in, dark reflective sheen at grazing angles
  const fresnel = pow(max(float(1.0).sub(ndotv), float(0.0001)), float(3.8));
  const glassTransmission = float(1.0).sub(fresnel.mul(0.62));

  // Subtle vertex-color harmony (preserves quarters.js pale glass tint without tinting warm wood green)
  const vCol = vertexColor().rgb;
  const glassTint = mix(vec3(1.0, 1.0, 1.0), vCol, float(0.24));

  // Warm interior bounce lighting on inner recessed jamb bevel
  const revealBounce = roomLight.mul(revealMask).mul(0.28);
  const paneInterior = interiorFinal.mul(glassTint).mul(glassTransmission).add(revealBounce);
  const closeEmissive = paneInterior.mul(float(1.0).sub(frameMask));

  // Distant baked atlas blend for smooth skyline anti-aliasing & low distant shading cost
  const distantBase = baseTex ? texture(baseTex, baseUV).rgb : vec3(0.07, 0.12, 0.16);
  const distantEmissive = emissiveTex ? texture(emissiveTex, baseUV).rgb.mul(1.08) : vec3(0.0);

  // Dark smoked architectural glass base & anodized dark bronze mullions
  const mullionBase = vec3(0.055, 0.078, 0.102);
  const glassBase = mix(vec3(0.018, 0.036, 0.052), vec3(0.010, 0.020, 0.030), isLit).mul(glassTint);
  const closeBase = mix(glassBase, mullionBase, frameMask);

  // Clean dielectric reflection on lit glass (no milky glare straight-on), stronger grazing sky reflection
  const glassMetal = mix(float(0.18), float(0.07), isLit).add(fresnel.mul(0.56));
  const glassRough = mix(float(0.10), float(0.085), isLit);

  material.colorNode = mix(distantBase.mul(vCol), closeBase, nearFactor);
  const original=mix(distantEmissive.mul(glassTint), closeEmissive, nearFactor);
  const {enabled,accent,change,flash}=waveField(world.wave,wPos);
  const theme=mix(accent,mix(world.wave.back,world.wave.amber,change),smoothstep(.54,.62,rndTone));
  const luma=dot(original,vec3(.213,.715,.072));
  // Re-light the room atlases without losing the original furniture shadows.
  const tint=theme.mul(2.12).add(vec3(.087,.117,.166));
  const relit=mix(original,tint.mul(luma),enabled.mul(mix(.837,.38,isGround)));
  material.emissiveNode=relit.add(world.wave.next.mul(flash).mul(isLit.add(.113)).mul(1.36));
  material.roughnessNode = mix(float(0.167), mix(glassRough, float(0.38), frameMask), nearFactor);
  material.metalnessNode = mix(float(0.49), mix(glassMetal, float(0.66), frameMask), nearFactor);

  return material;
}
