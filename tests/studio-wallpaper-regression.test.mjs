import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { createServer } from 'vite';

import { studioMiddleware } from '../server/studio.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

async function resolveBrowserExe() {
  const candidates = [
    process.env.BROWSER_PATH,
    chromium.executablePath(),
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      await fs.access(p);
      return p;
    } catch {
      // try next
    }
  }
  return undefined;
}

const HARNESS_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <link rel="icon" href="data:," />
  <title>Studio Wallpaper Regression Test</title>
</head>
<body>
  <canvas id="c" width="320" height="180"></canvas>
  <div id="host"></div>
  <script type="module">
    import { createStudio } from '/src/studio/index.js';

    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    let currentScene = 'A';

    function drawScene(tag) {
      currentScene = tag;
      if (tag === 'A') {
        ctx.fillStyle = '#0c1c22';
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = '#ffba58';
        ctx.fillRect(20, 40, 140, 90);
        ctx.fillStyle = '#5ee8c8';
        ctx.fillRect(180, 20, 110, 45);
      } else if (tag === 'B') {
        ctx.fillStyle = '#1d1228';
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = '#e04f7b';
        ctx.fillRect(30, 30, 250, 50);
        ctx.fillStyle = '#6da6ff';
        ctx.fillRect(40, 100, 220, 60);
      } else {
        ctx.fillStyle = '#102418';
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = '#9be85c';
        ctx.fillRect(50, 50, 220, 80);
      }
    }

    drawScene('A');

    const log = { applies: [], previews: [] };
    const studio = createStudio({
      host: document.getElementById('host'),
      capture: async () => {
        drawScene(currentScene);
        return canvas;
      },
      location: () => (currentScene === 'A' ? 'OMARCHY CENTRAL' : currentScene === 'B' ? 'DGX COMPUTE' : 'MAC QUAY'),
      getDepartures: () => [{ line: '01', to: 'Windows', seconds: 12 }],
      onApply: (p) => log.applies.push(p),
      onPreview: (ev) => log.previews.push(ev),
      onClose: () => {},
    });

    async function readIdbKeys() {
      return new Promise((resolve) => {
        const req = indexedDB.open('cc_studio_wallpapers_v1', 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('approved_wallpapers')) {
            req.result.createObjectStore('approved_wallpapers', { keyPath: 'key' });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('approved_wallpapers', 'readonly');
          const all = tx.objectStore('approved_wallpapers').getAllKeys();
          all.onsuccess = () => {
            db.close();
            resolve(all.result || []);
          };
          tx.onerror = () => { db.close(); resolve([]); };
        };
        req.onerror = () => resolve([]);
      });
    }

    async function clearIdbOnly() {
      return new Promise((resolve) => {
        const req = indexedDB.open('cc_studio_wallpapers_v1', 1);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('approved_wallpapers', 'readwrite');
          tx.objectStore('approved_wallpapers').clear();
          tx.oncomplete = () => { db.close(); resolve(true); };
          tx.onerror = () => { db.close(); resolve(false); };
        };
        req.onerror = () => resolve(false);
      });
    }

    function snapshotJpegBytes(tag) {
      drawScene(tag);
      const url = canvas.toDataURL('image/jpeg', 0.92);
      const bin = atob(url.split(',')[1]);
      return Array.from(bin, (ch) => ch.charCodeAt(0));
    }

    window.__test = { studio, drawScene, log, readIdbKeys, clearIdbOnly, snapshotJpegBytes };
  </script>
</body>
</html>`;

async function downloadZipEntries(page, clickSelector) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator(clickSelector).click(),
  ]);
  const dlPath = await download.path();
  const zipBytes = new Uint8Array(await fs.readFile(dlPath));
  return unzipSync(zipBytes);
}

test('Studio wallpaper matches approved palette across discard, page reload, undo, and missing-cache disclosure with real ZIPs', async (t) => {
  const vite = await createServer({
    root: PROJECT_ROOT,
    configFile: false,
    server: { host: '127.0.0.1', port: 0 },
    plugins: [
      {
        name: 'studio-regression-fixture',
        configureServer(server) {
          server.middlewares.use(studioMiddleware);
          server.middlewares.use((req, res, next) => {
            if (req.url === '/' || req.url === '/index.html') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'text/html; charset=utf-8');
              res.end(HARNESS_HTML);
              return;
            }
            next();
          });
        },
      },
    ],
    logLevel: 'error',
  });

  await vite.listen();
  t.after(() => vite.close());
  const baseUrl = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const executablePath = await resolveBrowserExe();
  const home = await fs.mkdtemp(path.join(tmpdir(), 'cc-wallpaper-'));
  t.after(() => fs.rm(home, {recursive: true, force: true}));
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    env: {
      ...process.env,
      HOME: home,
      XDG_CONFIG_HOME: path.join(home, 'config'),
      XDG_CACHE_HOME: path.join(home, 'cache'),
    },
  });

  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    const expectedJpgA = await page.evaluate(() => window.__test.snapshotJpegBytes('A'));
    const expectedJpgB = await page.evaluate(() => window.__test.snapshotJpegBytes('B'));
    const expectedJpgC = await page.evaluate(() => window.__test.snapshotJpegBytes('C'));
    assert.notDeepEqual(expectedJpgA, expectedJpgB);

    // 1. Capture Scene A and approve Palette A
    await page.evaluate(() => {
      window.__test.drawScene('A');
      window.__test.studio.open('theme');
    });
    await page.locator('[data-ccs-capture]').click();
    await page.locator('[data-ccs-review-card]').waitFor({ state: 'visible' });

    // The tower display reads both the audit and the swatches.
    const previewEvent = await page.evaluate(() => window.__test.log.previews.find((p) => p?.stage === 'review'));
    assert.ok(previewEvent?.audit && Array.isArray(previewEvent.audit.checks));
    assert.ok(Array.isArray(previewEvent?.swatches) && previewEvent.swatches.length >= 4);

    // Unapproved capture MUST NOT be stored in IndexedDB before approval
    assert.deepEqual(await page.evaluate(() => window.__test.readIdbKeys()), []);

    await page.locator('[data-ccs-approve]').click();
    await page.locator('[data-ccs-applied-card]').waitFor({ state: 'visible' });
    await page.locator('[data-ccs-wp-status]').waitFor({ state: 'visible' });

    const keysAfterA = await page.evaluate(() => window.__test.readIdbKeys());
    assert.equal(keysAfterA.length, 1);
    assert.ok(keysAfterA[0].includes('::'));

    // 2. Capture Scene B, then DISCARD -> Scene B must NOT be persisted or overwrite Palette A's ZIP wallpaper!
    await page.evaluate(() => window.__test.drawScene('B'));
    await page.locator('[data-ccs-capture]').click();
    await page.locator('[data-ccs-review-card]').waitFor({ state: 'visible' });
    await page.locator('[data-ccs-discard]').click();
    await page.locator('[data-ccs-review-card]').waitFor({ state: 'hidden' });

    assert.equal((await page.evaluate(() => window.__test.readIdbKeys())).length, 1);

    const zipAfterDiscard = await downloadZipEntries(page, '[data-ccs-download-zip]');
    const jpgKeyDiscard = Object.keys(zipAfterDiscard).find((k) => k.includes('/backgrounds/1-') && k.endsWith('.jpg'));
    assert.ok(jpgKeyDiscard);
    assert.deepEqual(Array.from(zipAfterDiscard[jpgKeyDiscard]), expectedJpgA);

    // 3. Full PAGE RELOAD -> Palette A & its exact View A wallpaper must reload from localStorage + IndexedDB!
    await page.reload({ waitUntil: 'networkidle' });
    await page.evaluate(() => {
      // Even if the live canvas is currently showing Scene B after reload, ZIP must export Palette A's approved View A!
      window.__test.drawScene('B');
      window.__test.studio.open('theme');
    });
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-ccs-wp-status]');
      return el && el.textContent.includes('APPROVED JPG MATCHED');
    });

    const zipAfterReload = await downloadZipEntries(page, '[data-ccs-download-zip]');
    const jpgKeyReload = Object.keys(zipAfterReload).find((k) => k.includes('/backgrounds/1-') && k.endsWith('.jpg'));
    const pngKeyReload = Object.keys(zipAfterReload).find((k) => k.endsWith('/preview.png'));
    assert.ok(jpgKeyReload && pngKeyReload);
    assert.deepEqual(Array.from(zipAfterReload[jpgKeyReload]), expectedJpgA);
    assert.ok(zipAfterReload[pngKeyReload].length > 5000);

    // 4. Approve Scene B (Palette B), then UNDO back to Palette A -> ZIP must switch back to exact View A JPEG!
    await page.evaluate(() => window.__test.drawScene('B'));
    await page.locator('[data-ccs-capture]').click();
    await page.locator('[data-ccs-review-card]').waitFor({ state: 'visible' });
    await page.locator('[data-ccs-approve]').click();
    await page.locator('[data-ccs-applied-card]').waitFor({ state: 'visible' });

    assert.equal((await page.evaluate(() => window.__test.readIdbKeys())).length, 2);

    const zipB = await downloadZipEntries(page, '[data-ccs-download-zip]');
    const jpgKeyB = Object.keys(zipB).find((k) => k.includes('/backgrounds/1-') && k.endsWith('.jpg'));
    assert.ok(jpgKeyB);
    assert.deepEqual(Array.from(zipB[jpgKeyB]), expectedJpgB);

    await page.locator('[data-ccs-undo]').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-ccs-wp-status]');
      return el && el.textContent.includes('APPROVED JPG MATCHED');
    });

    const zipAfterUndo = await downloadZipEntries(page, '[data-ccs-download-zip]');
    const jpgKeyUndo = Object.keys(zipAfterUndo).find((k) => k.includes('/backgrounds/1-') && k.endsWith('.jpg'));
    assert.ok(jpgKeyUndo);
    assert.deepEqual(Array.from(zipAfterUndo[jpgKeyUndo]), expectedJpgA);

    // 5. Missing approved wallpaper -> disclose clearly (no silent omission), allow fresh view opt-in without persisting
    await page.evaluate(() => window.__test.clearIdbOnly());
    await page.reload({ waitUntil: 'networkidle' });
    await page.evaluate(() => {
      window.__test.drawScene('C');
      window.__test.studio.open('theme');
    });
    await page.locator('[data-ccs-missing-wallpaper]').waitFor({ state: 'visible' });

    // Choosing "Use fresh view" includes Scene C in ZIP with explicit disclosure, and does NOT persist unapproved view
    const zipFresh = await downloadZipEntries(page, '[data-ccs-zip-fresh]');
    const jpgKeyFresh = Object.keys(zipFresh).find((k) => k.includes('/backgrounds/1-') && k.endsWith('.jpg'));
    const readmeKeyFresh = Object.keys(zipFresh).find((k) => k.endsWith('/README.md'));
    assert.ok(jpgKeyFresh && readmeKeyFresh);
    assert.deepEqual(Array.from(zipFresh[jpgKeyFresh]), expectedJpgC);
    assert.ok(strFromU8(zipFresh[readmeKeyFresh]).includes('Fresh local viewport capture'));
    assert.deepEqual(await page.evaluate(() => window.__test.readIdbKeys()), []);

    // Choosing "No wallpaper" explicitly exports without wallpaper
    const zipNoWp = await downloadZipEntries(page, '[data-ccs-zip-no-wp]');
    const jpgKeyNoWp = Object.keys(zipNoWp).find((k) => k.includes('/backgrounds/1-') && k.endsWith('.jpg'));
    assert.equal(jpgKeyNoWp, undefined);

    await context.close();
  } finally {
    await browser.close();
  }
});
