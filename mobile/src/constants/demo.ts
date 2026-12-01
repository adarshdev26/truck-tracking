import type { DriverInfo } from '@/types/tracking';

/**
 * Demo driver and vehicle data.
 * Milestone 1 uses static data; this will later be replaced by the backend.
 */
export const DEMO_DRIVER: DriverInfo = {
  name: 'Alex Morgan',
  truckNumber: 'TRK-4821',
};

/** How often (ms) the foreground watcher requests a fresh fix. */
export const LOCATION_TIME_INTERVAL_MS = 2000;

/** Minimum movement (meters) before a new fix is emitted. */
export const LOCATION_DISTANCE_INTERVAL_M = 1;

/**
 * Stable name for the background location task.
 * Shared by the task definition (tasks/background-location.ts) and the hook
 * that starts/stops it, so both always agree on the same name.
 */
export const LOCATION_TASK_NAME = 'truck-tracking-location';

/** Persistent notification shown by Android's location foreground service. */
export const FOREGROUND_SERVICE_NOTIFICATION = {
  title: 'Truck Tracking is active',
  body: 'Your location is being recorded for this trip.',
  color: '#2563EB',
} as const;