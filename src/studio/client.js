/**
 * Client adapter for the optional /api/studio backend.
 * Privacy guarantee: never transmits images, canvases, raw pixels, or host data.
 * Only sends sampled hex swatches, intent text, location label, and simulated departure labels.
 */

import { isValidHex, normalizeHex } from './contrast.js';

// A static deployment includes a local-only status file. The optional server
// can answer the same URL with its capabilities before static file handling.
const studioBase = (import.meta.env?.BASE_URL || './') + 'api/studio/';

export async function fetchStudioStatus(fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') {
    return {
      aiConfigured: false,
      mode: 'local-only',
      model: null,
      limits: null,
    };
  }
  try {
    const res = await fetchImpl(studioBase + 'status.json', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { aiConfigured: false, mode: 'local-only', model: null, limits: null };
    }
    const data = await res.json();
    return {
      aiConfigured: Boolean(data?.aiConfigured),
      mode: data?.aiConfigured ? 'ai-available' : 'local-only',
      model: data?.model || null,
      limits: data?.limits || null,
      privacy: data?.privacy || null,
    };
  } catch {
    return { aiConfigured: false, mode: 'local-only', model: null, limits: null };
  }
}

export async function requestAiPalette(
  { intent, location, sampledSwatches, departures = [], mode = 'dark', optIn = false },
  fetchImpl = globalThis.fetch,
) {
  if (!optIn) {
    return { ok: false, fallback: true, reason: 'opt_in_required', message: 'AI Assist is off; using local deterministic engine.' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, fallback: true, reason: 'network_unavailable', message: 'Fetch unavailable; fell back to local mode.' };
  }

  const cleanSwatches = (Array.isArray(sampledSwatches) ? sampledSwatches : [])
    .filter((hex) => isValidHex(hex))
    .map((hex) => normalizeHex(hex))
    .slice(0, 8);

  const cleanDepartures = (Array.isArray(departures) ? departures : [])
    .slice(0, 4)
    .map((d) => ({
      line: String(d?.line ?? '01').slice(0, 8),
      to: String(d?.to ?? 'Station').slice(0, 32),
      seconds: Number.isFinite(Number(d?.seconds)) ? Math.max(0, Math.round(Number(d.seconds))) : 0,
    }));

  try {
    const res = await fetchImpl(studioBase + 'palette', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        optIn: true,
        intent: String(intent || '').slice(0, 200),
        location: String(location || 'OMARCHY CENTRAL').slice(0, 80),
        mode: mode === 'light' ? 'light' : 'dark',
        sampledSwatches: cleanSwatches,
        departures: cleanDepartures,
      }),
    });

    const payload = await res.json().catch(() => null);
    if (!res.ok || !payload?.ok || !payload?.palette) {
      return {
        ok: false,
        fallback: true,
        reason: payload?.reason || `http_${res.status}`,
        message: payload?.message || 'AI route unavailable; fell back to local deterministic mode.',
        limits: payload?.limits || null,
      };
    }

    return {
      ok: true,
      fallback: false,
      palette: payload.palette,
      model: payload.model || null,
      limits: payload.limits || null,
    };
  } catch {
    return {
      ok: false,
      fallback: true,
      reason: 'network_error',
      message: 'Studio server unreachable; fell back to local deterministic mode.',
    };
  }
}
