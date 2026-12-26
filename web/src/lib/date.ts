/**
 * Pure local calendar date formatting and rolling-window helpers (`YYYY-MM-DD`).
 *
 * Uses the user's local calendar clock rather than UTC so Daily Challenge cutovers and
 * 28-day achievement stamp grids align with local midnight.
 */

/** Formats a local `Date` instance as canonical `YYYY-MM-DD`. */
export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');

  return `${y}-${m}-${d}`;
}

/** Returns today's local calendar date formatted as `YYYY-MM-DD`. */
export function todayDateString(): string {
  return formatLocalDate(new Date());
}

/** Formats `YYYY-MM-DD` as compact `MM.DD` for badge and history metadata rows. */
export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');

  return parts.length === 3 ? `${parts[1]}.${parts[2]}` : dateStr;
}

/**
 * Returns an ordered array of the trailing `days` local calendar date strings
 * ending inclusively on `anchorDate` (defaults to today).
 */
export function recentDateStrings(days: number, anchorDate = new Date()): string[] {
  const out: string[] = [];

  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(anchorDate);
    d.setDate(anchorDate.getDate() - offset);
    out.push(formatLocalDate(d));
  }

  return out;
}
