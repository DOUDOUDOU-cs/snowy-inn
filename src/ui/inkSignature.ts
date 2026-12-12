export interface InkPoint {
  x: number;
  y: number;
  time: number;
}

export interface InkCurveSegment {
  fromX: number;
  fromY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  width: number;
  distance: number;
  velocity: number;
}

export const MIN_SIGNATURE_INK_LENGTH = 24;
const SIGNATURE_STORAGE_PREFIX = "snowy-inn-checkin-sig:";

/**
 * Computes realistic 1860s dip-pen nib width from stroke speed (px/ms) and previous width.
 * Slower curves allow iron-gall ink to pool thicker; brisk strokes taper cleanly.
 */
export function calligraphicNibWidth(velocity: number, previousWidth?: number): number {
  const clampedVelocity = Number.isFinite(velocity) && velocity >= 0 ? velocity : 0;
  const target = Math.max(1.55, Math.min(4.75, 4.45 - clampedVelocity * 1.65));
  if (previousWidth === undefined || !Number.isFinite(previousWidth)) return target;
  return previousWidth * 0.62 + target * 0.38;
}

/**
 * Computes the midpoint quadratic Bézier segment between consecutive sampled pointer points
 * so mouse handwriting renders as smooth calligraphic curves instead of jagged line segments.
 */
export function buildInkCurveSegment(
  prevMidX: number,
  prevMidY: number,
  control: InkPoint,
  next: InkPoint,
  previousWidth?: number,
): InkCurveSegment | null {
  const distance = Math.hypot(next.x - control.x, next.y - control.y);
  if (!Number.isFinite(distance) || distance < 0.75) return null;
  const dt = Math.max(4, next.time - control.time);
  const velocity = distance / dt;
  const width = calligraphicNibWidth(velocity, previousWidth);
  return {
    fromX: prevMidX,
    fromY: prevMidY,
    ctrlX: control.x,
    ctrlY: control.y,
    toX: (control.x + next.x) * 0.5,
    toY: (control.y + next.y) * 0.5,
    width,
    distance,
    velocity,
  };
}

/** Checks whether accumulated handwritten ink is substantial enough to count as a signature. */
export function hasEnoughSignatureInk(inkLength: number): boolean {
  return Number.isFinite(inkLength) && inkLength >= MIN_SIGNATURE_INK_LENGTH;
}

interface KeyValueStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function loadJourneySignature(journeyId: string | undefined, storage?: KeyValueStorage | null): string | null {
  if (!journeyId || !storage) return null;
  try {
    const raw = storage.getItem(`${SIGNATURE_STORAGE_PREFIX}${journeyId}`);
    if (!raw || !raw.startsWith("data:image/png;base64,")) return null;
    return raw;
  } catch {
    return null;
  }
}

export function saveJourneySignature(journeyId: string | undefined, dataUrl: string, storage?: KeyValueStorage | null): boolean {
  if (!journeyId || !storage || !dataUrl.startsWith("data:image/png;base64,")) return false;
  try {
    storage.setItem(`${SIGNATURE_STORAGE_PREFIX}${journeyId}`, dataUrl);
    return true;
  } catch {
    return false;
  }
}
