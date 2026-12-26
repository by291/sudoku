/**
 * User-facing display formatters shared across Home, Modes, Play, Archive, and Records.
 */

/**
 * Formats an elapsed duration in seconds as zero-padded `MM:SS`.
 *
 * Negative or fractional inputs are clamped down to non-negative whole seconds so
 * transient clock math can never render negative timestamps.
 */
export function formatClock(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
