import type L from 'leaflet';

export interface SafeMapLike {
  getSize: () => { x: number; y: number };
  invalidateSize: (options?: boolean | { animate?: boolean; pan?: boolean }) => unknown;
  flyTo: (
    latlng: [number, number],
    zoom?: number,
    options?: { duration?: number; easeLinearity?: number; animate?: boolean }
  ) => unknown;
  setView: (
    latlng: [number, number],
    zoom?: number,
    options?: { animate?: boolean }
  ) => unknown;
  flyToBounds?: (
    bounds: L.LatLngBoundsExpression,
    options?: { maxZoom?: number; duration?: number; animate?: boolean }
  ) => unknown;
  fitBounds?: (
    bounds: L.LatLngBoundsExpression,
    options?: { maxZoom?: number; animate?: boolean }
  ) => unknown;
  getZoom?: () => number;
  stop?: () => unknown;
}

export function isFiniteLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Crash-proof wrapper around Leaflet's `map.flyTo()`.
 *
 * Root cause prevented:
 * When a Leaflet map container is hidden via `display: none` (e.g. switching mobile tabs)
 * and then shown in the same React render as a `focusRequest`, `map.getSize()` is `{x: 0, y: 0}`.
 * Calling `map.flyTo()` with `size = 0x0` causes a division-by-zero (`w0 = 0`) inside Leaflet,
 * synchronously throwing `Error: Invalid LatLng object: (NaN, NaN)` inside React's `useEffect`,
 * which trips the top-level `<ErrorBoundary>`.
 */
export function safeFlyTo(
  map: SafeMapLike | null | undefined,
  lat: number,
  lng: number,
  zoom: number,
  options?: { duration?: number; easeLinearity?: number }
): 'fly' | 'setView' | 'skipped' {
  if (!map || !isFiniteLatLng(lat, lng)) return 'skipped';

  const safeZoom =
    typeof zoom === 'number' && Number.isFinite(zoom)
      ? Math.min(18, Math.max(3, zoom))
      : 6;

  try {
    map.invalidateSize({ animate: false });
  } catch {
    // Ignore if map DOM node is momentarily detached
  }

  let size = { x: 0, y: 0 };
  try {
    const rawSize = map.getSize();
    if (rawSize && Number.isFinite(rawSize.x) && Number.isFinite(rawSize.y)) {
      size = rawSize;
    }
  } catch {
    size = { x: 0, y: 0 };
  }

  // Only animate with flyTo when the map container actually has measurable dimensions
  const canAnimateFly = size.x >= 24 && size.y >= 24;

  if (!canAnimateFly) {
    try {
      map.stop?.();
      map.setView([lat, lng], safeZoom, { animate: false });
    } catch {
      return 'skipped';
    }
    return 'setView';
  }

  try {
    map.flyTo([lat, lng], safeZoom, {
      duration: options?.duration ?? 0.6,
      easeLinearity: options?.easeLinearity ?? 0.25,
    });
    return 'fly';
  } catch {
    try {
      map.stop?.();
      map.setView([lat, lng], safeZoom, { animate: false });
      return 'setView';
    } catch {
      return 'skipped';
    }
  }
}

/**
 * Crash-proof wrapper around Leaflet's `map.flyToBounds()` for cluster unpacking.
 * Guards against zero-size containers AND degenerate single-point bounds.
 */
export function safeFlyToBounds(
  map: SafeMapLike | null | undefined,
  points: Array<[number, number]>,
  options?: { maxZoom?: number; duration?: number; pad?: number }
): 'flyBounds' | 'setView' | 'skipped' {
  if (!map) return 'skipped';
  const validPts = points.filter(([lat, lng]) => isFiniteLatLng(lat, lng));
  if (validPts.length === 0) return 'skipped';

  const maxZoom = options?.maxZoom ?? 9;

  if (validPts.length === 1) {
    const res = safeFlyTo(map, validPts[0][0], validPts[0][1], maxZoom, {
      duration: options?.duration ?? 0.55,
    });
    return res === 'fly' ? 'flyBounds' : res;
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lat, lng] of validPts) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  // Degenerate bounds (all points identical or < ~100m apart)
  if (Math.abs(maxLat - minLat) < 0.001 && Math.abs(maxLng - minLng) < 0.001) {
    const res = safeFlyTo(map, (minLat + maxLat) / 2, (minLng + maxLng) / 2, maxZoom, {
      duration: options?.duration ?? 0.55,
    });
    return res === 'fly' ? 'flyBounds' : res;
  }

  try {
    map.invalidateSize({ animate: false });
  } catch {
    // ignore
  }

  let size = { x: 0, y: 0 };
  try {
    const rawSize = map.getSize();
    if (rawSize && Number.isFinite(rawSize.x) && Number.isFinite(rawSize.y)) {
      size = rawSize;
    }
  } catch {
    size = { x: 0, y: 0 };
  }

  const padRatio = options?.pad ?? 0.45;
  const latPad = (maxLat - minLat) * padRatio;
  const lngPad = (maxLng - minLng) * padRatio;
  const bounds: [[number, number], [number, number]] = [
    [Math.max(-85, minLat - latPad), Math.max(-180, minLng - lngPad)],
    [Math.min(85, maxLat + latPad), Math.min(180, maxLng + lngPad)],
  ];
  const canAnimate = size.x >= 24 && size.y >= 24;

  if (!canAnimate || !map.flyToBounds) {
    try {
      map.stop?.();
      if (map.fitBounds) {
        map.fitBounds(bounds, { maxZoom, animate: false });
      } else {
        map.setView([(minLat + maxLat) / 2, (minLng + maxLng) / 2], maxZoom, { animate: false });
      }
      return 'setView';
    } catch {
      return 'skipped';
    }
  }

  try {
    map.flyToBounds(bounds, { maxZoom, duration: options?.duration ?? 0.6 });
    return 'flyBounds';
  } catch {
    try {
      map.stop?.();
      map.setView([(minLat + maxLat) / 2, (minLng + maxLng) / 2], maxZoom, { animate: false });
      return 'setView';
    } catch {
      return 'skipped';
    }
  }
}

/**
 * Returns true only on devices with fine hover pointers (mouse/trackpad),
 * preventing sticky tooltips from obstructing pins on touch smartphones.
 */
export function supportsHoverTooltips(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}
