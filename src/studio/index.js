/**
 * Circuit City — Interactive Omarchy Studio
 *
 * Contract:
 *   export function createStudio({
 *     host, capture, onApply, onPreview, onClose, getDepartures, location
 *   }) -> { open(mode), close(), isOpen(), destroy() }
 *
 * Modes: 'theme' | 'clinic' | 'workshop'
 */

import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './studio.css';

import {
  buildClinicBugReportMarkdown,
  CLINIC_INCIDENTS,
  evaluateClinicHypothesis,
} from './clinic-data.js';
import { fetchStudioStatus, requestAiPalette } from './client.js';
import { formatRatio } from './contrast.js';
import {
  buildOmarchyThemeZip,
  bytesToDrawableImage,
  canvasToBytes,
  triggerBrowserDownload,
} from './export.js';
import { ICONS } from './icons.js';
import {
  DEFAULT_INTENT,
  generateThemeFromSamples,
  isValidContractPalette,
  parseIntentModifiers,
  sampleCanvas,
  serializeColorsToml,
  toContractPalette,
} from './palette.js';
import {
  loadClinicResolved,
  loadPaletteHistory,
  loadPersistedPalette,
  loadWorkshopConfig,
  saveClinicResolved,
  savePaletteHistory,
  savePersistedPalette,
  saveWorkshopConfig,
} from './storage.js';
import { createWallpaperStore, makeWallpaperKey } from './wallpaper-store.js';
import {
  buildStandaloneWidgetHtml,
  DEFAULT_WORKSHOP_CONFIG,
  escapeHtml,
  normalizeDeparturesList,
  sanitizeWorkshopConfig,
} from './workshop-builder.js';

const VALID_MODES = new Set(['theme', 'clinic', 'workshop']);

const INTENT_PRESETS = [
  { label: 'Night', value: 'Make a night theme from this view. Keep the departures easy to read.' },
  { label: 'Copper & Jade', value: 'Warm copper and cyan-jade night palette from this station with crisp departures.' },
  { label: 'High Contrast', value: 'High contrast sharp night theme for fast departure reading.' },
  { label: 'Daylight', value: 'Clean light daylight theme inspired by pale titanium and copper.' },
];

const WORKSHOP_ACCENT_SWATCHES = ['#ffba58', '#63ffdc', '#7aa5ff', '#f05d6b', '#b9f27c', '#e6a6aa'];

function formatEta(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s <= 2) return 'DUE';
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

function safeCall(fn, ...args) {
  if (typeof fn !== 'function') return undefined;
  try {
    return fn(...args);
  } catch {
    return undefined;
  }
}

async function copyToClipboard(text) {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function createStudio({
  host,
  capture,
  onApply,
  onPreview,
  onClose,
  getDepartures,
  location,
} = {}) {
  if (!host || typeof host.appendChild !== 'function') {
    throw new Error('createStudio requires a valid DOM element in { host }');
  }

  let destroyed = false;
  let openState = false;
  let mode = 'theme';
  let departureTimer = null;

  // Theme Studio state
  let intentText = '';
  let aiOptIn = false;
  let serverStatus = { aiConfigured: false, mode: 'local-only', model: null, limits: null, checked: false };
  let busy = false;
  let statusNotice = null; // { tone: 'amber'|'mint'|'danger'|'neutral', text: string }

  // Unapproved pending capture stays strictly in memory until explicit approval (never persisted!)
  let pendingCaptureCanvas = null;
  let pendingWallpaperBytes = null;
  let pendingPreviewUrl = null;
  let candidatePalette = null;
  let showRawPreview = false;

  // Approved theme state + bounded IndexedDB store for approved JPEGs only (keyed by createdAt + slug)
  const wallpaperStore = createWallpaperStore();
  let appliedPalette = loadPersistedPalette();
  let appliedWallpaperBytes = null;
  let appliedWallpaperKey = null;
  let appliedWallpaperStatus = appliedPalette ? 'loading' : 'none'; // 'none' | 'loading' | 'matched' | 'missing'
  let missingWallpaperPrompt = false;
  let undoHistory = loadPaletteHistory();
  let copyFeedback = null;

  // Crash Clinic state
  let clinicIncidentId = CLINIC_INCIDENTS[0].id;
  let clinicEvidenceTab = 'backtrace'; // 'backtrace' | 'journal' | 'telemetry'
  let clinicActiveFrameId = CLINIC_INCIDENTS[0].frames[0].id;
  let clinicSelectedHypo = {};
  let clinicUnlockedPatch = {};
  let clinicResolved = new Set(loadClinicResolved());

  // Plugin Workshop state
  const storedWorkshop = loadWorkshopConfig();
  let workshopConfig = { ...DEFAULT_WORKSHOP_CONFIG, ...(storedWorkshop || {}) };
  let workshopSourceOpen = false;

  // Root DOM mount inside host (strictly scoped .ccs-*, zero global footprint)
  const root = document.createElement('div');
  root.className = 'ccs-root';
  root.innerHTML = `
    <aside class="ccs-drawer" role="dialog" aria-modal="true" aria-label="Omarchy Studio" aria-hidden="true">
      <header class="ccs-header">
        <div class="ccs-brand">
          <div class="ccs-brand-top">
            <span class="ccs-live-dot" aria-hidden="true"></span>
            <h2 class="ccs-title"><span class="om-word">OMARCHY</span> STUDIO</h2>
          </div>
          <div class="ccs-location" data-ccs-location>OMARCHY CENTRAL</div>
        </div>
        <button type="button" class="ccs-icon-btn" data-ccs-close aria-label="Close Omarchy Studio" title="Close (Esc)">
          <span>ESC</span>
          ${ICONS.close()}
        </button>
      </header>
      <nav class="ccs-tabs" role="tablist" aria-label="Studio modes">
        <button type="button" class="ccs-tab" role="tab" data-ccs-tab="theme" aria-selected="true">
          ${ICONS.palette()}<span>Theme</span>
        </button>
        <button type="button" class="ccs-tab" role="tab" data-ccs-tab="clinic" aria-selected="false">
          ${ICONS.clinic()}<span>Clinic</span>
        </button>
        <button type="button" class="ccs-tab" role="tab" data-ccs-tab="workshop" aria-selected="false">
          ${ICONS.workshop()}<span>Workshop</span>
        </button>
      </nav>
      <div class="ccs-body" id="ccs-mode-panel" role="tabpanel" data-ccs-body></div>
    </aside>
  `;

  host.appendChild(root);

  const drawerEl = root.querySelector('.ccs-drawer');
  const bodyEl = root.querySelector('[data-ccs-body]');
  const locationEl = root.querySelector('[data-ccs-location]');
  const closeBtn = root.querySelector('[data-ccs-close]');
  const tabBtns = Array.from(root.querySelectorAll('[data-ccs-tab]'));

  // Keep drawer inert while closed so keyboard focus never enters hidden controls
  drawerEl.inert = true;

  // Shield all input/pointer/wheel events inside the drawer from propagating to Codex's 3D world
  const stopProp = (e) => {
    e.stopPropagation();
  };
  const shieldedEvents = [
    'keydown',
    'keyup',
    'keypress',
    'wheel',
    'pointerdown',
    'pointerup',
    'mousedown',
    'mouseup',
    'touchstart',
    'click',
    'contextmenu',
  ];
  shieldedEvents.forEach((evt) => {
    drawerEl.addEventListener(evt, stopProp);
  });

  // Escape closes studio cleanly without leaking to host controls
  const onWindowKeyDown = (e) => {
    if (!openState || destroyed || e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  window.addEventListener('keydown', onWindowKeyDown, true);

  closeBtn.addEventListener('click', () => close());

  drawerEl.addEventListener('keydown', (event) => {
    if (event.target.getAttribute('role') !== 'tab' || event.altKey || event.ctrlKey || event.metaKey) return;
    const tabs = [...event.target.closest('[role="tablist"]').querySelectorAll('[role="tab"]')];
    const index = tabs.indexOf(event.target);
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length];
    target.focus();
    target.click();
  });

  function setTab(btn, selected, panel) {
    btn.id = 'ccs-tab-' + (btn.dataset.ccsTab || btn.dataset.ccsEv);
    btn.tabIndex = selected ? 0 : -1;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(selected));
    btn.setAttribute('aria-controls', panel.id);
    if (selected) panel.setAttribute('aria-labelledby', btn.id);
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-ccs-tab');
      if (VALID_MODES.has(next) && next !== mode) {
        mode = next;
        updateTabState();
        renderBody();
        bodyEl.scrollTop = 0;
      }
    });
  });

  function readLocation() {
    const val = safeCall(location);
    return typeof val === 'string' && val.trim() ? val.trim() : 'OMARCHY CENTRAL';
  }

  function readDepartures() {
    const list = safeCall(getDepartures);
    return normalizeDeparturesList(list);
  }

  function updateTabState() {
    tabBtns.forEach((btn) => {
      const selected = btn.getAttribute('data-ccs-tab') === mode;
      setTab(btn, selected, bodyEl);
    });
    locationEl.textContent = readLocation().toUpperCase();
  }

  function setFlashFeedback(key) {
    copyFeedback = key;
    renderBody();
    setTimeout(() => {
      if (!destroyed && copyFeedback === key) {
        copyFeedback = null;
        renderBody();
      }
    }, 1800);
  }

  async function refreshServerStatus() {
    if (serverStatus.checked || destroyed) return;
    const info = await fetchStudioStatus();
    if (destroyed) return;
    serverStatus = { ...info, checked: true };
    if (openState && mode === 'theme') {
      renderBody();
    }
  }

  function emitPreview(stage, palette, message) {
    if (stage === null) {
      safeCall(onPreview, null);
      return;
    }
    if (!isValidContractPalette(palette)) return;
    safeCall(onPreview, {
      stage,
      palette: toContractPalette(palette),
      audit: palette.audit ?? null,
      swatches: Array.isArray(palette.sampledSwatches) ? palette.sampledSwatches : [],
      message: String(message || ''),
    });
  }

  function clearPendingCapture() {
    pendingCaptureCanvas = null;
    pendingWallpaperBytes = null;
    pendingPreviewUrl = null;
  }

  async function syncAppliedWallpaper(targetPalette) {
    missingWallpaperPrompt = false;
    const key = makeWallpaperKey(targetPalette);
    if (!targetPalette || !key) {
      appliedWallpaperBytes = null;
      appliedWallpaperKey = null;
      appliedWallpaperStatus = 'none';
      if (openState && mode === 'theme' && !destroyed) renderBody();
      return null;
    }

    appliedWallpaperKey = key;
    appliedWallpaperStatus = 'loading';
    if (openState && mode === 'theme' && !destroyed) renderBody();

    const bytes = await wallpaperStore.loadApproved(targetPalette);
    if (destroyed || makeWallpaperKey(appliedPalette) !== key) return null;

    if (bytes && bytes.length > 0) {
      appliedWallpaperBytes = bytes;
      appliedWallpaperStatus = 'matched';
    } else {
      appliedWallpaperBytes = null;
      appliedWallpaperStatus = 'missing';
    }
    if (openState && mode === 'theme' && !destroyed) renderBody();
    return appliedWallpaperBytes;
  }

  async function runThemeCapture() {
    if (busy || destroyed) return;
    busy = true;
    showRawPreview = false;
    missingWallpaperPrompt = false;
    statusNotice = { tone: 'amber', text: 'Capturing viewport pixels and sampling palette...' };
    renderBody();

    try {
      const canvas = typeof capture === 'function' ? await capture() : null;
      if (destroyed) return;

      clearPendingCapture();
      if (canvas && typeof canvas.getContext === 'function') {
        pendingCaptureCanvas = canvas;
        pendingWallpaperBytes = canvasToBytes(canvas, 'image/jpeg', 0.92);
        try {
          pendingPreviewUrl = canvas.toDataURL('image/jpeg', 0.84);
        } catch {
          pendingPreviewUrl = null;
        }
      }

      const samples = sampleCanvas(pendingCaptureCanvas);
      const currentLoc = readLocation();
      const departures = readDepartures();
      const effectiveIntent = intentText.trim() || DEFAULT_INTENT;

      // Emit initial analysis preview from real viewport pixels
      const initialEstimate = generateThemeFromSamples({
        samples,
        intent: effectiveIntent,
        location: currentLoc,
        departures,
      });
      emitPreview('analysis', initialEstimate, `Sampled ${samples.sampledSwatches.length} hues from ${currentLoc}`);

      let aiOverrides = null;
      let notice = null;

      if (aiOptIn && serverStatus.aiConfigured) {
        statusNotice = {
          tone: 'amber',
          text: 'Requesting bounded AI palette slots (sampled swatches + intent only, no image sent)...',
        };
        renderBody();
        const mods = parseIntentModifiers(effectiveIntent);
        const aiRes = await requestAiPalette({
          intent: effectiveIntent,
          location: currentLoc,
          sampledSwatches: samples.sampledSwatches,
          departures,
          mode: mods.mode,
          optIn: true,
        });
        if (destroyed) return;
        if (aiRes.limits) {
          serverStatus = { ...serverStatus, limits: aiRes.limits };
        }
        if (aiRes.ok && aiRes.palette) {
          aiOverrides = aiRes.palette;
          notice = {
            tone: 'mint',
            text: `AI Assist (${aiRes.model || 'bounded model'}) proposed slots; local WCAG audit verified readability.`,
          };
        } else {
          notice = {
            tone: 'amber',
            text: `Local deterministic fallback: ${aiRes.message}`,
          };
        }
      } else if (aiOptIn && !serverStatus.aiConfigured) {
        notice = {
          tone: 'amber',
          text: 'Server AI key not configured — generated deterministically from captured view pixels.',
        };
      }

      const generated = generateThemeFromSamples({
        samples,
        intent: effectiveIntent,
        location: currentLoc,
        departures,
        aiOverrides,
      });

      emitPreview('contrast', generated, generated.audit.summary);

      candidatePalette = generated;
      statusNotice =
        notice ||
        (generated.audit.hadAdjustments
          ? { tone: 'mint', text: generated.audit.summary }
          : { tone: 'mint', text: 'Local pixel extraction verified — review below and approve to repaint Omarchy.' });

      emitPreview('review', generated, `Review ${generated.name} before applying`);
    } catch (err) {
      statusNotice = {
        tone: 'danger',
        text: `Capture error: ${err?.message || 'Unable to sample canvas.'}`,
      };
    } finally {
      busy = false;
      if (!destroyed) {
        renderBody();
        if (candidatePalette) {
          const card = bodyEl.querySelector('[data-ccs-review-card]');
          if (card) showCard(card);
        }
      }
    }
  }

  async function approveCandidate() {
    if (!candidatePalette) return;
    const approved = candidatePalette;
    const approvedBytes = pendingWallpaperBytes ? new Uint8Array(pendingWallpaperBytes) : null;
    const prev = appliedPalette;
    if (prev && isValidContractPalette(prev)) {
      undoHistory = [...undoHistory.slice(-7), prev];
      savePaletteHistory(undoHistory);
    }
    appliedPalette = approved;
    savePersistedPalette(appliedPalette);
    candidatePalette = null;
    showRawPreview = false;
    missingWallpaperPrompt = false;
    clearPendingCapture();

    // Persist ONLY this explicitly approved JPEG locally in bounded IndexedDB
    if (approvedBytes && approvedBytes.length > 0) {
      appliedWallpaperBytes = approvedBytes;
      appliedWallpaperKey = makeWallpaperKey(approved);
      appliedWallpaperStatus = 'matched';
      await wallpaperStore.saveApproved(approved, approvedBytes);
    } else {
      appliedWallpaperBytes = null;
      appliedWallpaperKey = makeWallpaperKey(approved);
      appliedWallpaperStatus = 'missing';
    }
    if (destroyed) return;

    statusNotice = {
      tone: 'mint',
      text: `Applied "${appliedPalette.name}" across Omarchy. Download your theme ZIP or undo anytime.`,
    };
    emitPreview('approved', appliedPalette, `Applied ${appliedPalette.name}`);
    safeCall(onApply, toContractPalette(appliedPalette));
    renderBody();
    const appliedCard = bodyEl.querySelector('[data-ccs-applied-card]');
    if (appliedCard) showCard(appliedCard);
  }

  async function undoAppliedTheme() {
    clearPendingCapture();
    candidatePalette = null;
    showRawPreview = false;
    missingWallpaperPrompt = false;
    if (undoHistory.length > 0) {
      const previous = undoHistory[undoHistory.length - 1];
      undoHistory = undoHistory.slice(0, -1);
      savePaletteHistory(undoHistory);
      appliedPalette = previous;
      savePersistedPalette(appliedPalette);
      statusNotice = { tone: 'amber', text: `Reverted to "${appliedPalette.name}".` };
      safeCall(onApply, toContractPalette(appliedPalette));
      await syncAppliedWallpaper(appliedPalette);
      renderBody();
      return;
    }
    await resetAppliedTheme();
  }

  async function resetAppliedTheme() {
    clearPendingCapture();
    candidatePalette = null;
    appliedPalette = null;
    appliedWallpaperBytes = null;
    appliedWallpaperKey = null;
    appliedWallpaperStatus = 'none';
    missingWallpaperPrompt = false;
    undoHistory = [];
    savePersistedPalette(null);
    savePaletteHistory([]);
    await wallpaperStore.clearAll();
    if (destroyed) return;
    statusNotice = { tone: 'neutral', text: 'Reset Omarchy City to its default Circuit City palette.' };
    emitPreview(null);
    safeCall(onApply, null);
    renderBody();
  }

  async function downloadThemeZip({ includeFreshCapture = false, allowWithoutWallpaper = false } = {}) {
    const target = appliedPalette;
    if (!target || busy || destroyed) return;

    // Ensure IndexedDB lookup finished for the active approved palette
    let wpBytes = appliedWallpaperBytes;
    const expectedKey = makeWallpaperKey(target);
    if ((!wpBytes || appliedWallpaperKey !== expectedKey) && appliedWallpaperStatus !== 'missing') {
      wpBytes = await syncAppliedWallpaper(target);
    }
    if (destroyed) return;

    let previewVisual = null;
    let wallpaperNote = 'Matched approved local skyline capture.';

    if (!wpBytes || wpBytes.length === 0) {
      if (includeFreshCapture) {
        // Explicit user opt-in: capture current view once for this export only (do NOT store unapproved view persistently)
        busy = true;
        renderBody();
        try {
          const freshCanvas = typeof capture === 'function' ? await capture() : null;
          if (destroyed) return;
          if (freshCanvas && typeof freshCanvas.getContext === 'function') {
            wpBytes = canvasToBytes(freshCanvas, 'image/jpeg', 0.92);
            previewVisual = freshCanvas;
            wallpaperNote = 'Fresh local viewport capture included at export time (original approved image was no longer cached).';
          }
        } finally {
          busy = false;
        }
        if (!wpBytes || wpBytes.length === 0) {
          statusNotice = { tone: 'danger', text: 'Could not capture a fresh wallpaper from the current view.' };
          renderBody();
          return;
        }
      } else if (allowWithoutWallpaper) {
        wpBytes = null;
        wallpaperNote = 'Exported without wallpaper (original approved image was not cached in this browser).';
      } else {
        // Disclose missing wallpaper rather than silently omitting it from the ZIP
        missingWallpaperPrompt = true;
        statusNotice = {
          tone: 'amber',
          text: 'The approved wallpaper for this saved theme is not cached locally. Choose to include a fresh capture or export without wallpaper.',
        };
        renderBody();
        return;
      }
    } else {
      previewVisual = await bytesToDrawableImage(wpBytes, 'image/jpeg');
      if (destroyed) return;
    }

    missingWallpaperPrompt = false;
    const pkg = buildOmarchyThemeZip({
      palette: target,
      previewVisual,
      wallpaperBytes: wpBytes,
      departures: readDepartures(),
      wallpaperNote,
    });
    triggerBrowserDownload(pkg.bytes, pkg.filename, 'application/zip');
    statusNotice = {
      tone: 'mint',
      text: pkg.wallpaperIncluded
        ? `Downloaded ${pkg.filename} (${pkg.entries.length} files, matching wallpaper included). Extract into ~/.config/omarchy/themes/.`
        : `Downloaded ${pkg.filename} (${pkg.entries.length} files, without wallpaper as requested).`,
    };
    renderBody();
  }

  async function downloadWallpaperOnly() {
    const target = appliedPalette;
    if (!target || destroyed) return;
    let wpBytes = appliedWallpaperBytes;
    if (!wpBytes && appliedWallpaperStatus !== 'missing') {
      wpBytes = await syncAppliedWallpaper(target);
    }
    if (!wpBytes || wpBytes.length === 0) {
      missingWallpaperPrompt = true;
      statusNotice = {
        tone: 'amber',
        text: 'Original approved wallpaper is not cached locally. Capture a fresh view via ZIP export or re-theme from this view.',
      };
      renderBody();
      return;
    }
    const slug = target.slug || 'circuit-city-view';
    triggerBrowserDownload(wpBytes, `1-${slug}.jpg`, 'image/jpeg');
    statusNotice = { tone: 'mint', text: `Downloaded matched skyline wallpaper 1-${slug}.jpg.` };
    renderBody();
  }

  // Update live ticking departure countdowns without rebuilding inputs
  function updateLiveTickers() {
    if (!openState || destroyed) return;
    locationEl.textContent = readLocation().toUpperCase();
    const departures = readDepartures();
    const depRows = bodyEl.querySelectorAll('[data-ccs-dep-index]');
    depRows.forEach((rowEl) => {
      const idx = Number(rowEl.getAttribute('data-ccs-dep-index'));
      const item = departures[idx];
      if (!item) return;
      const etaEl = rowEl.querySelector('[data-ccs-dep-eta]');
      const destEl = rowEl.querySelector('[data-ccs-dep-dest]');
      const lineEl = rowEl.querySelector('[data-ccs-dep-line]');
      if (etaEl) etaEl.textContent = formatEta(item.seconds);
      if (destEl) destEl.textContent = item.to;
      if (lineEl) lineEl.textContent = item.line;
    });
    const clockEl = bodyEl.querySelector('[data-ccs-live-clock]');
    if (clockEl) {
      clockEl.textContent = new Date().toLocaleTimeString([], { hour12: false });
    }
  }

  function renderDeparturesHtml(paletteColors, departures, limit = 3) {
    const rows = departures.slice(0, limit);
    return rows
      .map(
        (d, idx) => `
      <div class="ccs-dep-row" data-ccs-dep-index="${idx}" style="background:${paletteColors.lighter_background};color:${paletteColors.foreground}">
        <span class="ccs-dep-line" data-ccs-dep-line style="background:${paletteColors.accent};color:${paletteColors.background}">${escapeHtml(d.line)}</span>
        <span class="ccs-dep-dest" data-ccs-dep-dest>${escapeHtml(d.to)}</span>
        <span class="ccs-dep-eta" data-ccs-dep-eta style="color:${paletteColors.secondary || paletteColors.cyan}">${formatEta(d.seconds)}</span>
      </div>`,
      )
      .join('');
  }

  function renderThemeMode() {
    const departures = readDepartures();
    const active = candidatePalette || appliedPalette;
    const previewColors = active
      ? showRawPreview && candidatePalette?.rawPreview
        ? {
            background: candidatePalette.rawPreview.background,
            lighter_background: candidatePalette.colors.lighter_background,
            foreground: candidatePalette.rawPreview.foreground,
            accent: candidatePalette.rawPreview.accent,
            secondary: candidatePalette.rawPreview.secondary,
            cyan: candidatePalette.rawPreview.secondary,
            green: candidatePalette.colors.green,
            dark_foreground: candidatePalette.colors.dark_foreground,
          }
        : {
            ...active.colors,
            secondary: active.secondary,
          }
      : null;

    const modeBadge =
      aiOptIn && serverStatus.aiConfigured
        ? `<span class="ccs-badge ccs-badge-amber">${ICONS.spark()}AI ASSIST · OPT-IN</span>`
        : `<span class="ccs-badge ccs-badge-mint">${ICONS.shield()}LOCAL PIXEL ENGINE</span>`;

    const aiStatusText = serverStatus.aiConfigured
      ? `Optional server model (${escapeHtml(serverStatus.model || 'configured')}) · sends hex swatches & intent only, never images.`
      : 'Themes are generated in this browser. No API key is needed to sample, apply or download a theme.';

    const html = `
      <section class="ccs-card">
        <div class="ccs-row-between">
          <span class="ccs-label">${ICONS.aperture()}Theme from this view</span>
          ${modeBadge}
        </div>
        <p class="ccs-muted">Sample the live city skyline, verify departure legibility, approve the change, and take home a real Omarchy theme.</p>

        <div class="ccs-field">
          <label class="ccs-label" for="ccs-intent-input">Optional intent</label>
          <input
            id="ccs-intent-input"
            class="ccs-input"
            type="text"
            maxlength="200"
            data-ccs-intent
            value="${escapeHtml(intentText)}"
            placeholder="${escapeHtml(DEFAULT_INTENT)}"
          />
        </div>

        <div class="ccs-row-wrap" role="group" aria-label="Quick mood intents">
          ${INTENT_PRESETS.map(
            (p) =>
              `<button type="button" class="ccs-chip ${intentText === p.value ? 'ccs-active' : ''}" data-ccs-preset="${escapeHtml(p.value)}">${escapeHtml(p.label)}</button>`,
          ).join('')}
        </div>

        <button type="button" class="ccs-btn ccs-btn-primary ccs-btn-full" data-ccs-capture ${busy ? 'disabled' : ''}>
          ${ICONS.aperture()}
          <span>${busy ? 'Sampling view & checking contrast...' : 'Theme from this view'}</span>
        </button>

        <div class="ccs-ai-box">
          <label class="ccs-check-row">
            <span class="ccs-check-left">
              <input type="checkbox" class="ccs-checkbox" data-ccs-ai-optin ${aiOptIn ? 'checked' : ''} />
              <span>Optional AI Assist</span>
            </span>
            <span class="ccs-badge ${serverStatus.aiConfigured ? 'ccs-badge-mint' : ''}">
              ${serverStatus.aiConfigured ? 'SERVER READY' : 'LOCAL ONLY'}
            </span>
          </label>
          <p class="ccs-fine">${aiStatusText}</p>
        </div>
      </section>

      ${
        statusNotice
          ? `<div class="ccs-notice ccs-notice-${statusNotice.tone}" role="status">
              ${statusNotice.tone === 'danger' ? ICONS.alert() : statusNotice.tone === 'mint' ? ICONS.check() : ICONS.spark()}
              <span>${escapeHtml(statusNotice.text)}</span>
            </div>`
          : ''
      }

      ${
        candidatePalette
          ? `
        <section class="ccs-card" data-ccs-review-card>
          <div class="ccs-row-between">
            <div>
              <div class="ccs-label">${ICONS.contrast()}Awaiting your approval</div>
              <h3 class="ccs-heading">${escapeHtml(candidatePalette.name)}</h3>
            </div>
            <span class="ccs-badge ccs-badge-amber">${candidatePalette.source === 'ai-assisted' ? 'AI + AUDIT' : 'LOCAL AUDIT'}</span>
          </div>

          ${
            pendingPreviewUrl
              ? `<div class="ccs-capture-box">
                  <img class="ccs-capture-img" src="${pendingPreviewUrl}" alt="Captured city viewport snapshot" />
                  <span class="ccs-capture-tag">CAPTURED VIEWPORT · ${escapeHtml(candidatePalette.location)}</span>
                </div>`
              : ''
          }

          <div class="ccs-swatch-strip" aria-label="Sampled viewport colors">
            ${candidatePalette.sampledSwatches
              .map(
                (hex) => `
              <div class="ccs-swatch-item">
                <span class="ccs-swatch-color" style="background:${hex}" title="${hex}"></span>
                <span class="ccs-swatch-hex">${hex}</span>
              </div>`,
              )
              .join('')}
          </div>

          <div class="ccs-row-between">
            <span class="ccs-label">${ICONS.eye()}Contrast verification</span>
            ${
              candidatePalette.audit.hadAdjustments
                ? `<button type="button" class="ccs-chip ${showRawPreview ? 'ccs-active' : ''}" data-ccs-toggle-raw>
                    ${showRawPreview ? 'Showing raw sample' : 'Compare raw sample'}
                  </button>`
                : `<span class="ccs-badge ccs-badge-mint">ALL PASS</span>`
            }
          </div>

          <div class="ccs-audit-list">
            ${candidatePalette.audit.checks
              .map(
                (chk) => `
              <div class="ccs-audit-row">
                <div class="ccs-audit-left">
                  <span class="ccs-dot-pair">
                    <span class="ccs-dot-swatch" style="background:${chk.rawHex}" title="Raw ${chk.rawHex}"></span>
                    ${chk.adjusted ? `<span class="ccs-dot-swatch" style="background:${chk.fixedHex}" title="Corrected ${chk.fixedHex}"></span>` : ''}
                  </span>
                  <span class="ccs-audit-name">${escapeHtml(chk.label)}</span>
                </div>
                <span class="ccs-audit-ratio" style="color:${chk.adjusted ? 'var(--ccs-amber)' : 'var(--ccs-mint)'}">
                  ${chk.adjusted ? `${formatRatio(chk.rawRatio)} -> ${formatRatio(chk.fixedRatio)}` : `${formatRatio(chk.fixedRatio)} OK`}
                </span>
              </div>`,
              )
              .join('')}
          </div>

          <div class="ccs-preview-shell" style="background:${previewColors.background}">
            <div class="ccs-preview-board">
              <div class="ccs-row-between">
                <span class="ccs-fine" style="color:${previewColors.accent}">
                  ${showRawPreview ? 'RAW SAMPLE PREVIEW (UNCORRECTED)' : 'VERIFIED DEPARTURES PREVIEW'}
                </span>
                <span class="ccs-fine" style="color:${previewColors.secondary}">SYNCED</span>
              </div>
              ${renderDeparturesHtml(previewColors, departures, 3)}
            </div>
            <div class="ccs-terminal" style="background:${candidatePalette.colors.dark_background};color:${previewColors.foreground}">
              <div class="ccs-term-line"><span style="color:${previewColors.accent}">$</span> omarchy theme set "${escapeHtml(candidatePalette.name)}"</div>
              <div class="ccs-term-line" style="color:${previewColors.green}">[ok] colors.toml (26 keys) · body ${formatRatio(candidatePalette.audit.bodyContrast)}</div>
              <div class="ccs-term-line" style="color:${previewColors.secondary}">[ok] next train synced: L${escapeHtml(departures[0]?.line || '01')} ${escapeHtml(departures[0]?.to || 'Windows')}</div>
            </div>
          </div>

          <div class="ccs-btn-group">
            <button type="button" class="ccs-btn ccs-btn-primary" data-ccs-approve>
              ${ICONS.check()}<span>Approve &amp; Apply</span>
            </button>
            <button type="button" class="ccs-btn" data-ccs-discard>
              ${ICONS.close()}<span>Discard</span>
            </button>
          </div>
        </section>`
          : ''
      }

      ${
        appliedPalette
          ? `
        <section class="ccs-card" data-ccs-applied-card>
          <div class="ccs-row-between">
            <div>
              <div class="ccs-label">${ICONS.check()}Active Omarchy Theme</div>
              <h3 class="ccs-heading">${escapeHtml(appliedPalette.name)}</h3>
            </div>
            <span class="ccs-badge ccs-badge-mint">PERSISTED</span>
          </div>

          ${
            !candidatePalette && previewColors
              ? `
            <div class="ccs-preview-shell" style="background:${previewColors.background}">
              <div class="ccs-preview-board">
                <div class="ccs-row-between">
                  <span class="ccs-fine" style="color:${previewColors.accent}">LIVE STATION DEPARTURES</span>
                  <span class="ccs-fine" style="color:${previewColors.secondary}">AMBER LINE 01</span>
                </div>
                ${renderDeparturesHtml(previewColors, departures, 3)}
              </div>
            </div>`
              : ''
          }

          <button type="button" class="ccs-btn ccs-btn-mint ccs-btn-full" data-ccs-download-zip ${busy ? 'disabled' : ''}>
            ${ICONS.download()}<span>Download Omarchy Theme ZIP</span>
          </button>

          ${
            appliedWallpaperStatus === 'missing' || missingWallpaperPrompt
              ? `<div class="ccs-notice ccs-notice-amber" data-ccs-missing-wallpaper>
                  ${ICONS.alert()}
                  <div style="display:flex;flex-direction:column;gap:6px;width:100%">
                    <span>Approved wallpaper is not cached in this browser. Include a fresh snapshot of your current view (not saved until approved) or export without wallpaper.</span>
                    <div class="ccs-btn-group">
                      <button type="button" class="ccs-btn ccs-btn-primary ccs-btn-sm" data-ccs-zip-fresh ${busy ? 'disabled' : ''}>
                        ${ICONS.image()}<span>Use fresh view</span>
                      </button>
                      <button type="button" class="ccs-btn ccs-btn-sm" data-ccs-zip-no-wp ${busy ? 'disabled' : ''}>
                        ${ICONS.download()}<span>No wallpaper</span>
                      </button>
                    </div>
                  </div>
                </div>`
              : `<div class="ccs-row-between">
                  <span class="ccs-fine">Wallpaper cache</span>
                  <span class="ccs-badge ${appliedWallpaperStatus === 'matched' ? 'ccs-badge-mint' : ''}" data-ccs-wp-status>
                    ${appliedWallpaperStatus === 'matched' ? 'APPROVED JPG MATCHED' : 'CHECKING LOCAL CACHE'}
                  </span>
                </div>`
          }

          <div class="ccs-btn-group">
            <button type="button" class="ccs-btn ccs-btn-sm" data-ccs-download-wallpaper ${appliedWallpaperStatus === 'matched' ? '' : 'disabled'} title="${appliedWallpaperStatus === 'matched' ? 'Download matched approved skyline wallpaper' : 'Original approved wallpaper is not cached locally'}">
              ${ICONS.image()}<span>Wallpaper JPG</span>
            </button>
            <button type="button" class="ccs-btn ccs-btn-sm" data-ccs-copy-toml>
              ${ICONS.copy()}<span>${copyFeedback === 'toml' ? 'Copied TOML' : 'Copy colors.toml'}</span>
            </button>
          </div>

          <div class="ccs-btn-group">
            <button type="button" class="ccs-btn ccs-btn-sm" data-ccs-undo>
              ${ICONS.undo()}<span>${undoHistory.length > 0 ? `Undo (${undoHistory.length})` : 'Undo'}</span>
            </button>
            <button type="button" class="ccs-btn ccs-btn-sm" data-ccs-reset>
              ${ICONS.reset()}<span>Reset City</span>
            </button>
          </div>

          <p class="ccs-fine">
            ZIP contains colors.toml, captured wallpaper, preview.png, and install steps. This site never installs files automatically.
          </p>
        </section>`
          : !candidatePalette
            ? `
        <section class="ccs-card ccs-card-tight">
          <div class="ccs-row-between">
            <span class="ccs-label">${ICONS.train()}Live Station Departures</span>
            <span class="ccs-badge ccs-badge-mint">CLOCK SYNCED</span>
          </div>
          ${renderDeparturesHtml(
            {
              background: '#0a1119',
              lighter_background: 'rgba(255,255,255,0.04)',
              foreground: '#efece4',
              accent: '#ffba58',
              secondary: '#63ffdc',
            },
            departures,
            3,
          )}
        </section>`
            : ''
      }
    `;

    bodyEl.innerHTML = html;

    // Bind Theme Studio events
    const intentInput = bodyEl.querySelector('[data-ccs-intent]');
    if (intentInput) {
      intentInput.addEventListener('input', (e) => {
        intentText = e.target.value;
      });
      intentInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          runThemeCapture();
        }
      });
    }

    bodyEl.querySelectorAll('[data-ccs-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        intentText = btn.getAttribute('data-ccs-preset') || '';
        renderBody();
      });
    });

    const captureBtn = bodyEl.querySelector('[data-ccs-capture]');
    if (captureBtn) captureBtn.addEventListener('click', () => runThemeCapture());

    const aiCheck = bodyEl.querySelector('[data-ccs-ai-optin]');
    if (aiCheck) {
      aiCheck.addEventListener('change', (e) => {
        aiOptIn = Boolean(e.target.checked);
        renderBody();
      });
    }

    const rawToggle = bodyEl.querySelector('[data-ccs-toggle-raw]');
    if (rawToggle) {
      rawToggle.addEventListener('click', () => {
        showRawPreview = !showRawPreview;
        renderBody();
      });
    }

    const approveBtn = bodyEl.querySelector('[data-ccs-approve]');
    if (approveBtn) approveBtn.addEventListener('click', () => approveCandidate());

    const discardBtn = bodyEl.querySelector('[data-ccs-discard]');
    if (discardBtn) {
      discardBtn.addEventListener('click', () => {
        clearPendingCapture();
        candidatePalette = null;
        showRawPreview = false;
        statusNotice = null;
        emitPreview(null);
        renderBody();
      });
    }

    const zipBtn = bodyEl.querySelector('[data-ccs-download-zip]');
    if (zipBtn) zipBtn.addEventListener('click', () => downloadThemeZip());

    const zipFreshBtn = bodyEl.querySelector('[data-ccs-zip-fresh]');
    if (zipFreshBtn) zipFreshBtn.addEventListener('click', () => downloadThemeZip({ includeFreshCapture: true }));

    const zipNoWpBtn = bodyEl.querySelector('[data-ccs-zip-no-wp]');
    if (zipNoWpBtn) zipNoWpBtn.addEventListener('click', () => downloadThemeZip({ allowWithoutWallpaper: true }));

    const wpBtn = bodyEl.querySelector('[data-ccs-download-wallpaper]');
    if (wpBtn) wpBtn.addEventListener('click', () => downloadWallpaperOnly());

    const copyTomlBtn = bodyEl.querySelector('[data-ccs-copy-toml]');
    if (copyTomlBtn) {
      copyTomlBtn.addEventListener('click', async () => {
        const target = appliedPalette || candidatePalette;
        if (!target) return;
        await copyToClipboard(serializeColorsToml(target));
        setFlashFeedback('toml');
      });
    }

    const undoBtn = bodyEl.querySelector('[data-ccs-undo]');
    if (undoBtn) undoBtn.addEventListener('click', () => undoAppliedTheme());

    const resetBtn = bodyEl.querySelector('[data-ccs-reset]');
    if (resetBtn) resetBtn.addEventListener('click', () => resetAppliedTheme());
  }

  function renderClinicMode() {
    const incident = CLINIC_INCIDENTS.find((i) => i.id === clinicIncidentId) || CLINIC_INCIDENTS[0];
    const isResolved = clinicResolved.has(incident.id);
    const chosenId = clinicSelectedHypo[incident.id] || null;
    const evalResult = chosenId ? evaluateClinicHypothesis(incident.id, chosenId) : null;
    const patchUnlocked = Boolean(clinicUnlockedPatch[incident.id] || isResolved);

    const evidenceHtml =
      clinicEvidenceTab === 'backtrace'
        ? incident.frames
            .map((fr) => {
              const active = clinicActiveFrameId === fr.id;
              return `
                <button type="button" class="ccs-frame ${active ? 'ccs-active' : ''}" data-ccs-frame="${fr.id}">
                  <span class="ccs-frame-addr">${escapeHtml(fr.addr)}</span>
                  <span>${escapeHtml(fr.fn)}</span>
                  ${active ? `<span class="ccs-frame-clue">${escapeHtml(fr.clue)}</span>` : ''}
                </button>`;
            })
            .join('')
        : clinicEvidenceTab === 'journal'
          ? incident.journal.map((line) => `<div class="ccs-diff-ctx">${escapeHtml(line)}</div>`).join('')
          : `<div class="ccs-tele-grid">
              ${incident.telemetry
                .map(
                  (m) => `
                <div class="ccs-tele-cell">
                  <span class="ccs-tele-label">${escapeHtml(m.label)}</span>
                  <span class="ccs-tele-val ccs-tele-${m.state}">${escapeHtml(m.value)}</span>
                </div>`,
                )
                .join('')}
            </div>`;

    const html = `
      <section class="ccs-card ccs-card-tight">
        <div class="ccs-row-between">
          <span class="ccs-label">${ICONS.clinic()}Crash Clinic</span>
          <span class="ccs-badge ccs-badge-amber">SIMULATED LAB · ${clinicResolved.size}/${CLINIC_INCIDENTS.length}</span>
        </div>
        <p class="ccs-muted">Inspect simulated coredumpctl evidence, pinpoint the root cause, and approve a safe patch. No host services or live AI are used.</p>
        <div class="ccs-incident-tabs">
          ${CLINIC_INCIDENTS.map((item) => {
            const done = clinicResolved.has(item.id);
            const selected = item.id === incident.id;
            return `<button type="button" class="ccs-chip ${selected ? 'ccs-active' : ''}" data-ccs-incident="${item.id}" style="justify-content:center;height:30px">
              ${done ? ICONS.check() : ''}<span>${escapeHtml(item.shortTitle)}</span>
            </button>`;
          }).join('')}
        </div>
      </section>

      <section class="ccs-card">
        <div class="ccs-row-between">
          <div>
            <div class="ccs-label">${escapeHtml(incident.code)} · ${escapeHtml(incident.board)}</div>
            <h3 class="ccs-heading">${escapeHtml(incident.service)}</h3>
          </div>
          <span class="ccs-badge ${isResolved ? 'ccs-badge-mint' : 'ccs-badge-danger'}">
            ${isResolved ? 'RESOLVED' : escapeHtml(incident.signal)}
          </span>
        </div>
        <p class="ccs-muted">${escapeHtml(incident.summary)}</p>

        <div class="ccs-subtabs" role="tablist" aria-label="Forensic evidence">
          <button type="button" class="ccs-chip ${clinicEvidenceTab === 'backtrace' ? 'ccs-active' : ''}" data-ccs-ev="backtrace">Backtrace</button>
          <button type="button" class="ccs-chip ${clinicEvidenceTab === 'journal' ? 'ccs-active' : ''}" data-ccs-ev="journal">Journal</button>
          <button type="button" class="ccs-chip ${clinicEvidenceTab === 'telemetry' ? 'ccs-active' : ''}" data-ccs-ev="telemetry">Telemetry</button>
        </div>

        <div class="ccs-evidence-box" id="ccs-evidence-panel" role="tabpanel">${evidenceHtml}</div>
        ${clinicEvidenceTab === 'backtrace' ? '<p class="ccs-fine">Select a stack frame above to inspect its diagnostic clue.</p>' : ''}
      </section>

      <section class="ccs-card">
        <div class="ccs-label">${ICONS.spark()}Step 1 · Diagnose Root Cause</div>
        <div class="ccs-hypo-list">
          ${incident.hypotheses
            .map((h) => {
              const isPicked = chosenId === h.id;
              const cls = isPicked ? (h.correct ? 'ccs-correct' : 'ccs-wrong') : '';
              return `<button type="button" class="ccs-hypo ${cls}" data-ccs-hypo="${h.id}">${escapeHtml(h.title)}</button>`;
            })
            .join('')}
        </div>
        ${
          evalResult
            ? `<div class="ccs-notice ${evalResult.correct ? 'ccs-notice-mint' : 'ccs-notice-danger'}">
                ${evalResult.correct ? ICONS.check() : ICONS.alert()}
                <span>${escapeHtml(evalResult.feedback)}</span>
              </div>`
            : ''
        }
      </section>

      ${
        patchUnlocked
          ? `
        <section class="ccs-card" data-ccs-patch-card>
          <div class="ccs-row-between">
            <span class="ccs-label">${ICONS.code()}Step 2 · Review Patch</span>
            <span class="ccs-fine">${escapeHtml(incident.patchFile)}</span>
          </div>
          <div class="ccs-diff">
            ${incident.diff
              .map((line) => `<div class="ccs-diff-line ccs-diff-${line.type}">${escapeHtml(line.text)}</div>`)
              .join('')}
          </div>

          ${
            !isResolved
              ? `<button type="button" class="ccs-btn ccs-btn-primary ccs-btn-full" data-ccs-apply-patch>
                  ${ICONS.check()}<span>Approve &amp; Verify Simulated Fix</span>
                </button>`
              : `
                <ul class="ccs-verify-list">
                  ${incident.verifications
                    .map((v) => `<li class="ccs-verify-item">${ICONS.check()}<span>${escapeHtml(v)}</span></li>`)
                    .join('')}
                </ul>
                <div class="ccs-btn-group">
                  <button type="button" class="ccs-btn ccs-btn-sm" data-ccs-copy-report>
                    ${ICONS.copy()}<span>${copyFeedback === 'report' ? 'Copied Report' : 'Copy Bug Report'}</span>
                  </button>
                  <button type="button" class="ccs-btn ccs-btn-mint ccs-btn-sm" data-ccs-next-incident>
                    <span>Next Incident</span>${ICONS.chevron()}
                  </button>
                </div>`
          }
        </section>`
          : ''
      }
    `;

    bodyEl.innerHTML = html;

    bodyEl.querySelectorAll('[data-ccs-incident]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextId = btn.getAttribute('data-ccs-incident');
        const nextInc = CLINIC_INCIDENTS.find((i) => i.id === nextId);
        if (!nextInc) return;
        clinicIncidentId = nextInc.id;
        clinicEvidenceTab = 'backtrace';
        clinicActiveFrameId = nextInc.frames[0]?.id || null;
        renderBody();
      });
    });

    bodyEl.querySelectorAll('[data-ccs-ev]').forEach((btn) => {
      setTab(btn, btn.dataset.ccsEv === clinicEvidenceTab, bodyEl.querySelector('.ccs-evidence-box'));
      btn.addEventListener('click', () => {
        clinicEvidenceTab = btn.getAttribute('data-ccs-ev') || 'backtrace';
        renderBody();
      });
    });

    bodyEl.querySelectorAll('[data-ccs-frame]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clinicActiveFrameId = btn.getAttribute('data-ccs-frame');
        renderBody();
      });
    });

    bodyEl.querySelectorAll('[data-ccs-hypo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hId = btn.getAttribute('data-ccs-hypo');
        clinicSelectedHypo[incident.id] = hId;
        const result = evaluateClinicHypothesis(incident.id, hId);
        if (result.correct) {
          clinicUnlockedPatch[incident.id] = true;
        }
        renderBody();
        if (result.correct) {
          const patchCard = bodyEl.querySelector('[data-ccs-patch-card]');
          if (patchCard) showCard(patchCard);
        }
      });
    });

    const applyPatchBtn = bodyEl.querySelector('[data-ccs-apply-patch]');
    if (applyPatchBtn) {
      applyPatchBtn.addEventListener('click', () => {
        clinicResolved.add(incident.id);
        saveClinicResolved(Array.from(clinicResolved));
        renderBody();
      });
    }

    const copyReportBtn = bodyEl.querySelector('[data-ccs-copy-report]');
    if (copyReportBtn) {
      copyReportBtn.addEventListener('click', async () => {
        await copyToClipboard(buildClinicBugReportMarkdown(incident));
        setFlashFeedback('report');
      });
    }

    const nextIncBtn = bodyEl.querySelector('[data-ccs-next-incident]');
    if (nextIncBtn) {
      nextIncBtn.addEventListener('click', () => {
        const idx = CLINIC_INCIDENTS.findIndex((i) => i.id === incident.id);
        const nextInc = CLINIC_INCIDENTS[(idx + 1) % CLINIC_INCIDENTS.length];
        clinicIncidentId = nextInc.id;
        clinicEvidenceTab = 'backtrace';
        clinicActiveFrameId = nextInc.frames[0]?.id || null;
        renderBody();
      });
    }
  }

  function renderWorkshopMode() {
    const departures = readDepartures();
    const cfg = sanitizeWorkshopConfig(workshopConfig, appliedPalette || candidatePalette);
    const standaloneHtml = buildStandaloneWidgetHtml(cfg, departures, appliedPalette || candidatePalette);
    const clockStr = new Date().toLocaleTimeString([], { hour12: false });

    const previewRows = departures
      .slice(0, cfg.maxRows)
      .map(
        (d, idx) => `
      <div class="ccs-dep-row" data-ccs-dep-index="${idx}" style="background:rgba(255,255,255,0.045);border:1px solid rgba(196,188,174,0.14);color:${cfg.foreground}">
        <span class="ccs-dep-line" data-ccs-dep-line style="background:${cfg.accent};color:${cfg.background}">${escapeHtml(d.line)}</span>
        <span class="ccs-dep-dest" data-ccs-dep-dest>${escapeHtml(d.to)}</span>
        <span class="ccs-dep-eta" data-ccs-dep-eta style="color:${cfg.secondary}">${formatEta(d.seconds)}</span>
      </div>`,
      )
      .join('');

    const html = `
      <section class="ccs-card ccs-card-tight">
        <div class="ccs-row-between">
          <span class="ccs-label">${ICONS.workshop()}Plugin Workshop</span>
          <span class="ccs-badge ccs-badge-mint">LOCAL BUILDER</span>
        </div>
        <p class="ccs-muted">Design a standalone Omarchy transit &amp; status widget synced to your current palette and export self-contained HTML.</p>
      </section>

      <section class="ccs-widget-stage" aria-label="Live widget preview">
        <div class="ccs-widget-preview" style="background:${cfg.background};color:${cfg.foreground};border-radius:${cfg.radius}px">
          <div class="ccs-row-between">
            <div style="display:flex;align-items:center;gap:8px;min-width:0">
              <span style="width:7px;height:7px;border-radius:50%;background:${cfg.secondary};box-shadow:0 0 8px ${cfg.secondary};flex:none"></span>
              <div style="min-width:0">
                <div data-ccs-ws-preview-title style="font-size:12px;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(cfg.title)}</div>
                <div data-ccs-ws-preview-sub style="font-family:var(--ccs-font-mono);font-size:10px;color:${cfg.accent}">${escapeHtml(cfg.subtitle)}</div>
              </div>
            </div>
            ${cfg.showClock ? `<span data-ccs-live-clock style="font-family:var(--ccs-font-mono);font-size:11px;opacity:0.86">${clockStr}</span>` : ''}
          </div>
          ${
            cfg.showDepartures
              ? `<div style="display:${cfg.layout === 'bar-pill' ? 'grid;grid-template-columns:repeat(2,minmax(0,1fr))' : 'flex;flex-direction:column'};gap:6px">${previewRows}</div>`
              : ''
          }
          ${
            cfg.showTelemetry
              ? `<div class="ccs-row-between" style="border-top:1px solid rgba(196,188,174,0.16);padding-top:7px;font-family:var(--ccs-font-mono);font-size:10px;opacity:0.85">
                  <span>XPS FAN <strong style="color:${cfg.accent}">620 RPM</strong></span>
                  <span>DGX BUS <strong style="color:${cfg.accent}">42%</strong></span>
                  <span style="color:${cfg.secondary}">SIM</span>
                </div>`
              : ''
          }
        </div>
      </section>

      <section class="ccs-card">
        <div class="ccs-form-grid">
          <div class="ccs-field">
            <label class="ccs-label" for="ccs-ws-title">Title</label>
            <input id="ccs-ws-title" class="ccs-input" type="text" maxlength="36" data-ccs-ws-title value="${escapeHtml(workshopConfig.title)}" />
          </div>
          <div class="ccs-field">
            <label class="ccs-label" for="ccs-ws-sub">Subtitle</label>
            <input id="ccs-ws-sub" class="ccs-input ccs-input-mono" type="text" maxlength="28" data-ccs-ws-sub value="${escapeHtml(workshopConfig.subtitle)}" />
          </div>
        </div>

        <div class="ccs-field">
          <span class="ccs-label">Layout</span>
          <div class="ccs-incident-tabs">
            ${[
              ['station-card', 'Station Card'],
              ['bar-pill', 'Bar Pill'],
              ['compact-ticker', 'Ticker'],
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="ccs-chip ${cfg.layout === val ? 'ccs-active' : ''}" data-ccs-ws-layout="${val}" style="justify-content:center;height:28px">${label}</button>`,
              )
              .join('')}
          </div>
        </div>

        <div class="ccs-form-grid">
          <div class="ccs-field">
            <span class="ccs-label">Rows</span>
            <div class="ccs-row-wrap">
              ${[2, 3, 4]
                .map(
                  (n) =>
                    `<button type="button" class="ccs-chip ${cfg.maxRows === n ? 'ccs-active' : ''}" data-ccs-ws-rows="${n}">${n}</button>`,
                )
                .join('')}
            </div>
          </div>
          <div class="ccs-field">
            <span class="ccs-label">Radius</span>
            <div class="ccs-row-wrap">
              ${[8, 12, 15]
                .map(
                  (r) =>
                    `<button type="button" class="ccs-chip ${cfg.radius === r ? 'ccs-active' : ''}" data-ccs-ws-radius="${r}">${r}px</button>`,
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="ccs-ai-box">
          <label class="ccs-check-row">
            <span class="ccs-check-left">
              <input type="checkbox" class="ccs-checkbox" data-ccs-ws-check="showDepartures" ${cfg.showDepartures ? 'checked' : ''} />
              <span>Live departure rows</span>
            </span>
          </label>
          <label class="ccs-check-row">
            <span class="ccs-check-left">
              <input type="checkbox" class="ccs-checkbox" data-ccs-ws-check="showTelemetry" ${cfg.showTelemetry ? 'checked' : ''} />
              <span>Board telemetry (simulated)</span>
            </span>
          </label>
          <label class="ccs-check-row">
            <span class="ccs-check-left">
              <input type="checkbox" class="ccs-checkbox" data-ccs-ws-check="showClock" ${cfg.showClock ? 'checked' : ''} />
              <span>Station clock</span>
            </span>
          </label>
          <label class="ccs-check-row">
            <span class="ccs-check-left">
              <input type="checkbox" class="ccs-checkbox" data-ccs-ws-check="syncStudioTheme" ${cfg.syncStudioTheme ? 'checked' : ''} />
              <span>Sync active studio theme</span>
            </span>
          </label>
        </div>

        ${
          !cfg.syncStudioTheme
            ? `<div class="ccs-row-between">
                <span class="ccs-label">Accent</span>
                <div class="ccs-color-dots">
                  ${WORKSHOP_ACCENT_SWATCHES.map(
                    (hex) =>
                      `<button type="button" class="ccs-color-dot-btn ${cfg.accent === hex ? 'ccs-active' : ''}" data-ccs-ws-accent="${hex}" style="background:${hex}" aria-label="Accent ${hex}"></button>`,
                  ).join('')}
                </div>
              </div>`
            : ''
        }

        <div class="ccs-btn-group">
          <button type="button" class="ccs-btn ccs-btn-primary" data-ccs-ws-export>
            ${ICONS.download()}<span>Export HTML</span>
          </button>
          <button type="button" class="ccs-btn" data-ccs-ws-copy>
            ${ICONS.copy()}<span>${copyFeedback === 'widget' ? 'Copied HTML' : 'Copy HTML'}</span>
          </button>
        </div>

        <details class="ccs-code-details" ${workshopSourceOpen ? 'open' : ''} data-ccs-ws-details>
          <summary class="ccs-code-summary">${ICONS.code()}<span data-ccs-ws-bytes>Inspect standalone HTML (${standaloneHtml.length} bytes)</span></summary>
          <pre class="ccs-code-pre" data-ccs-ws-code>${escapeHtml(standaloneHtml)}</pre>
        </details>
      </section>
    `;

    bodyEl.innerHTML = html;

    const persistWorkshop = () => {
      saveWorkshopConfig(workshopConfig);
    };

    const syncWorkshopCodePreview = () => {
      const freshHtml = buildStandaloneWidgetHtml(
        workshopConfig,
        readDepartures(),
        appliedPalette || candidatePalette,
      );
      const bytesEl = bodyEl.querySelector('[data-ccs-ws-bytes]');
      const codeEl = bodyEl.querySelector('[data-ccs-ws-code]');
      if (bytesEl) bytesEl.textContent = `Inspect standalone HTML (${freshHtml.length} bytes)`;
      if (codeEl) codeEl.textContent = freshHtml;
    };

    const titleInput = bodyEl.querySelector('[data-ccs-ws-title]');
    if (titleInput) {
      titleInput.addEventListener('input', (e) => {
        workshopConfig.title = e.target.value;
        persistWorkshop();
        const h = bodyEl.querySelector('[data-ccs-ws-preview-title]');
        if (h) h.textContent = workshopConfig.title.trim() || DEFAULT_WORKSHOP_CONFIG.title;
        syncWorkshopCodePreview();
      });
    }

    const subInput = bodyEl.querySelector('[data-ccs-ws-sub]');
    if (subInput) {
      subInput.addEventListener('input', (e) => {
        workshopConfig.subtitle = e.target.value;
        persistWorkshop();
        const s = bodyEl.querySelector('[data-ccs-ws-preview-sub]');
        if (s) s.textContent = workshopConfig.subtitle.trim() || DEFAULT_WORKSHOP_CONFIG.subtitle;
        syncWorkshopCodePreview();
      });
    }

    bodyEl.querySelectorAll('[data-ccs-ws-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        workshopConfig.layout = btn.getAttribute('data-ccs-ws-layout');
        persistWorkshop();
        renderBody();
      });
    });

    bodyEl.querySelectorAll('[data-ccs-ws-rows]').forEach((btn) => {
      btn.addEventListener('click', () => {
        workshopConfig.maxRows = Number(btn.getAttribute('data-ccs-ws-rows'));
        persistWorkshop();
        renderBody();
      });
    });

    bodyEl.querySelectorAll('[data-ccs-ws-radius]').forEach((btn) => {
      btn.addEventListener('click', () => {
        workshopConfig.radius = Number(btn.getAttribute('data-ccs-ws-radius'));
        persistWorkshop();
        renderBody();
      });
    });

    bodyEl.querySelectorAll('[data-ccs-ws-check]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const key = cb.getAttribute('data-ccs-ws-check');
        workshopConfig[key] = Boolean(e.target.checked);
        persistWorkshop();
        renderBody();
      });
    });

    bodyEl.querySelectorAll('[data-ccs-ws-accent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        workshopConfig.accent = btn.getAttribute('data-ccs-ws-accent');
        persistWorkshop();
        renderBody();
      });
    });

    const detailsEl = bodyEl.querySelector('[data-ccs-ws-details]');
    if (detailsEl) {
      detailsEl.addEventListener('toggle', () => {
        workshopSourceOpen = detailsEl.open;
      });
    }

    const exportBtn = bodyEl.querySelector('[data-ccs-ws-export]');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const freshHtml = buildStandaloneWidgetHtml(
          workshopConfig,
          readDepartures(),
          appliedPalette || candidatePalette,
        );
        triggerBrowserDownload(freshHtml, 'omarchy-transit-widget.html', 'text/html;charset=utf-8');
      });
    }

    const copyBtn = bodyEl.querySelector('[data-ccs-ws-copy]');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const freshHtml = buildStandaloneWidgetHtml(
          workshopConfig,
          readDepartures(),
          appliedPalette || candidatePalette,
        );
        await copyToClipboard(freshHtml);
        setFlashFeedback('widget');
      });
    }
  }

  function showCard(card) {
    card.tabIndex = -1;
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function renderBody() {
    if (destroyed) return;
    // Rebuilding the drawer replaces the focused control. Match the same
    // action and value, including repeated options and async status refreshes.
    const previous = document.activeElement;
    const key = bodyEl.contains(previous) && previous.getAttributeNames().find(name => name.startsWith('data-ccs-'));
    if (mode === 'theme') renderThemeMode();
    else if (mode === 'clinic') renderClinicMode();
    else renderWorkshopMode();
    if (key && openState) {
      const match = [...bodyEl.querySelectorAll('[' + key + ']')].find(el =>
        !el.disabled && el.getAttribute(key) === previous.getAttribute(key));
      const target = match || bodyEl.querySelector('[data-ccs-capture]:enabled, [data-ccs-incident].ccs-active, [data-ccs-ws-title]') || closeBtn;
      target.focus();
      if (match && previous.selectionStart != null) match.setSelectionRange(previous.selectionStart, previous.selectionEnd);
    }
  }

  function startTicker() {
    if (departureTimer) clearInterval(departureTimer);
    departureTimer = setInterval(updateLiveTickers, 1000);
  }

  function stopTicker() {
    if (departureTimer) {
      clearInterval(departureTimer);
      departureTimer = null;
    }
  }

  function open(nextMode = 'theme') {
    if (destroyed) return;
    mode = VALID_MODES.has(nextMode) ? nextMode : 'theme';
    openState = true;
    root.classList.add('ccs-open');
    drawerEl.setAttribute('aria-hidden', 'false');
    drawerEl.inert = false;
    updateTabState();
    renderBody();
    bodyEl.scrollTop = 0;
    startTicker();
    refreshServerStatus();

    // Focus primary action cleanly on open for keyboard-first workflows
    requestAnimationFrame(() => {
      if (!openState || destroyed) return;
      const focusTarget =
        bodyEl.querySelector('[data-ccs-capture]') ||
        bodyEl.querySelector('button, input') ||
        closeBtn;
      if (focusTarget && typeof focusTarget.focus === 'function') {
        focusTarget.focus();
      }
    });
  }

  function close() {
    if (destroyed || !openState) return;
    openState = false;
    root.classList.remove('ccs-open');
    drawerEl.setAttribute('aria-hidden', 'true');
    drawerEl.inert = true;
    stopTicker();
    emitPreview(null);
    safeCall(onClose);
  }

  function isOpen() {
    return openState && !destroyed;
  }

  function destroy() {
    if (destroyed) return;
    if (openState) {
      openState = false;
      emitPreview(null);
    }
    destroyed = true;
    clearPendingCapture();
    wallpaperStore.close();
    stopTicker();
    window.removeEventListener('keydown', onWindowKeyDown, true);
    shieldedEvents.forEach((evt) => {
      drawerEl.removeEventListener(evt, stopProp);
    });
    root.remove();
  }

  // Contract: call onApply immediately on persisted load if a valid saved theme exists,
  // and hydrate its matched approved local JPEG from IndexedDB.
  if (appliedPalette && isValidContractPalette(appliedPalette)) {
    safeCall(onApply, toContractPalette(appliedPalette));
    syncAppliedWallpaper(appliedPalette);
  }

  return {
    open,
    close,
    isOpen,
    destroy,
  };
}
