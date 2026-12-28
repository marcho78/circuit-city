/**
 * Procedural multi-depth architectural interior atlases for Circuit City's
 * ray-cast parallax glazing shader.
 *
 * Layout: 4 columns x 2 rows (1024x512, 256x256 per room archetype):
 *   Row 0 (bottom UV half, y = 256..512 in canvas): Ground-floor lobbies, cafes, studios, bookshop
 *   Row 1 (top UV half,    y = 0..256   in canvas): Upper-storey offices, dusk apartments, lofts
 *
 * Three synchronized depth layers:
 *   - backMap (RGB):  Back wall architecture (doors, shelving, art, wainscot, warm wall-wash)
 *   - midMap  (RGBA): Midground furnishings, desks, bar counters, sofas, lamps, lit residents
 *   - nearMap (RGBA): Foreground near-glass elements (pendant lamps, pillars, plants, curtains)
 */

import * as T from 'three/webgpu';
import { canvas, texture } from '../../../render/parts.js';

const ATLAS_W = 1024;
const ATLAS_H = 512;
const TILE = 256;

function tileOrigin(col, row) {
  // Three.js CanvasTexture uses flipY=true, so UV row 1 is top of canvas (y=0)
  // and UV row 0 is bottom of canvas (y=256).
  return { x0: col * TILE, y0: (1 - row) * TILE };
}

function drawWarmGlow(ctx, x, y, rInner, rOuter, rgbaCore, rgbaMid = 'rgba(255,190,115,0.18)') {
  const g = ctx.createRadialGradient(x, y, rInner, x, y, rOuter);
  g.addColorStop(0, rgbaCore);
  g.addColorStop(0.42, rgbaMid);
  g.addColorStop(1, 'rgba(255,175,95,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rOuter, 0, Math.PI * 2);
  ctx.fill();
}

function drawBookshelf(ctx, x, y, w, h, shelves = 5) {
  ctx.fillStyle = '#241a15';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#3b2b22';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

  const bookColors = ['#a89b84', '#6d443b', '#334654', '#566452', '#b98f56', '#7d7870', '#483b36', '#c8beaa'];
  const rowH = h / shelves;
  for (let s = 0; s < shelves; s += 1) {
    const sy = y + s * rowH;
    // Recessed shelf shadow + warm top shelf wash
    ctx.fillStyle = '#17110e';
    ctx.fillRect(x + 4, sy + 3, w - 8, rowH - 5);
    ctx.fillStyle = 'rgba(255, 206, 138, 0.14)';
    ctx.fillRect(x + 4, sy + 3, w - 8, 5);

    let bx = x + 6;
    let idx = s * 7 + 1;
    while (bx < x + w - 12) {
      const bw = 4 + ((idx * 13) % 7);
      const bh = rowH * (0.56 + ((idx * 17) % 10) * 0.03);
      if (idx % 6 === 0) {
        bx += 8; // breathing gap / decorative object
      } else {
        ctx.fillStyle = bookColors[idx % bookColors.length];
        ctx.fillRect(bx, sy + rowH - 3 - bh, bw, bh);
        bx += bw + 1;
      }
      idx += 1;
    }
    ctx.fillStyle = '#4a3629';
    ctx.fillRect(x + 2, sy + rowH - 3, w - 4, 3);
  }
}

function drawDoorFrame(ctx, x, y, w, h, hallwayWarmth = 0.55) {
  ctx.fillStyle = '#161b20';
  ctx.fillRect(x, y, w, h);
  // Recessed interior panel or warm hallway glow crack
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, `rgba(255, 205, 138, ${hallwayWarmth * 0.42})`);
  g.addColorStop(1, `rgba(255, 175, 102, ${hallwayWarmth * 0.18})`);
  ctx.fillStyle = g;
  ctx.fillRect(x + 6, y + 6, w - 12, h - 6);
  // Door leaf slightly ajar or paneled timber
  ctx.fillStyle = '#25211e';
  ctx.fillRect(x + 12, y + 8, w - 20, h - 8);
  ctx.strokeStyle = '#3d332c';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 16, y + 16, w - 28, h * 0.42);
  ctx.strokeRect(x + 16, y + 24 + h * 0.42, w - 28, h * 0.36);
  // Brass handle
  ctx.fillStyle = '#d9a45b';
  ctx.fillRect(x + 16, y + h * 0.54, 4, 7);
}

function drawFramedArt(ctx, x, y, w, h, warm = true) {
  ctx.fillStyle = '#181a1e';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#dad3c4';
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
  const g = ctx.createLinearGradient(x + 6, y + 6, x + w - 6, y + h - 6);
  if (warm) {
    g.addColorStop(0, '#4d5d6b');
    g.addColorStop(0.55, '#a8845b');
    g.addColorStop(1, '#262e36');
  } else {
    g.addColorStop(0, '#2a3b48');
    g.addColorStop(0.5, '#687f8b');
    g.addColorStop(1, '#1c242c');
  }
  ctx.fillStyle = g;
  ctx.fillRect(x + 7, y + 7, w - 14, h - 14);
}

function drawPendant(ctx, cx, yTop, cordLen, shadeW, shadeH, glowRadius = 56) {
  // Subtle glow halo behind/below lamp shade
  drawWarmGlow(ctx, cx, yTop + cordLen + shadeH + 4, 3, glowRadius, 'rgba(255, 224, 168, 0.92)', 'rgba(255, 190, 110, 0.28)');
  // Thin dark suspension cord
  ctx.fillStyle = '#161b20';
  ctx.fillRect(cx - 1.2, yTop, 2.4, cordLen);
  // Spun-brass / blackened dome shade
  ctx.fillStyle = '#332922';
  ctx.beginPath();
  ctx.moveTo(cx - shadeW * 0.25, yTop + cordLen);
  ctx.lineTo(cx + shadeW * 0.25, yTop + cordLen);
  ctx.lineTo(cx + shadeW * 0.5, yTop + cordLen + shadeH);
  ctx.lineTo(cx - shadeW * 0.5, yTop + cordLen + shadeH);
  ctx.closePath();
  ctx.fill();
  // Warm glowing inner rim
  ctx.fillStyle = '#ffe5b0';
  ctx.fillRect(cx - shadeW * 0.44, yTop + cordLen + shadeH - 2, shadeW * 0.88, 4);
}

function drawPlant(ctx, cx, floorY, scale = 1) {
  const potW = 24 * scale;
  const potH = 26 * scale;
  // Ceramic / bronze planter
  ctx.fillStyle = '#4e3b2e';
  ctx.beginPath();
  ctx.moveTo(cx - potW * 0.5, floorY - potH);
  ctx.lineTo(cx + potW * 0.5, floorY - potH);
  ctx.lineTo(cx + potW * 0.38, floorY);
  ctx.lineTo(cx - potW * 0.38, floorY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#996f48';
  ctx.fillRect(cx - potW * 0.52, floorY - potH, potW * 1.04, 4 * scale);

  // Organic foliage leaves catching warm interior light
  const leaves = [
    [-12, -48, 12, 6, -0.5, '#2b4b38'],
    [11, -52, 13, 6, 0.45, '#355c43'],
    [-5, -68, 11, 6, -0.25, '#436e4f'],
    [6, -64, 12, 6, 0.3, '#2d523d'],
    [0, -78, 10, 7, 0.05, '#4f7a58'],
    [-15, -36, 10, 5, -0.7, '#223c2d'],
    [14, -38, 11, 5, 0.65, '#3b6447'],
  ];
  ctx.strokeStyle = '#382a20';
  ctx.lineWidth = 2.2 * scale;
  ctx.beginPath();
  ctx.moveTo(cx, floorY - potH);
  ctx.lineTo(cx, floorY - 62 * scale);
  ctx.stroke();

  for (const [dx, dy, rx, ry, rot, col] of leaves) {
    ctx.save();
    ctx.translate(cx + dx * scale, floorY + dy * scale);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * scale, ry * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPersonSilhouette(ctx, cx, floorY, { seated = false, coat = '#27313b', rim = 'rgba(255,204,136,0.42)' } = {}) {
  ctx.save();
  if (seated) {
    // Seated torso + shoulders + head catching warm rim highlight
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.roundRect(cx - 11, floorY - 68, 22, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#3a2c24';
    ctx.beginPath();
    ctx.ellipse(cx, floorY - 78, 6.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Warm shoulder rim
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, floorY - 60, 11, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else {
    // Standing resident / designer silhouette
    ctx.fillStyle = '#1b2128';
    ctx.fillRect(cx - 8, floorY - 56, 6.5, 56);
    ctx.fillRect(cx + 1.5, floorY - 56, 6.5, 56);
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.roundRect(cx - 12, floorY - 102, 24, 52, 8);
    ctx.fill();
    ctx.fillStyle = '#3b2c23';
    ctx.beginPath();
    ctx.ellipse(cx, floorY - 113, 6.5, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, floorY - 94, 12, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBackTile(ctx, col, row) {
  const { x0, y0 } = tileOrigin(col, row);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, TILE, TILE);
  ctx.clip();

  // Richer, warmer dusk architectural wall tones (wood, limestone, slate, warm brick)
  const wallThemes = [
    // row 0: cafe, lobby, workshop, bookshop
    ['#684c35', '#36261a'],
    ['#6b6457', '#35312b'],
    ['#48525a', '#242b31'],
    ['#594130', '#291d16'],
    // row 1: office, apartment, studio, loft
    ['#5a4f43', '#2a2520'],
    ['#6c5846', '#382c23'],
    ['#495560', '#242b33'],
    ['#634739', '#31221c'],
  ];
  const [topC, botC] = wallThemes[row * 4 + col];
  const bg = ctx.createLinearGradient(x0, y0, x0, y0 + TILE);
  bg.addColorStop(0, botC);
  bg.addColorStop(0.28, topC);
  bg.addColorStop(0.75, topC);
  bg.addColorStop(1, botC);
  ctx.fillStyle = bg;
  ctx.fillRect(x0, y0, TILE, TILE);

  // Subtle top ceiling cove warm wall-wash (reads vividly when looking up from street!)
  const cove = ctx.createLinearGradient(x0, y0, x0, y0 + 96);
  cove.addColorStop(0, 'rgba(255, 210, 140, 0.50)');
  cove.addColorStop(0.55, 'rgba(255, 195, 118, 0.16)');
  cove.addColorStop(1, 'rgba(255, 185, 105, 0)');
  ctx.fillStyle = cove;
  ctx.fillRect(x0, y0, TILE, 96);

  // Dark baseboard trim
  ctx.fillStyle = '#181a1d';
  ctx.fillRect(x0, y0 + TILE - 14, TILE, 14);

  if (row === 0 && col === 0) {
    // Ground Cafe: warm timber slats + backlit bottle/cup shelves + doorway
    for (let sx = x0 + 8; sx < x0 + 164; sx += 9) {
      ctx.fillStyle = sx % 18 === 0 ? '#5c4330' : '#3a2a1e';
      ctx.fillRect(sx, y0 + 14, 5, TILE - 28);
    }
    // Backlit coffee/pastry display alcove
    ctx.fillStyle = '#241a14';
    ctx.fillRect(x0 + 18, y0 + 54, 134, 96);
    drawWarmGlow(ctx, x0 + 85, y0 + 102, 8, 74, 'rgba(255, 210, 140, 0.55)');
    for (let sy = y0 + 84; sy <= y0 + 140; sy += 28) {
      ctx.fillStyle = '#6c4d35';
      ctx.fillRect(x0 + 20, sy, 130, 4);
      for (let gx = x0 + 28; gx < x0 + 140; gx += 16) {
        ctx.fillStyle = gx % 32 === 0 ? '#d8c5a3' : '#967c5c';
        ctx.fillRect(gx, sy - 14, 7, 14);
      }
    }
    drawDoorFrame(ctx, x0 + 178, y0 + 78, 56, 166, 0.85);
  } else if (row === 0 && col === 1) {
    // Grand Lobby: fluted stone panels + bronze elevator portal + diptych art
    for (let sx = x0 + 6; sx < x0 + TILE - 6; sx += 14) {
      ctx.fillStyle = 'rgba(255,244,225,0.06)';
      ctx.fillRect(sx, y0 + 10, 6, TILE - 24);
    }
    drawFramedArt(ctx, x0 + 22, y0 + 56, 68, 92, true);
    drawFramedArt(ctx, x0 + 100, y0 + 56, 48, 92, false);
    // Recessed bronze elevator doorway
    ctx.fillStyle = '#2c221b';
    ctx.fillRect(x0 + 168, y0 + 62, 68, 182);
    ctx.fillStyle = '#151b20';
    ctx.fillRect(x0 + 176, y0 + 70, 52, 174);
    ctx.fillStyle = '#b98f58';
    ctx.fillRect(x0 + 201, y0 + 70, 2, 174);
    drawWarmGlow(ctx, x0 + 202, y0 + 50, 2, 22, 'rgba(255, 216, 152, 0.85)');
  } else if (row === 0 && col === 2) {
    // Design Workshop: shelves + pinboard + dark glass studio door
    drawBookshelf(ctx, x0 + 14, y0 + 52, 74, 174, 5);
    ctx.fillStyle = '#b8b0a0';
    ctx.fillRect(x0 + 102, y0 + 62, 72, 62);
    ctx.fillStyle = '#3a4a55';
    ctx.fillRect(x0 + 110, y0 + 70, 26, 20);
    ctx.fillRect(x0 + 142, y0 + 72, 24, 34);
    ctx.fillStyle = '#b98d52';
    ctx.fillRect(x0 + 110, y0 + 96, 26, 18);
    drawDoorFrame(ctx, x0 + 188, y0 + 74, 52, 170, 0.65);
  } else if (row === 0 && col === 3) {
    // Bookshop & Lounge: full wall library + recessed reading doorway
    drawBookshelf(ctx, x0 + 12, y0 + 36, 146, 204, 6);
    drawWarmGlow(ctx, x0 + 84, y0 + 48, 4, 54, 'rgba(255, 210, 138, 0.42)');
    drawDoorFrame(ctx, x0 + 174, y0 + 76, 62, 168, 0.72);
  } else if (row === 1 && col === 0) {
    // Upper Office: timber slats + credenza + artwork + door
    for (let sx = x0 + 12; sx < x0 + 110; sx += 10) {
      ctx.fillStyle = '#332820';
      ctx.fillRect(sx, y0 + 16, 4, TILE - 32);
    }
    drawFramedArt(ctx, x0 + 24, y0 + 58, 76, 66, true);
    drawBookshelf(ctx, x0 + 112, y0 + 126, 68, 114, 3);
    drawDoorFrame(ctx, x0 + 190, y0 + 72, 50, 172, 0.55);
  } else if (row === 1 && col === 1) {
    // Upper Dusk Apartment: warm plaster + wainscot + art + bookshelf
    ctx.fillStyle = '#362c25';
    ctx.fillRect(x0, y0 + 178, TILE, 66);
    ctx.fillStyle = '#4c3e34';
    ctx.fillRect(x0, y0 + 176, TILE, 4);
    drawFramedArt(ctx, x0 + 26, y0 + 62, 58, 76, true);
    drawFramedArt(ctx, x0 + 96, y0 + 72, 46, 56, false);
    drawBookshelf(ctx, x0 + 160, y0 + 48, 78, 194, 5);
  } else if (row === 1 && col === 2) {
    // Engineering Studio: acoustic ribs + subtle neutral architectural pinboard + double door
    for (let sx = x0 + 10; sx < x0 + TILE - 10; sx += 24) {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(sx, y0 + 14, 18, TILE - 30);
    }
    ctx.fillStyle = '#c4beb2';
    ctx.fillRect(x0 + 24, y0 + 64, 114, 72);
    ctx.strokeStyle = '#2d3740';
    ctx.lineWidth = 3;
    ctx.strokeRect(x0 + 24, y0 + 64, 114, 72);
    ctx.fillStyle = '#6f7e88';
    ctx.fillRect(x0 + 36, y0 + 78, 42, 20);
    ctx.fillRect(x0 + 86, y0 + 78, 38, 40);
    ctx.fillStyle = '#aa8a5e';
    ctx.fillRect(x0 + 36, y0 + 106, 42, 18);
    drawDoorFrame(ctx, x0 + 166, y0 + 70, 68, 174, 0.45);
  } else {
    // Loft Dining & Library: warm brick/plaster + wall sconces + open shelving
    for (let ry = y0 + 20; ry < y0 + TILE - 20; ry += 14) {
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(x0 + 6, ry, TILE - 12, 1.5);
    }
    drawWarmGlow(ctx, x0 + 52, y0 + 96, 3, 44, 'rgba(255, 206, 136, 0.65)');
    drawWarmGlow(ctx, x0 + 204, y0 + 96, 3, 44, 'rgba(255, 206, 136, 0.65)');
    drawBookshelf(ctx, x0 + 82, y0 + 62, 92, 176, 4);
  }

  // Soft interior edge vignette for deep architectural AO
  const leftAO = ctx.createLinearGradient(x0, y0, x0 + 34, y0);
  leftAO.addColorStop(0, 'rgba(5, 8, 12, 0.56)');
  leftAO.addColorStop(1, 'rgba(5, 8, 12, 0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(x0, y0, 34, TILE);

  const rightAO = ctx.createLinearGradient(x0 + TILE, y0, x0 + TILE - 34, y0);
  rightAO.addColorStop(0, 'rgba(5, 8, 12, 0.56)');
  rightAO.addColorStop(1, 'rgba(5, 8, 12, 0)');
  ctx.fillStyle = rightAO;
  ctx.fillRect(x0 + TILE - 34, y0, 34, TILE);

  ctx.restore();
}

function drawMidTile(ctx, col, row) {
  const { x0, y0 } = tileOrigin(col, row);
  const floorY = y0 + TILE - 4;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, TILE, TILE);
  ctx.clip();

  if (row === 0 && col === 0) {
    // Cafe midground: espresso bar counter + seated patrons + warm table lamp
    ctx.fillStyle = '#33251c';
    ctx.fillRect(x0 + 18, floorY - 72, 118, 72);
    ctx.fillStyle = '#a8845a';
    ctx.fillRect(x0 + 14, floorY - 76, 126, 8);
    // Brass espresso machine silhouette
    ctx.fillStyle = '#6c5236';
    ctx.fillRect(x0 + 38, floorY - 102, 34, 26);
    ctx.fillStyle = '#c89958';
    ctx.fillRect(x0 + 42, floorY - 98, 26, 6);
    // Warm bistro table + patron on right
    drawPersonSilhouette(ctx, x0 + 186, floorY, { seated: true, coat: '#3f352e' });
    ctx.fillStyle = '#4e3929';
    ctx.fillRect(x0 + 162, floorY - 52, 54, 6);
    ctx.fillStyle = '#1e2226';
    ctx.fillRect(x0 + 186, floorY - 46, 6, 46);
    drawWarmGlow(ctx, x0 + 188, floorY - 62, 2, 32, 'rgba(255, 224, 162, 0.85)');
  } else if (row === 0 && col === 1) {
    // Grand Lobby: curved concierge counter + standing concierge + lounge bench
    ctx.fillStyle = '#4b4842';
    ctx.beginPath();
    ctx.roundRect(x0 + 26, floorY - 66, 112, 66, [12, 12, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#ffe0a6';
    ctx.fillRect(x0 + 32, floorY - 60, 100, 3);
    drawPersonSilhouette(ctx, x0 + 82, floorY - 14, { seated: true, coat: '#242c34' });
    // Sleek dark leather bench on right
    ctx.fillStyle = '#2d2520';
    ctx.fillRect(x0 + 162, floorY - 34, 72, 14);
    ctx.fillStyle = '#645c52';
    ctx.fillRect(x0 + 170, floorY - 20, 4, 20);
    ctx.fillRect(x0 + 222, floorY - 20, 4, 20);
  } else if (row === 0 && col === 2) {
    // Workshop: long oak drafting table + architect lamp + standing designer
    drawPersonSilhouette(ctx, x0 + 172, floorY, { seated: false, coat: '#32404a' });
    ctx.fillStyle = '#8b6845';
    ctx.fillRect(x0 + 22, floorY - 62, 134, 8);
    ctx.fillStyle = '#20262b';
    ctx.fillRect(x0 + 30, floorY - 54, 6, 54);
    ctx.fillRect(x0 + 144, floorY - 54, 6, 54);
    // Articulated warm desk lamp
    ctx.strokeStyle = '#c99b5b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 48, floorY - 62);
    ctx.lineTo(x0 + 58, floorY - 96);
    ctx.lineTo(x0 + 78, floorY - 88);
    ctx.stroke();
    drawWarmGlow(ctx, x0 + 80, floorY - 82, 2, 34, 'rgba(255, 222, 160, 0.88)');
  } else if (row === 0 && col === 3) {
    // Bookshop lounge: armchair + warm standing floor lamp + low book table
    drawPersonSilhouette(ctx, x0 + 114, floorY, { seated: true, coat: '#463830' });
    ctx.fillStyle = '#5c4334';
    ctx.beginPath();
    ctx.roundRect(x0 + 88, floorY - 58, 52, 54, 10);
    ctx.fill();
    // Glowing linen floor lamp
    ctx.fillStyle = '#242220';
    ctx.fillRect(x0 + 168, floorY - 118, 3, 118);
    ctx.fillStyle = '#f2d9ad';
    ctx.fillRect(x0 + 156, floorY - 134, 27, 22);
    drawWarmGlow(ctx, x0 + 169, floorY - 122, 4, 48, 'rgba(255, 222, 160, 0.88)');
  } else if (row === 1 && col === 0) {
    // Upper Office: oak desk + understated dark monitor + warm task lamp + seated designer
    drawPersonSilhouette(ctx, x0 + 166, floorY, { seated: true, coat: '#2b3640' });
    ctx.fillStyle = '#73563c';
    ctx.fillRect(x0 + 32, floorY - 58, 174, 8);
    ctx.fillStyle = '#1b2026';
    ctx.fillRect(x0 + 42, floorY - 50, 5, 50);
    ctx.fillRect(x0 + 194, floorY - 50, 5, 50);
    // Matte dark monitor back (NOT a neon pasted screen)
    ctx.fillStyle = '#192129';
    ctx.fillRect(x0 + 68, floorY - 92, 42, 26);
    ctx.fillRect(x0 + 86, floorY - 66, 6, 8);
    // Brass desk lamp
    ctx.fillStyle = '#b9894c';
    ctx.fillRect(x0 + 132, floorY - 82, 3, 24);
    ctx.fillRect(x0 + 124, floorY - 86, 18, 6);
    drawWarmGlow(ctx, x0 + 133, floorY - 78, 2, 34, 'rgba(255, 220, 158, 0.82)');
  } else if (row === 1 && col === 1) {
    // Upper Apartment: sofa + coffee table + glowing floor lamp + standing resident
    ctx.fillStyle = '#383d46';
    ctx.beginPath();
    ctx.roundRect(x0 + 26, floorY - 56, 120, 48, 9);
    ctx.fill();
    ctx.fillStyle = '#4c515c';
    ctx.fillRect(x0 + 34, floorY - 40, 104, 18);
    ctx.fillStyle = '#70543a';
    ctx.fillRect(x0 + 54, floorY - 22, 64, 6);
    drawPersonSilhouette(ctx, x0 + 198, floorY, { seated: false, coat: '#54463c' });
    ctx.fillStyle = '#2a2623';
    ctx.fillRect(x0 + 160, floorY - 122, 3, 122);
    ctx.fillStyle = '#f5dfb6';
    ctx.fillRect(x0 + 149, floorY - 138, 25, 20);
    drawWarmGlow(ctx, x0 + 161, floorY - 126, 4, 46, 'rgba(255, 220, 156, 0.85)');
  } else if (row === 1 && col === 2) {
    // Collaborative Studio: shared table + two colleagues
    drawPersonSilhouette(ctx, x0 + 84, floorY, { seated: true, coat: '#2b3842' });
    drawPersonSilhouette(ctx, x0 + 184, floorY, { seated: false, coat: '#3c4952' });
    ctx.fillStyle = '#5e5042';
    ctx.fillRect(x0 + 24, floorY - 56, 146, 8);
    ctx.fillStyle = '#1e242a';
    ctx.fillRect(x0 + 34, floorY - 48, 5, 48);
    ctx.fillRect(x0 + 158, floorY - 48, 5, 48);
    ctx.fillStyle = '#182028';
    ctx.fillRect(x0 + 106, floorY - 84, 34, 22);
  } else {
    // Loft Dining: timber dining table + chairs + resident
    drawPersonSilhouette(ctx, x0 + 178, floorY, { seated: true, coat: '#4a3a31' });
    ctx.fillStyle = '#7c593c';
    ctx.fillRect(x0 + 48, floorY - 56, 118, 7);
    ctx.fillStyle = '#2d241e';
    ctx.fillRect(x0 + 58, floorY - 49, 5, 49);
    ctx.fillRect(x0 + 152, floorY - 49, 5, 49);
    drawWarmGlow(ctx, x0 + 108, floorY - 68, 2, 38, 'rgba(255, 218, 152, 0.72)');
  }

  ctx.restore();
}

function drawNearTile(ctx, col, row) {
  const { x0, y0 } = tileOrigin(col, row);
  const floorY = y0 + TILE - 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, TILE, TILE);
  ctx.clip();

  if (row === 0 && col === 0) {
    // Cafe near layer: twin hanging brass pendants + window-ledge monstera + slim pillar
    drawPendant(ctx, x0 + 82, y0, 62, 28, 16, 54);
    drawPendant(ctx, x0 + 176, y0, 70, 28, 16, 54);
    drawPlant(ctx, x0 + 32, floorY, 0.95);
    ctx.fillStyle = '#1a2026';
    ctx.fillRect(x0 + 236, y0, 14, TILE);
  } else if (row === 0 && col === 1) {
    // Lobby near layer: slender dark structural pillar + olive tree + wide chandelier bar
    ctx.fillStyle = '#1c2329';
    ctx.fillRect(x0 + 12, y0, 18, TILE);
    ctx.fillStyle = '#8b7355';
    ctx.fillRect(x0 + 28, y0, 2, TILE);
    drawPendant(ctx, x0 + 128, y0, 48, 44, 14, 62);
    drawPlant(ctx, x0 + 218, floorY, 1.15);
  } else if (row === 0 && col === 2) {
    // Workshop near layer: suspended architectural linear light bar + corner plant
    ctx.fillStyle = '#1a2026';
    ctx.fillRect(x0 + 58, y0, 2, 54);
    ctx.fillRect(x0 + 196, y0, 2, 54);
    ctx.fillStyle = '#252b30';
    ctx.fillRect(x0 + 48, y0 + 52, 160, 8);
    ctx.fillStyle = '#ffe6b8';
    ctx.fillRect(x0 + 52, y0 + 58, 152, 4);
    drawWarmGlow(ctx, x0 + 128, y0 + 64, 6, 72, 'rgba(255, 224, 165, 0.65)');
    drawPlant(ctx, x0 + 224, floorY, 0.9);
  } else if (row === 0 && col === 3) {
    // Bookshop near layer: warm glass globe pendant + window sill books
    drawPendant(ctx, x0 + 116, y0, 66, 26, 20, 56);
    ctx.fillStyle = '#3c2e24';
    ctx.fillRect(x0 + 16, floorY - 38, 76, 38);
    drawPlant(ctx, x0 + 220, floorY, 0.85);
  } else if (row === 1 && col === 0) {
    // Office near layer: subtle structural column + hanging linear fixture + lush potted plant
    ctx.fillStyle = '#192026';
    ctx.fillRect(x0 + 8, y0, 14, TILE);
    ctx.fillStyle = '#181e24';
    ctx.fillRect(x0 + 68, y0, 2, 46);
    ctx.fillRect(x0 + 184, y0, 2, 46);
    ctx.fillStyle = '#252d34';
    ctx.fillRect(x0 + 58, y0 + 44, 138, 7);
    ctx.fillStyle = '#ffe8bc';
    ctx.fillRect(x0 + 62, y0 + 49, 130, 3.5);
    drawWarmGlow(ctx, x0 + 127, y0 + 54, 4, 58, 'rgba(255, 218, 152, 0.58)');
    drawPlant(ctx, x0 + 220, floorY, 1.08);
  } else if (row === 1 && col === 1) {
    // Apartment near layer: sheer dusk curtain on left + warm brass pendant + tall plant
    const curt = ctx.createLinearGradient(x0, y0, x0 + 42, y0);
    curt.addColorStop(0, 'rgba(26, 30, 38, 0.92)');
    curt.addColorStop(0.65, 'rgba(42, 45, 54, 0.72)');
    curt.addColorStop(1, 'rgba(42, 45, 54, 0)');
    ctx.fillStyle = curt;
    ctx.fillRect(x0, y0, 42, TILE);
    drawPendant(ctx, x0 + 128, y0, 62, 36, 18, 62);
    drawPlant(ctx, x0 + 218, floorY, 0.96);
  } else if (row === 1 && col === 2) {
    // Studio near layer: suspended linear luminaire + slim architectural pillar right + shelf plant
    ctx.fillStyle = '#192026';
    ctx.fillRect(x0 + 234, y0, 14, TILE);
    ctx.fillStyle = '#181e24';
    ctx.fillRect(x0 + 64, y0, 2, 48);
    ctx.fillRect(x0 + 188, y0, 2, 48);
    ctx.fillStyle = '#242b32';
    ctx.fillRect(x0 + 52, y0 + 46, 148, 7);
    ctx.fillStyle = '#ffebc4';
    ctx.fillRect(x0 + 56, y0 + 51, 140, 3.5);
    drawWarmGlow(ctx, x0 + 126, y0 + 56, 4, 56, 'rgba(255, 224, 168, 0.52)');
    drawPlant(ctx, x0 + 34, floorY, 0.90);
  } else {
    // Loft dining near layer: sculptural low pendant + tall corner plant + soft right drape
    drawPendant(ctx, x0 + 114, y0, 78, 38, 16, 64);
    drawPlant(ctx, x0 + 30, floorY, 1.12);
    const curt = ctx.createLinearGradient(x0 + TILE, y0, x0 + TILE - 38, y0);
    curt.addColorStop(0, 'rgba(24, 28, 34, 0.88)');
    curt.addColorStop(1, 'rgba(24, 28, 34, 0)');
    ctx.fillStyle = curt;
    ctx.fillRect(x0 + TILE - 38, y0, 38, TILE);
  }

  ctx.restore();
}

/**
 * Generates (and caches once on world) the 3 synchronized interior depth atlases.
 */
export function getInteriorAtlases(world) {
  if (world?.__interiorAtlases) return world.__interiorAtlases;

  const backCanvas = canvas(ATLAS_W, ATLAS_H, (ctx) => {
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 4; c += 1) drawBackTile(ctx, c, r);
    }
  });

  const midCanvas = canvas(ATLAS_W, ATLAS_H, (ctx) => {
    ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 4; c += 1) drawMidTile(ctx, c, r);
    }
  });

  const nearCanvas = canvas(ATLAS_W, ATLAS_H, (ctx) => {
    ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 4; c += 1) drawNearTile(ctx, c, r);
    }
  });

  const backMap = texture(backCanvas, true, 4);
  const midMap = texture(midCanvas, true, 4);
  const nearMap = texture(nearCanvas, true, 4);
  for (const m of [backMap, midMap, nearMap]) {
    m.wrapS = T.ClampToEdgeWrapping;
    m.wrapT = T.ClampToEdgeWrapping;
  }
  backMap.name = 'InteriorBackAtlas';
  midMap.name = 'InteriorMidAtlas';
  nearMap.name = 'InteriorNearAtlas';

  const bundle = { backMap, midMap, nearMap };
  if (world) world.__interiorAtlases = bundle;
  return bundle;
}
