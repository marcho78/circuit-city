import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';

import { buildClinicBugReportMarkdown, CLINIC_INCIDENTS, evaluateClinicHypothesis } from '../src/studio/clinic-data.js';
import { requestAiPalette } from '../src/studio/client.js';
import { contrastRatio, ensureContrast, isValidHex } from '../src/studio/contrast.js';
import { buildOmarchyThemeZip } from '../src/studio/export.js';
import {
  extractSwatchesFromPixels,
  generateThemeFromSamples,
  isValidContractPalette,
  OMARCHY_REQUIRED_KEYS,
  serializeColorsToml,
  toContractPalette,
} from '../src/studio/palette.js';
import { buildStandaloneWidgetHtml } from '../src/studio/workshop-builder.js';
import { createWallpaperStore, makeWallpaperKey } from '../src/studio/wallpaper-store.js';

function makeSyntheticPixels(width, height, regions) {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const pick = regions(x, y, width, height);
      buf[idx] = pick[0];
      buf[idx + 1] = pick[1];
      buf[idx + 2] = pick[2];
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

test('WCAG contrast math and hue-preserving solver enforce readability targets', () => {
  assert.ok(Math.abs(contrastRatio('#ffffff', '#000000') - 21) < 0.01);
  assert.ok(Math.abs(contrastRatio('#123456', '#123456') - 1) < 0.001);

  // Dark amber text over deep teal panel starts poorly readable and gets lifted above 7.0:1
  const fixed = ensureContrast('#6e4c1e', '#0c1820', 7.0);
  assert.equal(fixed.adjusted, true);
  assert.ok(fixed.rawRatio < 4.0);
  assert.ok(fixed.fixedRatio >= 7.0);
  assert.ok(isValidHex(fixed.fixedHex));
});

test('Pixel extraction derives genuinely different palettes from different scenes', () => {
  const amberTealScene = makeSyntheticPixels(64, 40, (x, y, w, h) => {
    if (y > h * 0.72 && x % 4 === 0) return [255, 182, 76]; // honey amber traces
    if (x > w * 0.7 && y < h * 0.45) return [80, 232, 200]; // cyan-jade signage
    return [12, 34, 42]; // deep teal solder mask
  });

  const crimsonCobaltScene = makeSyntheticPixels(64, 40, (x, y, w, h) => {
    if (y > h * 0.65 && x % 3 === 0) return [220, 62, 108]; // magenta/crimson glow
    if (x < w * 0.35 && y < h * 0.5) return [92, 148, 255]; // cobalt spire
    return [18, 16, 36]; // indigo substrate
  });

  const samplesA = extractSwatchesFromPixels(amberTealScene, 64, 40);
  const samplesB = extractSwatchesFromPixels(crimsonCobaltScene, 64, 40);

  const themeA = generateThemeFromSamples({
    samples: samplesA,
    location: 'OMARCHY CENTRAL',
    departures: [{ line: '01', to: 'Windows', seconds: 12 }],
  });
  const themeB = generateThemeFromSamples({
    samples: samplesB,
    location: 'DGX COMPUTE',
    departures: [{ line: '03', to: 'Omarchy', seconds: 25 }],
  });

  assert.notEqual(themeA.accent, themeB.accent);
  assert.notEqual(themeA.background, themeB.background);
  assert.ok(isValidContractPalette(toContractPalette(themeA)));
  assert.ok(isValidContractPalette(toContractPalette(themeB)));
  assert.ok(contrastRatio(themeA.foreground, themeA.background) >= 7.0);
  assert.ok(contrastRatio(themeA.accent, themeA.background) >= 7.0);
  assert.ok(contrastRatio(themeB.foreground, themeB.background) >= 7.0);
});

test('Low-contrast raw dusk sample triggers explicit contrast self-correction audit', () => {
  const dimCopperSamples = {
    sampledSwatches: ['#0f1c24', '#6b4720', '#2b6a64', '#7a8086'],
    substrateHex: '#0f1c24',
    accentHex: '#6b4720',
    secondaryHex: '#2b6a64',
    highlightHex: '#7a8086',
    averageLuminance: 0.14,
  };

  const palette = generateThemeFromSamples({
    samples: dimCopperSamples,
    intent: 'Make a night theme from this view. Keep the departures easy to read.',
    departures: [{ line: '01', to: 'Windows', seconds: 12 }],
  });

  assert.equal(palette.audit.hadAdjustments, true);
  const depCheck = palette.audit.checks.find((c) => c.id === 'departures');
  assert.ok(depCheck);
  assert.equal(depCheck.adjusted, true);
  assert.ok(depCheck.fixedRatio > depCheck.rawRatio);
  assert.ok(depCheck.fixedRatio >= depCheck.target);
  assert.ok(depCheck.label.includes('Windows'));
});

test('Serialized Omarchy colors.toml contains all 26 required keys and passes contrast rules', () => {
  const samples = extractSwatchesFromPixels(
    makeSyntheticPixels(32, 24, (x) => (x % 5 === 0 ? [255, 186, 88] : [13, 30, 38])),
    32,
    24,
  );
  const palette = generateThemeFromSamples({ samples, location: 'OMARCHY CENTRAL' });
  const toml = serializeColorsToml(palette);

  for (const key of OMARCHY_REQUIRED_KEYS) {
    const match = toml.match(new RegExp(`^${key} = "([^"]+)"$`, 'm'));
    assert.ok(match, `Missing required Omarchy colors.toml key: ${key}`);
    if (key === 'mode') {
      assert.ok(['dark', 'light'].includes(match[1]));
    } else {
      assert.ok(isValidHex(match[1]), `Invalid hex value for ${key}: ${match[1]}`);
    }
  }

  // Verify Omarchy official contrast rules: body >= 7:1, ANSI colors >= 3:1
  assert.ok(contrastRatio(palette.colors.foreground, palette.colors.background) >= 7.0);
  for (const colorKey of ['accent', 'red', 'yellow', 'orange', 'green', 'cyan', 'blue', 'magenta', 'brown']) {
    const ratio = contrastRatio(palette.colors[colorKey], palette.colors.background);
    assert.ok(ratio >= 3.0, `Expected ${colorKey} contrast >= 3.0, got ${ratio.toFixed(2)}`);
  }
});

test('Omarchy theme ZIP export packages valid colors.toml, wallpaper, preview, and README', () => {
  const samples = extractSwatchesFromPixels(null, 0, 0);
  const palette = generateThemeFromSamples({ samples, location: 'OMARCHY CENTRAL' });
  const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5, 6, 7, 8]);

  const archive = buildOmarchyThemeZip({
    palette,
    wallpaperBytes: fakeJpg,
    previewBytes: fakePng,
  });

  assert.ok(archive.filename.endsWith('.zip'));
  assert.ok(archive.bytes instanceof Uint8Array);
  assert.ok(archive.bytes.length > 100);

  const unzipped = unzipSync(archive.bytes);
  const slug = palette.slug;
  assert.ok(unzipped[`${slug}/colors.toml`]);
  assert.ok(unzipped[`${slug}/backgrounds/1-${slug}.jpg`]);
  assert.ok(unzipped[`${slug}/preview.png`]);
  assert.ok(unzipped[`${slug}/README.md`]);

  const tomlText = strFromU8(unzipped[`${slug}/colors.toml`]);
  assert.ok(tomlText.includes(`accent = "${palette.colors.accent}"`));
  assert.deepEqual(Array.from(unzipped[`${slug}/backgrounds/1-${slug}.jpg`]), Array.from(fakeJpg));
  assert.deepEqual(Array.from(unzipped[`${slug}/preview.png`]), Array.from(fakePng));
  const readmeText = strFromU8(unzipped[`${slug}/README.md`]);
  assert.ok(readmeText.includes('~/.config/omarchy/themes/'));
  assert.ok(readmeText.includes('never modifies your computer'));
});

test('Crash Clinic incidents each have one verifiable root cause and valid report generator', () => {
  assert.equal(CLINIC_INCIDENTS.length, 3);
  for (const incident of CLINIC_INCIDENTS) {
    const correctList = incident.hypotheses.filter((h) => h.correct);
    assert.equal(correctList.length, 1, `Incident ${incident.id} should have 1 correct hypothesis`);

    const right = evaluateClinicHypothesis(incident.id, correctList[0].id);
    assert.equal(right.correct, true);
    assert.ok(right.feedback.length > 10);

    const wrongChoice = incident.hypotheses.find((h) => !h.correct);
    const wrong = evaluateClinicHypothesis(incident.id, wrongChoice.id);
    assert.equal(wrong.correct, false);
    assert.ok(wrong.feedback.includes('Ruled out'));

    const md = buildClinicBugReportMarkdown(incident);
    assert.ok(md.includes(incident.service));
    assert.ok(md.includes(incident.patchFile));
    assert.ok(md.includes('Simulated Crash Clinic report'));
  }
});

test('Plugin Workshop builds self-contained HTML and safely escapes untrusted input', () => {
  const xssTitle = 'OMARCHY <script>alert("xss")</script>';
  const html = buildStandaloneWidgetHtml(
    {
      title: xssTitle,
      subtitle: 'LINE 01 "LIVE"',
      layout: 'bar-pill',
      showDepartures: true,
      showTelemetry: true,
      showClock: true,
      syncStudioTheme: true,
      maxRows: 3,
      radius: 12,
    },
    [{ line: '01', to: '<img src=x onerror=alert(1)>', seconds: 9 }],
    { accent: '#ffba58', secondary: '#63ffdc', background: '#0b151e', foreground: '#efece4' },
  );

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(!html.includes('<script>alert("xss")</script>'));
  assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('#ffba58'));
  assert.ok(html.includes('SIM TELEMETRY'));
});

test('Client AI helper enforces opt-in and never sends images or pixel fields', async () => {
  let called = false;
  const mockFetch = async () => {
    called = true;
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const blocked = await requestAiPalette(
    { intent: 'Night', sampledSwatches: ['#ffba58'], optIn: false },
    mockFetch,
  );
  assert.equal(called, false);
  assert.equal(blocked.fallback, true);

  let sentBody = null;
  const capturingFetch = async (_url, init) => {
    sentBody = JSON.parse(init.body);
    return {
      ok: true,
      json: async () => ({
        ok: true,
        model: 'mock-model',
        palette: {
          name: 'Copper Dusk',
          mode: 'dark',
          background: '#0b141c',
          foreground: '#efece4',
          accent: '#ffba58',
          secondary: '#63ffdc',
        },
      }),
    };
  };

  const res = await requestAiPalette(
    {
      intent: 'Copper night',
      location: 'OMARCHY CENTRAL',
      sampledSwatches: ['#0c1c22', '#ffba58', 'not-a-hex'],
      departures: [{ line: '01', to: 'Windows', seconds: 12 }],
      optIn: true,
    },
    capturingFetch,
  );
  assert.equal(res.ok, true);
  assert.deepEqual(sentBody.sampledSwatches, ['#0c1c22', '#ffba58']);
  assert.equal('image' in sentBody, false);
  assert.equal('pixels' in sentBody, false);
});

test('Approved wallpaper store keys by createdAt+slug and enforces bounded eviction', async () => {
  let clock = 1000;
  const store = createWallpaperStore({
    idbFactory: null,
    maxEntries: 3,
    now: () => {
      clock += 100;
      return clock;
    },
  });

  const p1 = { createdAt: '2026-12-27T16:00:01.000Z', slug: 'omarchy-amber' };
  const p2 = { createdAt: '2026-12-27T16:00:02.000Z', slug: 'omarchy-jade' };
  const p3 = { createdAt: '2026-12-27T16:00:03.000Z', slug: 'omarchy-slate' };
  const p4 = { createdAt: '2026-12-27T16:00:04.000Z', slug: 'omarchy-copper' };

  assert.equal(makeWallpaperKey(p1), '2026-12-27T16:00:01.000Z::omarchy-amber');

  await store.saveApproved(p1, new Uint8Array([0xff, 0xd8, 1]));
  await store.saveApproved(p2, new Uint8Array([0xff, 0xd8, 2]));
  await store.saveApproved(p3, new Uint8Array([0xff, 0xd8, 3]));
  assert.equal(store.getMemoryCount(), 3);

  // Saving 4th approved wallpaper evicts oldest (p1) while keeping p2, p3, p4
  await store.saveApproved(p4, new Uint8Array([0xff, 0xd8, 4]));
  assert.equal(store.getMemoryCount(), 3);
  assert.equal(await store.loadApproved(p1), null);
  assert.deepEqual(Array.from(await store.loadApproved(p2)), [0xff, 0xd8, 2]);
  assert.deepEqual(Array.from(await store.loadApproved(p4)), [0xff, 0xd8, 4]);

  await store.clearAll();
  assert.equal(store.getMemoryCount(), 0);
  assert.equal(await store.loadApproved(p4), null);
});
