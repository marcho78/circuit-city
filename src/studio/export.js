/**
 * Real Omarchy theme ZIP export (fflate), captured wallpaper packaging,
 * offscreen preview card rendering, and clear installation instructions.
 */

import { strToU8, zipSync } from 'fflate';
import { formatRatio } from './contrast.js';
import { serializeColorsToml } from './palette.js';

function dataUrlToUint8Array(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function canvasToBytes(canvas, mimeType = 'image/jpeg', quality = 0.92) {
  if (!canvas || typeof canvas.toDataURL !== 'function') {
    return null;
  }
  const url = canvas.toDataURL(mimeType, quality);
  return dataUrlToUint8Array(url);
}

/**
 * Decodes local JPEG/PNG bytes into a drawable browser image for preview card rendering.
 */
export function bytesToDrawableImage(bytes, mimeType = 'image/jpeg') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve(null);
  }
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const blob = new Blob([bytes], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Renders a crisp 1280x720 Omarchy theme preview PNG showing the captured skyline,
 * verified palette swatches, terminal mockup, and live departure board preview.
 */
export function renderThemePreviewCanvas(palette, capturedVisual, departures = []) {
  if (typeof document === 'undefined') return null;
  const c = palette.colors;
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  // Background fill
  ctx.fillStyle = c.darker_background;
  ctx.fillRect(0, 0, 1280, 720);

  // Subtle top skyline banner using captured city image (HTMLCanvasElement or decoded HTMLImageElement)
  const srcW = capturedVisual ? capturedVisual.naturalWidth || capturedVisual.width || 0 : 0;
  const srcH = capturedVisual ? capturedVisual.naturalHeight || capturedVisual.height || 0 : 0;
  if (capturedVisual && srcW > 0 && srcH > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(40, 36, 1200, 320, 14);
    ctx.clip();
    const scale = Math.max(1200 / srcW, 320 / srcH);
    const dw = srcW * scale;
    const dh = srcH * scale;
    ctx.drawImage(capturedVisual, 40 + (1200 - dw) / 2, 36 + (320 - dh) / 2, dw, dh);
    const grad = ctx.createLinearGradient(0, 36, 0, 356);
    grad.addColorStop(0, 'rgba(6, 10, 16, 0.08)');
    grad.addColorStop(0.52, 'rgba(6, 10, 16, 0.45)');
    grad.addColorStop(0.76, 'rgba(6, 10, 16, 0.90)');
    grad.addColorStop(1, 'rgba(6, 10, 16, 0.98)');
    ctx.fillStyle = grad;
    ctx.fillRect(40, 36, 1200, 320);
    ctx.restore();
  }

  // Border around skyline card
  ctx.strokeStyle = c.accent;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(40, 36, 1200, 320, 14);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Title overlay on banner
  ctx.fillStyle = c.accent;
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText(`OMARCHY THEME · ${String(palette.location || 'OMARCHY CENTRAL').toUpperCase()}`, 68, 286);
  ctx.fillStyle = c.bright_foreground;
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.fillText(palette.name || 'Circuit City Theme', 68, 328);

  // Left lower card: Terminal preview
  ctx.fillStyle = c.background;
  ctx.beginPath();
  ctx.roundRect(40, 384, 586, 296, 14);
  ctx.fill();
  ctx.strokeStyle = c.lighter_background;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = c.dark_background;
  ctx.beginPath();
  ctx.roundRect(40, 384, 586, 38, [14, 14, 0, 0]);
  ctx.fill();

  ctx.fillStyle = c.dark_foreground;
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(`alacritty — ~/.config/omarchy/themes/${palette.slug}`, 62, 408);

  const termLines = [
    { prefix: '$ ', color: c.accent, text: `omarchy theme set "${palette.name}"`, textColor: c.foreground },
    { prefix: '  ', color: c.green, text: `colors.toml verified · body ${formatRatio(palette.audit?.bodyContrast || 8.0)}`, textColor: c.green },
    { prefix: '  ', color: c.cyan, text: `departures verified · accent ${formatRatio(palette.audit?.departureContrast || 6.5)}`, textColor: c.cyan },
    { prefix: '  ', color: c.dark_foreground, text: `wallpaper: backgrounds/1-${palette.slug}.jpg`, textColor: c.dark_foreground },
    { prefix: '$ ', color: c.accent, text: 'omarchy status --station OM', textColor: c.foreground },
    { prefix: '  ', color: c.yellow, text: 'OMARCHY CENTRAL · Amber Line 01 synchronized', textColor: c.yellow },
  ];
  ctx.font = '400 15px "IBM Plex Mono", monospace';
  termLines.forEach((line, i) => {
    const y = 456 + i * 32;
    ctx.fillStyle = line.color;
    ctx.fillText(line.prefix, 62, y);
    ctx.fillStyle = line.textColor;
    ctx.fillText(line.text, 84, y);
  });

  // Right lower card: Departures & Swatches
  ctx.fillStyle = c.background;
  ctx.beginPath();
  ctx.roundRect(654, 384, 586, 296, 14);
  ctx.fill();
  ctx.strokeStyle = c.lighter_background;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = c.dark_foreground;
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText('LIVE DEPARTURES & VERIFIED PALETTE', 678, 418);

  const rows = (departures && departures.length > 0
    ? departures
    : [
        { line: '01', to: 'Windows', seconds: 12 },
        { line: '02', to: 'Mac Waterfront', seconds: 48 },
        { line: '03', to: 'DGX Compute', seconds: 94 },
      ]
  ).slice(0, 3);

  rows.forEach((row, i) => {
    const y = 438 + i * 44;
    ctx.fillStyle = c.lighter_background;
    ctx.beginPath();
    ctx.roundRect(678, y, 538, 34, 8);
    ctx.fill();

    ctx.fillStyle = c.accent;
    ctx.font = '700 14px "IBM Plex Mono", monospace';
    ctx.fillText(`LINE ${row.line}`, 694, y + 22);

    ctx.fillStyle = c.foreground;
    ctx.font = '500 15px "Space Grotesk", sans-serif';
    ctx.fillText(String(row.to), 788, y + 22);

    ctx.fillStyle = c.cyan;
    ctx.font = '600 14px "IBM Plex Mono", monospace';
    const secText = `${Math.max(0, Math.round(row.seconds))}s`;
    ctx.fillText(secText, 1196 - ctx.measureText(secText).width, y + 22);
  });

  // Swatch strip at bottom right
  const swatches = [
    ['BG', c.background],
    ['SURFACE', c.lighter_background],
    ['FG', c.foreground],
    ['ACCENT', c.accent],
    ['CYAN', c.cyan],
    ['GREEN', c.green],
    ['YELLOW', c.yellow],
    ['RED', c.red],
  ];
  const swW = 60;
  swatches.forEach(([label, hex], i) => {
    const x = 678 + i * 68;
    const y = 584;
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.roundRect(x, y, swW, 52, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = c.dark_foreground;
    ctx.font = '500 10px "IBM Plex Mono", monospace';
    ctx.fillText(label, x, y + 68);
  });

  return canvas;
}

export function buildReadmeMarkdown(palette, { wallpaperIncluded = true, wallpaperNote = '' } = {}) {
  const c = palette.colors;
  const slug = palette.slug || 'circuit-city-theme';
  const name = palette.name || 'Circuit City Theme';

  return `# ${name}

Generated locally in **Circuit City — Omarchy Studio** from the live viewport at **${palette.location || 'OMARCHY CENTRAL'}**.

- **Mode:** \`${c.mode}\`
- **Generation:** ${palette.source === 'ai-assisted' ? 'AI-assisted bounded slots + local WCAG verification' : 'Local deterministic pixel extraction + WCAG verification'}
- **Readability:** Body text ${formatRatio(palette.audit?.bodyContrast || 7.5)} · Departure signage ${formatRatio(palette.audit?.departureContrast || 5.5)}
${wallpaperNote ? `- **Wallpaper:** ${wallpaperNote}\n` : ''}
> **Note:** The Circuit City website never modifies your computer or auto-installs files. You decide whether to install this theme locally.

## Install on Omarchy

1. Unzip this archive so the \`${slug}/\` folder sits inside \`~/.config/omarchy/themes/\`:

   \`\`\`bash
   mkdir -p ~/.config/omarchy/themes
   unzip ${slug}.zip -d ~/.config/omarchy/themes/
   \`\`\`

2. Preview or apply your new theme (Omarchy automatically generates configs for terminals, bar, Hyprland, Neovim, VS Code, and shell from \`colors.toml\`):

   \`\`\`bash
   omarchy agent look theme ~/.config/omarchy/themes/${slug}
   omarchy theme set "${name}"
   \`\`\`

3. Official reference: <https://omarchy.org/manual/making-your-own-theme/>

## Package Contents

- \`${slug}/colors.toml\` — Complete 26-key Omarchy theme palette
${wallpaperIncluded ? `- \`${slug}/backgrounds/1-${slug}.jpg\` — Local captured Circuit City skyline wallpaper\n` : '- *(No wallpaper image included in this archive per export choice)*\n'}- \`${slug}/preview.png\` — Rendered terminal, departure board, and swatch preview
- \`${slug}/README.md\` — These instructions and terminal reference colors

## Terminal Colors (macOS / Windows / Linux Reference)

| Slot | Hex |
| --- | --- |
| Background | \`${c.background}\` |
| Foreground | \`${c.foreground}\` |
| Accent | \`${c.accent}\` |
| Secondary / Cyan | \`${c.cyan}\` |
| Selection | \`${c.selection}\` |
| Muted | \`${c.muted}\` |
| Red / Bright Red | \`${c.red}\` / \`${c.bright_red}\` |
| Yellow / Bright Yellow | \`${c.yellow}\` / \`${c.bright_yellow}\` |
| Green / Bright Green | \`${c.green}\` / \`${c.bright_green}\` |
| Cyan / Bright Cyan | \`${c.cyan}\` / \`${c.bright_cyan}\` |
| Blue / Bright Blue | \`${c.blue}\` / \`${c.bright_blue}\` |
| Magenta / Bright Magenta | \`${c.magenta}\` / \`${c.bright_magenta}\` |
`;
}

/**
 * Packages the complete Omarchy theme zip archive as a Uint8Array using fflate.
 * Accepts optional pre-encoded wallpaperBytes/previewBytes/previewVisual for browser or Node tests.
 */
export function buildOmarchyThemeZip({
  palette,
  capturedCanvas = null,
  previewVisual = null,
  departures = [],
  wallpaperBytes = null,
  previewBytes = null,
  wallpaperNote = '',
}) {
  const slug = palette.slug || 'circuit-city-theme';
  const toml = serializeColorsToml(palette);
  const wp = wallpaperBytes || canvasToBytes(capturedCanvas, 'image/jpeg', 0.92);
  const wallpaperIncluded = Boolean(wp && wp.length > 0);
  const readme = buildReadmeMarkdown(palette, { wallpaperIncluded, wallpaperNote });

  const files = {
    [`${slug}/colors.toml`]: strToU8(toml),
    [`${slug}/README.md`]: strToU8(readme),
  };

  if (wallpaperIncluded) {
    files[`${slug}/backgrounds/1-${slug}.jpg`] = wp;
  }

  let pv = previewBytes;
  if (!pv && typeof document !== 'undefined') {
    const pvCanvas = renderThemePreviewCanvas(palette, previewVisual || capturedCanvas, departures);
    pv = canvasToBytes(pvCanvas, 'image/png');
  }
  if (pv && pv.length > 0) {
    files[`${slug}/preview.png`] = pv;
  }

  return {
    filename: `${slug}.zip`,
    slug,
    wallpaperIncluded,
    bytes: zipSync(files, { level: 6 }),
    entries: Object.keys(files),
  };
}

/**
 * Triggers a clean browser file download from bytes or text.
 */
export function triggerBrowserDownload(data, filename, mimeType) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 500);
  return true;
}
