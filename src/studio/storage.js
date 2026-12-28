/**
 * Safe browser storage persistence for Omarchy Studio applied themes,
 * undo history, Crash Clinic progress, and Plugin Workshop settings.
 */

const KEYS = {
  applied: 'cc_studio_applied_palette_v1',
  history: 'cc_studio_palette_history_v1',
  clinic: 'cc_studio_clinic_resolved_v1',
  workshop: 'cc_studio_workshop_config_v1',
};

function safeRead(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    if (value === null || value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    return false;
  }
}

export function loadPersistedPalette() {
  const data = safeRead(KEYS.applied, null);
  if (!data || !data.accent || !data.background || !data.foreground || !data.secondary) {
    return null;
  }
  return data;
}

export function savePersistedPalette(palette) {
  return safeWrite(KEYS.applied, palette || null);
}

export function loadPaletteHistory() {
  const list = safeRead(KEYS.history, []);
  return Array.isArray(list) ? list.slice(-8) : [];
}

export function savePaletteHistory(history) {
  return safeWrite(KEYS.history, Array.isArray(history) ? history.slice(-8) : []);
}

export function loadClinicResolved() {
  const list = safeRead(KEYS.clinic, []);
  return Array.isArray(list) ? list : [];
}

export function saveClinicResolved(ids) {
  return safeWrite(KEYS.clinic, Array.isArray(ids) ? ids : []);
}

export function loadWorkshopConfig() {
  return safeRead(KEYS.workshop, null);
}

export function saveWorkshopConfig(config) {
  return safeWrite(KEYS.workshop, config);
}
