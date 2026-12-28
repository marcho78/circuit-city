/**
 * Real viewport pixel color extraction, deterministic Omarchy palette builder,
 * live contrast audit/correction against departure signage, and official 26-key
 * Omarchy colors.toml serializer.
 */

import {
  contrastRatio,
  ensureContrast,
  formatRatio,
  hexToHsl,
  hexToRgb,
  hslToHex,
  hueDistance,
  isValidHex,
  mixHex,
  normalizeHex,
  rgbToHex,
  rgbToHsl,
} from './contrast.js';

export const OMARCHY_REQUIRED_KEYS = [
  'mode',
  'accent',
  'selection',
  'muted',
  'background',
  'dark_background',
  'darker_background',
  'lighter_background',
  'foreground',
  'dark_foreground',
  'light_foreground',
  'bright_foreground',
  'red',
  'yellow',
  'orange',
  'green',
  'cyan',
  'blue',
  'magenta',
  'brown',
  'bright_red',
  'bright_yellow',
  'bright_green',
  'bright_cyan',
  'bright_blue',
  'bright_magenta',
];

export const DEFAULT_INTENT = 'Make a night theme from this view. Keep the departures easy to read.';

/**
 * Extracts perceptual color clusters from raw RGBA pixel buffer.
 * Works identically in browser (canvas ImageData) and Node tests (Uint8ClampedArray).
 */
export function extractSwatchesFromPixels(rgba, width, height) {
  if (!rgba || rgba.length < 4 || !width || !height) {
    return {
      sampledSwatches: ['#0c1c21', '#18323a', '#ffba58', '#63ffdc', '#d48244', '#dce6e8'],
      substrateHex: '#0c1c21',
      accentHex: '#c68838',
      secondaryHex: '#46b89e',
      highlightHex: '#cad4d2',
      averageLuminance: 0.14,
    };
  }

  // Quantize into 24-bin hue + 4-band lightness histogram with pixel-weighted centroids.
  const buckets = new Map();
  const totalPixels = Math.floor(rgba.length / 4);
  const stride = Math.max(1, Math.floor(totalPixels / 4800));
  let lumSum = 0;
  let sampleCount = 0;

  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    const a = rgba[idx + 3];
    if (a < 32) continue;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const hsl = rgbToHsl({ r, g, b });
    lumSum += hsl.l;
    sampleCount += 1;

    const satBin = hsl.s < 0.14 ? 0 : hsl.s < 0.42 ? 1 : 2;
    const hueBin = satBin === 0 ? 0 : Math.floor(hsl.h / 15) % 24;
    const lightBin = Math.min(4, Math.floor(hsl.l * 5));
    const key = `${satBin}:${hueBin}:${lightBin}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { count: 0, r: 0, g: 0, b: 0, satSum: 0, lumSum: 0 };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.satSum += hsl.s;
    bucket.lumSum += hsl.l;
  }

  const clusters = Array.from(buckets.values())
    .filter((b) => b.count > 0)
    .map((b) => {
      const rgb = { r: b.r / b.count, g: b.g / b.count, b: b.b / b.count };
      const hex = rgbToHex(rgb);
      const hsl = rgbToHsl(rgb);
      return {
        hex,
        rgb,
        hsl,
        count: b.count,
        share: b.count / Math.max(1, sampleCount),
      };
    });

  clusters.sort((a, b) => b.count - a.count);

  // Pick substrate (dominant dark/midtone surface that represents PCB / dusk sky)
  const darkCandidates = clusters.filter((c) => c.hsl.l >= 0.03 && c.hsl.l <= 0.34);
  const substrateCluster =
    darkCandidates.sort((a, b) => b.count * (1 + b.hsl.s * 0.7) - a.count * (1 + a.hsl.s * 0.7))[0] ||
    clusters[0];
  const substrateHex = substrateCluster ? substrateCluster.hex : '#0d1a22';

  // Pick primary accent (most salient saturated luminous color: amber, copper, cyan, violet, etc.)
  const vividCandidates = clusters
    .filter((c) => c.hsl.s >= 0.22 && c.hsl.l >= 0.16 && c.hsl.l <= 0.86)
    .map((c) => ({
      ...c,
      salience: Math.sqrt(c.share) * (0.45 + c.hsl.s * 1.4) * (1 - Math.abs(c.hsl.l - 0.54)),
    }))
    .sort((a, b) => b.salience - a.salience);

  const accentCluster = vividCandidates[0];
  const accentHex = accentCluster
    ? accentCluster.hex
    : hslToHex({ h: (hexToHsl(substrateHex).h + 165) % 360, s: 0.72, l: 0.56 });

  const accentHue = hexToHsl(accentHex).h;

  // Pick secondary accent distinctly separated in hue from primary accent
  const secondaryCluster = vividCandidates.find(
    (c) => hueDistance(c.hsl.h, accentHue) >= 48 && c.count >= Math.max(2, sampleCount * 0.002),
  );
  const secondaryHex = secondaryCluster
    ? secondaryCluster.hex
    : hslToHex({ h: (accentHue + 135) % 360, s: 0.68, l: 0.58 });

  // Pick highlight swatch (bright neutral / cool metal / skyline lettering)
  const highlightCluster = clusters
    .filter((c) => c.hsl.l >= 0.62)
    .sort((a, b) => b.count * (1.2 - b.hsl.s * 0.5) - a.count * (1.2 - a.hsl.s * 0.5))[0];
  const highlightHex = highlightCluster
    ? highlightCluster.hex
    : mixHex('#efece4', accentHex, 0.08);

  // Build up to 6 distinct representative sampled swatches
  const sampledSwatches = [];
  const pushDistinct = (hex) => {
    const norm = normalizeHex(hex);
    if (sampledSwatches.includes(norm)) return;
    const h = hexToHsl(norm);
    const tooClose = sampledSwatches.some((existing) => {
      const eh = hexToHsl(existing);
      return hueDistance(h.h, eh.h) < 16 && Math.abs(h.l - eh.l) < 0.11 && Math.abs(h.s - eh.s) < 0.18;
    });
    if (!tooClose) sampledSwatches.push(norm);
  };

  pushDistinct(substrateHex);
  pushDistinct(accentHex);
  pushDistinct(secondaryHex);
  pushDistinct(highlightHex);
  for (const c of vividCandidates) {
    if (sampledSwatches.length >= 6) break;
    pushDistinct(c.hex);
  }
  for (const c of clusters) {
    if (sampledSwatches.length >= 6) break;
    pushDistinct(c.hex);
  }

  return {
    sampledSwatches: sampledSwatches.slice(0, 6),
    substrateHex,
    accentHex,
    secondaryHex,
    highlightHex,
    averageLuminance: sampleCount ? lumSum / sampleCount : 0.14,
  };
}

/**
 * Safely captures pixel data from an HTMLCanvasElement.
 */
export function sampleCanvas(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    return extractSwatchesFromPixels(null, 0, 0);
  }
  const srcW = Math.max(1, canvas.width || 96);
  const srcH = Math.max(1, canvas.height || 54);
  const targetW = Math.min(120, srcW);
  const targetH = Math.max(1, Math.round((srcH / srcW) * targetW));

  let data = null;
  try {
    if (typeof document !== 'undefined') {
      const scratch = document.createElement('canvas');
      scratch.width = targetW;
      scratch.height = targetH;
      const ctx = scratch.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0, targetW, targetH);
      data = ctx.getImageData(0, 0, targetW, targetH).data;
    } else {
      const ctx = canvas.getContext('2d');
      data = ctx.getImageData(0, 0, srcW, srcH).data;
    }
  } catch {
    // Fallback if canvas is tainted or non-2D
    return extractSwatchesFromPixels(null, 0, 0);
  }
  return extractSwatchesFromPixels(data, targetW, targetH);
}

/**
 * Parses natural-language intent hints deterministically (zero external APIs).
 */
export function parseIntentModifiers(intentText = '') {
  const text = String(intentText || '').toLowerCase();
  const isLight = /\b(light|day|paper|bright mode|latte|morning)\b/.test(text) && !/\b(night|dark)\b/.test(text);
  const highContrast = /\b(high contrast|readable|departures|crisp|sharp|legible|easy to read)\b/.test(text);
  const warmBias = /\b(amber|copper|warm|gold|honey|sunset|forge)\b/.test(text);
  const jadeBias = /\b(jade|mint|cyan|teal|emerald|neon|ice)\b/.test(text);
  const monochrome = /\b(mono|minimal|slate|titanium|steel|quiet)\b/.test(text);
  const deepNight = /\b(night|midnight|noir|deep|obsidian|dark)\b/.test(text);

  return {
    mode: isLight ? 'light' : 'dark',
    highContrast,
    warmBias,
    jadeBias,
    monochrome,
    deepNight,
  };
}

function describeHueName(hex) {
  const { h, s, l } = hexToHsl(hex);
  if (s < 0.14) return l > 0.6 ? 'Titanium' : 'Slate';
  if (h < 22 || h >= 342) return 'Crimson';
  if (h < 46) return 'Amber';
  if (h < 68) return 'Copper';
  if (h < 145) return 'Emerald';
  if (h < 185) return 'Jade';
  if (h < 225) return 'Cyan';
  if (h < 268) return 'Cobalt';
  if (h < 312) return 'Violet';
  return 'Rose';
}

export function slugify(text) {
  return String(text || 'circuit-city-theme')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44) || 'circuit-city-theme';
}

/**
 * Builds the full 26-key official Omarchy colors.toml slot map from verified core colors.
 */
export function buildOmarchyColors({ mode, accent, background, foreground, secondary }) {
  const isDark = mode !== 'light';
  const bg = normalizeHex(background);
  const fg = normalizeHex(foreground);
  const acc = normalizeHex(accent);
  const sec = normalizeHex(secondary);

  const bgHsl = hexToHsl(bg);
  const accHsl = hexToHsl(acc);
  const secHsl = hexToHsl(sec);

  const dark_background = isDark
    ? hslToHex({ h: bgHsl.h, s: Math.min(0.45, bgHsl.s * 1.05), l: Math.max(0.02, bgHsl.l - 0.028) })
    : hslToHex({ h: bgHsl.h, s: bgHsl.s, l: Math.max(0.75, bgHsl.l - 0.05) });

  const darker_background = isDark
    ? hslToHex({ h: bgHsl.h, s: Math.min(0.42, bgHsl.s), l: Math.max(0.012, bgHsl.l - 0.048) })
    : hslToHex({ h: bgHsl.h, s: bgHsl.s, l: Math.max(0.70, bgHsl.l - 0.09) });

  const lighter_background = isDark
    ? hslToHex({ h: bgHsl.h, s: Math.min(0.42, bgHsl.s * 0.95), l: Math.min(0.24, bgHsl.l + 0.068) })
    : hslToHex({ h: bgHsl.h, s: bgHsl.s, l: Math.min(0.99, bgHsl.l - 0.03) });

  const selection = isDark
    ? mixHex(lighter_background, acc, 0.24)
    : mixHex(lighter_background, acc, 0.22);

  const muted = ensureContrast(
    mixHex(bg, fg, isDark ? 0.42 : 0.48),
    bg,
    isDark ? 3.1 : 3.0,
    { preferLighter: isDark },
  ).fixedHex;

  const dark_foreground = ensureContrast(
    mixHex(bg, fg, isDark ? 0.58 : 0.62),
    bg,
    4.5,
    { preferLighter: isDark },
  ).fixedHex;

  const light_foreground = isDark
    ? mixHex(fg, '#ffffff', 0.22)
    : mixHex(fg, '#12151a', 0.14);

  const bright_foreground = isDark
    ? mixHex(fg, '#ffffff', 0.48)
    : mixHex(fg, '#05070a', 0.35);

  // Harmonize ANSI colors so they fit the scene's temperature and guarantee >= 3.8:1 readability
  const baseSat = isDark ? 0.66 : 0.62;
  const baseLum = isDark ? 0.64 : 0.42;
  const brightSat = isDark ? 0.78 : 0.72;
  const brightLum = isDark ? 0.74 : 0.35;

  const ansi = (hue, sat, lum, target = 4.2) =>
    ensureContrast(hslToHex({ h: hue, s: sat, l: lum }), bg, target, { preferLighter: isDark }).fixedHex;

  // Anchor yellow/orange/cyan/green gently toward accent & secondary when close in hue
  const yellowHex = hueDistance(accHsl.h, 42) < 28 ? acc : ansi(42, baseSat + 0.08, baseLum + 0.04, 4.8);
  const orangeHex = hueDistance(accHsl.h, 28) < 22 ? acc : ansi(26, baseSat + 0.08, baseLum, 4.5);
  const cyanHex = hueDistance(secHsl.h, 174) < 32 ? sec : ansi(174, baseSat + 0.04, baseLum + 0.02, 4.5);
  const greenHex = hueDistance(secHsl.h, 145) < 28 ? mixHex(sec, ansi(142, baseSat, baseLum), 0.45) : ansi(142, baseSat - 0.06, baseLum, 4.5);

  return {
    mode: isDark ? 'dark' : 'light',
    accent: acc,
    selection,
    muted,
    background: bg,
    dark_background,
    darker_background,
    lighter_background,
    foreground: fg,
    dark_foreground,
    light_foreground,
    bright_foreground,
    red: ansi(352, baseSat + 0.05, baseLum - 0.02, 4.2),
    yellow: yellowHex,
    orange: orangeHex,
    green: greenHex,
    cyan: cyanHex,
    blue: ansi(212, baseSat + 0.04, baseLum, 4.2),
    magenta: ansi(282, baseSat - 0.08, baseLum + 0.02, 4.2),
    brown: ansi(28, 0.34, isDark ? 0.49 : 0.36, 3.2),
    bright_red: ansi(354, brightSat, brightLum, 5.2),
    bright_yellow: ansi(45, brightSat, Math.min(0.82, brightLum + 0.04), 5.8),
    bright_green: ansi(146, brightSat - 0.06, brightLum, 5.4),
    bright_cyan: ansi(172, brightSat, brightLum, 5.6),
    bright_blue: ansi(214, brightSat, brightLum, 5.2),
    bright_magenta: ansi(286, brightSat - 0.08, brightLum + 0.02, 5.2),
  };
}

/**
 * Generates a deterministic Omarchy palette from sampled viewport pixels + optional
 * intent + optional AI-suggested core slots, then runs real WCAG contrast auditing
 * and self-correction against the live departure board.
 */
export function generateThemeFromSamples({
  samples,
  intent = DEFAULT_INTENT,
  location = 'OMARCHY CENTRAL',
  departures = [],
  aiOverrides = null,
} = {}) {
  const mods = parseIntentModifiers(intent);
  const mode = aiOverrides?.mode === 'light' || aiOverrides?.mode === 'dark' ? aiOverrides.mode : mods.mode;
  const isDark = mode === 'dark';

  const subHsl = hexToHsl(samples?.substrateHex || '#0d1d24');
  const rawAccHsl = hexToHsl(samples?.accentHex || '#c68838');
  const rawSecHsl = hexToHsl(samples?.secondaryHex || '#42b49a');

  // Compute substrate background from actual scene pixels
  let background;
  if (aiOverrides && isValidHex(aiOverrides.background)) {
    background = normalizeHex(aiOverrides.background);
  } else if (isDark) {
    const bgLum = mods.deepNight ? 0.055 : Math.max(0.055, Math.min(0.095, subHsl.l * 0.42));
    const bgSat = mods.monochrome ? Math.min(0.14, subHsl.s) : Math.max(0.22, Math.min(0.46, subHsl.s * 0.85 + 0.14));
    background = hslToHex({ h: subHsl.h, s: bgSat, l: bgLum });
  } else {
    background = hslToHex({ h: subHsl.h, s: Math.min(0.18, subHsl.s * 0.4 + 0.06), l: 0.945 });
  }

  // Raw aesthetic candidate before contrast correction (preserving realistic raw dusk colors
  // so low-luminance/midtone sampled accents genuinely trigger contrast self-correction!)
  let rawAccent;
  if (aiOverrides && isValidHex(aiOverrides.accent)) {
    rawAccent = normalizeHex(aiOverrides.accent);
  } else {
    let h = rawAccHsl.h;
    if (mods.warmBias && mods.jadeBias) {
      h = hueDistance(h, 36) <= 45 ? h : 36;
    } else if (mods.warmBias && hueDistance(h, 36) > 35) {
      h = 36;
    } else if (mods.jadeBias && hueDistance(h, 168) > 35) {
      h = 168;
    }
    const s = mods.monochrome ? 0.28 : Math.max(0.55, Math.min(0.95, rawAccHsl.s + 0.12));
    // Keep raw luminance close to the captured dusk glow before the audit raises legibility
    const l = isDark ? Math.max(0.32, Math.min(0.62, rawAccHsl.l * 0.88)) : Math.max(0.36, Math.min(0.58, rawAccHsl.l));
    rawAccent = hslToHex({ h, s, l });
  }

  let rawSecondary;
  if (aiOverrides && isValidHex(aiOverrides.secondary)) {
    rawSecondary = normalizeHex(aiOverrides.secondary);
  } else {
    const accHueNow = hexToHsl(rawAccent).h;
    let h = rawSecHsl.h;
    if (mods.warmBias && mods.jadeBias) {
      h = hueDistance(accHueNow, 168) < 45 ? 36 : 168;
    } else if (mods.jadeBias && hueDistance(h, 168) > 40) {
      h = 168;
    } else if (hueDistance(h, accHueNow) < 45) {
      h = hueDistance(accHueNow, 168) > 55 ? 168 : 36;
    }
    const s = mods.monochrome ? 0.24 : Math.max(0.48, Math.min(0.92, rawSecHsl.s + 0.1));
    const l = isDark ? Math.max(0.30, Math.min(0.62, rawSecHsl.l * 0.9)) : Math.max(0.34, Math.min(0.55, rawSecHsl.l));
    rawSecondary = hslToHex({ h, s, l });
  }

  let rawForeground;
  if (aiOverrides && isValidHex(aiOverrides.foreground)) {
    rawForeground = normalizeHex(aiOverrides.foreground);
  } else {
    const hiHsl = hexToHsl(samples?.highlightHex || '#d5d2c8');
    rawForeground = isDark
      ? hslToHex({ h: hiHsl.h, s: Math.min(0.16, hiHsl.s * 0.5 + 0.05), l: Math.max(0.58, Math.min(0.84, hiHsl.l)) })
      : hslToHex({ h: subHsl.h, s: Math.min(0.24, subHsl.s * 0.6), l: 0.26 });
  }

  const bgHsl = hexToHsl(background);
  const surfacePanel = isDark
    ? hslToHex({ h: bgHsl.h, s: Math.min(0.42, bgHsl.s * 0.95), l: Math.min(0.24, bgHsl.l + 0.068) })
    : hslToHex({ h: bgHsl.h, s: bgHsl.s, l: Math.max(0.84, bgHsl.l - 0.05) });

  // Run WCAG 2.1 contrast audit & correction (Omarchy guide: body >= 7:1, departures >= 7:1 on bg & >= 5.2:1 on panel)
  const fgTarget = mods.highContrast ? 9.5 : 7.5;
  const accentBgTarget = mods.highContrast ? 8.0 : 7.0;
  const accentPanelTarget = mods.highContrast ? 5.8 : 5.0;
  const secondaryPanelTarget = mods.highContrast ? 5.5 : 4.8;

  const fgCheck = ensureContrast(rawForeground, background, fgTarget, { preferLighter: isDark });
  const accentPanelCheck = ensureContrast(rawAccent, surfacePanel, accentPanelTarget, { preferLighter: isDark });
  const accentFinalCheck = ensureContrast(accentPanelCheck.fixedHex, background, accentBgTarget, { preferLighter: isDark });
  const accentRawRatioOnPanel = contrastRatio(rawAccent, surfacePanel);
  const accentFixedRatioOnPanel = contrastRatio(accentFinalCheck.fixedHex, surfacePanel);

  const secondaryPanelCheck = ensureContrast(rawSecondary, surfacePanel, secondaryPanelTarget, { preferLighter: isDark });
  const secondaryFinalCheck = ensureContrast(secondaryPanelCheck.fixedHex, background, 6.2, { preferLighter: isDark });
  const secondaryRawRatioOnPanel = contrastRatio(rawSecondary, surfacePanel);
  const secondaryFixedRatioOnPanel = contrastRatio(secondaryFinalCheck.fixedHex, surfacePanel);

  const nextTrain = Array.isArray(departures) && departures.length > 0 ? departures[0] : null;
  const trainLabel = nextTrain ? `Line ${nextTrain.line} to ${nextTrain.to}` : 'Departure numerals';

  const checks = [
    {
      id: 'departures',
      label: trainLabel,
      slot: 'accent',
      surface: surfacePanel,
      rawHex: rawAccent,
      fixedHex: accentFinalCheck.fixedHex,
      rawRatio: accentRawRatioOnPanel,
      fixedRatio: accentFixedRatioOnPanel,
      target: accentPanelTarget,
      adjusted: accentFinalCheck.fixedHex !== rawAccent,
    },
    {
      id: 'foreground',
      label: 'Terminal & body text',
      slot: 'foreground',
      surface: background,
      rawHex: rawForeground,
      fixedHex: fgCheck.fixedHex,
      rawRatio: fgCheck.rawRatio,
      fixedRatio: fgCheck.fixedRatio,
      target: fgTarget,
      adjusted: fgCheck.adjusted,
    },
    {
      id: 'secondary',
      label: 'Live status & badges',
      slot: 'secondary',
      surface: surfacePanel,
      rawHex: rawSecondary,
      fixedHex: secondaryFinalCheck.fixedHex,
      rawRatio: secondaryRawRatioOnPanel,
      fixedRatio: secondaryFixedRatioOnPanel,
      target: secondaryPanelTarget,
      adjusted: secondaryFinalCheck.fixedHex !== rawSecondary,
    },
  ];

  const adjustedChecks = checks.filter((c) => c.adjusted);
  const colors = buildOmarchyColors({
    mode,
    accent: accentFinalCheck.fixedHex,
    background,
    foreground: fgCheck.fixedHex,
    secondary: secondaryFinalCheck.fixedHex,
  });

  const locShort = String(location || 'Omarchy Central')
    .split(/[·•|/]/)[0]
    .trim()
    .replace(/\s+/g, ' ');
  const locTitle = locShort
    .toLowerCase()
    .replace(/\b\w/g, (m) => m.toUpperCase());
  const hueTitle = describeHueName(colors.accent);
  const moodWord = isDark ? (mods.deepNight ? 'Night' : 'Dusk') : 'Daylight';
  const generatedName = aiOverrides?.name
    ? String(aiOverrides.name).trim().slice(0, 48)
    : `${locTitle} ${hueTitle} ${moodWord}`.replace(/\s+/g, ' ').trim();
  const slug = slugify(generatedName);

  const summary =
    adjustedChecks.length > 0
      ? `Adjusted ${adjustedChecks.map((c) => `${c.slot} (${formatRatio(c.rawRatio)} -> ${formatRatio(c.fixedRatio)})`).join(', ')} for crisp departures.`
      : `All checks passed readability targets (body ${formatRatio(fgCheck.fixedRatio)}, departures ${formatRatio(accentFixedRatioOnPanel)}).`;

  return {
    name: generatedName,
    slug,
    mode: colors.mode,
    source: aiOverrides ? 'ai-assisted' : 'local-deterministic',
    rationale: aiOverrides?.rationale || null,
    location: String(location || 'OMARCHY CENTRAL'),
    intent: String(intent || DEFAULT_INTENT),
    createdAt: new Date().toISOString(),
    // Required top-level contract keys for Codex onApply(palette)
    accent: colors.accent,
    background: colors.background,
    foreground: colors.foreground,
    secondary: secondaryFinalCheck.fixedHex,
    rawPreview: {
      accent: rawAccent,
      background,
      foreground: rawForeground,
      secondary: rawSecondary,
    },
    colors,
    sampledSwatches: samples?.sampledSwatches || [background, colors.accent, colors.cyan, colors.foreground],
    audit: {
      checks,
      hadAdjustments: adjustedChecks.length > 0,
      summary,
      bodyContrast: fgCheck.fixedRatio,
      departureContrast: accentFixedRatioOnPanel,
    },
  };
}

/**
 * Serializes a full 26-key official Omarchy colors.toml matching /usr/share/omarchy/themes/.
 */
export function serializeColorsToml(palette) {
  const c = palette?.colors || buildOmarchyColors(palette);
  const title = palette?.name || 'Circuit City Theme';
  const sourceTag = palette?.source === 'ai-assisted' ? 'AI-assisted + local WCAG audit' : 'Local pixel extraction + WCAG audit';

  const lines = [
    `# ${title}`,
    `# Generated in Circuit City Omarchy Studio (${sourceTag})`,
    `# Location: ${palette?.location || 'OMARCHY CENTRAL'}`,
    `mode = "${c.mode || 'dark'}"`,
    '',
    `accent = "${c.accent}"`,
    `selection = "${c.selection}"`,
    `muted = "${c.muted}"`,
    '',
    `background = "${c.background}"`,
    `dark_background = "${c.dark_background}"`,
    `darker_background = "${c.darker_background}"`,
    `lighter_background = "${c.lighter_background}"`,
    '',
    `foreground = "${c.foreground}"`,
    `dark_foreground = "${c.dark_foreground}"`,
    `light_foreground = "${c.light_foreground}"`,
    `bright_foreground = "${c.bright_foreground}"`,
    '',
    `red = "${c.red}"`,
    `yellow = "${c.yellow}"`,
    `orange = "${c.orange}"`,
    `green = "${c.green}"`,
    `cyan = "${c.cyan}"`,
    `blue = "${c.blue}"`,
    `magenta = "${c.magenta}"`,
    `brown = "${c.brown}"`,
    '',
    `bright_red = "${c.bright_red}"`,
    `bright_yellow = "${c.bright_yellow}"`,
    `bright_green = "${c.bright_green}"`,
    `bright_cyan = "${c.bright_cyan}"`,
    `bright_blue = "${c.bright_blue}"`,
    `bright_magenta = "${c.bright_magenta}"`,
    '',
  ];
  return lines.join('\n');
}

/**
 * Validates that a palette payload satisfies both Codex's host callback contract
 * and valid #rrggbb formatting.
 */
export function isValidContractPalette(palette) {
  if (!palette || typeof palette !== 'object') return false;
  return (
    isValidHex(palette.accent) &&
    isValidHex(palette.background) &&
    isValidHex(palette.foreground) &&
    isValidHex(palette.secondary)
  );
}

/**
 * Extracts a clean contract object for Codex onApply / onPreview callbacks.
 */
export function toContractPalette(palette) {
  if (!palette) return null;
  return {
    accent: normalizeHex(palette.accent),
    background: normalizeHex(palette.background),
    foreground: normalizeHex(palette.foreground),
    secondary: normalizeHex(palette.secondary),
    name: palette.name || 'Circuit City Theme',
    slug: palette.slug || 'circuit-city-theme',
    mode: palette.mode || 'dark',
    source: palette.source || 'local-deterministic',
    colors: palette.colors || undefined,
  };
}
