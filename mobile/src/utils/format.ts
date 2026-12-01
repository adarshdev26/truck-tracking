/** Formatting helpers shared by the tracking UI. */

const EMPTY = '—';

/** Format a coordinate to a fixed number of decimals, or an em dash. */
export function formatCoordinate(value: number | null | undefined, decimals = 6): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY;
  return value.toFixed(decimals);
}

/** Format horizontal accuracy in meters. */
export function formatAccuracy(accuracy: number | null | undefined): string {
  if (accuracy === null || accuracy === undefined || Number.isNaN(accuracy)) return EMPTY;
  return `${accuracy.toFixed(1)} m`;
}

/** Convert meters/second to a human readable km/h string. */
export function formatSpeed(speedMps: number | null | undefined): string {
  if (speedMps === null || speedMps === undefined || Number.isNaN(speedMps)) return EMPTY;
  const kmh = speedMps * 3.6;
  return `${kmh.toFixed(1)} km/h`;
}

/** Format a heading in degrees. */
export function formatHeading(heading: number | null | undefined): string {
  if (heading === null || heading === undefined || Number.isNaN(heading)) return EMPTY;
  return `${heading.toFixed(0)}°`;
}

/** Format an epoch timestamp (ms) as a local time string, or an em dash. */
export function formatTimestamp(timestamp: number | null | undefined): string {
  if (timestamp === null || timestamp === undefined || Number.isNaN(timestamp)) return EMPTY;
  return new Date(timestamp).toLocaleTimeString();
}