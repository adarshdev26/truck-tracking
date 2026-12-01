/**
 * Shared types for the driver tracking feature.
 * Keeping these in one place makes the tracking logic and UI agree on shapes.
 */

/** Foreground location permission state, normalized from the OS response. */
export type LocationPermissionStatus = 'granted' | 'denied' | 'undetermined';

/** High level state of the tracking session. */
export type TrackingStatus = 'idle' | 'tracking' | 'error';

/** Categories of failures we surface to the user. */
export type TrackingErrorType =
  | 'permission-denied'
  | 'services-disabled'
  | 'gps-unavailable'
  | 'unknown';

/** A normalized error object rendered by the UI. */
export interface TrackingError {
  type: TrackingErrorType;
  message: string;
}

/** Static driver + vehicle information (demo data for now). */
export interface DriverInfo {
  name: string;
  truckNumber: string;
}

/** A single, UI-friendly snapshot of the device position. */
export interface LocationSnapshot {
  latitude: number;
  longitude: number;
  /** Horizontal accuracy in meters, if the platform reports it. */
  accuracy: number | null;
  /** Ground speed in meters per second, if the platform reports it. */
  speed: number | null;
  /** Device heading in degrees, if available. */
  heading: number | null;
  /** Epoch timestamp (ms) of the fix. */
  timestamp: number;
}