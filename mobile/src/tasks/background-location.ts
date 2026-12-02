import * as TaskManager from 'expo-task-manager';
import * as FileSystem from 'expo-file-system/legacy';

import { LOCATION_TASK_NAME } from '@/constants/demo';
import type { LocationObject } from 'expo-location';
import { toLocationSnapshot } from '@/utils/location';
import { saveLatestLocation } from '@/utils/location-storage';

const QUEUE_DIR = `${FileSystem.documentDirectory ?? ''}tracking/sync-queue/`;
const QUEUE_FILE = `${QUEUE_DIR}pending-locations.json`;

interface QueuedLocation {
  snapshot: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speed: number | null;
    heading: number | null;
    timestamp: number;
  };
  attempts: number;
  lastAttempt: number;
  createdAt: number;
}

async function ensureQueueDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(QUEUE_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(QUEUE_DIR, { intermediates: true });
  }
}

async function enqueueInBackground(snapshot: ReturnType<typeof toLocationSnapshot>): Promise<void> {
  await ensureQueueDir();

  try {
    const info = await FileSystem.getInfoAsync(QUEUE_FILE);
    let queue: QueuedLocation[] = [];

    if (info.exists) {
      const raw = await FileSystem.readAsStringAsync(QUEUE_FILE);
      queue = JSON.parse(raw) as QueuedLocation[];
    }

    const now = Date.now();
    const existingIndex = queue.findIndex((item) => item.snapshot.timestamp === snapshot.timestamp);

    if (existingIndex >= 0) {
      if (queue[existingIndex].attempts === 0) {
        return;
      }
      queue[existingIndex] = {
        ...queue[existingIndex],
        snapshot,
        attempts: 0,
        lastAttempt: 0,
        createdAt: now,
      };
    } else {
      queue.push({
        snapshot,
        attempts: 0,
        lastAttempt: 0,
        createdAt: now,
      });
    }

    queue.sort((a, b) => a.snapshot.timestamp - b.snapshot.timestamp);

    if (queue.length > 100) {
      queue = queue.slice(-100);
    }

    await FileSystem.writeAsStringAsync(QUEUE_FILE, JSON.stringify(queue));
  } catch (error) {
    console.warn('[background-location] Failed to enqueue location:', error);
  }
}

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
  await enqueueInBackground(snapshot);
});

export {};