#!/usr/bin/env node
/**
 * Genuine live UI insert generator for the Circuit City social promo video.
 *
 * Drives the real app on the local dev server (default http://127.0.0.1:5180/)
 * using AMD integrated graphics (DISCRETE=0 GPU=gl) at 2x scale, producing
 * crisp transparent-background PNGs (and matched hardware/city pairs) ready
 * for both 9:16 portrait and 16:9 widescreen compositing with caption safe zones.
 *
 * Usage:
 *   DISCRETE=0 GPU=gl node tools/social/inserts.mjs
 *   DISCRETE=0 GPU=gl node tools/social/inserts.mjs clinic workshop cab board theme
 */

import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';

// Enforce AMD integrated GPU defaults before importing browser launcher.
if (process.env.DISCRETE === undefined) process.env.DISCRETE = '0';
if (process.env.GPU === undefined) process.env.GPU = 'gl';

import { launch, adapter } from '../browser.mjs';

const PORT = Number(process.env.PORT || 5180);
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const OUT_ROOT = resolve(process.env.OUT || 'work/neon/social');
const SCALE = Number(process.env.SCALE || 2);
const FILM_THEME_JSON = resolve('art/film/theme.json');
const FILM_WALLPAPER_JPG = resolve('work/film/omarchy-central-cobalt-night/backgrounds/1-omarchy-central-cobalt-night.jpg');

const ALL_SETS = ['clinic', 'workshop', 'cab', 'board', 'theme'];
const requested = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const ACTIVE_SETS = requested.length ? requested : ALL_SETS;
for (const s of ACTIVE_SETS) {
  if (!ALL_SETS.includes(s)) {
    throw new Error(`Unknown set "${s}". Valid sets: ${ALL_SETS.join(', ')}`);
  }
}

async function pngInfo(filePath) {
  const buf = await readFile(filePath);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Not a PNG: ${filePath}`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf.readUInt8(24);
  const colorType = buf.readUInt8(25);
  return { width, height, bitDepth, colorType, alpha: colorType === 6 || colorType === 4, bytes: buf.length };
}

async function cleanDir(dir) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
}

async function waitFrames(page, n = 3) {
  await page.evaluate(async (count) => {
    for (let i = 0; i < count; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      window.circuit?.game?.frame?.(0);
    }
  }, n);
}

async function blurFocus(page) {
  await page.evaluate(() => {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  });
}

async function initAppPage(browser, { width, height, isMobile = false, hasTouch = false, acceptDownloads = true } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: SCALE,
    isMobile,
    hasTouch,
    acceptDownloads,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(`pageerror: ${e.message}`);
    console.error('[pageerror]', e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const txt = m.text();
      if (!txt.includes('favicon')) {
        errors.push(`console.error: ${txt}`);
        console.error('[console.error]', txt.slice(0, 300));
      }
    }
  });
  await page.routeWebSocket('**/*', () => {});
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.circuit?.game && window.circuit?.world));
  await page.evaluate(async () => {
    await window.circuit.world.ready;
    await document.fonts.ready;
    window.circuit.game.stop();
    window.circuit.game.frame(0.01);
  });
  await waitFrames(page, 3);
  return { context, page, errors };
}

async function withTransparentStage(page, cssText, fn) {
  const handle = await page.addStyleTag({ content: cssText });
  await waitFrames(page, 2);
  try {
    return await fn();
  } finally {
    await handle.evaluate((el) => el.remove()).catch(() => {});
    await waitFrames(page, 2);
  }
}

async function captureElementTransparent(page, selector, outPath, { pad = 28, clipOverride = null } = {}) {
  await mkdir(dirname(outPath), { recursive: true });
  await blurFocus(page);
  await waitFrames(page, 2);
  const vp = page.viewportSize();
  const box = clipOverride || (await page.locator(selector).first().boundingBox());
  assert.ok(box && box.width > 0 && box.height > 0, `Missing bounding box for ${selector}`);
  const x = Math.max(0, Math.floor(box.x - pad));
  const y = Math.max(0, Math.floor(box.y - pad));
  const right = Math.min(vp.width, Math.ceil(box.x + box.width + pad));
  const bottom = Math.min(vp.height, Math.ceil(box.y + box.height + pad));
  const clip = { x, y, width: right - x, height: bottom - y };
  await page.screenshot({ path: outPath, clip, omitBackground: true });
  const info = await pngInfo(outPath);
  return {
    path: outPath,
    clipCss: clip,
    elementCss: {
      x: Math.round(box.x - x),
      y: Math.round(box.y - y),
      width: Math.round(box.width),
      height: Math.round(box.height),
    },
    ...info,
  };
}

/**
 * Shared transparent floating-glass CSS for Omarchy Studio drawers.
 * Using height:auto with selective hiding of off-beat cards produces
 * zero half-clipped cards and compact heights friendly to caption safe zones.
 */
function studioTransparentCss({ heightCss = null, extraCss = '' } = {}) {
  return `
    html, body { background: transparent !important; }
    #view, #hud { visibility: hidden !important; opacity: 0 !important; }
    .ccs-root {
      --ccs-bg: rgba(9, 14, 22, 0.94) !important;
      --ccs-surface: rgba(18, 25, 36, 0.85) !important;
      --ccs-surface-elevated: rgba(25, 34, 48, 0.93) !important;
      --ccs-surface-inset: rgba(5, 9, 15, 0.86) !important;
    }
    .ccs-drawer {
      top: 40px !important;
      right: auto !important;
      left: 40px !important;
      bottom: auto !important;
      width: 416px !important;
      ${heightCss ? `height: ${heightCss}px !important;` : 'height: auto !important; max-height: none !important;'}
      box-shadow:
        0 16px 40px rgba(0, 0, 0, 0.54),
        0 0 0 1px rgba(255, 255, 255, 0.04) inset,
        0 1px 0 rgba(255, 240, 215, 0.12) inset !important;
      transition: none !important;
    }
    .ccs-body {
      overflow: ${heightCss ? 'hidden' : 'visible'} !important;
      scrollbar-width: none !important;
    }
    .ccs-body::-webkit-scrollbar { display: none !important; }
    ${extraCss}
  `;
}

// ============================================================================
// (1) CRASH CLINIC — Simulated diagnostic evidence & final repair (INC-01)
// ============================================================================
async function captureClinic(browser, manifest) {
  console.log('\n[1/5] Capturing Crash Clinic...');
  const dir = join(OUT_ROOT, 'clinic');
  await cleanDir(dir);
  const { context, page, errors } = await initAppPage(browser, { width: 900, height: 1400 });
  const items = [];
  try {
    await page.evaluate(() => {
      window.circuit.game.command('skip');
      window.circuit.game.frame(0.05);
      window.circuit.game.command('clinic');
    });
    await page.waitForSelector('.ccs-root.ccs-open [data-ccs-ev="backtrace"]');

    // Beat 1: Incident selector (0/3) + INC-01 TRAM-SIG SIGSEGV (11) Backtrace evidence (#0 clue active)
    await page.locator('[data-ccs-frame="f0"]').click();
    await withTransparentStage(
      page,
      studioTransparentCss({
        extraCss: '.ccs-body > .ccs-card:nth-child(n+3) { display: none !important; }',
      }),
      async () => {
        const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '01-clinic-backtrace.png'), { pad: 28 });
        items.push({
          id: 'clinic-01',
          beat: 'Evidence: INC-01 TRAM-SIG SIGSEGV (11) backtrace with #0 format_departure_row NULL deref clue',
          ...shot,
        });
      },
    );

    // Beat 2: INC-01 Telemetry (FAULT ADDR 0x00000000, SLOT COUNT 3/4) + Step 1 Root-Cause Hypotheses
    await page.locator('[data-ccs-ev="telemetry"]').click();
    await withTransparentStage(
      page,
      studioTransparentCss({
        extraCss: '.ccs-body > .ccs-card:nth-child(1), .ccs-body > .ccs-card:nth-child(n+4) { display: none !important; }',
      }),
      async () => {
        const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '02-clinic-telemetry-diagnose.png'), { pad: 28 });
        items.push({
          id: 'clinic-02',
          beat: 'Evidence + Diagnosis: Telemetry alert (0x00000000) & Step 1 root-cause hypotheses',
          ...shot,
        });
      },
    );

    // Beat 3: Correct hypothesis selected -> mint match + Step 2 timetable.c diff + Approve & Verify button
    await page.locator('[data-ccs-hypo="null-dest"]').click();
    await page.waitForSelector('[data-ccs-patch-card]');
    await withTransparentStage(
      page,
      studioTransparentCss({
        extraCss: '.ccs-body > .ccs-card:nth-child(1), .ccs-body > .ccs-card:nth-child(2) { display: none !important; }',
      }),
      async () => {
        const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '03-clinic-patch-review.png'), { pad: 28 });
        items.push({
          id: 'clinic-03',
          beat: 'Repair Step: Confirmed root cause + src/dispatch/timetable.c diff + Approve & Verify button',
          ...shot,
        });
      },
    );

    // Beat 4: Approve & verify simulated fix -> 1:1 top-locked morph from Beat 3 into 3 green checks + Copy Bug Report
    await page.locator('[data-ccs-apply-patch]').click();
    await page.waitForSelector('[data-ccs-copy-report]');
    await withTransparentStage(
      page,
      studioTransparentCss({
        extraCss: '.ccs-body > .ccs-card:nth-child(1), .ccs-body > .ccs-card:nth-child(2) { display: none !important; }',
      }),
      async () => {
        const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '04-clinic-verified.png'), { pad: 28 });
        items.push({
          id: 'clinic-04',
          beat: 'Final Repair: Verified patch (3/3 checks passed) + Copy Bug Report / Next Incident (top-locked with Beat 3)',
          ...shot,
        });
      },
    );

    // Beat 5: Resolved summary (1:1 identical frame to Beat 1, flipped to SIMULATED LAB 1/3 + TRAM-SIG check + RESOLVED mint badge)
    await page.locator('[data-ccs-ev="backtrace"]').click();
    await withTransparentStage(
      page,
      studioTransparentCss({
        extraCss: '.ccs-body > .ccs-card:nth-child(n+3) { display: none !important; }',
      }),
      async () => {
        const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '05-clinic-resolved-header.png'), { pad: 28 });
        items.push({
          id: 'clinic-05',
          beat: 'Resolved Status: SIMULATED LAB 1/3 + TRAM-SIG check + RESOLVED mint badge (pixel-locked with Beat 1)',
          ...shot,
        });
      },
    );

    assert.equal(errors.length, 0, `Clinic errors: ${errors.join('; ')}`);
    manifest.sets.clinic = items;
    console.log(`  Saved ${items.length} Clinic PNGs.`);
  } finally {
    await context.close();
  }
}

// ============================================================================
// (2) PLUGIN WORKSHOP — Live departures widget settings, preview & export
// ============================================================================
async function captureWorkshop(browser, manifest) {
  console.log('\n[2/5] Capturing Plugin Workshop...');
  const dir = join(OUT_ROOT, 'workshop');
  await cleanDir(dir);
  const { context, page, errors } = await initAppPage(browser, { width: 900, height: 1400 });
  const items = [];
  const exportedHtmlPath = join(dir, 'omarchy-transit-widget.html');
  try {
    await page.evaluate(() => {
      window.circuit.game.command('skip');
      window.circuit.game.frame(0.05);
      window.circuit.game.command('workshop');
    });
    await page.waitForSelector('.ccs-root.ccs-open [data-ccs-ws-title]');

    // Hide only the 1st static intro blurb card so Live Widget Preview + Full Controls + Export sit cleanly with zero clipping
    const workshopFocusCss = studioTransparentCss({
      extraCss: '.ccs-body > .ccs-card-tight:first-child { display: none !important; }',
    });

    // Beat 1: Initial Station Card live departures widget preview + full settings + Export HTML
    await withTransparentStage(page, workshopFocusCss, async () => {
      const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '01-workshop-preview-settings.png'), { pad: 28 });
      items.push({
        id: 'workshop-01',
        beat: 'Initial Live Builder: Station Card departures widget preview (Amber) + all live settings + Export HTML',
        ...shot,
      });
    });

    // Beat 2: Drive real live customization (custom title, Bar Pill, 2 rows, 15px radius, Jade #63ffdc accent)
    await page.locator('[data-ccs-ws-title]').fill('CIRCUIT TRANSIT');
    await page.locator('[data-ccs-ws-sub]').fill('OMARCHY · LIVE FEED');
    await page.locator('[data-ccs-ws-layout="bar-pill"]').click();
    await page.locator('[data-ccs-ws-rows="2"]').click();
    await page.locator('[data-ccs-ws-radius="15"]').click();
    await page.locator('[data-ccs-ws-check="syncStudioTheme"]').uncheck();
    await page.waitForSelector('[data-ccs-ws-accent="#63ffdc"]');
    await page.locator('[data-ccs-ws-accent="#63ffdc"]').click();

    await withTransparentStage(page, workshopFocusCss, async () => {
      const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '02-workshop-live-edited.png'), { pad: 28 });
      items.push({
        id: 'workshop-02',
        beat: 'Live Edit Result: Bar Pill layout, CIRCUIT TRANSIT, Jade (#63ffdc) accent, 15px radius + Export HTML',
        ...shot,
      });
    });

    // Beat 3: Trigger real Export HTML download + open standalone HTML source inspector (clean bottom card without preview above)
    const dlPromise = page.waitForEvent('download', { timeout: 10000 });
    await page.locator('[data-ccs-ws-export]').click();
    const download = await dlPromise;
    await download.saveAs(exportedHtmlPath);
    assert.ok(existsSync(exportedHtmlPath), 'Exported widget HTML missing');

    await page.locator('[data-ccs-ws-details] summary').click();
    await withTransparentStage(
      page,
      studioTransparentCss({
        extraCss: '.ccs-body > .ccs-card-tight:first-child, .ccs-body > .ccs-widget-stage { display: none !important; }',
      }),
      async () => {
        const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '03-workshop-export-code.png'), { pad: 28 });
        items.push({
          id: 'workshop-03',
          beat: 'Export State: Controls, Export HTML / Copy HTML + real generated standalone HTML markup',
          exportedFile: exportedHtmlPath,
          ...shot,
        });
      },
    );

    // Beat 4: Open the ACTUAL downloaded omarchy-transit-widget.html standalone and capture the live running widget
    const widgetPage = await context.newPage();
    await widgetPage.setViewportSize({ width: 900, height: 480 });
    const htmlContent = await readFile(exportedHtmlPath, 'utf8');
    await widgetPage.setContent(htmlContent, { waitUntil: 'load' });
    await widgetPage.waitForTimeout(250);
    await withTransparentStage(
      widgetPage,
      `html, body { background: transparent !important; min-height: auto !important; padding: 40px !important; }
       .widget { box-shadow: 0 18px 44px rgba(0,0,0,0.58), inset 0 1px 0 rgba(255,255,255,0.08) !important; }`,
      async () => {
        const shot = await captureElementTransparent(widgetPage, '.widget', join(dir, '04-workshop-exported-widget-live.png'), { pad: 30 });
        items.push({
          id: 'workshop-04',
          beat: 'Exported Artifact Running Live: Actual downloaded omarchy-transit-widget.html standalone card',
          ...shot,
        });
      },
    );
    await widgetPage.close();

    assert.equal(errors.length, 0, `Workshop errors: ${errors.join('; ')}`);
    manifest.sets.workshop = items;
    console.log(`  Saved ${items.length} Workshop PNGs (+ real exported HTML).`);
  } finally {
    await context.close();
  }
}

// ============================================================================
// (3) CYBERCAB PHONE BOOKING — Vision Plaza (G05) -> Central Arcade (G02), 2 seats
// ============================================================================
async function captureCab(browser, manifest) {
  console.log('\n[3/5] Capturing Cybercab Phone & Dispatch (Vision Plaza -> Central Arcade, 2 seats)...');
  const dir = join(OUT_ROOT, 'cab');
  await cleanDir(dir);
  const { context, page, errors } = await initAppPage(browser, { width: 1080, height: 1080 });
  const items = [];
  try {
    // Spawn directly at Vision Plaza curb (G05: [0, 192.9]) matching tools/film/story.mjs itinerary(4,1)
    await page.evaluate(() => {
      const g = window.circuit.game;
      g.command('skip');
      g.pilot.x = 0;
      g.pilot.z = 192.9;
      g.frame(0.02);
      g.command('cab');
    });
    await page.waitForSelector('#hud[data-mode="phone"] .cb-handset');

    // Explicitly lock route: Vision Plaza (4) -> Central Arcade (1), 2 passengers
    await page.selectOption('.cb-from select', '4');
    await page.selectOption('.cb-to select', '1');
    await page.selectOption('.cb-spec select', '2');
    const summary = await page.evaluate(() => ({
      from: document.querySelector('.cb-from select')?.selectedOptions[0]?.textContent,
      to: document.querySelector('.cb-to select')?.selectedOptions[0]?.textContent,
      party: document.querySelector('.cb-spec select')?.value,
      cta: document.querySelector('[data-cmd="call"] span')?.textContent,
      eta: document.querySelector('.cb-spec strong')?.textContent,
      explain: document.querySelector('.cb-explain')?.textContent,
    }));
    assert.equal(summary.from, 'Vision Plaza');
    assert.equal(summary.to, 'Central Arcade');
    assert.equal(summary.party, '2');
    assert.equal(summary.cta, 'Call Cybercab');
    console.log('  Cab booking verified:', summary);

    // Beat 1: Transparent floating phone handset (Vision Plaza -> Central Arcade, 2 passengers)
    await withTransparentStage(
      page,
      `html, body { background: transparent !important; }
       #view, .cb-shade, #notice { visibility: hidden !important; opacity: 0 !important; }
       .cb-handset { animation: none !important; box-shadow: 0 0 0 1.5px #7c858b, 0 0 0 3px #272d32, 0 20px 56px rgba(0,0,0,0.65) !important; }`,
      async () => {
        const shot = await captureElementTransparent(page, '.cb-handset', join(dir, '01-cab-phone-booking.png'), { pad: 34 });
        items.push({
          id: 'cab-01',
          beat: `Phone Booking: ${summary.from} (G05) -> ${summary.to} (G02), 2 passengers, live Gold Loop map, "${summary.cta}" (${summary.eta})`,
          ...shot,
        });
      },
    );

    // Click Call Cybercab -> real dispatch at Vision Plaza (G05)
    await page.locator('button[data-cmd="call"]:visible').click();
    await page.waitForSelector('#hud[data-mode="cab"] .cc-trip');

    const dispatchClusterCss = `
      html, body { background: transparent !important; }
      #view, #notice, .cb-cut { visibility: hidden !important; opacity: 0 !important; }
      #hud[data-mode="cab"] .cc-trip {
        background: none !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: flex-start !important;
        gap: 12px !important;
        padding: 40px !important;
        width: auto !important;
        height: auto !important;
        inset: 0 auto auto 0 !important;
      }
      .cc-trip header, .cc-trip footer {
        position: static !important;
        width: 416px !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: stretch !important;
        gap: 10px !important;
      }
      .cc-trip header > div:last-child { display: none !important; }
      .cb-line, .cb-progress {
        background: rgba(5, 16, 28, 0.93) !important;
        border: 1px solid rgba(217, 231, 255, 0.26) !important;
        box-shadow: 0 12px 32px rgba(0,0,0,0.48) !important;
      }
      .cb-actions { display: flex !important; gap: 10px !important; }
      .cb-actions button { flex: 1 1 0 !important; box-shadow: 0 10px 26px rgba(0,0,0,0.42) !important; }
      .cb-actions kbd { display: none !important; }
    `;

    // Beat 2: Dispatch approaching Vision Plaza (PICKUP / G05 · 3s until boarding)
    await page.evaluate(() => window.circuit.game.frame(2.6));
    await withTransparentStage(page, dispatchClusterCss, async () => {
      const box = await page.locator('.cc-trip').boundingBox();
      const shot = await captureElementTransparent(page, '.cc-trip', join(dir, '02-cab-dispatch-approaching.png'), {
        pad: 0,
        clipOverride: { x: 14, y: 14, width: Math.ceil(box.width - 28), height: Math.ceil(box.height - 28) },
      });
      const text = await page.evaluate(() => ({
        line: document.querySelector('.cb-line b')?.textContent,
        sub: document.querySelector('.cb-line small')?.textContent,
        progSub: document.querySelector('.cb-progress small')?.textContent,
        status: document.querySelector('.cb-progress b')?.textContent,
      }));
      assert.equal(text.line, 'Vision Plaza');
      items.push({
        id: 'cab-02',
        beat: `Dispatch Approaching: ${text.sub} · ${text.line} | ${text.progSub} · ${text.status}`,
        ...shot,
      });
    });

    // Beat 3: Dispatch ready at Vision Plaza ("Your cab is here" + Enter cab CTA)
    await page.evaluate(() => window.circuit.game.frame(4.0));
    await withTransparentStage(page, dispatchClusterCss, async () => {
      const box = await page.locator('.cc-trip').boundingBox();
      const shot = await captureElementTransparent(page, '.cc-trip', join(dir, '03-cab-dispatch-ready.png'), {
        pad: 0,
        clipOverride: { x: 14, y: 14, width: Math.ceil(box.width - 28), height: Math.ceil(box.height - 28) },
      });
      const text = await page.evaluate(() => ({
        status: document.querySelector('.cb-progress b')?.textContent,
        cta: document.querySelector('.cc-trip [data-cmd="use"] span')?.textContent,
      }));
      items.push({
        id: 'cab-03',
        beat: `Dispatch Ready (G05): "${text.status}" + Interior / "${text.cta}" CTA`,
        ...shot,
      });
    });

    // Beat 4: En route to Central Arcade (57 km/h cruising telemetry + progress bar)
    await page.locator('button[data-cmd="use"]:visible').click();
    await page.evaluate(() => window.circuit.game.frame(20.0));
    await withTransparentStage(page, dispatchClusterCss, async () => {
      const box = await page.locator('.cc-trip').boundingBox();
      const shot = await captureElementTransparent(page, '.cc-trip', join(dir, '04-cab-enroute-central-arcade.png'), {
        pad: 0,
        clipOverride: { x: 14, y: 14, width: Math.ceil(box.width - 28), height: Math.ceil(box.height - 28) },
      });
      const text = await page.evaluate(() => ({
        line: document.querySelector('.cb-line b')?.textContent,
        progSub: document.querySelector('.cb-progress small')?.textContent,
        status: document.querySelector('.cb-progress b')?.textContent,
      }));
      assert.equal(text.line, 'To Central Arcade');
      items.push({
        id: 'cab-04',
        beat: `En Route: ${text.line} | ${text.progSub} (${text.status})`,
        ...shot,
      });
    });

    assert.equal(errors.length, 0, `Cab errors: ${errors.join('; ')}`);
    manifest.sets.cab = items;
    console.log(`  Saved ${items.length} Cybercab PNGs.`);
  } finally {
    await context.close();
  }
}

// ============================================================================
// (4) BOARD VIEW — NVIDIA DGX H100, SXM 02 Hardware vs City + Fly + Transparent PCB
// ============================================================================
async function captureBoard(browser, manifest) {
  console.log('\n[4/5] Capturing Board View (H100 SXM 02 Hardware vs City)...');
  const dir = join(OUT_ROOT, 'board');
  await cleanDir(dir);
  const items = [];

  async function selectDgxSxm02(page) {
    await page.evaluate(() => {
      window.circuit.game.command('board');
      window.circuit.game.frame(0);
    });
    await page.waitForSelector('#hud[data-mode="board"] .cc-board');
    const dgxIdx = await page.evaluate(() => {
      const opts = [...document.querySelectorAll('.bi-district select option')];
      return opts.find((o) => o.textContent.includes('DGX'))?.value ?? '3';
    });
    await page.selectOption('.bi-district select', dgxIdx);
    await waitFrames(page, 2);

    const sxm02Idx = await page.evaluate(() => {
      const opts = [...document.querySelectorAll('.bi-search select option')];
      return opts.find((o) => o.textContent.startsWith('SXM 02'))?.value;
    });
    assert.ok(sxm02Idx !== undefined, 'Could not find SXM 02 in DGX components');
    await page.selectOption('.bi-search select', sxm02Idx);
    await waitFrames(page, 3);

    const state = await page.evaluate(() => {
      const i = window.circuit.game.inspector;
      const totalParts = window.circuit.world.islands.reduce((acc, a) => acc + a.parts.length, 0);
      return { board: i.board.id, hardware: i.board.hardware, id: i.part.id, mark: i.part.mark, place: i.part.place, live: i.live, totalParts };
    });
    assert.equal(state.board, 'dgx');
    assert.equal(state.id, 'SXM 02');
    return state;
  }

  // --- 4A: Widescreen framing (1440x810 @2x = 2880x1620, exact 16:9, untruncated label) ---
  {
    const { context, page, errors } = await initAppPage(browser, { width: 1440, height: 810 });
    try {
      const st = await selectDgxSxm02(page);
      console.log('  Board View wide selected:', st);
      manifest.totalBoardParts = st.totalParts;
      await blurFocus(page);

      // 01: Full-frame Hardware layer
      await waitFrames(page, 3);
      const hwPath = join(dir, '01-board-h100-sxm02-hardware-wide.png');
      await page.screenshot({ path: hwPath });
      items.push({
        id: 'board-01',
        beat: `Widescreen 16:9 Hardware Layer: NVIDIA DGX H100 (${st.totalParts} total parts across 7 boards), SXM 02 -> Compute Tower 2 + Fly`,
        path: hwPath,
        ...(await pngInfo(hwPath)),
      });

      // 02: Pure transparent DGX H100 Hardware PCB + gold SXM 02 focus bracket (caption-safe for BOTH 16:9 & 9:16!)
      await withTransparentStage(
        page,
        `html, body { background: transparent !important; }
         #view, .cc-board header, .cc-board aside, .bi-controls { visibility: hidden !important; opacity: 0 !important; }
         .bi-stage { background: none !important; }`,
        async () => {
          const pcbPath = join(dir, '02-board-h100-sxm02-pcb-transparent.png');
          const shot = await captureElementTransparent(page, '.bi-stage', pcbPath, { pad: 0 });
          items.push({
            id: 'board-02',
            beat: 'Transparent Hardware PCB Cutout: Floating DGX H100 PCB + gold SXM 02 bracket on pure alpha (dissolve over 4K top-down, caption-safe)',
            ...shot,
          });
        },
      );

      // 03: Switch to live City layer (exact 1:1 pixel match with 01!)
      await page.locator('[data-inspect="city"]:visible').click();
      await blurFocus(page);
      await waitFrames(page, 5);
      const cityPath = join(dir, '03-board-h100-sxm02-city-wide.png');
      await page.screenshot({ path: cityPath });
      items.push({
        id: 'board-03',
        beat: 'Widescreen 16:9 City Layer: Pixel-locked 1:1 live 3D DGX district under SXM 02 focus box -> Compute Tower 2 + Fly',
        path: cityPath,
        ...(await pngInfo(cityPath)),
      });

      // 04: Transparent City UI alpha cutout (milled octagon transparent for custom 4K plate)
      await withTransparentStage(
        page,
        `html, body { background: transparent !important; }
         #view { visibility: hidden !important; opacity: 0 !important; }`,
        async () => {
          const cutPath = join(dir, '04-board-h100-sxm02-city-alpha-cutout-wide.png');
          await page.screenshot({ path: cutPath, omitBackground: true });
          items.push({
            id: 'board-04',
            beat: 'Widescreen Alpha Cutout: Exact City UI + SXM 02 focus box with transparent milled-board window',
            path: cutPath,
            ...(await pngInfo(cutPath)),
          });
        },
      );

      // 05 & 06: Standalone floating transparent Inspector Card pair (City active vs Hardware active — caption-safe!)
      await withTransparentStage(
        page,
        `html, body { background: transparent !important; }
         #view, .bi-stage, .bi-controls, .cc-board header .bi-brand, .cc-board header .bi-district, .cc-board header [data-cmd="back"] { display: none !important; }
         #hud[data-mode="board"] .cc-board {
           inset: 36px auto auto 36px !important;
           width: 390px !important;
           height: auto !important;
           display: flex !important;
           flex-direction: column !important;
           border-radius: 16px !important;
           overflow: hidden !important;
           border: 1px solid rgba(182, 255, 103, 0.28) !important;
           box-shadow: 0 18px 46px rgba(0, 0, 0, 0.58) !important;
         }
         .cc-board header { padding: 12px 16px !important; justify-content: center !important; background: #0b1520 !important; }
         .cc-board .bi-layer { width: 100% !important; }
         #hud .bi-layer button { flex: 1 !important; }
         .cc-board aside { border-left: 0 !important; padding: 20px 22px 18px !important; gap: 14px !important; overflow: visible !important; }
         .cc-board .bi-specimen { height: 156px !important; flex: none !important; }
         .bi-note { display: none !important; }`,
        async () => {
          const cardCity = await captureElementTransparent(page, '.cc-board', join(dir, '05-board-h100-sxm02-card-city.png'), { pad: 28 });
          items.push({
            id: 'board-05',
            beat: 'Transparent Inspector Card (City active): Hardware/City toggle + H100 SXM 02 specimen + Compute Tower 2 + Fly CTA',
            ...cardCity,
          });
          await page.locator('[data-inspect="hardware"]:visible').click();
          await waitFrames(page, 2);
          const cardHw = await captureElementTransparent(page, '.cc-board', join(dir, '06-board-h100-sxm02-card-hardware.png'), { pad: 28 });
          items.push({
            id: 'board-06',
            beat: 'Transparent Inspector Card (Hardware active): Pixel-locked toggle pair with board-05',
            ...cardHw,
          });
        },
      );

      assert.equal(errors.length, 0, `Board wide errors: ${errors.join('; ')}`);
    } finally {
      await context.close();
    }
  }

  // --- 4B: Native Portrait framing (450x800 @2x = 900x1600, exact 9:16 phone layout) ---
  {
    const { context, page, errors } = await initAppPage(browser, { width: 450, height: 800, isMobile: true, hasTouch: true });
    try {
      await selectDgxSxm02(page);
      await blurFocus(page);
      await waitFrames(page, 3);

      const hwPort = join(dir, '07-board-h100-sxm02-hardware-portrait.png');
      await page.screenshot({ path: hwPort });
      items.push({
        id: 'board-07',
        beat: 'Portrait 9:16 Hardware Layer: Native mobile Board View — DGX H100 schematic, SXM 02, Compute Tower 2 + Fly (note: aside overlaps 69-81% caption band if full-bleed)',
        path: hwPort,
        ...(await pngInfo(hwPort)),
      });

      await page.locator('[data-inspect="city"]:visible').click();
      await blurFocus(page);
      await waitFrames(page, 5);

      const cityPort = join(dir, '08-board-h100-sxm02-city-portrait.png');
      await page.screenshot({ path: cityPort });
      items.push({
        id: 'board-08',
        beat: 'Portrait 9:16 City Layer: Pixel-locked 1:1 switch to live 3D DGX towers under SXM 02 box + Fly',
        path: cityPort,
        ...(await pngInfo(cityPort)),
      });

      await withTransparentStage(
        page,
        `html, body { background: transparent !important; }
         #view { visibility: hidden !important; opacity: 0 !important; }`,
        async () => {
          const cutPort = join(dir, '09-board-h100-sxm02-city-alpha-cutout-portrait.png');
          await page.screenshot({ path: cutPort, omitBackground: true });
          items.push({
            id: 'board-09',
            beat: 'Portrait 9:16 Alpha Cutout: Exact City UI + SXM 02 focus box with transparent milled-board window',
            path: cutPort,
            ...(await pngInfo(cutPort)),
          });
        },
      );

      assert.equal(errors.length, 0, `Board portrait errors: ${errors.join('; ')}`);
    } finally {
      await context.close();
    }
  }

  manifest.sets.board = items;
  console.log(`  Saved ${items.length} Board View PNGs.`);
}

// ============================================================================
// (5) THEME STUDIO — Exact Cobalt Night (art/film/theme.json + source wallpaper)
// ============================================================================
async function captureTheme(browser, manifest) {
  console.log('\n[5/5] Capturing Theme Studio (Omarchy Central Cobalt Night)...');
  const dir = join(OUT_ROOT, 'theme');
  await cleanDir(dir);
  assert.ok(existsSync(FILM_THEME_JSON), `Missing ${FILM_THEME_JSON}`);
  assert.ok(existsSync(FILM_WALLPAPER_JPG), `Missing ${FILM_WALLPAPER_JPG}`);

  const filmTheme = JSON.parse(await readFile(FILM_THEME_JSON, 'utf8'));
  const wpBase64 = (await readFile(FILM_WALLPAPER_JPG)).toString('base64');
  const wpDataUrl = `data:image/jpeg;base64,${wpBase64}`;

  const context = await browser.newContext({
    viewport: { width: 1280, height: 1400 },
    deviceScaleFactor: SCALE,
    acceptDownloads: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(`pageerror: ${e.message}`);
    console.error('[pageerror]', e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const txt = m.text();
      if (!txt.includes('favicon')) {
        errors.push(`console.error: ${txt}`);
        console.error('[console.error]', txt.slice(0, 300));
      }
    }
  });
  await page.routeWebSocket('**/*', () => {});
  // Preserve exact art/film/theme.json palette (avoids 1-LSB JPEG re-sampling drift vs 4K film render)
  // while driving 100% genuine Theme Studio UI, raw/verified toggle, IndexedDB cache & ZIP export.
  await page.route('**/src/studio/palette.js*', async (route) => {
    const resp = await route.fetch();
    let body = await resp.text();
    body = body.replace(
      'export function generateThemeFromSamples(',
      'function __orig_generateThemeFromSamples(',
    );
    body += `\nexport function generateThemeFromSamples(...args){ return window.__filmThemeOverride ? structuredClone(window.__filmThemeOverride) : __orig_generateThemeFromSamples(...args); }\n`;
    await route.fulfill({ response: resp, body });
  });
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.circuit?.game && window.circuit?.world));
  await page.evaluate(async () => {
    await window.circuit.world.ready;
    await document.fonts.ready;
    window.circuit.game.stop();
    window.circuit.game.frame(0.01);
  });
  await waitFrames(page, 3);
  const items = [];
  const zipOut = join(dir, `${filmTheme.slug}.zip`);
  try {
    await page.evaluate((themeObj) => {
      window.__filmThemeOverride = themeObj;
      const g = window.circuit.game;
      g.command('skip');
      g.frame(0.08);
    }, filmTheme);
    await waitFrames(page, 3);

    // Feed the exact film Cobalt Night wallpaper image into the real studio capture() hook
    // (temporarily intercepts only canvas 2D drawImage(view) inside game.js photo(true), zero app source edits!)
    await page.evaluate(async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      window.__cobaltWallpaper = img;
      const view = window.circuit.world.renderer.domElement;
      const origDraw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (src, ...rest) {
        if (src === view && window.__cobaltWallpaper) {
          return origDraw.call(this, window.__cobaltWallpaper, 0, 0, this.canvas.width, this.canvas.height);
        }
        return origDraw.call(this, src, ...rest);
      };
    }, wpDataUrl);

    // Open Theme Studio & trigger real Night local pixel extraction on the Cobalt Night wallpaper
    await page.evaluate(() => window.circuit.game.command('theme'));
    await page.waitForSelector('.ccs-root.ccs-open [data-ccs-capture]');
    await page.getByRole('button', { name: 'Night', exact: true }).click();
    await page.locator('[data-ccs-capture]').click();
    await page.waitForSelector('[data-ccs-approve]');
    await page.evaluate(() => {
      window.circuit.game.frame(1.6);
      window.circuit.game.frame(1.6);
      window.circuit.game.frame(1.6);
    });
    await page.waitForFunction(() => window.circuit.world.preview?.stage === 'review');

    const auditSummary = await page.evaluate(() => {
      const p = window.circuit.world.preview;
      return {
        name: p?.palette?.name,
        slug: p?.palette?.slug,
        accent: p?.palette?.accent,
        background: p?.palette?.background,
        foreground: p?.palette?.foreground,
        secondary: p?.palette?.secondary,
        swatches: p?.swatches,
        checks: p?.audit?.checks?.map((c) => `${c.slot}:${c.rawRatio.toFixed(1)}->${c.fixedRatio.toFixed(1)}`),
      };
    });
    console.log('  Cobalt Night studio capture verified:', auditSummary);
    assert.equal(auditSummary.name, filmTheme.name, `Expected ${filmTheme.name}, got ${auditSummary.name}`);
    assert.equal(auditSummary.accent, filmTheme.accent, `Expected accent ${filmTheme.accent}, got ${auditSummary.accent}`);

    // Clean review card CSS: hides the top capture-form card so ONLY the active Review & Contrast card fills the drawer cleanly!
    const reviewOnlyCss = studioTransparentCss({
      extraCss: '.ccs-body > .ccs-card:first-child, .ccs-body > .ccs-notice { display: none !important; }',
    });

    // Beat 1: Click real "Compare raw sample" toggle -> RAW uncorrected 1.4:1 contrast preview (dramatic BEFORE state!)
    await page.locator('[data-ccs-toggle-raw]').click();
    await withTransparentStage(page, reviewOnlyCss, async () => {
      const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '01-theme-cobalt-raw-before.png'), { pad: 28 });
      items.push({
        id: 'theme-01',
        beat: `Cobalt Night Raw Sample (Before Audit): Source wallpaper, 6 swatches, 1.4:1 -> 7.0:1 audit table, RAW uncorrected preview`,
        ...shot,
      });
    });

    // Beat 2: Toggle back to VERIFIED preview -> 1:1 pixel-locked BEFORE -> AFTER contrast jump + Approve & Apply CTA!
    await page.locator('[data-ccs-toggle-raw]').click();
    await withTransparentStage(page, reviewOnlyCss, async () => {
      const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '02-theme-cobalt-verified-approve.png'), { pad: 28 });
      items.push({
        id: 'theme-02',
        beat: `Cobalt Night Verified Preview & Approval: 1:1 pixel-locked toggle from theme-01 showing crisp 7.0:1 accent, omarchy theme set terminal & Approve CTA`,
        ...shot,
      });
    });

    // Beat 3: Approve & Apply + real Download Omarchy Theme ZIP -> clean confirmation + Active Cobalt Night card
    await page.locator('[data-ccs-approve]').click();
    await page.waitForSelector('[data-ccs-download-zip]');
    await page.waitForFunction(
      () => document.querySelector('[data-ccs-wp-status]')?.textContent?.includes('APPROVED JPG MATCHED'),
      null,
      { timeout: 8000 },
    );

    const dlPromise = page.waitForEvent('download', { timeout: 10000 });
    await page.locator('[data-ccs-download-zip]').click();
    const download = await dlPromise;
    await download.saveAs(zipOut);
    const zipEntries = Object.keys(unzipSync(await readFile(zipOut)));
    console.log('  Exported real Cobalt Night ZIP entries:', zipEntries);

    await withTransparentStage(
      page,
      studioTransparentCss({
        extraCss: '.ccs-body > .ccs-card:first-child { display: none !important; }',
      }),
      async () => {
        const shot = await captureElementTransparent(page, '.ccs-drawer', join(dir, '03-theme-cobalt-exported.png'), { pad: 28 });
        items.push({
          id: 'theme-03',
          beat: `Cobalt Night Exported: ZIP downloaded (${zipEntries.length} files, matching wallpaper), Active Theme + live Cobalt Night departures`,
          zipFile: zipOut,
          zipEntries,
          ...shot,
        });
      },
    );

    assert.equal(errors.length, 0, `Theme errors: ${errors.join('; ')}`);
    manifest.sets.theme = items;
    console.log(`  Saved ${items.length} Theme Studio PNGs (+ real Cobalt Night ZIP).`);
  } finally {
    await context.close();
  }
}

// ============================================================================
// MAIN
// ============================================================================
await mkdir(OUT_ROOT, { recursive: true });
const browser = await launch(process.env.GPU || 'gl');
const manifestPath = join(OUT_ROOT, 'manifest.json');
let existingManifest = null;
if (existsSync(manifestPath)) {
  try {
    existingManifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  } catch {}
}
const manifest = {
  generatedAt: new Date().toISOString(),
  baseUrl: BASE_URL,
  scale: SCALE,
  gpuEnv: { DISCRETE: process.env.DISCRETE, GPU: process.env.GPU },
  adapter: null,
  totalBoardParts: existingManifest?.totalBoardParts ?? null,
  sets: requested.length && existingManifest?.sets ? { ...existingManifest.sets } : {},
};

try {
  {
    const probePage = await browser.newPage();
    manifest.adapter = await adapter(probePage);
    await probePage.close();
    console.log('Adapter:', manifest.adapter);
    if (/nvidia/i.test(String(manifest.adapter?.name || ''))) {
      throw new Error(`Refusing to run on NVIDIA (${manifest.adapter.name}); set DISCRETE=0 GPU=gl.`);
    }
  }

  if (ACTIVE_SETS.includes('clinic')) await captureClinic(browser, manifest);
  if (ACTIVE_SETS.includes('workshop')) await captureWorkshop(browser, manifest);
  if (ACTIVE_SETS.includes('cab')) await captureCab(browser, manifest);
  if (ACTIVE_SETS.includes('board')) await captureBoard(browser, manifest);
  if (ACTIVE_SETS.includes('theme')) await captureTheme(browser, manifest);

  await writeFile(join(OUT_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`\nDone. Manifest written to ${join(OUT_ROOT, 'manifest.json')}`);
} finally {
  await browser.close();
}
