/**
 * Circuit City — Live In-Car Tesla Cybercab FSD Center Touchscreen Display
 *
 * Renders a razor-sharp 1120x480 (exact 7:3 = 0.56m x 0.24m aspect ratio from
 * art/claude/cab/cab.json) dark-mode Tesla FSD cockpit UI onto a CanvasTexture
 * using glTF UV convention (`texture.flipY = false`, UV(0,0) = top-left):
 *   - Left panel:   Live curved-road FSD vision lane responding to path curvature,
 *                   speed, braking, right-curb boarding door state, and drive mode.
 *   - Center panel: True 1:1 metric Circuit City Cybercab loop map (Omarchy <->
 *                   Tesla FSD) with highlighted clockwise leg to destination, all
 *                   6 labeled stops, and live vehicle heading marker.
 *   - Right panel:  Destination card (ETA, distance) + 6-stop clockwise itinerary.
 *
 * Gracefully no-ops in headless Node (no DOM) so unit tests run cleanly without canvas.
 */

import * as T from 'three/webgpu';
import { cabForwardDistance, cabLength, cabRoute, cabStops, wrapCabDistance } from './route.js';

export const CAB_DISPLAY_WIDTH = 1120;
export const CAB_DISPLAY_HEIGHT = 480;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function createCabDisplay() {
  if (typeof document === 'undefined') {
    return {
      canvas: null,
      texture: null,
      draw() {},
      dispose() {},
    };
  }

  const canvas = document.createElement('canvas');
  canvas.width = CAB_DISPLAY_WIDTH;
  canvas.height = CAB_DISPLAY_HEIGHT;
  const ctx = canvas.getContext('2d');
  const illustration = new Image();
  illustration.src = (import.meta.env?.BASE_URL||'/') + 'models/cab.webp';
  const ready = illustration.decode().catch(()=>{});

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  // Exact glTF UV convention per art/claude/cab/cab.json: UV(0,0) = top-left
  texture.flipY = false;
  texture.anisotropy = 8;
  texture.wrapS = T.ClampToEdgeWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;

  // Pre-sample the static loop polyline once for fast redraws
  const loopPts = [];
  const LOOP_SAMPLES = 128;
  for (let i = 0; i <= LOOP_SAMPLES; i += 1) {
    const p = cabRoute((i / LOOP_SAMPLES) * cabLength);
    loopPts.push([p.x, p.z]);
  }

  let lastKey = '';

  function welcome(origin, dest, arrived, party) {
    ctx.save();
    const surface = ctx.createLinearGradient(0,0,250,480);
    surface.addColorStop(0,'#274776');
    surface.addColorStop(.68,'#142847');
    surface.addColorStop(1,'#091624');
    ctx.fillStyle = surface;
    ctx.fillRect(0,0,1120,480);
    ctx.save();
    ctx.translate(310,347);
    ctx.scale(1,.176);
    const halo = ctx.createRadialGradient(0,0,0,0,0,340);
    halo.addColorStop(0,'#010309');
    halo.addColorStop(.57,'#03070cdd');
    halo.addColorStop(1,'#1a294100');
    ctx.fillStyle=halo;
    ctx.fillRect(-340,-340,680,680);
    ctx.restore();
    ctx.drawImage(illustration,16,70,596,298);
    ctx.textAlign='left';
    ctx.textBaseline='alphabetic';
    const label = (str,x,y,maxWidth,font,color)=>{
      ctx.font=font;
      ctx.fillStyle=color;
      ctx.fillText(str,x,y,maxWidth);
    };
    label('GOLD LOOP     /     CYBERCAB',48,58,548,'600 25px "IBM Plex Mono",monospace','#ffe5a7');
    label('Welcome',625,202,455,'700 87px "Space Grotesk",sans-serif','#ffffff');
    label(arrived?'YOU HAVE ARRIVED':'YOUR DESTINATION',629,262,437,'500 26px "IBM Plex Mono",monospace','#9ed4fd');
    label(cabStops[dest].name,626,323,442,'600 49px "Space Grotesk",sans-serif','#ffcd78');
    const pickup = arrived?dest:origin;
    ctx.fillStyle='#65f1c5';
    ctx.beginPath();
    ctx.arc(58,421,9,0,Math.PI*2);
    ctx.fill();
    label('G0'+(pickup+1)+'  ·  '+cabStops[pickup].name,84,431,814,'500 29px "IBM Plex Mono",monospace','#daecff');
    label(party===1?'1 PASSENGER':'2 PASSENGERS',846,431,235,'500 29px "IBM Plex Mono",monospace','#d1dfef');
    ctx.restore();
  }

  function draw({
    party = 2,
    s = 0,
    speed = 0,
    door = 0,
    stop = 0,
    destination = 0,
    time = 0,
    remaining,
    curvature = 0,
    braking = false,
  } = {}) {
    const ws = wrapCabDistance(s);
    const qS = Math.round(ws * 2) / 2;
    const qSpd = Math.round(Math.max(0, speed) * 3.6);
    const qDoor = Math.round(clamp(door, 0, 1) * 20);
    const qK = Math.round(curvature * 100);
    const destIdx = clamp(Math.floor(Number.isFinite(destination) ? destination : 0), 0, cabStops.length - 1);
    const stopIdx = clamp(Math.floor(Number.isFinite(stop) ? stop : 0), 0, cabStops.length - 1);
    const phase = Math.floor((Number.isFinite(time) ? time : 0) * 6) % 6;
    const brakeFlag = braking || speed < 0.35 ? 1 : 0;

    const key = `${qS}|${qSpd}|${qDoor}|${qK}|${stopIdx}|${destIdx}|${phase}|${brakeFlag}|${party}`;
    if (key === lastKey) return;
    lastKey = key;
    if (qDoor >= 4 && illustration.naturalWidth > 0) {
      const here = cabStops[destIdx].s;
      const arrived = Math.min(cabForwardDistance(ws,here),cabForwardDistance(here,ws))<.5;
      welcome(stopIdx,destIdx,arrived,party);
      texture.needsUpdate = true;
      return;
    }

    const W = canvas.width;
    const H = canvas.height;
    const TOP_H = 46;
    const BOT_H = 38;
    const SPLIT_L = 418;
    const SPLIT_R = 838;

    // 1. Deep Tesla dark-mode slate canvas base
    ctx.fillStyle = '#090f17';
    ctx.fillRect(0, 0, W, H);

    // =========================================================================
    // LEFT PANEL (0..418): LIVE FSD ROAD VISION & TELEMETRY
    // =========================================================================
    const leftGrad = ctx.createLinearGradient(0, TOP_H, 0, H - BOT_H);
    leftGrad.addColorStop(0, '#0d1724');
    leftGrad.addColorStop(0.42, '#111e2e');
    leftGrad.addColorStop(1, '#091019');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, TOP_H, SPLIT_L, H - TOP_H - BOT_H);

    // Subtle horizon atmosphere glow
    const horY = 178;
    const horGlow = ctx.createRadialGradient(SPLIT_L * 0.5, horY, 8, SPLIT_L * 0.5, horY, 190);
    horGlow.addColorStop(0, 'rgba(94, 234, 212, 0.16)');
    horGlow.addColorStop(1, 'rgba(94, 234, 212, 0)');
    ctx.fillStyle = horGlow;
    ctx.fillRect(0, 88, SPLIT_L, 180);

    // Live perspective curved road lanes driven by vehicle curvature
    const bend = clamp(-curvature * 11.0, -1.2, 1.2) * 124;
    const roadBotY = H - BOT_H - 12;
    const roadTopY = horY + 8;
    const cxBot = SPLIT_L * 0.5;

    const laneX = (t, lateral) => {
      const persp = 1 - t * 0.77;
      return cxBot + bend * t * t + lateral * persp;
    };

    // Road asphalt deck
    ctx.fillStyle = 'rgba(20, 32, 46, 0.94)';
    ctx.beginPath();
    ctx.moveTo(laneX(0, -162), roadBotY);
    for (let k = 1; k <= 14; k += 1) {
      const t = k / 14;
      ctx.lineTo(laneX(t, -162), roadBotY + (roadTopY - roadBotY) * t);
    }
    for (let k = 14; k >= 0; k -= 1) {
      const t = k / 14;
      ctx.lineTo(laneX(t, +162), roadBotY + (roadTopY - roadBotY) * t);
    }
    ctx.closePath();
    ctx.fill();

    // Right curb boarding line (+Z side)
    ctx.strokeStyle = door > 0.05 ? '#64dfc4' : 'rgba(245, 200, 66, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let k = 0; k <= 14; k += 1) {
      const t = k / 14;
      const px = laneX(t, +132);
      const py = roadBotY + (roadTopY - roadBotY) * t;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Left scrolling dashed lane boundary
    ctx.strokeStyle = 'rgba(195, 218, 240, 0.4)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 16]);
    ctx.lineDashOffset = -(ws * 14) % 30;
    ctx.beginPath();
    for (let k = 0; k <= 14; k += 1) {
      const t = k / 14;
      const px = laneX(t, -126);
      const py = roadBotY + (roadTopY - roadBotY) * t;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Luminous FSD planned path ribbon
    const pathGrad = ctx.createLinearGradient(0, roadBotY - 96, 0, roadTopY);
    pathGrad.addColorStop(0, 'rgba(94, 234, 212, 0.90)');
    pathGrad.addColorStop(0.55, 'rgba(94, 234, 212, 0.42)');
    pathGrad.addColorStop(1, 'rgba(94, 234, 212, 0.05)');
    ctx.fillStyle = pathGrad;
    ctx.beginPath();
    for (let k = 0; k <= 14; k += 1) {
      const t = 0.24 + (k / 14) * 0.7;
      const px = laneX(t, -42);
      const py = roadBotY + (roadTopY - roadBotY) * t;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let k = 14; k >= 0; k -= 1) {
      const t = 0.24 + (k / 14) * 0.7;
      const px = laneX(t, +42);
      const py = roadBotY + (roadTopY - roadBotY) * t;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Crisp metallic gold Cybercab ego-vehicle top silhouette
    const carCx = cxBot;
    const carCy = roadBotY - 52;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    roundRectPath(ctx, carCx - 38, carCy - 46, 76, 98, 20);
    ctx.fill();

    const carGrad = ctx.createLinearGradient(carCx - 32, carCy - 48, carCx + 32, carCy + 48);
    carGrad.addColorStop(0, '#f8d868');
    carGrad.addColorStop(0.5, '#dfa829');
    carGrad.addColorStop(1, '#a97a16');
    ctx.fillStyle = carGrad;
    roundRectPath(ctx, carCx - 33, carCy - 49, 66, 96, 18);
    ctx.fill();

    // Panoramic dark glass canopy
    ctx.fillStyle = '#131f2c';
    roundRectPath(ctx, carCx - 24, carCy - 24, 48, 52, 12);
    ctx.fill();

    // Front white lightbar & rear red taillight/brake bar
    ctx.fillStyle = '#fff5d6';
    ctx.fillRect(carCx - 24, carCy - 49, 48, 3.5);
    ctx.fillStyle = brakeFlag ? '#ff3b30' : 'rgba(255, 65, 52, 0.55)';
    ctx.fillRect(carCx - 23, carCy + 43, 46, brakeFlag ? 5 : 3.5);

    // Animated right-curb gull door indicator wing
    if (door > 0.05) {
      ctx.save();
      ctx.translate(carCx + 33, carCy - 12);
      ctx.rotate(-door * 0.75);
      ctx.fillStyle = '#64dfc4';
      roundRectPath(ctx, 0, -4, 30, 8, 4);
      ctx.fill();
      ctx.restore();
    }

    // Large Tesla-style speed HUD & autonomous status pill
    ctx.font = '700 72px system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(String(qSpd), 24, 124);
    ctx.font = '600 16px ui-monospace, monospace';
    ctx.fillStyle = '#8aa2ba';
    ctx.fillText('KM/H', 28, 148);

    const isBoarding = door > 0.05;
    const isTurning = Math.abs(curvature) > 0.01;
    const pillText = isBoarding
      ? 'CURB DOOR OPEN'
      : isTurning
        ? 'AUTONOMOUS TURN'
        : speed > 0.25
          ? 'FSD AUTONOMOUS'
          : 'READY AT STOP';
    const pillCol = isBoarding ? '#64dfc4' : '#f5c842';
    ctx.font = '700 14px ui-monospace, monospace';
    const pillW = ctx.measureText(pillText).width + 24;
    roundRectPath(ctx, SPLIT_L - pillW - 18, 66, pillW, 30, 15);
    ctx.fillStyle = isBoarding ? 'rgba(100, 223, 196, 0.16)' : 'rgba(245, 200, 66, 0.14)';
    ctx.fill();
    ctx.strokeStyle = pillCol;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = pillCol;
    ctx.textAlign = 'center';
    ctx.fillText(pillText, SPLIT_L - pillW * 0.5 - 18, 86);
    ctx.textAlign = 'left';

    // Panel divider 1
    ctx.fillStyle = '#1b2b3d';
    ctx.fillRect(SPLIT_L, TOP_H, 2, H - TOP_H - BOT_H);

    // =========================================================================
    // CENTER PANEL (420..838): TRUE 1:1 METRIC CIRCUIT CITY LOOP MAP
    // =========================================================================
    const mapX = SPLIT_L + 2;
    const mapW = SPLIT_R - mapX;
    ctx.fillStyle = '#0b131d';
    ctx.fillRect(mapX, TOP_H, mapW, H - TOP_H - BOT_H);

    // True 1:1 scale projection for loop [-104..104] x [45.75..197] (208m x 151.25m)
    const mapScale = 1.62; // 208m -> 337px wide, 151.25m -> 245px tall
    const mapCenterX = mapX + mapW * 0.5;
    const mapCenterY = TOP_H + (H - TOP_H - BOT_H) * 0.5 + 4;
    const projX = (wx) => mapCenterX + wx * mapScale;
    const projY = (wz) => mapCenterY + (wz - 121.375) * mapScale;

    // Subtle district footprint plates
    ctx.fillStyle = 'rgba(42, 102, 104, 0.17)';
    roundRectPath(ctx, projX(-106), projY(22), 212 * mapScale, 52 * mapScale, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(196, 146, 44, 0.15)';
    roundRectPath(ctx, projX(-106), projY(170), 212 * mapScale, 52 * mapScale, 10);
    ctx.fill();

    // District headers (matching physical Omarchy City & Autonomy Bay street signage)
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(116, 232, 212, 0.85)';
    ctx.fillText('OMARCHY CITY  •  EASTBOUND', projX(-96), projY(35));
    ctx.fillStyle = 'rgba(245, 200, 66, 0.90)';
    ctx.fillText('AUTONOMY BAY  •  TESLA FSD', projX(-96), projY(215));

    // Base road loop casing
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#21344a';
    ctx.lineWidth = 13;
    ctx.beginPath();
    for (let i = 0; i < loopPts.length; i += 1) {
      const px = projX(loopPts[i][0]);
      const py = projY(loopPts[i][1]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    // Active clockwise route leg from current `s` to destination stop
    const destStop = cabStops[destIdx];
    const curStop = cabStops[stopIdx];
    const distToOrigin = cabForwardDistance(ws, curStop.s);
    const isApproachingPickup = stopIdx !== destIdx && distToOrigin > 0.5 && distToOrigin <= 26.0;
    const targetStop = isApproachingPickup ? curStop : destStop;
    const remDist = cabForwardDistance(ws, targetStop.s);

    if (remDist > 1.0) {
      ctx.strokeStyle = isApproachingPickup ? '#f5c842' : '#5eead4';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      const segs = Math.max(12, Math.ceil(remDist / 5));
      for (let i = 0; i <= segs; i += 1) {
        const p = cabRoute(ws + (remDist * i) / segs);
        const px = projX(p.x);
        const py = projY(p.z);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // All 6 numbered stop markers + crisp non-overlapping labels
    for (let i = 0; i < cabStops.length; i += 1) {
      const st = cabStops[i];
      const sx = projX(st.x);
      const sy = projY(st.z);
      const isDest = i === destIdx;
      const isCur = i === stopIdx;
      const isNorth = i < 3;

      if (isDest) {
        const pulseR = 13 + (phase % 3) * 2.5;
        ctx.beginPath();
        ctx.arc(sx, sy, pulseR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 200, 66, 0.25)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(sx, sy, isDest ? 8 : isCur ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isDest ? '#f5c842' : isCur ? '#64dfc4' : '#809ab5';
      ctx.fill();
      ctx.strokeStyle = '#090f17';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = isDest ? '700 12px system-ui, sans-serif' : '600 11px system-ui, sans-serif';
      ctx.fillStyle = isDest ? '#ffe074' : isCur ? '#8ef5df' : '#9fb7cf';
      ctx.textAlign = 'center';
      ctx.fillText(st.name, sx, isNorth ? sy + 22 : sy - 14);
    }
    ctx.textAlign = 'left';

    // Live Cybercab directional marker
    const pose = cabRoute(ws);
    const vx = projX(pose.x);
    const vy = projY(pose.z);
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(-pose.angle);
    ctx.fillStyle = 'rgba(255, 213, 74, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd54a';
    ctx.strokeStyle = '#090f17';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -7.5);
    ctx.lineTo(-4.5, 0);
    ctx.lineTo(-8, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Panel divider 2
    ctx.fillStyle = '#1b2b3d';
    ctx.fillRect(SPLIT_R, TOP_H, 2, H - TOP_H - BOT_H);

    // =========================================================================
    // RIGHT PANEL (840..1120): DESTINATION CARD & 6-STOP ITINERARY
    // =========================================================================
    const sideX = SPLIT_R + 2;
    const sideW = W - sideX;
    ctx.fillStyle = '#0e1723';
    ctx.fillRect(sideX, TOP_H, sideW, H - TOP_H - BOT_H);

    // Destination summary card
    const cardX = sideX + 16;
    const cardY = TOP_H + 14;
    const cardW = sideW - 32;
    const cardH = 128;
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 12);
    ctx.fillStyle = '#132030';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 200, 66, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const destCode = `G0${destIdx + 1}`;
    const originCode = `G0${stopIdx + 1}`;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillStyle = '#64dfc4';
    ctx.fillText(
      isApproachingPickup ? `PICKUP  •  ${originCode}` : `DESTINATION  •  ${destCode}`,
      cardX + 14,
      cardY + 24,
    );

    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(isApproachingPickup ? curStop.name : destStop.name, cardX + 14, cardY + 56);

    const etaSec = Number.isFinite(remaining) ? Math.ceil(remaining) :
      speed > 0.6 ? Math.max(1, Math.round(remDist / speed)) : Math.round(remDist / 10);
    ctx.font = '700 26px ui-monospace, monospace';
    ctx.fillStyle = '#f5c842';
    ctx.fillText(remDist < 3 ? 'ARRIVED' : `${Math.round(remDist)} m`, cardX + 14, cardY + 95);

    ctx.textAlign = 'right';
    ctx.font = '600 14px ui-monospace, monospace';
    ctx.fillStyle = '#9bb5cf';
    ctx.fillText(remDist < 3 ? 'CURB RIGHT' : `ETA ${etaSec}s`, cardX + cardW - 14, cardY + 93);
    ctx.textAlign = 'left';

    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = '#89a5c0';
    const subLine = isApproachingPickup
      ? `Then to ${destStop.name}`
      : curStop.name === destStop.name
        ? 'Loop tour • curb right'
        : `From ${originCode} ${curStop.name}`;
    ctx.fillText(subLine, cardX + 14, cardY + 116);

    // 6-stop clockwise itinerary strip
    const listTop = cardY + cardH + 22;
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillStyle = '#7995b2';
    ctx.fillText('CLOCKWISE LOOP STOPS', cardX + 2, listTop - 6);

    const rowH = 36;
    for (let i = 0; i < cabStops.length; i += 1) {
      const st = cabStops[i];
      const ry = listTop + 6 + i * rowH;
      const isDest = i === destIdx;
      const isCur = i === stopIdx;
      const code = `G0${i + 1}`;

      if (isDest || isCur) {
        roundRectPath(ctx, cardX, ry, cardW, rowH - 5, 8);
        ctx.fillStyle = isDest ? 'rgba(245, 200, 66, 0.14)' : 'rgba(100, 223, 196, 0.12)';
        ctx.fill();
      }

      // Vertical spine connector between stops
      if (i < cabStops.length - 1) {
        ctx.strokeStyle = 'rgba(125, 154, 182, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cardX + 16, ry + 18);
        ctx.lineTo(cardX + 16, ry + rowH + 10);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(cardX + 16, ry + 15, isDest ? 5.5 : isCur ? 4.8 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isDest ? '#f5c842' : isCur ? '#64dfc4' : '#647f9a';
      ctx.fill();

      ctx.font = isDest ? '700 14px system-ui, sans-serif' : '600 13px system-ui, sans-serif';
      ctx.fillStyle = isDest ? '#ffe074' : isCur ? '#9ff6e3' : '#a7bfd6';
      ctx.fillText(st.name, cardX + 30, ry + 20);

      ctx.textAlign = 'right';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillStyle = isDest ? '#f5c842' : isCur ? '#64dfc4' : '#607a94';
      const badge = isDest
        ? (!isApproachingPickup && remDist < 3 ? 'HERE' : 'DEST')
        : isCur
          ? (isApproachingPickup ? 'PICK' : 'FROM')
          : code;
      ctx.fillText(badge, cardX + cardW - 10, ry + 19);
      ctx.textAlign = 'left';
    }

    // =========================================================================
    // TOP & BOTTOM GLOBAL CHROME BARS
    // =========================================================================
    ctx.fillStyle = '#0c141f';
    ctx.fillRect(0, 0, W, TOP_H);
    ctx.fillStyle = '#f5c842';
    ctx.fillRect(0, TOP_H - 2, W, 2);

    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = '#f5c842';
    ctx.fillText('CYBERCAB', 22, 30);
    ctx.font = '600 13px ui-monospace, monospace';
    ctx.fillStyle = '#8fa8c2';
    ctx.fillText('TESLA FSD  •  OMARCHY ↔ VISION LOOP', 148, 29);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#c8d8e8';
    ctx.fillText('94%  •  21°C', W - 22, 29);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#0b121c';
    ctx.fillRect(0, H - BOT_H, W, BOT_H);
    ctx.fillStyle = '#1b2b3d';
    ctx.fillRect(0, H - BOT_H, W, 1);
    ctx.font = '600 12px ui-monospace, monospace';
    ctx.fillStyle = '#7893ae';
    ctx.fillText('AUTONOMOUS ELECTRIC COUPE  •  NO WHEEL / NO PEDALS  •  RIGHT-CURB BOARDING', 22, H - 14);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#64dfc4';
    ctx.fillText(`LOOP ${Math.round(ws)} / ${Math.round(cabLength)} m`, W - 22, H - 14);
    ctx.textAlign = 'left';

    texture.needsUpdate = true;
  }

  function dispose() {
    texture.dispose();
  }

  return { canvas, texture, draw, dispose, ready };
}
