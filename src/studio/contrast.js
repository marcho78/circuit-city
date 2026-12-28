/**
 * Perceptual color conversion, WCAG 2.1 contrast math, and hue-preserving
 * luminance correction for Omarchy Studio palettes.
 */

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;

export function isValidHex(value) {
  return typeof value === 'string' && HEX_RE.test(value.trim());
}

export function normalizeHex(value, fallback = '#000000') {
  if (!isValidHex(value)) return fallback;
  const clean = value.trim().replace(/^#/, '').toLowerCase();
  return `#${clean}`;
}

export function hexToRgb(hex) {
  const clean = normalizeHex(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }) {
  const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl({ r, g, b }) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h: (h + 360) % 360, s, l };
}

export function hslToRgb({ h, s, l }) {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(1, s));
  const ln = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hn < 60) [r1, g1, b1] = [c, x, 0];
  else if (hn < 120) [r1, g1, b1] = [x, c, 0];
  else if (hn < 180) [r1, g1, b1] = [0, c, x];
  else if (hn < 240) [r1, g1, b1] = [0, x, c];
  else if (hn < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function hslToHex(hsl) {
  return rgbToHex(hslToRgb(hsl));
}

export function hexToHsl(hex) {
  return rgbToHsl(hexToRgb(hex));
}

export function mixHex(hexA, hexB, weightB = 0.5) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, weightB));
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const linearize = (channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function formatRatio(ratio) {
  return `${ratio.toFixed(1)}:1`;
}

/**
 * Adjusts foreground/accent lightness (preserving hue and high saturation) until
 * contrast against bgHex reaches targetRatio.
 */
export function ensureContrast(fgHex, bgHex, targetRatio = 7.0, { preferLighter } = {}) {
  const rawHex = normalizeHex(fgHex);
  const bg = normalizeHex(bgHex);
  const rawRatio = contrastRatio(rawHex, bg);
  if (rawRatio >= targetRatio) {
    return {
      rawHex,
      fixedHex: rawHex,
      rawRatio,
      fixedRatio: rawRatio,
      target: targetRatio,
      adjusted: false,
    };
  }

  const bgLum = relativeLuminance(bg);
  const goLighter = preferLighter !== undefined ? preferLighter : bgLum < 0.35;
  const hsl = hexToHsl(rawHex);

  let lo = goLighter ? hsl.l : 0.02;
  let hi = goLighter ? 0.98 : hsl.l;
  let bestHex = rawHex;
  let bestRatio = rawRatio;

  // Binary search along luminance preserving hue; nudge saturation gently only near extremes.
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    const satScale = goLighter && mid > 0.82 ? Math.max(0.28, hsl.s * (1 - (mid - 0.82) * 1.4)) : hsl.s;
    const candidate = hslToHex({ h: hsl.h, s: satScale, l: mid });
    const ratio = contrastRatio(candidate, bg);
    if (ratio >= targetRatio) {
      bestHex = candidate;
      bestRatio = ratio;
      if (goLighter) hi = mid;
      else lo = mid;
    } else if (goLighter) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  // Fallback to pure light/dark tint if hue saturation caps maximum achievable contrast
  if (bestRatio < targetRatio) {
    const fallbackEnd = goLighter ? '#f6f5f0' : '#080b0f';
    for (let step = 1; step <= 20; step += 1) {
      const candidate = mixHex(bestHex, fallbackEnd, step / 20);
      const ratio = contrastRatio(candidate, bg);
      if (ratio >= targetRatio || ratio > bestRatio) {
        bestHex = candidate;
        bestRatio = ratio;
        if (ratio >= targetRatio) break;
      }
    }
  }

  return {
    rawHex,
    fixedHex: bestHex,
    rawRatio,
    fixedRatio: bestRatio,
    target: targetRatio,
    adjusted: bestHex !== rawHex,
  };
}

export function hueDistance(h1, h2) {
  const diff = Math.abs((((h1 - h2) % 360) + 360) % 360);
  return Math.min(diff, 360 - diff);
}
