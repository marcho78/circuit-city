/**
 * Inline geometric SVG icon set for Omarchy Studio.
 * Zero emoji; stroke-based technical iconography aligned to Circuit City art direction.
 */

function svg(body, size = 15) {
  return `<svg class="ccs-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const ICONS = {
  palette: () =>
    svg(
      '<circle cx="12" cy="12" r="9"/><circle cx="9.5" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.8" cy="8.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="8.5" cy="14" r="1.2" fill="currentColor" stroke="none"/><path d="M13.5 15.5a2 2 0 1 0 4 0c0-1.2-1.2-2.2-2-2.2s-2 1-2 2.2z"/>',
    ),
  aperture: () =>
    svg(
      '<circle cx="12" cy="12" r="9"/><path d="M14.3 8 20 17.8M9.7 8h11.5M7.4 12 13.1 2.2M9.7 16 4 6.2M14.3 16H2.8M16.6 12 10.9 21.8"/>',
    ),
  contrast: () =>
    svg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/>'),
  check: () => svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  alert: () =>
    svg('<path d="M12 3 2.8 19a1 1 0 0 0 .87 1.5h16.66a1 1 0 0 0 .87-1.5L12 3z"/><path d="M12 9v4.5"/><circle cx="12" cy="16.8" r="0.8" fill="currentColor" stroke="none"/>'),
  undo: () => svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  reset: () => svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  download: () => svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 19h16"/>'),
  close: () => svg('<path d="M18 6 6 18M6 6l12 12"/>', 16),
  terminal: () => svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3"/><path d="M13 15h4"/>'),
  train: () =>
    svg(
      '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 10h14"/><circle cx="9" cy="14" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="14" r="1" fill="currentColor" stroke="none"/><path d="m8 17-2 4m10-4 2 4"/>',
    ),
  clinic: () =>
    svg('<path d="M3 12h4l2.5-6 4.5 12 2.5-6H21"/>'),
  workshop: () =>
    svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>'),
  copy: () =>
    svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  shield: () =>
    svg('<path d="M12 3 4.5 6.2v5.3c0 5 3.2 8.7 7.5 9.8 4.3-1.1 7.5-4.8 7.5-9.8V6.2L12 3z"/><path d="m9 12 2 2 4-4"/>'),
  image: () =>
    svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5-7 7"/>'),
  spark: () =>
    svg('<path d="M12 2.5 14.3 9.7 21.5 12l-7.2 2.3L12 21.5l-2.3-7.2L2.5 12l7.2-2.3L12 2.5z"/>'),
  chevron: () => svg('<path d="m9 6 6 6-6 6"/>', 14),
  code: () => svg('<path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/><path d="m14 4-4 16"/>'),
  clock: () => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  eye: () => svg('<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
};
