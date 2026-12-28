/**
 * Plugin Workshop — customizable local Omarchy transit & status widget builder
 * that exports a self-contained, zero-dependency standalone HTML file.
 */

import { isValidHex, normalizeHex } from './contrast.js';

export const DEFAULT_WORKSHOP_CONFIG = {
  title: 'OMARCHY CENTRAL',
  subtitle: 'AMBER LINE 01',
  layout: 'station-card', // 'bar-pill' | 'station-card' | 'compact-ticker'
  showDepartures: true,
  showTelemetry: true,
  showClock: true,
  syncStudioTheme: true,
  maxRows: 3,
  radius: 12,
  accent: '#ffba58',
  secondary: '#63ffdc',
  background: '#0a1119',
  foreground: '#efece4',
};

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeWorkshopConfig(raw = {}, activePalette = null) {
  const layout = ['bar-pill', 'station-card', 'compact-ticker'].includes(raw.layout)
    ? raw.layout
    : DEFAULT_WORKSHOP_CONFIG.layout;
  const maxRows = Math.max(1, Math.min(4, Number(raw.maxRows) || DEFAULT_WORKSHOP_CONFIG.maxRows));
  const radius = [8, 12, 15].includes(Number(raw.radius)) ? Number(raw.radius) : DEFAULT_WORKSHOP_CONFIG.radius;
  const syncStudioTheme = raw.syncStudioTheme !== false;

  const paletteSource = syncStudioTheme && activePalette ? activePalette : raw;
  const accent = isValidHex(paletteSource.accent) ? normalizeHex(paletteSource.accent) : DEFAULT_WORKSHOP_CONFIG.accent;
  const secondary = isValidHex(paletteSource.secondary)
    ? normalizeHex(paletteSource.secondary)
    : DEFAULT_WORKSHOP_CONFIG.secondary;
  const background = isValidHex(paletteSource.background)
    ? normalizeHex(paletteSource.background)
    : DEFAULT_WORKSHOP_CONFIG.background;
  const foreground = isValidHex(paletteSource.foreground)
    ? normalizeHex(paletteSource.foreground)
    : DEFAULT_WORKSHOP_CONFIG.foreground;

  return {
    title: String(raw.title || DEFAULT_WORKSHOP_CONFIG.title).trim().slice(0, 36) || DEFAULT_WORKSHOP_CONFIG.title,
    subtitle: String(raw.subtitle || DEFAULT_WORKSHOP_CONFIG.subtitle).trim().slice(0, 28) || DEFAULT_WORKSHOP_CONFIG.subtitle,
    layout,
    showDepartures: raw.showDepartures !== false,
    showTelemetry: Boolean(raw.showTelemetry),
    showClock: raw.showClock !== false,
    syncStudioTheme,
    maxRows,
    radius,
    accent,
    secondary,
    background,
    foreground,
  };
}

export function normalizeDeparturesList(departures) {
  const list = Array.isArray(departures) && departures.length > 0
    ? departures
    : [
        { line: '01', to: 'Windows', seconds: 12 },
        { line: '02', to: 'Mac Waterfront', seconds: 46 },
        { line: '03', to: 'DGX Compute', seconds: 89 },
        { line: '01', to: 'Omarchy Loop', seconds: 132 },
      ];
  return list.slice(0, 6).map((item) => ({
    line: String(item?.line ?? '01').slice(0, 6),
    to: String(item?.to ?? 'Station').slice(0, 28),
    seconds: Number.isFinite(Number(item?.seconds)) ? Math.max(0, Math.round(Number(item.seconds))) : 15,
  }));
}

/**
 * Generates a standalone, self-contained HTML widget document with zero external
 * dependencies, live ticking departures simulation, and XSS-safe serialization.
 */
export function buildStandaloneWidgetHtml(rawConfig, departures = [], activePalette = null) {
  const cfg = sanitizeWorkshopConfig(rawConfig, activePalette);
  const rows = normalizeDeparturesList(departures).slice(0, cfg.maxRows);

  // Safely escape JSON embedded inside <script> tag
  const safeJson = JSON.stringify({ rows, showClock: cfg.showClock, showTelemetry: cfg.showTelemetry }).replace(
    /</g,
    '\\u003c',
  );

  const titleHtml = escapeHtml(cfg.title);
  const subtitleHtml = escapeHtml(cfg.subtitle);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${titleHtml} — Omarchy Transit Widget</title>
<style>
  :root {
    --bg: ${cfg.background};
    --fg: ${cfg.foreground};
    --accent: ${cfg.accent};
    --secondary: ${cfg.secondary};
    --radius: ${cfg.radius}px;
    --rule: rgba(196, 188, 174, 0.22);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    min-height: 100%;
    background: radial-gradient(circle at 20% 0%, color-mix(in srgb, var(--accent) 12%, #070b11), #05080d 72%);
    color: var(--fg);
    font-family: "Space Grotesk", ui-sans-serif, system-ui, -apple-system, sans-serif;
    display: grid;
    place-items: center;
    padding: 24px;
  }
  .widget {
    width: ${cfg.layout === 'bar-pill' ? 'min(760px, 100%)' : cfg.layout === 'compact-ticker' ? 'min(360px, 100%)' : 'min(440px, 100%)'};
    background: color-mix(in srgb, var(--bg) 92%, #000);
    border: 1px solid var(--rule);
    border-radius: var(--radius);
    padding: ${cfg.layout === 'bar-pill' ? '12px 16px' : '16px 18px'};
    box-shadow: 0 24px 56px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    ${cfg.layout === 'bar-pill' ? '' : 'padding-bottom: 12px; border-bottom: 1px solid var(--rule); margin-bottom: 12px;'}
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--secondary);
    box-shadow: 0 0 10px var(--secondary);
    flex: none;
  }
  .title {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sub {
    font-family: "IBM Plex Mono", ui-monospace, monospace;
    font-size: 11px;
    color: var(--accent);
    letter-spacing: 0.06em;
  }
  .clock {
    font-family: "IBM Plex Mono", ui-monospace, monospace;
    font-size: 12px;
    color: var(--fg);
    opacity: 0.86;
    font-variant-numeric: tabular-nums;
  }
  .rows {
    display: ${cfg.layout === 'bar-pill' ? 'flex' : 'grid'};
    ${cfg.layout === 'bar-pill' ? 'flex-wrap: wrap; align-items: center; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--rule);' : ''}
    gap: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex: 1 1 180px;
    padding: 8px 10px;
    border-radius: calc(var(--radius) - 3px);
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(196, 188, 174, 0.14);
  }
  .line {
    font-family: "IBM Plex Mono", ui-monospace, monospace;
    font-size: 11px;
    font-weight: 700;
    color: var(--bg);
    background: var(--accent);
    padding: 2px 6px;
    border-radius: 6px;
    flex: none;
  }
  .dest {
    font-size: 13px;
    font-weight: 500;
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .eta {
    font-family: "IBM Plex Mono", ui-monospace, monospace;
    font-size: 12px;
    font-weight: 600;
    color: var(--secondary);
    font-variant-numeric: tabular-nums;
  }
  .telemetry {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--rule);
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 14px;
    font-family: "IBM Plex Mono", ui-monospace, monospace;
    font-size: 11px;
    opacity: 0.85;
  }
  .telemetry strong { color: var(--accent); font-weight: 600; }
  .badge {
    font-size: 10px;
    padding: 2px 6px;
    border-radius: 6px;
    border: 1px solid var(--rule);
    color: var(--secondary);
    letter-spacing: 0.06em;
  }
</style>
</head>
<body>
  <section class="widget" aria-label="${titleHtml} transit widget">
    <header class="header">
      <div class="brand">
        <span class="dot" aria-hidden="true"></span>
        <div>
          <div class="title">${titleHtml}</div>
          <div class="sub">${subtitleHtml}</div>
        </div>
      </div>
      ${cfg.showClock ? '<time class="clock" id="clock">--:--:--</time>' : ''}
    </header>
    ${
      cfg.showDepartures
        ? `<div class="rows" id="rows">${rows
            .map(
              (r) =>
                `<div class="row"><span class="line">${escapeHtml(r.line)}</span><span class="dest">${escapeHtml(r.to)}</span><span class="eta">${r.seconds}s</span></div>`,
            )
            .join('')}</div>`
        : ''
    }
    ${
      cfg.showTelemetry
        ? `<footer class="telemetry"><span>XPS FAN <strong id="fan">620 RPM</strong></span><span>DGX BUS <strong id="bus">42%</strong></span><span class="badge">SIM TELEMETRY</span></footer>`
        : ''
    }
  </section>
  <script>
    (function () {
      var data = ${safeJson};
      var rows = data.rows.map(function (r) { return { line: r.line, to: r.to, seconds: r.seconds }; });
      function formatEta(s) {
        if (s <= 2) return 'DUE';
        if (s < 60) return s + 's';
        return Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's';
      }
      function tick() {
        var clockEl = document.getElementById('clock');
        if (clockEl) clockEl.textContent = new Date().toLocaleTimeString([], { hour12: false });
        var rowsEl = document.getElementById('rows');
        if (rowsEl) {
          var etaEls = rowsEl.querySelectorAll('.eta');
          rows.forEach(function (r, idx) {
            r.seconds = r.seconds <= 0 ? 55 + idx * 24 : r.seconds - 1;
            if (etaEls[idx]) etaEls[idx].textContent = formatEta(r.seconds);
          });
        }
        var fanEl = document.getElementById('fan');
        var busEl = document.getElementById('bus');
        if (fanEl) fanEl.textContent = (610 + Math.round(Math.sin(Date.now() / 1800) * 25)) + ' RPM';
        if (busEl) busEl.textContent = (38 + Math.round(Math.cos(Date.now() / 2200) * 9)) + '%';
      }
      tick();
      setInterval(tick, 1000);
    })();
  </script>
</body>
</html>
`;
}
