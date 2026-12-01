import * as FileSystem from 'expo-file-system/legacy';

import type { LocationSnapshot } from '@/types/tracking';

/**
 * Lightweight persistence for the latest GPS fix.
 *
 * The background task runs in a headless JS context (no React), so it cannot
 * push updates into component state. Instead it writes the newest fix to a tiny
 * JSON file in the app's document directory. The UI reads that file on demand.
 *
 * Uses the stable `expo-file-system/legacy` API so no extra dependency is added.
 */

const STORAGE_FILE = `${FileSystem.documentDirectory ?? ''}tracking/latest-location.json`;

/** Persist the most recent location snapshot. Failures are swallowed (non-fatal). */
export async function saveLatestLocation(snapshot: LocationSnapshot): Promise<void> {
  try {
    await FileSystem.writeAsStringAsync(STORAGE_FILE, JSON.stringify(snapshot));
  } catch (error) {
    console.warn('[location-storage] Failed to save location:', error);
  }
}

/**
 * Read the last persisted snapshot, or `null` when it is missing, unreadable,
 * or does not contain valid coordinates.
 */
export async function loadLatestLocation(): Promise<LocationSnapshot | null> {
  try {
    const info = await FileSystem.getInfoAsync(STORAGE_FILE);
    if (!info.exists) return null;

    const raw = await FileSystem.readAsStringAsync(STORAGE_FILE);
    const parsed = JSON.parse(raw) as Partial<LocationSnapshot>;

    if (typeof parsed.latitude !== 'number' || typeof parsed.longitude !== 'number') {
      return null;
    }

    return {
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      accuracy: parsed.accuracy ?? null,
      speed: parsed.speed ?? null,
      heading: parsed.heading ?? null,
      timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : Date.now(),
    };
  } catch (error) {
    console.warn('[location-storage] Failed to load location:', error);
    return null;
  }
}