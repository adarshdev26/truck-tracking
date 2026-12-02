import * as TaskManager from 'expo-task-manager';

import { LOCATION_TASK_NAME } from '@/constants/demo';
import type { LocationObject } from 'expo-location';
import { toLocationSnapshot } from '@/utils/location';
import { saveLatestLocation } from '@/utils/location-storage';
import { enqueueLocation } from '@/services/sync-queue.service';

/**
 * Background location task.
 *
 * Registered at module scope (NOT inside a React component or hook) so the
 * native runtime can find and run it even when no screen is mounted. This file
 * is imported at the top of app/_layout.tsx to guarantee registration happens
 * before any navigation or background event fires.
 *
 * It must stay free of React hooks — it only receives native data and writes it
 * to disk via the storage helper.
 */
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    // Surface but do not crash the headless task.
    console.warn('[background-location] Task error:', error.message);
    return;
  }

  const locations = (data as { locations?: LocationObject[] } | undefined)?.locations;
  if (!locations || locations.length === 0) {
    return;
  }

  // The native side may batch several fixes; keep the most recent one.
  const latest = locations[locations.length - 1];
  const snapshot = toLocationSnapshot(latest);
  await saveLatestLocation(snapshot);
  try {
    await enqueueLocation(snapshot);
  } catch (error) {
    console.error('[background-location] Failed to enqueue location:', error);
  }
});

export {};